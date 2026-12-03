#!/bin/sh
# Windows container run of the HttpClient slow-DNS probe (research/dotnet/httpclient-dns-lab, tracker T-183).
# Git Bash on Windows, Docker Desktop switched to Windows containers (default isolation: hyperv).
#
# 1. Builds dnsd, web and dnsprobe from LAB/src in the .NET SDK 10.0.401 Nano Server image, with no network
#    (the programs need no NuGet package), into WORK/bin.
# 2. Creates a nat network with Docker's gateway DNS turned off
#    (-o com.docker.network.windowsshim.disable_gatewaydns=true), so that `--dns` is the only DNS server
#    of the probe container: without it the container lists the gateway (Docker's own resolver) first.
# 3. Starts dnsd, web1 and web2 (ASP.NET Core 10.0.12 Nano Server image) at the Linux run's addresses, and a
#    long-lived probe container with `--dns 10.203.21.53`, whose DNS Client service sends the queries.
# 4. Preflight: the probe container resolves check.lab.test through its DNS Client and reaches web1.
# 5. PASSES passes of: the default scenarios, pending-infinite (with the PENDINGCONNECTIONTIMEOUT... variable
#    at -1) and dns-direct, each with a fixed 2-s pause before each scenario (DNSPROBE_SCENARIO_PAUSE_MS=2000),
#    as in the native run. Before each probe run the DNS Client cache is cleared (ipconfig /flushdns, which
#    needs ContainerAdministrator); after it the cache is listed and dnsd is checked through the DNS Client.
# 6. Saves the servers' logs and removes the containers and the network (also on failure).
#
# Everything goes to WORK/run-wincontainer-<time>.log; each probe run also to WORK/out/.
set -u
export MSYS_NO_PATHCONV=1
LAB="${LAB:-D:\\Company\\ak-wt\\t183\\research\\dotnet\\httpclient-dns-lab}"
WORK="${WORK:-D:\\Company\\labs-windows\\round-1203\\w8-t183\\wincontainer}"
PASSES="${PASSES:-2}"
SDK=mcr.microsoft.com/dotnet/sdk:10.0.401-nanoserver-ltsc2025    # sha256:fb909bd5c26908d9e45bae873a279695867e0270ad0a86dc84ae0e3006e80ad6
IMG=mcr.microsoft.com/dotnet/aspnet:10.0.12-nanoserver-ltsc2025  # sha256:763ff79841ca3a3a492ec9e59b5d00dac33a738cdee5f463b4ac195429bfbc2d
P=r1203-w8-t183
NET=$P-net
DNS_IP=10.203.21.53
STAMP=$(date +%Y%m%d-%H%M%S)
W=$(cygpath -u "$WORK")
mkdir -p "$W/bin" "$W/out"
LOG="$W/run-wincontainer-$STAMP.log"

log() { echo "$(date +%H:%M:%S) $*" | tee -a "$LOG"; }
# run CMD...: log the command, its output and its exit code
run() { log "\$ $*"; "$@" >> "$LOG" 2>&1; rc=$?; log "exit $rc"; return $rc; }
probe_exec() { docker exec "$@" 2>&1 | tr -d '\r'; }

cleanup() {
    log "--- clean-up"
    # The servers' own logs (dnsd logs every query with its DNS ID and source port).
    docker logs $P-dns > "$W/out/dnsd-wincontainer.log" 2>&1
    for c in web1 web2 probe; do docker logs $P-$c > "$W/out/$c-wincontainer.log" 2>&1; done
    log "dnsd log lines: $(wc -l < "$W/out/dnsd-wincontainer.log"); receive failures logged: $(grep -c 'receive failed' "$W/out/dnsd-wincontainer.log")"
    run docker rm -f $P-probe $P-dns $P-web1 $P-web2
    run docker network rm $NET
    log "containers left named $P-*: $(docker ps -a --filter name=$P- --format '{{.Names}}' | tr '\n' ' ')"
    log "networks left named $P-*: $(docker network ls --filter name=$P- --format '{{.Name}}' | tr '\n' ' ')"
    log "log: $LOG"
}
trap cleanup EXIT

log "run-wincontainer.sh: PASSES=$PASSES LAB=$LAB WORK=$WORK"
log "host: $(cmd.exe /c ver | tr -d '\r' | grep -v '^$')"
run docker version --format 'client {{.Client.Version}} {{.Client.Os}}/{{.Client.Arch}}; server {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'
run docker info --format 'OSType={{.OSType}} Isolation={{.Isolation}} ServerVersion={{.ServerVersion}} OperatingSystem={{.OperatingSystem}} KernelVersion={{.KernelVersion}}'
for i in $SDK $IMG; do
    run docker image inspect $i --format '{{json .RepoTags}} {{json .RepoDigests}} os.version={{.OsVersion}} size={{.Size}} created={{.Created}}'
done

log "--- 1. build"
rm -rf "$W/bin"; mkdir -p "$W/bin"
run docker run --rm --name $P-build --network none -v "$LAB\\src:C:\\lab\\src:ro" -v "$WORK\\bin:C:\\lab\\bin" \
    -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -w 'C:\lab\src' $SDK \
    cmd /c "dotnet --version & dotnet --list-runtimes & for %f in (dnsd web dnsprobe) do dotnet build %f.cs -c Release -o C:\lab\bin\%f" || exit 1

