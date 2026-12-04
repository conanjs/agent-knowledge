#!/bin/sh
# Rebuild and rerun the EF Core lab (tracker item T-107): Git Bash on Windows 11 x64, .NET SDK 10.0.401, and Docker
# Desktop for the Linux pass. LAB is a scratch folder; this folder's src/ is copied there, and the NuGet packages,
# the dotnet-ef tool, the databases and the outputs land in it. No step measures time.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LAB="${LAB:-$TEMP/efcore-lab}"
mkdir -p "$LAB" && cp -r "$HERE/src" "$LAB/" && cd "$LAB"
LW=$(pwd -W)
export NUGET_PACKAGES="$LW\\nuget" DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 PATH="$PATH:$LAB/tools"
mkdir -p out/migr work/bundle work/startup work/other

# 1. The dotnet-ef tool into the lab folder (not the global tools folder).
dotnet tool install dotnet-ef --version 10.0.15 --tool-path tools

# 2. The four probes: a file-based app; its first run restores Microsoft.EntityFrameworkCore.Sqlite 10.0.15.
for s in loading tracking concurrency pooling; do dotnet run src/efprobe.cs -- $s "$LW\\work" > out/$s.txt 2>&1; done
# Timing script for a quiet machine (run once for correctness only on 2026-12-03, numbers not recorded):
#   dotnet run src/efprobe.cs -c Release -- bench "$LW\\work" 50
# The quiet-wave pass (T-174, README) later ran it alone on the machine; its outputs are in out/bench-quiet/.

# 3. The same probes on Linux in the .NET 10 SDK image, offline, with the packages from step 2.
#    Run: mcr.microsoft.com/dotnet/sdk@sha256:046c6df62a10abcd536338aeefa0aba0faa63d028f35250e50ef62feb2a034db
MSYS_NO_PATHCONV=1 docker run --rm --name r1203-b2-t107-linux --network none -v "$LW:/lab" -e NUGET_PACKAGES=/lab/nuget \
  -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -e DOTNET_NOLOGO=1 -w /lab mcr.microsoft.com/dotnet/sdk:10.0 \
  sh -c 'for s in loading tracking concurrency pooling; do dotnet run src/efprobe.cs -- $s /tmp/work > out/linux-$s.txt 2>&1; done'

# 4. Migrations. src/migr/Migrations was created on 2026-12-03 with model v1, then v2:
#      cp src/migr-model/v1.cs src/migr/Model.cs && (cd src/migr && dotnet restore && dotnet-ef migrations add Initial)
#      cp src/migr-model/v2.cs src/migr/Model.cs && (cd src/migr && dotnet-ef migrations add AddRating)
cd src/migr
{ echo '$ dotnet ef migrations list   (obj/ deleted: project not restored)'; rm -rf obj bin; dotnet-ef migrations list || echo "exit=$?"
  echo '$ dotnet restore'; dotnet restore; echo '$ dotnet ef migrations list'; dotnet-ef migrations list; } > ../../out/migr/tools-restore.txt 2>&1
dotnet-ef migrations script > ../../out/migr/script.sql 2>&1
dotnet-ef migrations script --idempotent > ../../out/migr/script-idempotent.txt 2>&1 || echo "exit=$?" >> ../../out/migr/script-idempotent.txt
dotnet-ef migrations bundle --output "$LW\\work\\bundle\\efbundle.exe" --force
dotnet build -c Release -o "$LW\\work\\migr-bin"
cd "$LAB/work/bundle"
{ ./efbundle.exe --connection "Data Source=bundle.db" --verbose; echo "exit=$?"
  ./efbundle.exe --connection "Data Source=bundle.db"; echo "exit=$?"
  ./efbundle.exe 20261203025251_Initial --connection "Data Source=bundle.db"; echo "exit=$?"
  ./efbundle.exe --help; } > ../../out/migr/bundle.txt 2>&1
cd "$LAB/work/startup"
MIGR_DB="Data Source=startup.db" MIGR_LOG=1 dotnet ../migr-bin/Migr.dll migrate > ../../out/migr/startup-migrate.txt 2>&1
cd "$LAB"
./src/held-lock.sh > out/migr/held-lock.txt 2>&1

# 5. Pending model changes (model v3 without a migration), EnsureCreated before Migrate, Migrate in a transaction.
cp src/migr-model/v3.cs src/migr/Model.cs
(cd src/migr && { dotnet-ef migrations has-pending-model-changes; echo "exit=$?"; } > ../../out/migr/pending-v3.txt 2>&1 || true
 dotnet build -c Release -o "$LW\\work\\migr-bin-v3")
cp src/migr-model/v2.cs src/migr/Model.cs
cd "$LAB/work/other"
{ MIGR_DB="Data Source=pending.db" MIGR_WHO=v3 dotnet ../migr-bin-v3/Migr.dll migrate; echo "exit=$?"
  MIGR_DB="Data Source=ensure.db" MIGR_WHO=ensure dotnet ../migr-bin/Migr.dll ensure-then-migrate; echo "exit=$?"; } > ../../out/migr/other.txt 2>&1 || true
MIGR_DB="Data Source=intx.db" MIGR_WHO=tx MIGR_LOG=1 dotnet ../migr-bin/Migr.dll migrate-in-tx > ../../out/migr/migrate-in-tx.txt 2>&1

# 6. Package signatures.
cd "$LAB"
for f in $(find nuget -name "*.nupkg") $(find tools/.store -name "dotnet-ef.10.0.15.nupkg"); do
  out=$(dotnet nuget verify --all "$f" 2>&1); rc=$?; sig=$(echo "$out" | grep -c "Signature type:")
  echo "$(basename "$f") exit=$rc signatures=$sig"; done > out/nuget-verify.txt
