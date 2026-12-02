#!/usr/bin/env bash
# Feed this to bash as user postgres in a fresh postgres container with no network or mounts.
set -euo pipefail
dir=$(mktemp -d)
export PGHOST="$dir" PGDATABASE=postgres PGUSER=postgres
initdb -D "$dir/data" --no-locale -A trust >/dev/null
pg_ctl -D "$dir/data" -o "-k $dir -c listen_addresses=''" -l "$dir/server.log" -w start >/dev/null
trap 'pg_ctl -D "$dir/data" -m immediate -w stop >/dev/null' EXIT
sql() { psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }
expect() {
  if [[ "$1" != "$2" ]]; then printf 'Expected [%s], got [%s]\n' "$2" "$1" >&2; exit 1; fi
}
printf 'PostgreSQL %s\n' "$(sql -c 'SHOW server_version')"
sql <<'SQL'
CREATE TABLE seats (id integer PRIMARY KEY, holder text);
CREATE TABLE outbox (event_id text PRIMARY KEY, seat_id integer REFERENCES seats);
CREATE TABLE consumed (event_id text PRIMARY KEY);
CREATE TABLE tally (n integer NOT NULL);
INSERT INTO seats (id) VALUES (101), (102);
INSERT INTO tally VALUES (0);
SQL

# Synchronize on the actual database wait, not on how long the two clients usually take.
mkfifo "$dir/input"
PGAPPNAME=seat_a sql < "$dir/input" > "$dir/a" & a=$!
exec 3>"$dir/input"
printf '%s\n' 'BEGIN ISOLATION LEVEL READ COMMITTED;' \
  "UPDATE seats SET holder='A' WHERE id=101 AND holder IS NULL RETURNING id;" \
  "INSERT INTO outbox VALUES ('event-1', 101);" \
  "\\! touch $dir/a-ready" >&3
for ((i=0; i<200; i++)); do [[ -e "$dir/a-ready" ]] && break; sleep .025; done
[[ -e "$dir/a-ready" ]] || { echo 'A never became ready' >&2; exit 1; }
PGAPPNAME=seat_b sql > "$dir/b" <<'SQL' & b=$!
BEGIN ISOLATION LEVEL READ COMMITTED;
WITH changed AS (UPDATE seats SET holder='B' WHERE id=101 AND holder IS NULL RETURNING id)
SELECT count(*) FROM changed;
COMMIT;
SQL
blocked=f
for ((i=0; i<100; i++)); do
  blocked=$(sql -c "SELECT EXISTS(SELECT 1 FROM pg_stat_activity a, pg_stat_activity b WHERE a.application_name='seat_a' AND b.application_name='seat_b' AND a.pid=ANY(pg_blocking_pids(b.pid)))")
  [[ "$blocked" = t ]] && break
  sleep .025
done
expect "$blocked" t
printf 'COMMIT;\n' >&3
exec 3>&-
wait "$a"; wait "$b"
expect "$(cat "$dir/a")" 101
expect "$(cat "$dir/b")" 0
expect "$(sql -c 'SELECT holder FROM seats WHERE id=101')" A
echo 'contended row: wait observed, A changed 1, B changed 0; holder=A'

changed=$(sql <<'SQL'
BEGIN;
WITH matched AS (
  UPDATE seats SET holder='C' WHERE id IN (101,102) AND holder IS NULL RETURNING id
)
SELECT count(*)=2 AS complete, string_agg(id::text, ',' ORDER BY id) AS ids FROM matched \gset
\echo :ids
INSERT INTO outbox VALUES ('tentative',102);
\if :complete
COMMIT;
\else
ROLLBACK;
\endif
SQL
)
expect "$changed" 102
expect "$(sql -c 'SELECT holder IS NULL FROM seats WHERE id=102')" t
expect "$(sql -c 'SELECT event_id FROM outbox')" event-1
echo 'partial match: 1 of 2; rollback left 102 free and removed tentative event'

for delivery in 1 2; do
  sql <<'SQL'
BEGIN;
WITH first_delivery AS (
  INSERT INTO consumed VALUES ('event-1') ON CONFLICT (event_id) DO NOTHING RETURNING event_id
)
UPDATE tally SET n=n+1 WHERE EXISTS (SELECT 1 FROM first_delivery);
COMMIT;
SQL
done
expect "$(sql -c 'SELECT n FROM tally')" 1
expect "$(sql -c 'SELECT count(*) FROM consumed')" 1
echo 'two deliveries, one receipt, one local increment; no external messages sent'

sql <<'SQL'
CREATE TABLE commands (
  caller text NOT NULL, token text NOT NULL, seat integer NOT NULL,
  ticket bigint GENERATED ALWAYS AS IDENTITY, outcome text,
  PRIMARY KEY (caller,token)
);
-- One operation (reserve), one normalized argument (seat), no record expiry in this lab.
CREATE FUNCTION reserve(who text, key text, which integer) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r commands%ROWTYPE;
BEGIN
  INSERT INTO commands (caller,token,seat) VALUES (who,key,which)
    ON CONFLICT (caller,token) DO NOTHING RETURNING * INTO r;
  IF NOT FOUND THEN
    SELECT * INTO STRICT r FROM commands WHERE caller=who AND token=key;
    IF r.seat <> which THEN RETURN 'different-intent'; END IF;
    RETURN r.outcome;
  END IF;
  UPDATE seats SET holder=who WHERE id=which AND holder IS NULL;
  IF FOUND THEN r.outcome := 'booked:' || r.ticket;
  ELSE r.outcome := 'not-free'; END IF;
  UPDATE commands SET outcome=r.outcome WHERE caller=who AND token=key;
  RETURN r.outcome;
END $$;
SQL
first=$(sql -c "SELECT reserve('C','q7',102)")
[[ "$first" == booked:* ]]
expect "$(sql -c "SELECT reserve('C','q7',102)")" "$first"
expect "$(sql -c "SELECT reserve('C','q7',101)")" different-intent
expect "$(sql -c "SELECT count(*) FROM commands WHERE caller='C'")" 1
expect "$(sql -c "SELECT reserve('D','q7',102)")" not-free
expect "$(sql -c 'SELECT holder FROM seats WHERE id=102')" C
echo 'command replay: same ticket, changed argument refused, different caller did not reuse ticket'