log "--- 2. network"
run docker network create -d nat --subnet 10.203.21.0/24 --gateway 10.203.21.1 \
    -o com.docker.network.windowsshim.disable_gatewaydns=true $NET || exit 1

log "--- 3. containers"
MNT="$WORK\\bin:C:\\lab\\bin:ro"
run docker run -d --name $P-dns  --network $NET --ip $DNS_IP       -v "$MNT" $IMG dotnet 'C:\lab\bin\dnsd\dnsd.dll' || exit 1
run docker run -d --name $P-web1 --network $NET --ip 10.203.21.11 -e SERVER_NAME=web1 -v "$MNT" $IMG dotnet 'C:\lab\bin\web\web.dll' || exit 1
run docker run -d --name $P-web2 --network $NET --ip 10.203.21.12 -e SERVER_NAME=web2 -v "$MNT" $IMG dotnet 'C:\lab\bin\web\web.dll' || exit 1
run docker run -d --name $P-probe --network $NET --ip 10.203.21.100 --dns $DNS_IP -v "$MNT" $IMG ping -t localhost || exit 1
for u in http://$DNS_IP:8053/stats http://10.203.21.11:8080/stats http://10.203.21.12:8080/stats; do
    ok=0
    for n in $(seq 1 30); do
        if docker exec $P-probe curl -s -f -m 3 $u > /dev/null 2>&1; then ok=1; break; fi
        sleep 1
    done
    log "ready $u: $ok"
    [ $ok = 1 ] || exit 1
done
for c in probe dns web1 web2; do
    run docker inspect $P-$c --format '{{.Name}} isolation={{.HostConfig.Isolation}} dns={{json .HostConfig.Dns}} ip={{range .NetworkSettings.Networks}}{{.IPAddress}} gw={{.Gateway}}{{end}} image={{.Config.Image}} user={{.Config.User}}'
done
log "probe container network and resolver configuration:"
probe_exec $P-probe ipconfig /all >> "$LOG"
probe_exec $P-probe netsh interface ipv4 show dnsservers >> "$LOG"
probe_exec $P-probe sc query dnscache >> "$LOG"

log "--- 4. preflight"
log "dnsd: $(probe_exec $P-probe curl -s -m 5 "http://$DNS_IP:8053/set?name=check.lab.test&ip=10.203.21.11")"
probe_exec -u ContainerAdministrator $P-probe ipconfig /flushdns >> "$LOG"
pre=$(probe_exec $P-probe curl -s -m 10 http://check.lab.test:8080/stats)
log "preflight: curl http://check.lab.test:8080/stats (name resolved by the container's DNS Client) -> $pre"
log "dnsd stats after the preflight: $(probe_exec $P-probe curl -s -m 5 http://$DNS_IP:8053/stats | tr '\n' ';')"
case "$pre" in server=web1*) ;; *) log "preflight failed: the probe was not run"; exit 1 ;; esac

# probe FILE [SCENARIO] [VAR=VALUE]: one probe run in the probe container, cache cleared before, listed after
probe() {
    file=$1; shift
    scen=""; envs="-e DNSPROBE_SCENARIO_PAUSE_MS=2000"
    for a in "$@"; do case "$a" in *=*) envs="$envs -e $a" ;; *) scen="$scen $a" ;; esac; done
    probe_exec -u ContainerAdministrator $P-probe ipconfig /flushdns | grep -v '^ *$' | sed 's/^/  /' >> "$LOG"
    log "=== probe$scen -> out/$file ($envs)"
    timeout 300 docker exec $envs $P-probe dotnet 'C:\lab\bin\dnsprobe\dnsprobe.dll' $scen > "$W/out/$file" 2>&1
    log "probe exit $?"
    sed 's/^/  | /' "$W/out/$file" | tr -d '\r' >> "$LOG"
    log "DNS Client cache in the probe container after this probe run (ipconfig /displaydns, lab.test entries):"
    probe_exec $P-probe ipconfig /displaydns | grep -A6 'lab.test' | grep -v '^ *$' | sed 's/^/  /' >> "$LOG"
    probe_exec -u ContainerAdministrator $P-probe ipconfig /flushdns > /dev/null
    log "dnsd check through the DNS Client after this probe run: curl http://check.lab.test:8080/stats -> $(probe_exec $P-probe curl -s -m 10 http://check.lab.test:8080/stats)"
}

log "--- 5. probe runs"
for i in $(seq 1 $PASSES); do
    log "##### pass $i of $PASSES"
    probe dnsprobe-wincontainer-pass$i.txt
    probe dnsprobe-wincontainer-pending-infinite-pass$i.txt pending-infinite DOTNET_SYSTEM_NET_HTTP_SOCKETSHTTPHANDLER_PENDINGCONNECTIONTIMEOUTONREQUESTCOMPLETION=-1
    probe dnsprobe-wincontainer-dns-direct-pass$i.txt dns-direct
done
log "probe runs finished"
