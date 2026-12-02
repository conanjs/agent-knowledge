#!/usr/bin/env bash
# Only creates private, disposable databases. No host port, credentials, data directory or DSN input.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
image=${1:-postgres@sha256:69e8582b781cb44fa4557b98ed586fe68361e320d9b12f9707494335634f4f3d}
cid=$(docker run --rm -d --network none -e POSTGRES_DB=app_lab \
  -e POSTGRES_HOST_AUTH_METHOD=trust "$image" -c "listen_addresses=" -c wal_level=logical \
  -c archive_mode=on -c 'archive_command=mkdir -p /tmp/lab-wal && test ! -f /tmp/lab-wal/%f && cp %p /tmp/lab-wal/%f.tmp && mv /tmp/lab-wal/%f.tmp /tmp/lab-wal/%f')
trap 'docker rm -fv "$cid" >/dev/null' EXIT
sql() { docker exec -i -u postgres "$cid" psql -X -v ON_ERROR_STOP=1 -Atq -d app_lab "$@"; }
pg() { docker exec -u postgres "$cid" "$@"; }
wait_true() {
  local i
  for ((i=0;i<100;i++)); do
    if [[ $("$@") == t ]]; then return 0; fi
    sleep 0.2
  done
  printf 'Timed out: %s\n' "$*" >&2; return 1
}
# The image runs a temporary init server before it execs the real postmaster as PID 1.
for ((i=0;i<120;i++)); do
  if pg sh -c 'test "$(cat /proc/1/comm)" = postgres' && pg pg_isready -q -d app_lab; then break; fi
  sleep 0.25
done
pg sh -c 'test "$(cat /proc/1/comm)" = postgres'
sql < "$here/core.sql"
sql < "$here/planner-and-ddl.sql"
sql < "$here/specialist.sql"
sql < "$here/boundary-contracts.sql"

pg pg_dump -Fc -f /tmp/app_lab.dump app_lab
pg createdb -T template0 restored
pg pg_restore --exit-on-error --single-transaction -d restored /tmp/app_lab.dump
fingerprint="SELECT count(*)::text || ':' || md5(string_agg(format('%s/%s/%s/%s',tenant_id,created_at AT TIME ZONE 'UTC',id,state),',' ORDER BY id)) FROM feed"
src=$(sql -c "$fingerprint")
dst=$(pg psql -XAtq -v ON_ERROR_STOP=1 -d restored -c "$fingerprint")
[[ $src == "$dst" && $dst == 110000:* ]] || { echo "Dump/restore data mismatch: $src / $dst" >&2; exit 1; }
pg psql -XAtq -v ON_ERROR_STOP=1 -d restored -c "SELECT lab_check('restored unique business constraint', EXISTS
  (SELECT FROM pg_constraint WHERE conrelid='purchase'::regclass AND contype='u'))"
printf 'PASS dump/restore feed rows:digest = %s\n' "$dst"

# A second postmaster in the same disposable container; no shared data directory or network listener.
pg mkdir -m 700 /tmp/standby-socket
pg pg_basebackup -h /var/run/postgresql -p 5432 -D /tmp/standby-data -X stream -R -c fast
pg pg_ctl -D /tmp/standby-data -l /tmp/standby.log \
  -o "-p 55432 -k /tmp/standby-socket -c listen_addresses=''" -w start
replica() { pg psql -XAtq -v ON_ERROR_STOP=1 -h /tmp/standby-socket -p 55432 -d app_lab -c "$1"; }
wait_true replica "SELECT pg_is_in_recovery()"
replica 'SELECT pg_wal_replay_pause()'
wait_true replica "SELECT pg_get_wal_replay_pause_state()='paused'"
sql -c "INSERT INTO job VALUES (99,'marker')"
lsn=$(sql -c 'SELECT pg_current_wal_flush_lsn()')
[[ $(replica "SELECT count(*) FROM job WHERE id=99") == 0 ]] || { echo 'Marker visible during pause' >&2; exit 1; }
replica 'SELECT pg_wal_replay_resume()'
major=$(sql -c "SELECT current_setting('server_version_num')::int / 10000")
if ((major == 19)); then
  replica "WAIT FOR LSN '$lsn' WITH (MODE 'standby_replay', TIMEOUT '10s')"
  echo 'PASS PG19 WAIT FOR LSN on the standby'
