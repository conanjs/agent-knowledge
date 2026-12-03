#!/bin/sh
# Held migration lock on SQLite (tracker item T-107): three app instances call Database.Migrate() while a lock row
# sits in __EFMigrationsLock (what a process killed mid-migration leaves behind), then the row is deleted.
# Run from the lab folder after the Migr app was built into work/migr-bin. Every wait is a fixed pause, not a measurement.
set -u
APP="dotnet ../migr-bin/Migr.dll"
mkdir -p work/held && cd work/held && rm -f held.db* app*.txt
export MIGR_DB="Data Source=held.db"
echo "1. create the lock table as EF Core does and leave one lock row in it"
MIGR_WHO=setup $APP sql 'CREATE TABLE IF NOT EXISTS "__EFMigrationsLock" ("Id" INTEGER NOT NULL CONSTRAINT "PK___EFMigrationsLock" PRIMARY KEY, "Timestamp" TEXT NOT NULL)' | sed -n 1p
MIGR_WHO=setup $APP sql "INSERT INTO \"__EFMigrationsLock\"(\"Id\", \"Timestamp\") VALUES(1, '2026-12-03 00:00:00+00:00')" | sed -n 1p
echo "2. start three instances that each call Database.Migrate()"
for n in 1 2 3; do MIGR_WHO=app$n MIGR_LOG=2 $APP migrate > app$n.txt 2>&1 & eval "pid$n=\$!"; done
sleep 10
echo "3. after a fixed 10 s pause, with the lock row still present:"
for n in 1 2 3; do eval "p=\$pid$n"; if kill -0 $p 2>/dev/null; then s=running; else s=exited; fi; echo "   app$n: $s; its output so far: $(tr '\n' '~' < app$n.txt | sed 's/~/ \/ /g')"; done
MIGR_WHO=check $APP state | grep -v "Blogs columns"
echo "4. delete the lock row"
MIGR_WHO=setup $APP sql 'DELETE FROM "__EFMigrationsLock"' | sed -n 1p
for n in 1 2 3; do eval "wait \$pid$n"; echo "   app$n exit code = $?"; done
echo "5. what each instance printed"
for n in 1 2 3; do sed "s/^/   /" app$n.txt; done
echo "6. migrations applied across the three logs: $(cat app1.txt app2.txt app3.txt | grep -c "Applying migration")"
MIGR_WHO=check $APP state
