#!/bin/sh
# Smoke test before run.sh (tracker item T-184, 2026-12-04): a fresh cluster on a second port, then in the container the
# migrations app is built and empties one database through host.docker.internal. Fails fast; measures nothing.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LAB="${LAB:-$TEMP/ef11-smoke}"
PGBIN="${PGBIN:?set PGBIN to the bin folder of PostgreSQL 18.7}"
export PGPORT="${PGPORT:-55485}"
IMAGE=mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112
mkdir -p "$LAB/src" && cp -r "$HERE/../.." "$LAB/src/postgres" && cd "$LAB"
"$PGBIN/initdb" -D pgdata -U postgres -A trust -E UTF8 --locale=C > initdb.log
printf "\nport = %s\nlisten_addresses = '127.0.0.1'\nlog_line_prefix = '%%m [%%p] %%a '\n" "$PGPORT" >> pgdata/postgresql.conf
"$PGBIN/pg_ctl" -D pgdata -l pg.log -w start > /dev/null
"$PGBIN/psql" -h 127.0.0.1 -U postgres -Atc "SELECT version()"
MSYS_NO_PATHCONV=1 docker run --rm --name ef11-smoke -v "$(pwd -W):/lab" -e PGPORT -e NUGET_PACKAGES=/lab/nuget \
  -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -e DOTNET_NOLOGO=1 "$IMAGE" sh -c '
  set -e; cd /lab; echo "sdk: $(dotnet --version)"
  dotnet build -c Release src/postgres/npgsql11/migr-pg11 -o work/migr-pg-bin > build.log 2>&1 && echo "build: exit 0"
  MIGR_DB="Host=host.docker.internal;Port=$PGPORT;Username=postgres;Database=migr_smoke" MIGR_WHO=smoke dotnet work/migr-pg-bin/MigrPg.dll reset' \
  && rc=0 || rc=$?
"$PGBIN/pg_ctl" -D pgdata -m fast -w stop > /dev/null
echo "container exit code = $rc"
