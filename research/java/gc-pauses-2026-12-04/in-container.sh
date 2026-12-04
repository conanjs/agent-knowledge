#!/bin/sh
# One GC run inside eclipse-temurin:25-jdk (this folder mounted at /lab).
# in-container.sh <out-dir relative to /lab> <G1|ZGC> <seconds> [alloc MB/s, default 400] [heap size, default 1g]
# Same heap for both collectors: -Xms<heap> -Xmx<heap> -XX:+AlwaysPreTouch (default 1g, as in sets 1 and 2).
# Workload: 300 MB live set, 400 MB/s (or the 4th argument), 2 threads.
set -u
D=/lab/$1; GC=$2; SECS=$3; RATE=${4:-400}; HEAPSZ=${5:-1g}
case $GC in G1) FLAG=-XX:+UseG1GC ;; ZGC) FLAG=-XX:+UseZGC ;; *) echo "unknown collector $GC"; exit 2 ;; esac
HEAP="-Xms$HEAPSZ -Xmx$HEAPSZ -XX:+AlwaysPreTouch"
mkdir -p "$D" /tmp/b
{
  echo "collector=$GC flag=$FLAG heap=\"$HEAP\" seconds=$SECS allocMBps=$RATE"
  echo "nproc=$(nproc)"
  echo "cpu.max=$(cat /sys/fs/cgroup/cpu.max 2>&1)"
  echo "memory.max=$(cat /sys/fs/cgroup/memory.max 2>&1)"
  echo "thp.enabled=$(cat /sys/kernel/mm/transparent_hugepage/enabled 2>&1)"
  echo "thp.shmem_enabled=$(cat /sys/kernel/mm/transparent_hugepage/shmem_enabled 2>&1)"
  echo "kernel=$(uname -r)"
  echo "clk_tck=$(getconf CLK_TCK 2>&1)"
  java -version 2>&1
} > "$D/env.txt"
java $FLAG $HEAP -XX:+PrintFlagsFinal -version 2>/dev/null \
  | grep -E ' (UseG1GC|UseZGC|UseSerialGC|UseParallelGC|MaxGCPauseMillis|ParallelGCThreads|ConcGCThreads|MaxHeapSize|InitialHeapSize|AlwaysPreTouch|ActiveProcessorCount|SoftMaxHeapSize) ' > "$D/flags.txt"
javac -d /tmp/b /lab/GcLoad.java > "$D/javac.txt" 2>&1
cat /sys/fs/cgroup/cpu.stat > "$D/cgroup-cpu-before.txt"
java $FLAG $HEAP "-Xlog:gc*,safepoint:file=$D/gc.log:uptime,level,tags:filecount=0" \
  -cp /tmp/b GcLoad "$SECS" 300 "$RATE" 2 "$D" > "$D/stdout.txt" 2>&1
echo "exit=$?" >> "$D/stdout.txt"
cat /sys/fs/cgroup/cpu.stat > "$D/cgroup-cpu-after.txt"
# Added for set 3 (heap 2g): the container's peak memory and OOM events, to show the --memory limit was enough.
{
  echo "memory.max=$(cat /sys/fs/cgroup/memory.max 2>&1)"
  echo "memory.peak=$(cat /sys/fs/cgroup/memory.peak 2>&1)"
  cat /sys/fs/cgroup/memory.events 2>&1
} > "$D/cgroup-memory-after.txt"
