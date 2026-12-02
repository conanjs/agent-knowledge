#!/usr/bin/env bash
# Variants of the contended-seat schedule in postgres.sh (seat update only, no outbox row).
# Feed this to bash as user postgres in a fresh postgres container with no network or mounts:
#   docker run --rm -i --network none -u postgres --entrypoint bash postgres:17 < research/batch-commands/isolation-variants.sh
# In every case A (READ COMMITTED) takes seat 101 and keeps its transaction open, B runs the same conditional
# UPDATE, an observer checks with pg_blocking_pids that A blocks B, and only then A ends.
# Checked: B's isolation level (READ COMMITTED, REPEATABLE READ, SERIALIZABLE) x A's COMMIT or ROLLBACK, and
# B under SET LOCAL lock_timeout while A still holds the row. Any other result stops the script with an error.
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
sql -c 'CREATE TABLE seats (id integer PRIMARY KEY, holder text)'

# $1 = B's isolation level, $2 = how A ends (COMMIT or ROLLBACK), $3 = extra statement for B (may be empty).
# Sets b_result ("changed <n>" or "failed <SQLSTATE> <message>") and holder (seat 101 afterwards, "free" if NULL).
contend() {
  sql -c 'TRUNCATE seats; INSERT INTO seats (id) VALUES (101), (102)'
  rm -f "$dir/input" "$dir/a-ready"
  mkfifo "$dir/input"
  PGAPPNAME=seat_a sql < "$dir/input" > "$dir/a" & a=$!
  exec 3>"$dir/input"
  printf '%s\n' 'BEGIN ISOLATION LEVEL READ COMMITTED;' \
    "UPDATE seats SET holder='A' WHERE id=101 AND holder IS NULL RETURNING id;" \
    "\\! touch $dir/a-ready" >&3
  for ((i=0; i<200; i++)); do [[ -e "$dir/a-ready" ]] && break; sleep .025; done
  [[ -e "$dir/a-ready" ]] || { echo 'A never became ready' >&2; exit 1; }
  # No ON_ERROR_STOP for B: its error is the result being checked. VERBOSITY=verbose prints the SQLSTATE.
  PGAPPNAME=seat_b psql -X -qAt -v VERBOSITY=verbose > "$dir/b" 2>&1 <<SQL & b=$!
BEGIN ISOLATION LEVEL $1;
$3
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
  # With a lock timeout, let B give up while A still holds the row; otherwise A ends while B waits.
  if [[ -n "$3" ]]; then wait "$b" || true; fi
  printf '%s;\n' "$2" >&3
  exec 3>&-
  wait "$a"
  if [[ -z "$3" ]]; then wait "$b" || true; fi
  expect "$(cat "$dir/a")" 101
  b_result=$(head -1 "$dir/b" | sed -E 's/^ERROR: +([0-9A-Z]{5}): (.*)$/failed \1 \2/; s/^([0-9]+)$/changed \1/')
  holder=$(sql -c "SELECT coalesce(holder, 'free') FROM seats WHERE id=101")
}

for level in 'READ COMMITTED' 'REPEATABLE READ' 'SERIALIZABLE'; do
  contend "$level" COMMIT ''
  if [[ "$level" = 'READ COMMITTED' ]]; then
    expect "$b_result" 'changed 0'
  else
    expect "$b_result" 'failed 40001 could not serialize access due to concurrent update'
  fi
  expect "$holder" A
  echo "B at $level, A commits: wait observed, B $b_result; holder=$holder"
  contend "$level" ROLLBACK ''
  expect "$b_result" 'changed 1'
  expect "$holder" B
  echo "B at $level, A rolls back: wait observed, B $b_result; holder=$holder"
done

contend 'READ COMMITTED' ROLLBACK "SET LOCAL lock_timeout = '1s';"
expect "$b_result" 'failed 55P03 canceling statement due to lock timeout'
expect "$holder" free
echo "B with lock_timeout 1s while A holds the row: wait observed, B $b_result; holder=$holder after A rolls back"
