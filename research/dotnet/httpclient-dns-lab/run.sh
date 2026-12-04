#!/bin/sh
# Rebuild and rerun the HttpClient DNS and rate-limiter lab (Git Bash on Windows, Docker Desktop, linux/amd64).
# LAB is this folder; it holds src/, resolv.conf and receives bin/, nuget/ and out/.
set -e
export MSYS_NO_PATHCONV=1
LAB="${LAB:-$(pwd -W 2>/dev/null || pwd)}"
IMG=mcr.microsoft.com/dotnet/sdk:10.0   # run: sha256:046c6df62a10abcd536338aeefa0aba0faa63d028f35250e50ef62feb2a034db
mkdir -p bin nuget out

# 1. Build the four file-based apps with the default network (rlprobe restores its packages from nuget.org).
docker run --rm --name r1203-w3-t21-build -v "$LAB:/lab" -e NUGET_PACKAGES=/lab/nuget \
  -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -e DOTNET_NOLOGO=true -w /lab/src $IMG \
  sh -c 'for f in dnsd web dnsprobe rlprobe; do dotnet build $f.cs -c Release -o /lab/bin/$f; done'

# 2. A user-defined network with the DNS server and two web servers at fixed addresses.
docker network create --subnet 10.203.21.0/24 r1203-w3-t21-net
docker run -d --name r1203-w3-t21-dns  --network r1203-w3-t21-net --ip 10.203.21.53 -v "$LAB:/lab:ro" $IMG dotnet /lab/bin/dnsd/dnsd.dll
docker run -d --name r1203-w3-t21-web1 --network r1203-w3-t21-net --ip 10.203.21.11 -e SERVER_NAME=web1 -v "$LAB:/lab:ro" $IMG dotnet /lab/bin/web/web.dll
docker run -d --name r1203-w3-t21-web2 --network r1203-w3-t21-net --ip 10.203.21.12 -e SERVER_NAME=web2 -v "$LAB:/lab:ro" $IMG dotnet /lab/bin/web/web.dll
sleep 5

# 3. The DNS probe, with /etc/resolv.conf replaced so glibc asks only the lab DNS server (not Docker's embedded one).
PROBE="docker run --rm --name r1203-w3-t21-probe --network r1203-w3-t21-net --ip 10.203.21.100 -v $LAB:/lab:ro -v $LAB/resolv.conf:/etc/resolv.conf:ro"
$PROBE $IMG dotnet /lab/bin/dnsprobe/dnsprobe.dll > out/dnsprobe.txt 2>&1
$PROBE -e DOTNET_SYSTEM_NET_HTTP_SOCKETSHTTPHANDLER_PENDINGCONNECTIONTIMEOUTONREQUESTCOMPLETION=-1 \
  $IMG dotnet /lab/bin/dnsprobe/dnsprobe.dll pending-infinite > out/dnsprobe-pending-infinite.txt 2>&1

# 3b. Added on 2026-12-03 for the Windows comparison (tracker T-171; that run named its containers r1203-w3-t171-*
#     and built dnsd, web and dnsprobe from the current src/): the direct-lookup scenario in two passes, and the
#     default scenarios once more with the changed probe. The native Windows run is run-native-elevated.ps1.
for i in 1 2; do $PROBE $IMG dotnet /lab/bin/dnsprobe/dnsprobe.dll dns-direct > out/dnsprobe-linux-dns-direct-pass$i.txt 2>&1; done
$PROBE $IMG dotnet /lab/bin/dnsprobe/dnsprobe.dll > out/dnsprobe-linux-recheck.txt 2>&1

# 4. The rate-limiter probe needs no network: its server runs in-process on 127.0.0.1.
docker run --rm --name r1203-w3-t21-rl --network none -v "$LAB:/lab:ro" $IMG dotnet /lab/bin/rlprobe/rlprobe.dll > out/rlprobe.txt 2>&1

# 5. Clean up.
docker rm -f r1203-w3-t21-dns r1203-w3-t21-web1 r1203-w3-t21-web2
docker network rm r1203-w3-t21-net
