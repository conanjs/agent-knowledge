#!/bin/sh
# PostgreSQL pass of the EF Core lab (tracker item T-175): Git Bash on Windows 11 x64, .NET SDK 10.0.401, and the
# native PostgreSQL 18.7 build in PGBIN (no Docker). LAB is a scratch folder: this folder and ../src/migr-model are
# copied there, and the NuGet packages, the dotnet-ef tool, the cluster's data directory, the server log and the
# outputs land in it. No step measures time.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LAB="${LAB:-$TEMP/efcore-lab-pg}"
PGBIN="${PGBIN:?set PGBIN to the bin folder of PostgreSQL 18.7}"
export PGPORT="${PGPORT:-55481}"
mkdir -p "$LAB/src" && cp -r "$HERE" "$LAB/src/" && cp -r "$HERE/../src/migr-model" "$LAB/src/" && cd "$LAB"
LW=$(pwd -W)
export NUGET_PACKAGES="$LW\\nuget" DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 PATH="$PATH:$LAB/tools"
mkdir -p out/postgres work
APP="dotnet $LW\\work\\migr-pg-bin\\MigrPg.dll"
cs() { echo "Host=127.0.0.1;Port=$PGPORT;Username=postgres;Database=$1"; }

# 1. A fresh cluster in the lab folder: local TCP only, trust authentication, a free port, the application name in
#    every server log line. On Windows, client_connection_check_interval cannot be set (out/postgres/server.txt).
"$PGBIN/initdb" -D pgdata -U postgres -A trust -E UTF8 --locale=C > initdb.log
printf "\nport = %s\nlisten_addresses = '127.0.0.1'\nlog_line_prefix = '%%m [%%p] %%a '\n" "$PGPORT" >> pgdata/postgresql.conf
"$PGBIN/pg_ctl" -D pgdata -l pg.log -w start
{ "$PGBIN/psql" -h 127.0.0.1 -U postgres -Atc "SELECT version()"
  "$PGBIN/psql" -h 127.0.0.1 -U postgres -Atc "SHOW client_connection_check_interval"
  echo "\$ SET client_connection_check_interval = '1s'"
  "$PGBIN/psql" -h 127.0.0.1 -U postgres -c "SET client_connection_check_interval = '1s'" 2>&1 || true; } > out/postgres/server.txt

# 2. The concurrency probe, a file-based app; its first run restores Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4.
dotnet run src/postgres/pgprobe.cs -- "$(cs efprobe)" > out/postgres/concurrency.txt 2>&1

# 3. The migrations app. src/postgres/migr-pg/Migrations was created on 2026-12-03 with the dotnet-ef 10.0.15 tool,
#    installed with --tool-path into the lab folder from the package T-107 had downloaded and verified:
#      cp src/migr-model/v1.cs src/postgres/migr-pg/Model.cs && (cd src/postgres/migr-pg && dotnet restore && dotnet-ef migrations add Initial)
#      cp src/migr-model/v2.cs src/postgres/migr-pg/Model.cs && (cd src/postgres/migr-pg && dotnet-ef migrations add AddRating)
#    then one line was added by hand at the end of each Up(): LabPause.Server(migrationBuilder, nameof(<migration>)).
(cd src/postgres/migr-pg && dotnet build -c Release -o "$LW\\work\\migr-pg-bin"
 dotnet-ef migrations has-pending-model-changes
 dotnet-ef migrations script --idempotent --output "$LW\\out\\postgres\\script-idempotent.sql")

# 4. Migrate() on an empty database, every command and transaction logged.
MIGR_DB=$(cs migr_startup) MIGR_WHO=setup $APP reset
MIGR_DB=$(cs migr_startup) MIGR_WHO=app MIGR_LOG=1 $APP migrate > out/postgres/startup-migrate.txt 2>&1

# 5. The idempotent script, applied twice to one empty database with psql.
MIGR_DB=$(cs migr_script) MIGR_WHO=setup $APP reset
{ for n in 1 2; do echo "--- psql -f script-idempotent.sql, run $n"; "$PGBIN/psql" -h 127.0.0.1 -U postgres -d migr_script -f out/postgres/script-idempotent.sql 2>&1; done
  MIGR_DB=$(cs migr_script) MIGR_WHO=check $APP state; } > out/postgres/script-idempotent-runs.txt

# 6. Three instances call Migrate() at once on an empty database, three times.
for n in 1 2 3; do sh src/postgres/lock-race.sh migr_race$n > out/postgres/lock-race-$n.txt 2>&1; done

# 7. Kill the instance that holds the lock: during a statement, then while the server waits for the client.
for k in server client; do PGLOG="$LAB/pg.log" sh src/postgres/kill-lock.sh $k migr_kill_$k > out/postgres/kill-$k.txt 2>&1; done

# 8. Stop the server (the data directory stays in the lab folder).
"$PGBIN/pg_ctl" -D pgdata -m fast -w stop
