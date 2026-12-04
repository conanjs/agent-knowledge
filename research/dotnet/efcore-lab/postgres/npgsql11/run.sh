#!/bin/sh
# Npgsql 11 pass of the EF Core lab's PostgreSQL probes (tracker item T-181). Git Bash on Windows 11 x64 starts the
# same native PostgreSQL 18.7 build as ../run.sh, a fresh cluster with the same settings; the probes run in the .NET 11
# SDK container, because Npgsql.EntityFrameworkCore.PostgreSQL 11.0.0 targets only net11.0 and the host has only the
# .NET 10 SDK. Docker Desktop forwards host.docker.internal to the host's loopback address (a connection test before
# this run, with log_connections on, logged the container's connection as coming from 127.0.0.1), so the server keeps
# listen_addresses = '127.0.0.1' and trust authentication. LAB is a scratch folder: the postgres folder is copied there, and the NuGet packages, the cluster's
# data directory, the server log and the outputs land in it. No step measures time.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LAB="${LAB:-$TEMP/efcore-lab-pg11}"
PGBIN="${PGBIN:?set PGBIN to the bin folder of PostgreSQL 18.7}"
export PGPORT="${PGPORT:-55481}"
IMAGE=mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112
REF="$HERE/../../out/postgres"   # the recorded Npgsql 10.0.4 outputs, read by step 5 and never written
mkdir -p "$LAB/src" && cp -r "$(dirname "$HERE")" "$LAB/src/" && cd "$LAB"
OUT=out/postgres-npgsql11
mkdir -p $OUT nuget

# 1. A fresh cluster, as in ../run.sh step 1.
"$PGBIN/initdb" -D pgdata -U postgres -A trust -E UTF8 --locale=C > initdb.log
printf "\nport = %s\nlisten_addresses = '127.0.0.1'\nlog_line_prefix = '%%m [%%p] %%a '\n" "$PGPORT" >> pgdata/postgresql.conf
"$PGBIN/pg_ctl" -D pgdata -l pg.log -w start

# 2. In the container (removed when it exits): versions, the concurrency probe, the migrations app and three races.
MSYS_NO_PATHCONV=1 docker run --rm --name r1203-b4-t181-run -v "$(pwd -W):/lab" \
  -e IMAGE="$IMAGE" -e PGHOST=host.docker.internal -e PGPORT -e NUGET_PACKAGES=/lab/nuget \
  -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -e DOTNET_NOLOGO=1 "$IMAGE" sh /lab/src/postgres/npgsql11/in-container.sh

# 3. Stop the server (the data directory stays in the lab folder).
"$PGBIN/pg_ctl" -D pgdata -m fast -w stop

# 4. Package signatures, with the host's .NET 10 SDK: every package the container restored.
for f in $(find nuget -name "*.nupkg" | sort); do
  out=$(dotnet nuget verify --all "$f" 2>&1) && rc=0 || rc=$?; sig=$(echo "$out" | grep -c "Signature type:" || true)
  echo "$(basename "$f") exit=$rc signatures=$sig"; done > $OUT/nuget-verify.txt

# 5. Comparison with the recorded 10.0.4 outputs. Concurrency: both files with the version line, GUIDs and xmin values
#    masked, then diff. Races: each run's exit codes, migration lines and errors.
mask() { sed -E -e '2s/.*/<versions>/' -e 's/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/<guid>/g' \
  -e "s/(Version|xmin)( in the database| it holds now| now)? = [0-9]+/\1\2 = <xmin>/g; s/(holds now|holds Version) = [0-9]+/\1 = <xmin>/g" \
  -e "s/'[0-9]+' \(DbType = Object\)/'<xmin>' (DbType = Object)/g; s/^(    [0-9]+) \| [0-9]+\$/\1 | <xmin>/" "$1"; }
mask "$REF/concurrency.txt" > work/c10.txt; mask $OUT/concurrency.txt > work/c11.txt
{ echo "diff of out/postgres/concurrency.txt (Npgsql 10.0.4, <) and out/postgres-npgsql11/concurrency.txt (Npgsql 11.0.0, >)"
  echo "after masking line 2 (versions), GUIDs and xmin values"; diff work/c10.txt work/c11.txt || true; } > $OUT/compare-concurrency.txt
{ for v in 10.0.4 11.0.0; do
    [ $v = 10.0.4 ] && dir="$REF" || dir=$OUT
    for n in 1 2 3; do echo "== Npgsql $v, lock-race-$n.txt"
      sed -n '/^   app[123] exit code/p; /^4\./,/^5\./p' "$dir/lock-race-$n.txt" \
        | grep -E 'exit code|^   -- app|Applying migration|No migrations were applied|Exception|Migrate\(\) returned'; done; done
} > $OUT/lock-race-summary.txt
