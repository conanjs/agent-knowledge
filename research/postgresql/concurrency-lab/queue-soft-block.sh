#!/bin/bash
# Lock-queue lab (no timing): does a waiting ACCESS EXCLUSIVE request block a
# later reader that conflicts only with it?
#   A_reader  BEGIN; SELECT count(*) FROM t;  then idle in transaction (holds ACCESS SHARE)
#   B_alter   ALTER TABLE t ADD COLUMN c int  (requests ACCESS EXCLUSIVE, waits for A)
#   C_select  SELECT * FROM t WHERE id = 1    (requests ACCESS SHARE, arrives after B)
# Variant (steps 9-10): the same queue with lock_timeout on B; while A still
# holds its lock, does C run once B gives up?
# Every step waits for a state in pg_stat_activity, never for a fixed time.
# Run inside a postgres container (see the lab README, "Lock-queue soft block"):
#   docker cp queue-soft-block.sh <container>:/queue-soft-block.sh
#   docker exec <container> bash /queue-soft-block.sh
set -u
PSQL="psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1"
q()  { $PSQL -At -c "$1"; }
qt() { $PSQL -P pager=off -c "$1"; }
# Poll pg_stat_activity until the session named $1 matches condition $2.
wait_for() {
  until [ "$(q "SELECT count(*) FROM pg_stat_activity WHERE application_name = '$1' AND $2")" = 1 ]; do
    sleep 0.1
  done
}

echo "### server"
q "SELECT version();"
q "SHOW server_version;"

q "DROP TABLE IF EXISTS t; CREATE TABLE t (id int PRIMARY KEY); INSERT INTO t SELECT generate_series(1, 1000);"

rm -f /tmp/a.in; mkfifo /tmp/a.in
PGAPPNAME=A_reader $PSQL -At < /tmp/a.in > /tmp/a.out 2>&1 &
exec 3> /tmp/a.in
echo "BEGIN; SELECT 'A_reader rows', count(*) FROM t;" >&3
wait_for A_reader "state = 'idle in transaction'"

echo
echo "### step 1: A_reader holds ACCESS SHARE; nothing waits. Control: another ACCESS SHARE with NOWAIT"
PGAPPNAME=control1 $PSQL -c "BEGIN; LOCK TABLE t IN ACCESS SHARE MODE NOWAIT; SELECT 'control1 got ACCESS SHARE at once' AS result; COMMIT;" 2>&1

echo
echo "### step 2: B_alter requests ACCESS EXCLUSIVE"
PGAPPNAME=B_alter $PSQL -c "ALTER TABLE t ADD COLUMN c int;" > /tmp/b.out 2>&1 &
B_JOB=$!
wait_for B_alter "wait_event_type = 'Lock'"
echo "B_alter is waiting (wait_event_type = Lock)"

echo
echo "### step 3: control with B_alter queued: the same NOWAIT ACCESS SHARE request"
PGAPPNAME=control2 $PSQL -c "BEGIN; LOCK TABLE t IN ACCESS SHARE MODE NOWAIT; SELECT 'control2 got ACCESS SHARE at once' AS result; COMMIT;" 2>&1
echo "control2 exit status: $?"

echo
echo "### step 4: C_select arrives after B_alter"
PGAPPNAME=C_select $PSQL -c "SELECT * FROM t WHERE id = 1;" > /tmp/c.out 2>&1 &
C_JOB=$!
wait_for C_select "wait_event_type = 'Lock'"
echo "C_select is waiting (wait_event_type = Lock)"

echo
echo "### step 5: pg_locks on t while A holds, B and C wait"
qt "SELECT a.application_name, l.pid = a.pid AS same_pid, l.locktype, l.mode, l.granted, l.fastpath, l.waitstart IS NOT NULL AS has_waitstart
    FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
    WHERE l.locktype = 'relation' AND l.relation = 't'::regclass
    ORDER BY l.granted DESC, a.application_name;"

