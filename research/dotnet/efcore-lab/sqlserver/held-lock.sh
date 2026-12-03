#!/bin/sh
# Another session holds the SQL Server migration lock for 60 s while two app instances call Database.Migrate() (tracker
# item T-182), the SQL Server counterpart of ../src/held-lock.sh: what a migrator does when its wait for the lock
# outlasts its command timeout. app1 keeps the default command timeout (30 s), app2 sets 120 s (MIGR_TIMEOUT=120).
# The holder takes the same application lock as EF Core's migrator
# (sp_getapplock @Resource = '__EFMigrationsLock', @LockOwner = 'Session', @LockMode = 'Exclusive').
# Usage, from the lab folder after the MigrSs app was built into work/migr-ss-bin, with MSSQL_SA_PASSWORD (never
# printed) and MSSQL_PORT set: sqlserver/held-lock.sh <database>
# Every wait is a fixed pause or a wait for a condition, not a measurement.
set -u
DBNAME=${1:-migr_held}
APP="dotnet ../migr-ss-bin/MigrSs.dll"
mkdir -p "work/$DBNAME" && cd "work/$DBNAME" && rm -f app*.txt holder.txt
export MIGR_DB="Server=127.0.0.1,${MSSQL_PORT:-14331};Database=$DBNAME;User ID=sa;Password=$MSSQL_SA_PASSWORD;Encrypt=True;TrustServerCertificate=True"
echo "1. $(MIGR_WHO=setup $APP reset)"
echo "2. a holder session takes the migration lock and keeps its connection open for 60 s"
MIGR_WHO=holder $APP hold-lock 60 > holder.txt 2>&1 & hpid=$!
i=0; until grep -q "holding the lock" holder.txt 2>/dev/null || [ $i -ge 60 ]; do sleep 1; i=$((i+1)); done
sed -e 's/process id [0-9]*/process id <pid>/' -e 's/^/   /' holder.txt
echo "3. app1 (default command timeout) and app2 (MIGR_TIMEOUT=120) call Database.Migrate() (MIGR_LOG=1)"
MIGR_WHO=app1 MIGR_LOG=1 $APP migrate > app1.txt 2>&1 & pid1=$!
MIGR_WHO=app2 MIGR_LOG=1 MIGR_TIMEOUT=120 $APP migrate > app2.txt 2>&1 & pid2=$!
sleep 5
echo "4. after a fixed 5 s pause:"
MIGR_WHO=check $APP locks
sleep 35
echo "5. after a further fixed 35 s pause (40 s after app1 and app2 started):"
for n in 1 2; do eval "p=\$pid$n"; if kill -0 $p 2>/dev/null; then s=running; else s=exited; fi; echo "   app$n: $s"; done
MIGR_WHO=check $APP locks
wait $pid1; echo "   app1 exit code = $?"
echo "6. wait for the holder to close its connection, then for app2"
wait $hpid; echo "   holder exit code = $?"
wait $pid2; echo "   app2 exit code = $?"
echo "7. what each instance printed"
for n in 1 2; do echo "   ======== app$n"; sed 's/^/   /' app$n.txt; done
echo "8. state"
MIGR_WHO=check $APP state