fi
wait_true replica "SELECT pg_last_wal_replay_lsn() >= '$lsn'::pg_lsn"
[[ $(replica "SELECT count(*) FROM job WHERE id=99") == 1 ]] || { echo 'Marker absent after replay' >&2; exit 1; }
echo 'PASS asynchronous standby marker: 0 while paused -> 1 after replay'
pg pg_ctl -D /tmp/standby-data -m fast -w stop

# Independent restore to a named point, not rewind of the primary or promotion of the standby.
sql -c 'CREATE TABLE recovery_probe (id int PRIMARY KEY)'
pg pg_basebackup -h /var/run/postgresql -p 5432 -D /tmp/pitr-data -X stream -c fast
sql -c 'INSERT INTO recovery_probe VALUES (42)'
sql -c "SELECT pg_create_restore_point('lab_keep_42')"
sql -c 'DELETE FROM recovery_probe WHERE id=42'
segment=$(sql -c 'SELECT pg_walfile_name(pg_current_wal_insert_lsn())')
sql -c 'SELECT pg_switch_wal()'
wait_true sql -c "SELECT (pg_stat_file('/tmp/lab-wal/$segment',true)).size =
  pg_size_bytes(current_setting('wal_segment_size'))"
pg mkdir -m 700 /tmp/pitr-socket
pg touch /tmp/pitr-data/recovery.signal
pg pg_ctl -D /tmp/pitr-data -l /tmp/pitr.log -w start \
  -o "-p 55433 -k /tmp/pitr-socket -c listen_addresses='' -c archive_mode=off -c restore_command='cp /tmp/lab-wal/%f %p' -c recovery_target_name=lab_keep_42 -c recovery_target_action=promote"
recovered() { pg psql -XAtq -v ON_ERROR_STOP=1 -h /tmp/pitr-socket -p 55433 -d app_lab -c "$1"; }
wait_true recovered 'SELECT NOT pg_is_in_recovery()'
[[ $(sql -c 'SELECT count(*) FROM recovery_probe WHERE id=42') == 0 ]]
[[ $(recovered 'SELECT count(*) FROM recovery_probe WHERE id=42') == 1 ]]
echo 'PASS PITR: primary after delete=0, recovered at named point=1'
pg pg_ctl -D /tmp/pitr-data -m fast -w stop

# Same cluster, different databases: pre-create the logical slot outside CREATE SUBSCRIPTION.
pg createdb -T template0 mirror
mirror() { pg psql -XAtq -v ON_ERROR_STOP=1 -d mirror -c "$1"; }
ddl='CREATE TABLE sync_item (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, v text NOT NULL)'
sql -c "$ddl"
mirror "$ddl"
sql -c "INSERT INTO sync_item(v) VALUES ('before')"
sql -c 'CREATE PUBLICATION lab_pub FOR TABLE sync_item'
sql -c "SELECT slot_name FROM pg_create_logical_replication_slot('lab_slot','pgoutput')"
mirror "CREATE SUBSCRIPTION lab_sub CONNECTION 'host=/var/run/postgresql dbname=app_lab user=postgres' PUBLICATION lab_pub WITH (create_slot=false, slot_name='lab_slot')"
wait_true mirror "SELECT EXISTS (SELECT FROM pg_subscription_rel WHERE srrelid='sync_item'::regclass AND srsubstate='r')"
wait_true mirror "SELECT EXISTS (SELECT FROM sync_item WHERE id=1 AND v='before')"
sql -c "UPDATE sync_item SET v='after' WHERE id=1; INSERT INTO sync_item(v) VALUES ('second')"
wait_true mirror "SELECT array_agg(v ORDER BY id)=ARRAY['after','second'] FROM sync_item"
sql -c 'DELETE FROM sync_item WHERE id=2'
wait_true mirror "SELECT array_agg(v ORDER BY id)=ARRAY['after'] FROM sync_item"
sql -c 'ALTER TABLE sync_item ADD COLUMN extra text'
[[ $(mirror "SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='sync_item' AND column_name='extra'") == 0 ]]
[[ $(mirror 'SELECT is_called FROM sync_item_id_seq') == f ]]
echo 'PASS table-only publication: copy, update, insert, delete; DDL and identity sequence not copied'
mirror 'DROP SUBSCRIPTION lab_sub'