echo "### step 6: pg_blocking_pids for each session, as names"
qt "SELECT s.application_name, s.state, s.wait_event_type, s.wait_event,
           pg_blocking_pids(s.pid) = ARRAY(SELECT b.pid FROM pg_stat_activity b WHERE b.application_name = 'A_reader') AS blocked_by_a_only,
           pg_blocking_pids(s.pid) = ARRAY(SELECT b.pid FROM pg_stat_activity b WHERE b.application_name = 'B_alter')  AS blocked_by_b_only,
           ARRAY(SELECT b.application_name FROM pg_stat_activity b WHERE b.pid = ANY (pg_blocking_pids(s.pid)) ORDER BY 1) AS blocked_by
    FROM pg_stat_activity s
    WHERE s.application_name IN ('A_reader', 'B_alter', 'C_select')
    ORDER BY s.application_name;"

echo "### step 6b: raw pids (for reference)"
qt "SELECT application_name, pid, pg_blocking_pids(pid) AS pg_blocking_pids
    FROM pg_stat_activity WHERE application_name IN ('A_reader', 'B_alter', 'C_select') ORDER BY application_name;"

echo
echo "### step 7: A_reader commits"
echo "COMMIT;" >&3
exec 3>&-
wait $B_JOB; echo "B_alter exit status: $?"
wait $C_JOB; echo "C_select exit status: $?"

echo
echo "### A_reader output"; cat /tmp/a.out
echo "### B_alter output";  cat /tmp/b.out
echo "### C_select output (column c present means C ran after the ALTER)"; cat /tmp/c.out

echo
echo "### step 8: nothing left waiting"
qt "SELECT count(*) AS waiting_locks FROM pg_locks WHERE NOT granted;"

echo
echo "### variant, step 9: the same queue, with lock_timeout = 10s on the ALTER (only its outcome is used, not its duration)"
q "DROP TABLE t; CREATE TABLE t (id int PRIMARY KEY); INSERT INTO t SELECT generate_series(1, 1000);"
rm -f /tmp/a.in; mkfifo /tmp/a.in
PGAPPNAME=A_reader $PSQL -At < /tmp/a.in > /tmp/a.out 2>&1 &
exec 3> /tmp/a.in
echo "BEGIN; SELECT 'A_reader rows', count(*) FROM t;" >&3
wait_for A_reader "state = 'idle in transaction'"
PGAPPNAME=B_alter PGOPTIONS="-c lock_timeout=10s" $PSQL -c "ALTER TABLE t ADD COLUMN c int;" > /tmp/b.out 2>&1 &
B_JOB=$!
wait_for B_alter "wait_event_type = 'Lock'"
PGAPPNAME=C_select $PSQL -c "SELECT * FROM t WHERE id = 1;" > /tmp/c.out 2>&1 &
C_JOB=$!
wait_for C_select "wait_event_type = 'Lock'"
qt "SELECT s.application_name, s.wait_event_type,
           ARRAY(SELECT b.application_name FROM pg_stat_activity b WHERE b.pid = ANY (pg_blocking_pids(s.pid)) ORDER BY 1) AS blocked_by
    FROM pg_stat_activity s WHERE s.application_name IN ('B_alter', 'C_select') ORDER BY 1;"

echo "### step 10: the ALTER gives up; A_reader has not committed"
wait $B_JOB; echo "B_alter exit status: $?"
wait $C_JOB; echo "C_select exit status: $?"
echo "### B_alter output"; cat /tmp/b.out
echo "### C_select output (no column c: the ALTER never ran)"; cat /tmp/c.out
qt "SELECT a.application_name, a.state, l.mode, l.granted
    FROM pg_stat_activity a JOIN pg_locks l ON l.pid = a.pid AND l.locktype = 'relation' AND l.relation = 't'::regclass
    ORDER BY 1;"
echo "COMMIT;" >&3
exec 3>&-
