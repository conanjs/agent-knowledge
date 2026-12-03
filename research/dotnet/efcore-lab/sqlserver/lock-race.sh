#!/bin/sh
# Three app instances call Database.Migrate() at once on one SQL Server database (tracker item T-182), the SQL Server
# version of ../postgres/lock-race.sh. With MIGR_PAUSE_IN=Initial, whichever instance applies Initial also runs
# WAITFOR DELAY '00:00:10' inside Initial's transaction, so the other two are surely queued on the migration lock
# before it commits.
# Usage, from the lab folder after the MigrSs app was built into work/migr-ss-bin, with MSSQL_SA_PASSWORD (never
# printed) and MSSQL_PORT set: sqlserver/lock-race.sh <database> [nodb]
#   default: the database exists and is empty, as in the PostgreSQL runs;
#   nodb:    the database does not exist, so each instance's Migrate() first checks for it and may create it.
# Every wait is a fixed pause or a wait for a condition, not a measurement.
set -u
DBNAME=${1:-migr_race}; MODE=${2:-empty}
APP="dotnet ../migr-ss-bin/MigrSs.dll"
mkdir -p "work/$DBNAME" && cd "work/$DBNAME" && rm -f app*.txt
export MIGR_DB="Server=127.0.0.1,${MSSQL_PORT:-14331};Database=$DBNAME;User ID=sa;Password=$MSSQL_SA_PASSWORD;Encrypt=True;TrustServerCertificate=True"
if [ "$MODE" = nodb ]; then echo "1. $(MIGR_WHO=setup $APP drop)"; else echo "1. $(MIGR_WHO=setup $APP reset)"; fi
echo "2. start three instances (MIGR_LOG=1: commands, transactions, migration events; MIGR_PAUSE_IN=Initial, MIGR_PAUSE_S=10)"
for n in 1 2 3; do MIGR_WHO=app$n MIGR_LOG=1 MIGR_PAUSE_IN=Initial MIGR_PAUSE_S=10 $APP migrate > app$n.txt 2>&1 & eval "pid$n=\$!"; done
i=0; until grep -q "Applying migration '.*_Initial'" app1.txt app2.txt app3.txt 2>/dev/null || [ $i -ge 60 ]; do sleep 1; i=$((i+1)); done
sleep 2
echo "3. two seconds after one instance logged \"Applying migration '..._Initial'\":"
MIGR_WHO=check $APP locks
for n in 1 2 3; do eval "wait \$pid$n"; echo "   app$n exit code = $?"; done
echo "4. per instance, in order: database creation, lock and history statements, migrations, commits, errors"
for n in 1 2 3; do
  echo "   -- app$n"
  grep -E 'CREATE DATABASE|sp_getapplock|sp_releaseapplock|FROM \[__EFMigrationsHistory\]|Applying migration|No migrations were applied|Committed transaction|CREATE TABLE \[Blogs\]|ALTER TABLE|WAITFOR|Exception|Failed executing|Migrate\(\) returned' app$n.txt \
    | sed -e 's/^ *//' -e 's/^/      /'
done
echo "5. state after all three returned"
MIGR_WHO=check $APP state
echo "6. full output of each instance"
for n in 1 2 3; do echo "   ======== app$n"; sed 's/^/   /' app$n.txt; done
