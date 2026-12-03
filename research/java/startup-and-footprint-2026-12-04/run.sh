#!/bin/sh
# T-119 lab. Runs inside eclipse-temurin:25-jdk; this folder is mounted at /lab.
# The jar and the AOT cache go to cache/ (git-ignored). At most 3 runs per configuration, interleaved.
set -u
cd /lab
O=${OUT:-out}
C=cache/build
rm -rf "$C" && mkdir -p "$C/classes" "$O"
{ java -version; echo "nproc=$(nproc)"; grep -E "MemTotal" /proc/meminfo; cat /sys/fs/cgroup/cpu.max 2>/dev/null | sed 's/^/cpu.max=/'; cat /sys/fs/cgroup/memory.max 2>/dev/null | sed 's/^/memory.max=/'; } > $O/00-env.txt 2>&1
javac -d "$C/classes" StartupApp.java > $O/01-build.txt 2>&1 && jar --create --file "$C/app.jar" -C "$C/classes" . >> $O/01-build.txt 2>&1
J="-cp $C/app.jar StartupApp"

# 1. Which archive each configuration uses
{ for o in "-Xshare:off" "" "-XX:AOTCache=$C/app.aot"; do echo "\$ java $o -version"; done; } > /dev/null
{ echo "\$ java -XX:AOTCacheOutput=$C/app.aot $J serve-once"; java -XX:AOTCacheOutput=$C/app.aot $J serve-once; echo "exit=$?"; ls -l "$C/app.aot" | awk '{print "app.aot bytes=" $5}'; } > $O/02-aot-train.txt 2>&1
for cfg in nocds cds aot; do
  case $cfg in nocds) o="-Xshare:off";; cds) o="";; aot) o="-XX:AOTCache=$C/app.aot";; esac
  { echo "\$ java $o -version"; java $o -version 2>&1;
    echo "\$ java $o -Xlog:class+load:file=/tmp/cl.txt $J serve-once"; java $o -Xlog:class+load:file=/tmp/cl.txt $J serve-once 2>&1;
    echo "classes loaded: $(wc -l < /tmp/cl.txt)";
    echo "from shared objects file: $(grep -c 'source: shared objects file' /tmp/cl.txt)";
    echo "from jrt:/ (runtime image): $(grep -c 'source: jrt:/' /tmp/cl.txt)";
    echo "from app.jar: $(grep -c 'source: file:' /tmp/cl.txt)"; } > $O/03-classload-$cfg.txt 2>&1
done
{ echo "\$ java -XX:AOTCache=$C/app.aot -XX:AOTMode=on -Xlog:aot $J serve-once"; java -XX:AOTCache=$C/app.aot -XX:AOTMode=on -Xlog:aot $J serve-once; echo "exit=$?"; } > $O/04-aot-log.txt 2>&1

# 2. Start-up: process launch to first HTTP response, wall clock measured by the shell
: > $O/05-startup-raw.txt
for i in 1 2 3; do
  for cfg in nocds cds aot; do
    case $cfg in nocds) o="-Xshare:off";; cds) o="";; aot) o="-XX:AOTCache=$C/app.aot";; esac
    t0=$(date +%s%N); line=$(java $o $J serve-once 2>&1); t1=$(date +%s%N)
    echo "cfg=$cfg run=$i wall_ms=$(( (t1 - t0) / 1000000 )) app: $line" >> $O/05-startup-raw.txt
  done
done

# 3. Heap after a fixed allocation, with and without compact object headers
: > $O/06-footprint-raw.txt
for i in 1 2 3; do
  for cfg in default coh; do
    case $cfg in default) o="";; coh) o="-XX:+UseCompactObjectHeaders";; esac
    java -Xms512m -Xmx512m $o $J footprint 2000000 > /tmp/fp.txt 2>&1 &
    p=$!
    for k in $(seq 1 100); do grep -q READY /tmp/fp.txt && break; sleep 0.2; done
    pid=$(sed -n 's/.*READY pid=\([0-9]*\).*/\1/p' /tmp/fp.txt)
    { echo "## cfg=$cfg run=$i options='-Xms512m -Xmx512m $o'"; cat /tmp/fp.txt; jcmd "$pid" GC.heap_info; } >> $O/06-footprint-raw.txt 2>&1
    kill $p; wait $p 2>/dev/null
  done
done
echo done
