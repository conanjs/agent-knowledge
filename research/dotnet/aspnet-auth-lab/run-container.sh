#!/bin/sh
# Runs both lab programs inside a .NET SDK container with no network. The lab folder is mounted read-only
# at /lab and a folder holding the NuGet packages (the layout of a NuGet global packages folder) at /feed.
# Nothing is written to either mount; the programs run from a copy in /work.
set -eu
rm -rf /work && mkdir -p /work && cp /lab/authlab.cs /lab/types.cs /work/
cat > /work/nuget.config <<'EOF'
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <packageSources>
    <clear />
    <add key="lab-feed" value="/feed" />
  </packageSources>
</configuration>
EOF
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=true NUGET_PACKAGES=/work/.nuget
cd /work
sdk=$(dotnet --version)
for name in authlab types; do
  start=$(date -u '+%Y-%m-%d %H:%M:%S')
  set +e
  dotnet run "$name.cs" > "/work/$name.txt" 2>&1
  code=$?
  set -e
  end=$(date -u '+%Y-%m-%d %H:%M:%S')
  echo "# $name.cs | container $(uname -s) $(uname -m) | .NET SDK $sdk | $start-$end UTC | exit $code"
  cat "/work/$name.txt"
  echo
done
