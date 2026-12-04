#!/bin/sh
# Npgsql 11 rerun of the startup-migrate, idempotent-script and kill-lock checks (tracker item T-184, 2026-12-04), which
# the T-181 pass (../run.sh) did not rerun on 11.0.0. As in ../run.sh: Git Bash on Windows 11 x64 starts the native
# PostgreSQL 18.7 build in PGBIN, a fresh cluster with the T-175 settings, and the EF Core code runs in the .NET 11 SDK
# container against it through host.docker.internal. psql runs on the host, as in ../../run.sh step 5. LAB is a scratch
# folder: the postgres folder is copied there, and the NuGet packages, the data directory, the server log and the
# outputs land in it; the outputs are copied to ./out at the end. No step measures time.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LAB="${LAB:-$TEMP/ef11-lab}"
PGBIN="${PGBIN:?set PGBIN to the bin folder of PostgreSQL 18.7}"
export PGPORT="${PGPORT:-55484}"
IMAGE=mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112
REF="$HERE/../../../out/postgres"   # the recorded Npgsql 10.0.4 outputs, read by step 6 and never written
mkdir -p "$LAB/src" && cp -r "$HERE/../.." "$LAB/src/postgres" && cd "$LAB"
OUT=out/rerun
mkdir -p $OUT nuget work
LW=$(pwd -W)
crun() { MSYS_NO_PATHCONV=1 docker run --rm --name "ef11-rerun-$1" -v "$LW:/lab" -e IMAGE="$IMAGE" \
  -e PGHOST=host.docker.internal -e PGPORT -e PGLOG=/lab/pg.log -e NUGET_PACKAGES=/lab/nuget \
  -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -e DOTNET_NOLOGO=1 "$IMAGE" sh /lab/src/postgres/npgsql11/rerun-2026-12-04/in-container.sh "$1"; }

# 1. A fresh cluster, as in ../../run.sh step 1; the server's version line.
"$PGBIN/initdb" -D pgdata -U postgres -A trust -E UTF8 --locale=C > initdb.log
printf "\nport = %s\nlisten_addresses = '127.0.0.1'\nlog_line_prefix = '%%m [%%p] %%a '\n" "$PGPORT" >> pgdata/postgresql.conf
"$PGBIN/pg_ctl" -D pgdata -l pg.log -w start
"$PGBIN/psql" -h 127.0.0.1 -U postgres -Atc "SELECT version()" > $OUT/server.txt

# 2. In the container: versions, the builds, Migrate() on an empty database, the idempotent script, the two kills.
crun a

# 3. The idempotent script, applied twice to one empty database with psql, then the state (../../run.sh step 5).
{ for n in 1 2; do echo "--- psql -f script-idempotent.sql, run $n"; "$PGBIN/psql" -h 127.0.0.1 -U postgres -d migr_script -f $OUT/script-idempotent.sql 2>&1; done
  crun b; } > $OUT/script-idempotent-runs.txt

# 4. Stop the server (the data directory stays in the lab folder).
"$PGBIN/pg_ctl" -D pgdata -m fast -w stop

# 5. Package signatures, with the host's .NET 10 SDK: every package the container restored (as ../run.sh step 4).
for f in $(find nuget -name "*.nupkg" | sort); do
  out=$(dotnet nuget verify --all "$f" 2>&1) && rc=0 || rc=$?; sig=$(echo "$out" | grep -c "Signature type:" || true)
  echo "$(basename "$f") exit=$rc signatures=$sig"; done > $OUT/nuget-verify.txt

# 6. Comparison with the recorded 10.0.4 outputs, as ../run.sh step 5 does for the concurrency probe: both files with the
#    values that differ by run or set-up masked (process ids, server-log backend ids, the product version 10.0.15 or
#    11.0.0, the server address, the output folder in psql's messages), then diff.
mask() { sed -E -e 's/process id [0-9]+/process id <pid>/' -e 's/^( *)\[[0-9]+\] /\1[<pid>] /' \
  -e 's/10\.0\.15|11\.0\.0/<ver>/g' -e "s#tcp://[^']*#tcp://<server>#" -e 's#psql:out/(postgres|rerun)/#psql:<out>/#' "$1"; }
for f in startup-migrate.txt script-idempotent.sql script-idempotent-runs.txt kill-server.txt kill-client.txt; do
  mask "$REF/$f" > work/ref-$f; mask $OUT/$f > work/new-$f
  { echo "diff of out/postgres/$f (Npgsql 10.0.4, <) and rerun-2026-12-04/out/$f (Npgsql 11.0.0, >)"
    echo "after masking process ids, server-log backend ids, the product version, the server address and psql's output folder"
    diff work/ref-$f work/new-$f && echo "(identical)" || true; } > $OUT/compare-${f%.*}.txt; done

# 7. The outputs and the server log, into this folder.
cp $OUT/* "$HERE/out/" && cp pg.log "$HERE/out/pg.log"
