#!/bin/sh
# SQL Server pass of the EF Core lab (tracker item T-182): Git Bash on Windows 11 x64, .NET SDK 10.0.401, and SQL Server
# 2025 in a Linux container on Docker Desktop. The probes run natively on Windows and reach the container through a
# port published on 127.0.0.1 only. LAB is a scratch folder: this folder and ../src/migr-model are copied there, and the
# NuGet packages, the dotnet-ef tool and the outputs land in it. MSSQL_SA_PASSWORD is a random password made for the
# lab and kept out of the repository; no step prints it. No step measures time.
# Licences (accepted for this lab by the repository owner on 2026-12-03): the image runs as the Developer edition
# (MSSQL_PID=Developer, development and test only, ACCEPT_EULA=Y); the restore pulls in
# Microsoft.Data.SqlClient.SNI.runtime 6.0.3 and Microsoft.Identity.Client.NativeInterop 0.20.6, which are under
# Microsoft Software License Terms, not an open-source licence (step 10 lists every package's licence).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LAB="${LAB:-$TEMP/efcore-lab-ss}"
: "${MSSQL_SA_PASSWORD:?set MSSQL_SA_PASSWORD to a random password for the lab}"
export MSSQL_SA_PASSWORD MSSQL_PORT="${MSSQL_PORT:-14331}" CT="${CT:-r1203-b4-t182-mssql}"
IMAGE=mcr.microsoft.com/mssql/server@sha256:05644dad1266ca3d445d1e8f6d2ebb9a6a03df9a39376e0f7b48917356dca9d9
mkdir -p "$LAB/src" && cp -r "$HERE" "$LAB/src/" && cp -r "$HERE/../src/migr-model" "$LAB/src/" && cd "$LAB"
LW=$(pwd -W)
export NUGET_PACKAGES="$LW\\nuget" DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 PATH="$PATH:$LAB/tools"
mkdir -p out/sqlserver work
APP="dotnet $LW\\work\\migr-ss-bin\\MigrSs.dll"
cs() { echo "Server=127.0.0.1,$MSSQL_PORT;Database=$1;User ID=sa;Password=$MSSQL_SA_PASSWORD;Encrypt=True;TrustServerCertificate=True"; }

# 1. The server (mcr.microsoft.com/mssql/server:2025-latest, pulled on 2026-12-03 at the digest above). No volume: the
#    data stays in the container and goes with it in step 9. "-e MSSQL_SA_PASSWORD" without a value passes the variable
#    from this shell, so the password stays off the command line.
docker run -d --name "$CT" -e ACCEPT_EULA=Y -e MSSQL_PID=Developer -e MSSQL_SA_PASSWORD -p "127.0.0.1:$MSSQL_PORT:1433" "$IMAGE"

# 2. The migrations app. src/sqlserver/migr-ss/Migrations was created on 2026-12-03 with the dotnet-ef 10.0.15 tool,
#    installed with --tool-path into the lab folder from the package file T-107 had downloaded and verified:
#      cp src/migr-model/v1.cs src/sqlserver/migr-ss/Model.cs && (cd src/sqlserver/migr-ss && dotnet restore && dotnet-ef migrations add Initial)
#      cp src/migr-model/v2.cs src/sqlserver/migr-ss/Model.cs && (cd src/sqlserver/migr-ss && dotnet-ef migrations add AddRating)
#    then one line was added by hand at the end of each Up(): LabPause.Server(migrationBuilder, nameof(<migration>)).
#    The first restore brings Microsoft.EntityFrameworkCore.SqlServer 10.0.15 and its dependencies.
(cd src/sqlserver/migr-ss && dotnet build -c Release -o "$LW\\work\\migr-ss-bin"
 dotnet-ef migrations has-pending-model-changes
 dotnet-ef migrations script --output "$LW\\out\\sqlserver\\script.sql"
 dotnet-ef migrations script --idempotent --output "$LW\\out\\sqlserver\\script-idempotent.sql")

# 3. Wait until the server accepts logins (one try every 2 s), then record its version and the image.
i=0; until MIGR_DB=$(cs master) MIGR_WHO=setup $APP version > out/sqlserver/server.txt 2>&1 || [ $i -ge 90 ]; do sleep 2; i=$((i+1)); done
docker image inspect "$IMAGE" --format 'image {{index .RepoDigests 0}} created {{.Created}} {{.Os}}/{{.Architecture}}' >> out/sqlserver/server.txt

# 4. The concurrency probe, a file-based app (the connection string is passed in the environment).
SQLPROBE_DB=$(cs efprobe) dotnet run src/sqlserver/sqlprobe.cs > out/sqlserver/concurrency.txt 2>&1

# 5. Migrate() on an empty database, every command and transaction logged; then the idempotent script, run twice on
#    another empty database, batch by batch (split on GO lines, as sqlcmd would).
MIGR_DB=$(cs migr_startup) MIGR_WHO=setup $APP reset
MIGR_DB=$(cs migr_startup) MIGR_WHO=app MIGR_LOG=1 $APP migrate > out/sqlserver/startup-migrate.txt 2>&1
MIGR_DB=$(cs migr_script) MIGR_WHO=setup $APP reset
{ for n in 1 2; do echo "--- run-script script-idempotent.sql, run $n"; MIGR_DB=$(cs migr_script) MIGR_WHO=script $APP run-script out/sqlserver/script-idempotent.sql 2>&1; done
} > out/sqlserver/script-idempotent-runs.txt

# 6. Three instances call Migrate() at once on an empty database, three times; then three times with no database.
for n in 1 2 3; do sh src/sqlserver/lock-race.sh migr_race$n > out/sqlserver/lock-race-$n.txt 2>&1; done
for n in 1 2 3; do sh src/sqlserver/lock-race.sh migr_race_nodb$n nodb > out/sqlserver/lock-race-nodb-$n.txt 2>&1; done

# 7. Kill the instance that holds the lock: during a statement, then while its session is idle in the transaction.
for k in server client; do sh src/sqlserver/kill-lock.sh $k migr_kill_$k > out/sqlserver/kill-$k.txt 2>&1; done

# 8. A lock held by another session for 60 s: one migrator with the default 30 s command timeout, one with 120 s.
sh src/sqlserver/held-lock.sh migr_held > out/sqlserver/held-lock.txt 2>&1

# 9. Remove the server container (and any anonymous volume); the image stays.
docker rm -f -v "$CT"

# 10. Package signatures and licences: every package the restores brought into the lab's NuGet folder.
for f in $(find nuget -name "*.nupkg" | sort); do
  out=$(dotnet nuget verify --all "$f" 2>&1) && rc=0 || rc=$?; sig=$(echo "$out" | grep -c "Signature type:" || true)
  echo "$(basename "$f") exit=$rc signatures=$sig"; done > out/sqlserver/nuget-verify.txt
for ns in $(find nuget -name "*.nuspec" | sort); do
  id=$(sed -n 's:.*<id>\(.*\)</id>.*:\1:p' "$ns" | head -n 1); ver=$(basename "$(dirname "$ns")")
  lic=$(grep -o '<license type="[a-z]*">[^<]*</license>' "$ns" | sed 's/<license type="\([a-z]*\)">\([^<]*\)<\/license>/\1: \2/')
  [ -n "$lic" ] || lic="licenseUrl: $(sed -n 's:.*<licenseUrl>\(.*\)</licenseUrl>.*:\1:p' "$ns")"
  echo "$id $ver | $lic"; done | sort -f > out/sqlserver/nuget-licences.txt
