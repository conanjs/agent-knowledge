#!/bin/sh
# EF Core 9 pass of the migration probe (tracker item T-176): the src/migr sources built against
# Microsoft.EntityFrameworkCore.Sqlite 9.0.23 and Microsoft.EntityFrameworkCore.Design 9.0.23 (Migr9.csproj). Git Bash on
# Windows 11 x64, .NET SDK 10.0.401 with runtime 10.0.12. LAB is a scratch folder; the NuGet packages, the databases
# and the outputs land in it. Run after ../postgres/run.sh with the same LAB: the last step checks the signature of
# every package in the lab's NuGet folder, which both passes share. No step measures time.
HERE=$(cd "$(dirname "$0")" && pwd)
LAB="${LAB:-$TEMP/efcore-lab-pg}"
mkdir -p "$LAB/ef9" "$LAB/src" && cp "$HERE/Migr9.csproj" "$LAB/ef9/" && cp -r "$HERE/../src/migr" "$LAB/src/" && cd "$LAB"
rm -rf src/migr/obj src/migr/bin
LW=$(pwd -W)
export NUGET_PACKAGES="$LW\\nuget" DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
mkdir -p out/ef9 work/ef9

# 1. Build, and record the version of each EF Core and SQLite assembly the app loads.
(cd ef9 && dotnet build -c Release -o "$LW\\work\\migr9-bin") || exit 1
powershell.exe -NoProfile -Command "Get-ChildItem '$LW\\work\\migr9-bin\\*.dll' | Where-Object { \$_.Name -match 'EntityFramework|Sqlite' } | ForEach-Object { \$_.Name + ' ' + \$_.VersionInfo.ProductVersion.Split('+')[0] }" > out/ef9/versions.txt

# 2. Migrate() inside BeginTransaction() (the mode T-107 ran on 10.0.15), then a plain Migrate(), both fully logged.
cd work/ef9 && rm -f intx.db* startup.db*
{ MIGR_DB="Data Source=intx.db" MIGR_WHO=tx MIGR_LOG=1 dotnet ../migr9-bin/Migr.dll migrate-in-tx; echo "exit=$?"; } > ../../out/ef9/migrate-in-tx.txt 2>&1
{ MIGR_DB="Data Source=startup.db" MIGR_WHO=app MIGR_LOG=1 dotnet ../migr9-bin/Migr.dll migrate; echo "exit=$?"; } > ../../out/ef9/startup-migrate.txt 2>&1
cd "$LAB"

# 3. Package signatures: every package in the lab's NuGet folder (both passes) and the dotnet-ef tool package.
for f in $(find nuget -name "*.nupkg" | sort) $(find tools/.store -name "dotnet-ef.10.0.15.nupkg"); do
  out=$(dotnet nuget verify --all "$f" 2>&1); rc=$?; sig=$(echo "$out" | grep -c "Signature type:")
  echo "$(basename "$f") exit=$rc signatures=$sig"; done > out/nuget-verify-t175-t176.txt
