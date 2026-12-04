#!/bin/sh
# T-205 smoke test before run.sh: the offline build, a fresh cluster on port 55487, and one `reset` of a database from
# the host and from the runtime container. Fails fast; measures nothing.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LAB="${LAB:-$TEMP/t205-ef-smoke}"
PGBIN="${PGBIN:?}"; NUGET_SRC="${NUGET_SRC:?}"
export PGPORT="${PGPORT:-55487}"
IMAGE=mcr.microsoft.com/dotnet/runtime@sha256:b89586dc17781f25531909993658aa8161205ae38b8cec8847df4a8221a403d5
rm -rf "$LAB" && mkdir -p "$LAB/src" && cp -r "$HERE/../postgres" "$LAB/src/" && cd "$LAB"
LW=$(pwd -W)
NUGET_PACKAGES="$LW\nuget" dotnet build -c Release src/postgres/migr-pg -o "$LW\work\migr-pg-bin" \
  --source "$(cd "$NUGET_SRC" && pwd -W)" > build.log 2>&1 && echo "build: exit 0" || { tail -20 build.log; exit 1; }
"$PGBIN/initdb" -D pgdata -U postgres -A trust -E UTF8 --locale=C > initdb.log
printf "\nport = %s\nlisten_addresses = '127.0.0.1'\nlog_line_prefix = '%%m [%%p] %%a '\n" "$PGPORT" >> pgdata/postgresql.conf
"$PGBIN/pg_ctl" -D pgdata -l pg.log -w start > /dev/null
MIGR_DB="Host=127.0.0.1;Port=$PGPORT;Username=postgres;Database=migr_smoke" MIGR_WHO=smoke-win dotnet work/migr-pg-bin/MigrPg.dll reset && w=0 || w=$?
MSYS_NO_PATHCONV=1 docker run --rm --name t205-ef-smoke -v "$LW:/lab" -w /lab -e PGPORT "$IMAGE" sh -c \
  'MIGR_DB="Host=host.docker.internal;Port=$PGPORT;Username=postgres;Database=migr_smoke" MIGR_WHO=smoke-lin dotnet work/migr-pg-bin/MigrPg.dll reset' && l=0 || l=$?
"$PGBIN/pg_ctl" -D pgdata -m fast -w stop > /dev/null
echo "windows exit code = $w, container exit code = $l"
