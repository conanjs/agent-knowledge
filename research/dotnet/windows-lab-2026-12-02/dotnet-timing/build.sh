#!/bin/sh
# Builds every probe and the BenchmarkDotNet project in Release, inside mcr.microsoft.com/dotnet/sdk:10.0.401
# (linux/amd64), with the lab folder mounted at /lab and NuGet packages kept in /lab/nuget-packages.
# Run from the host:
#   docker run --rm -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -e DOTNET_NOLOGO=true -v "<lab>:/lab" \
#     -v "<lab>\nuget-packages:/root/.nuget/packages" mcr.microsoft.com/dotnet/sdk:10.0.401 sh /lab/build.sh
set -e
dotnet --info | sed -n '1,12p'
for p in simd count pnse pingpong expr; do
  echo "== build $p"
  dotnet build -c Release "/lab/probes/$p/$p.cs" -o "/lab/out/$p" -nologo -v q
done
echo "== build bdn"
dotnet build -c Release /lab/bdn/Bench.csproj -nologo -v q
echo "== packages"
ls /root/.nuget/packages | wc -l
