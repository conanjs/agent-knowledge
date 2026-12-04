#!/bin/sh
# T-205: the three-instance Migrate() race of ../postgres/lock-race.sh with the SAME build of the T-175 migrations app
# (Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4, EF Core 10.0.15, net10.0, framework-dependent) run on .NET runtime
# 10.0.12 twice: natively on Windows 11 and in a Linux container (mcr.microsoft.com/dotnet/runtime:10.0.12), against
# one fresh cluster of the native PostgreSQL 18.7 build. Only the client's operating system (and with it the path to
# the server: loopback vs Docker Desktop's host.docker.internal) changes between the two passes.
# Git Bash on Windows 11 x64. LAB is a scratch folder; the outputs are copied to ./out at the end. Packages come from
# the T-175 lab's NuGet folder (NUGET_SRC), used as an offline source: nothing is downloaded. No step measures time.
# Usage: PGBIN=<PostgreSQL 18.7 bin> NUGET_SRC=<folder> sh run.sh <runs per pass>
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LAB="${LAB:-$TEMP/t205-ef-os}"
PGBIN="${PGBIN:?set PGBIN to the bin folder of PostgreSQL 18.7}"
NUGET_SRC="${NUGET_SRC:?set NUGET_SRC to the T-175 lab NuGet folder}"
RUNS="${1:-3}"
export PGPORT="${PGPORT:-55486}"
IMAGE=mcr.microsoft.com/dotnet/runtime@sha256:b89586dc17781f25531909993658aa8161205ae38b8cec8847df4a8221a403d5
rm -rf "$LAB" && mkdir -p "$LAB/src" && cp -r "$HERE/../postgres" "$LAB/src/" && cd "$LAB"
LW=$(pwd -W)
OUT=out; mkdir -p $OUT work
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1

# 1. Versions on both sides.
{ echo "host: $(cmd //c ver | tr -d '\r' | grep -v '^$')"; echo "host sdk: $(dotnet --version)"
  echo "host runtimes:"; dotnet --list-runtimes | sed 's/ \[.*//; s/^/  /'
  echo "container image: $IMAGE"
  MSYS_NO_PATHCONV=1 docker run --rm --name t205-ef-versions "$IMAGE" sh -c '. /etc/os-release; echo "container os: $PRETTY_NAME ($(uname -m))"; echo "container runtimes:"; dotnet --list-runtimes | sed "s/ \[.*//; s/^/  /"'
} > $OUT/versions.txt 2>&1

# 2. One build of the migrations app on the host (.NET SDK 10.0.401), offline from NUGET_SRC; its file hashes.
NUGET_PACKAGES="$LW\nuget" dotnet build -c Release src/postgres/migr-pg -o "$LW\work\migr-pg-bin" \
  --source "$(cd "$NUGET_SRC" && pwd -W)" > $OUT/build.txt 2>&1
(cd work/migr-pg-bin && sha256sum MigrPg.dll Npgsql.dll Npgsql.EntityFrameworkCore.PostgreSQL.dll Microsoft.EntityFrameworkCore.dll \
  Microsoft.EntityFrameworkCore.Relational.dll && grep -o '"Npgsql.EntityFrameworkCore.PostgreSQL/[^"]*"\|"Microsoft.EntityFrameworkCore/[^"]*"' MigrPg.deps.json | sort -u) > $OUT/build-files.txt

# 3. A fresh cluster, as in ../postgres/run.sh step 1.
"$PGBIN/initdb" -D pgdata -U postgres -A trust -E UTF8 --locale=C > initdb.log
printf "\nport = %s\nlisten_addresses = '127.0.0.1'\nlog_line_prefix = '%%m [%%p] %%a '\n" "$PGPORT" >> pgdata/postgresql.conf
"$PGBIN/pg_ctl" -D pgdata -l pg.log -w start
"$PGBIN/psql" -h 127.0.0.1 -U postgres -Atc "SELECT version()" > $OUT/server.txt

# 4. The race, RUNS times per pass, the passes alternating: Windows natively (127.0.0.1), then Linux in the container.
for n in $(seq 1 "$RUNS"); do
  PGHOST=127.0.0.1 sh src/postgres/lock-race.sh migr_win$n > $OUT/lock-race-win-$n.txt 2>&1 || true
  MSYS_NO_PATHCONV=1 docker run --rm --name t205-ef-lin$n -v "$LW:/lab" -w /lab -e PGHOST=host.docker.internal -e PGPORT \
    "$IMAGE" sh src/postgres/lock-race.sh migr_lin$n > $OUT/lock-race-lin-$n.txt 2>&1 || true
done

# 5. Stop the server.
"$PGBIN/pg_ctl" -D pgdata -m fast -w stop

# 6. Summary: each run's exit codes, migration lines and errors (as ../postgres/npgsql11/run.sh step 5).
{ for p in win lin; do for n in $(seq 1 "$RUNS"); do echo "== $p, lock-race-$p-$n.txt"
    sed -n '/^   app[123] exit code/p; /^4\./,/^5\./p' "$OUT/lock-race-$p-$n.txt" \
      | grep -E 'exit code|^   -- app|Applying migration|No migrations were applied|Exception|Migrate\(\) returned'
    sed -n '/^5\./,/^6\./p' "$OUT/lock-race-$p-$n.txt" | grep -v '^6\.'; done; done; } > $OUT/lock-race-summary.txt

# 7. The outputs and the server log, into this folder.
cp $OUT/* "$HERE/out/" && cp pg.log "$HERE/out/pg.log"
