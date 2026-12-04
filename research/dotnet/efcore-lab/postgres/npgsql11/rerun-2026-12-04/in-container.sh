#!/bin/sh
# Container steps of run.sh (tracker item T-184, 2026-12-04), run inside mcr.microsoft.com/dotnet/sdk:11.0 with the lab
# folder mounted at /lab and PGHOST, PGPORT, PGLOG and NUGET_PACKAGES set by run.sh. Phase "a" runs before run.sh's psql
# step, phase "b" after it. Paths and steps follow ../../run.sh steps 3-5 and 7 and ../in-container.sh. No step measures
# time.
set -e
cd /lab
OUT=out/rerun
mkdir -p $OUT work
APP="dotnet work/migr-pg-bin/MigrPg.dll"
cs() { echo "Host=$PGHOST;Port=$PGPORT;Username=postgres;Database=$1"; }

if [ "$1" = a ]; then
  # a1. The container's versions, as in ../in-container.sh step a.
  { echo "image: $IMAGE"; . /etc/os-release; echo "os: $PRETTY_NAME ($(uname -m))"; echo "sdk: $(dotnet --version)"
    echo "runtimes:"; dotnet --list-runtimes | sed 's/ \[.*//; s/^/  /'; } > $OUT/versions.txt

  # a2. The migrations app (../migr-pg11, the T-175 sources against 11.0.0) and the script writer (migr-script11). Their
  #     restores fetch Npgsql.EntityFrameworkCore.PostgreSQL 11.0.0 and its dependencies into NUGET_PACKAGES.
  dotnet build -c Release src/postgres/npgsql11/migr-pg11 -o work/migr-pg-bin > $OUT/build-migr-pg11.txt 2>&1
  dotnet build -c Release src/postgres/npgsql11/rerun-2026-12-04/migr-script11 -o work/migr-script-bin > $OUT/build-migr-script11.txt 2>&1

  # a3. Migrate() on an empty database, every command and transaction logged (../../run.sh step 4).
  MIGR_DB=$(cs migr_startup) MIGR_WHO=setup $APP reset > $OUT/startup-migrate-reset.txt 2>&1
  MIGR_DB=$(cs migr_startup) MIGR_WHO=app MIGR_LOG=1 $APP migrate > $OUT/startup-migrate.txt 2>&1

  # a4. The idempotent script (../../run.sh step 3's `dotnet-ef migrations script --idempotent`, here through the same
  #     IMigrator.GenerateScript call), and an empty database for run.sh's two psql runs (../../run.sh step 5).
  dotnet work/migr-script-bin/MigrScript11.dll $OUT/script-idempotent.sql > $OUT/script-generate.txt 2>&1
  MIGR_DB=$(cs migr_script) MIGR_WHO=setup $APP reset > $OUT/script-reset.txt 2>&1

  # a5. Kill the instance that holds the lock: during a statement, then while the server waits for the client
  #     (../../run.sh step 7, with this folder's kill-lock.sh: PGHOST and kill -9).
  for k in server client; do sh src/postgres/npgsql11/rerun-2026-12-04/kill-lock.sh $k migr_kill_$k > $OUT/kill-$k.txt 2>&1; done
else
  # b. The state of the database the idempotent script was applied to (the last line of ../../run.sh step 5).
  MIGR_DB=$(cs migr_script) MIGR_WHO=check $APP state
fi
