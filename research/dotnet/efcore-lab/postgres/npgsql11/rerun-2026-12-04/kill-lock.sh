#!/bin/sh
# Rerun copy (2026-12-04, tracker item T-184) of ../../kill-lock.sh for the .NET 11 SDK container, three lines changed:
# MIGR_DB takes PGHOST (as ../../lock-race.sh does since T-181), and app1 is killed with kill -9 instead of taskkill /F.
# Kill a migrating instance while it holds the PostgreSQL migration lock, with two more instances waiting (tracker
# item T-175). Initial is applied first, so AddRating is the only pending migration.
# Usage, from the lab folder after the MigrPg app was built into work/migr-pg-bin:
#   PGLOG=<server log file> postgres/kill-lock.sh <server|client> <database>
#   server: app1's AddRating also runs SELECT pg_sleep(30) inside its transaction (MIGR_PAUSE_IN=AddRating), so the
#           server backend is running a statement when app1 dies (like a long index build).
#   client: app1 sleeps 30 s in the client before it sends AddRating's ALTER TABLE (MIGR_CLIENT_PAUSE), so the server
#           backend is idle in transaction, waiting for app1, when app1 dies.
# Every wait is a fixed pause or a wait for a condition, not a measurement; server log timestamps are removed.
set -u
KIND=$1; DBNAME=${2:-migr_kill_$1}
APP="dotnet ../migr-pg-bin/MigrPg.dll"
mkdir -p "work/$DBNAME" && cd "work/$DBNAME" && rm -f app*.txt
export MIGR_DB="Host=${PGHOST:-127.0.0.1};Port=${PGPORT:-55481};Username=postgres;Database=$DBNAME"
LOGSTART=$(wc -l < "$PGLOG")
echo "1. $(MIGR_WHO=setup $APP reset); apply Initial only:"
MIGR_WHO=setup $APP migrate-to Initial | sed 's/^/   /'
if [ "$KIND" = server ]; then
  echo "2. start app1 with a server-side pause: AddRating runs SELECT pg_sleep(30) after its ALTER TABLE"
  MIGR_WHO=app1 MIGR_LOG=2 MIGR_PAUSE_IN=AddRating MIGR_PAUSE_S=30 $APP migrate > app1.txt 2>&1 & pid1=$!
  i=0; until MIGR_WHO=check $APP locks | grep -q "app1 | active | Timeout:PgSleep" || [ $i -ge 60 ]; do sleep 1; i=$((i+1)); done
else
  echo "2. start app1 with a client-side pause of 30 s before it sends AddRating's ALTER TABLE"
  MIGR_WHO=app1 MIGR_LOG=2 MIGR_CLIENT_PAUSE='ALTER TABLE|30' $APP migrate > app1.txt 2>&1 & pid1=$!
  i=0; until grep -q "client-side pause" app1.txt 2>/dev/null || [ $i -ge 60 ]; do sleep 1; i=$((i+1)); done
fi
echo "3. app1 is inside AddRating's transaction; start app2 and app3"
for n in 2 3; do MIGR_WHO=app$n MIGR_LOG=2 $APP migrate > app$n.txt 2>&1 & eval "pid$n=\$!"; done
sleep 3
echo "4. after a fixed 3 s pause:"
MIGR_WHO=check $APP locks
WINPID=$(sed -n 's/.*process id \([0-9]*\):.*/\1/p' app1.txt | head -n 1)
echo "5. kill app1: kill -9 <app1's process id>"
kill -9 "$WINPID"; echo "   kill -9 exit code = $?"
sleep 3
echo "6. after a fixed 3 s pause:"
MIGR_WHO=check $APP locks
for n in 2 3; do eval "p=\$pid$n"; if kill -0 $p 2>/dev/null; then s=running; else s=exited; fi; echo "   app$n: $s"; done
echo "7. wait until no session of app1 remains (one check a second)"
i=0; while MIGR_WHO=check $APP locks | grep -q "^ *app1 |" && [ $i -lt 120 ]; do sleep 1; i=$((i+1)); done
MIGR_WHO=check $APP locks
for n in 2 3; do eval "wait \$pid$n"; echo "   app$n exit code = $?"; done
wait $pid1; echo "   app1 exit code = $? (killed)"
echo "8. what each instance printed"
for n in 1 2 3; do echo "   ======== app$n"; sed 's/^/   /' app$n.txt; done
echo "9. server log lines written during this run, timestamps removed"
tail -n +$((LOGSTART + 1)) "$PGLOG" | sed -E 's/^[0-9-]+ [0-9:.]+ [A-Z0-9+-]+ /   /'
echo "10. state"
MIGR_WHO=check $APP state
