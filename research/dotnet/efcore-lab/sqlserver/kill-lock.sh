#!/bin/sh
# Kill a migrating instance while it holds the SQL Server migration lock, with two more instances waiting (tracker item
# T-182), the SQL Server version of ../postgres/kill-lock.sh. Initial is applied first, so AddRating is the only
# pending migration.
# Usage, from the lab folder after the MigrSs app was built into work/migr-ss-bin, with MSSQL_SA_PASSWORD (never
# printed), MSSQL_PORT and CT (the server's container name) set: sqlserver/kill-lock.sh <server|client> <database>
#   server: app1's AddRating also runs WAITFOR DELAY '00:00:25' inside its transaction (MIGR_PAUSE_IN=AddRating), so the
#           server is running a statement for app1 when app1 dies (like a long index build). 25 s, not PostgreSQL's
#           30 s, stays under the 30 s default command timeout.
#   client: app1 sleeps 30 s in the client before it sends AddRating's ALTER TABLE (MIGR_CLIENT_PAUSE), so app1's
#           session is idle inside its open transaction when app1 dies.
# Every wait is a fixed pause or a wait for a condition, not a measurement; server log timestamps are removed.
set -u
KIND=$1; DBNAME=${2:-migr_kill_$1}
APP="dotnet ../migr-ss-bin/MigrSs.dll"
mkdir -p "work/$DBNAME" && cd "work/$DBNAME" && rm -f app*.txt
export MIGR_DB="Server=127.0.0.1,${MSSQL_PORT:-14331};Database=$DBNAME;User ID=sa;Password=$MSSQL_SA_PASSWORD;Encrypt=True;TrustServerCertificate=True"
LOGSTART=$(docker logs "$CT" 2>&1 | wc -l)
echo "1. $(MIGR_WHO=setup $APP reset); apply Initial only:"
MIGR_WHO=setup $APP migrate-to Initial | sed 's/^/   /'
if [ "$KIND" = server ]; then
  echo "2. start app1 with a server-side pause: AddRating runs WAITFOR DELAY '00:00:25' after its ALTER TABLE"
  MIGR_WHO=app1 MIGR_LOG=2 MIGR_PAUSE_IN=AddRating MIGR_PAUSE_S=25 $APP migrate > app1.txt 2>&1 & pid1=$!
  i=0; until MIGR_WHO=check $APP locks | grep -q "app1 | .*:WAITFOR" || [ $i -ge 60 ]; do sleep 1; i=$((i+1)); done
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
echo "5. kill app1: taskkill /F /PID <app1's process id>"
taskkill //F //PID "$WINPID" | sed 's/[0-9][0-9]*/<pid>/g; s/^/   /'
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
docker logs "$CT" 2>&1 | tr -d '\r' | tail -n +$((LOGSTART + 1)) | sed -E 's/^[0-9-]+ [0-9:.]+ +/   /'
echo "10. state"
MIGR_WHO=check $APP state
