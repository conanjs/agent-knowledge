#!/usr/bin/env bash
# Container cases of the runbook: how the JVM sees a memory limit, and how to tell a Java
# OutOfMemoryError from a kernel OOM kill. Every container gets --memory=512m --memory-swap=512m
# (no swap). Prints PASS, FAIL or INFO per check; outputs stay under <work-dir>/<case>/.
# Usage: bash container.sh <image-ref> <new-work-dir>
#   Windows Git Bash: paths are converted with cygpath; container paths are kept as written.
# Reading the kernel log needs --cap-add SYSLOG on the dmesg container only.
set -uo pipefail
export MSYS_NO_PATHCONV=1
img=$1
work=$2
here=$(cd "$(dirname "$0")" && pwd)
if [[ -e $work ]]; then echo "work dir $work must not exist" >&2; exit 2; fi
mkdir -p "$work" && cd "$work" || exit 2
work=$PWD
host() { if command -v cygpath > /dev/null; then cygpath -m "$1"; else echo "$1"; fi; }
fails=0
pass() { echo "PASS $*"; }
fail() { echo "FAIL $*"; fails=$((fails + 1)); }
check() { local desc=$1; shift; if "$@"; then pass "$desc"; else fail "$desc"; fi; }
has() { grep -q -F -- "$2" "$1"; }
hasnt() { ! grep -q -F -- "$2" "$1"; }
hprof_ok() { [[ $(head -c 18 "$1") == "JAVA PROFILE 1.0.2" ]]; }
names=()
cleanup() { for n in "${names[@]}"; do docker rm -f "$n" > /dev/null 2>&1; done; }
trap cleanup EXIT
lim=(--memory=512m --memory-swap=512m)
# run <case> <java args...>: runs java in a fresh limited container with /work = <work>/<case>
run() {
  local c=$1; shift
  local n=r1203-r1-t116-$c
  names+=("$n")
  mkdir -p "$c"
  docker run --name "$n" "${lim[@]}" -v "$(host "$work/classes"):/app:ro" -v "$(host "$work/$c"):/work" -w /work \
    "$img" "$@" > "$c/out.txt" 2>&1
  echo "docker run exit=$?" >> "$c/out.txt"
  docker inspect --format 'Id={{.Id}} ExitCode={{.State.ExitCode}} OOMKilled={{.State.OOMKilled}}' "$n" > "$c/state.txt"
  docker rm "$n" > /dev/null
}
state() { tr ' ' '\n' < "$1/state.txt" | sed -n "s/^$2=//p"; }

echo "== environment"
docker version --format 'Docker server {{.Server.Version}} API {{.Server.APIVersion}}'
docker info --format 'Kernel {{.KernelVersion}} cgroup v{{.CgroupVersion}} CPUs {{.NCPU}} MemTotal {{.MemTotal}}'
docker image inspect --format '{{index .RepoDigests 0}}' "$img"
docker run --rm "$img" java -version 2>&1
docker run --rm -v "$(host "$here"):/src:ro" -v "$(host "$work"):/out" "$img" \
  javac --release 21 -d /out/classes /src/LeakLab.java /src/HangLab.java /src/NativeLab.java || exit 2

echo "== A what the JVM sees under --memory=512m"
mkdir A-limits
docker run --rm "${lim[@]}" "$img" java -XshowSettings:system -version > A-limits/settings.txt 2>&1
check "Provider: cgroupv2" has A-limits/settings.txt "Provider: cgroupv2"
check "Memory Limit: 512.00M" has A-limits/settings.txt "Memory Limit: 512.00M"
for pct in default 75 100; do
  opt=(); [[ $pct != default ]] && opt=(-XX:MaxRAMPercentage=$pct)
  docker run --rm "${lim[@]}" "$img" java "${opt[@]}" -XX:+PrintFlagsFinal -version 2> /dev/null \
    | grep -E ' (MaxHeapSize|MaxRAMPercentage|UseSerialGC|UseG1GC) ' > "A-limits/flags-$pct.txt"
done
mhs() { awk '$2 == "MaxHeapSize" {print $4}' "A-limits/flags-$1.txt"; }
check "MaxHeapSize default = 134217728 (25% of 512 MiB), got $(mhs default)" test "$(mhs default)" = 134217728
check "MaxHeapSize at 75% = 402653184, got $(mhs 75)" test "$(mhs 75)" = 402653184
check "MaxHeapSize at 100% = 536870912, got $(mhs 100)" test "$(mhs 100)" = 536870912
check "Serial collector chosen by ergonomics" grep -q -E 'UseSerialGC += true .*\{ergonomic\}' A-limits/flags-default.txt

echo "== B heap leak, default heap: a Java OutOfMemoryError inside the limit"
run B-heap-default java -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/work -XX:+ExitOnOutOfMemoryError -cp /app LeakLab /work 0
check "Terminating due to java.lang.OutOfMemoryError: Java heap space" has B-heap-default/out.txt "Terminating due to java.lang.OutOfMemoryError: Java heap space"
check "ExitCode 3" test "$(state B-heap-default ExitCode)" = 3
check "OOMKilled false" test "$(state B-heap-default OOMKilled)" = false
check "heap dump reached the host through the bind mount" hprof_ok B-heap-default/java_pid1.hprof
rm -f B-heap-default/java_pid1.hprof

echo "== C heap leak at -XX:MaxRAMPercentage=75 and =100 (no dump)"
run C-heap-75 java -XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError -cp /app LeakLab /work 0
check "75%: ExitCode 3, OOMKilled false" test "$(state C-heap-75 ExitCode) $(state C-heap-75 OOMKilled)" = "3 false"
run C-heap-100 java -XX:MaxRAMPercentage=100 -XX:+ExitOnOutOfMemoryError -cp /app LeakLab /work 0
echo "INFO 100%: ExitCode $(state C-heap-100 ExitCode), OOMKilled $(state C-heap-100 OOMKilled), last line: $(grep -v 'docker run exit' C-heap-100/out.txt | tail -1)"

echo "== D heap leak with -Xmx1g above the 512 MiB limit"
run D-heap-1g java -Xmx1g -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/work -XX:+ExitOnOutOfMemoryError -cp /app LeakLab /work 0
check "ExitCode 137" test "$(state D-heap-1g ExitCode)" = 137
check "OOMKilled true" test "$(state D-heap-1g OOMKilled)" = true
check "no OutOfMemoryError line" hasnt D-heap-1g/out.txt "OutOfMemoryError"
check "no heap dump file" test -z "$(find D-heap-1g -name '*.hprof')"

echo "== E 768 MiB of direct buffers with a 64 MiB heap"
run E-direct java -Xmx64m -XX:MaxDirectMemorySize=1g -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/work -XX:+ExitOnOutOfMemoryError -cp /app NativeLab /work 768 false
check "ExitCode 137" test "$(state E-direct ExitCode)" = 137
check "OOMKilled true" test "$(state E-direct OOMKilled)" = true
echo "INFO last progress line: $(grep 'direct MiB=' E-direct/out.txt | tail -1)"

echo "== F docker kill -s KILL (no memory pressure)"
mkdir F-kill
names+=(r1203-r1-t116-F-kill)
docker run -d --name r1203-r1-t116-F-kill "$img" sleep 300 > /dev/null
docker kill -s KILL r1203-r1-t116-F-kill > /dev/null
docker wait r1203-r1-t116-F-kill > /dev/null
docker inspect --format 'Id={{.Id}} ExitCode={{.State.ExitCode}} OOMKilled={{.State.OOMKilled}}' r1203-r1-t116-F-kill > F-kill/state.txt
docker rm r1203-r1-t116-F-kill > /dev/null
check "ExitCode 137 with OOMKilled false" test "$(state F-kill ExitCode) $(state F-kill OOMKilled)" = "137 false"

echo "== G java OOM-killed under a shell that survives"
run G-wrapper sh -c 'java -Xmx64m -XX:MaxDirectMemorySize=1g -cp /app NativeLab /work 768 false > /work/java.txt 2>&1; echo "java exit=$?"; cat /sys/fs/cgroup/memory.events'
check "the shell saw java exit=137" has G-wrapper/out.txt "java exit=137"
check "memory.events oom_kill 1" grep -q -x 'oom_kill 1' G-wrapper/out.txt
check "container ExitCode 0 yet OOMKilled true" test "$(state G-wrapper ExitCode) $(state G-wrapper OOMKilled)" = "0 true"

echo "== H jcmd inside a running container: heap vs direct memory"
mkdir H-exec
n=r1203-r1-t116-H-exec
names+=("$n")
docker run -d --name "$n" "${lim[@]}" -v "$(host "$work/classes"):/app:ro" -w /tmp "$img" \
  java -Xmx64m -XX:MaxDirectMemorySize=1g -XX:NativeMemoryTracking=summary -cp /app NativeLab /tmp 256 true > /dev/null
for ((i = 0; i < 300; i++)); do docker logs "$n" 2>&1 | grep -q BEFORE && break; sleep 0.2; done
docker exec "$n" jcmd -l > H-exec/jcmd-l.txt
docker exec "$n" jcmd 1 VM.native_memory baseline > H-exec/baseline.txt
docker exec "$n" touch /tmp/go1
for ((i = 0; i < 300; i++)); do docker logs "$n" 2>&1 | grep -q ALLOCATED && break; sleep 0.2; done
docker exec "$n" jcmd 1 VM.native_memory summary.diff scale=MB > H-exec/summary-diff.txt
docker exec "$n" jcmd 1 GC.heap_info > H-exec/heap-info.txt
docker exec "$n" cat /sys/fs/cgroup/memory.current > H-exec/memory-current.txt
docker stats --no-stream --format '{{.MemUsage}}' "$n" > H-exec/stats.txt
docker exec "$n" touch /tmp/go2
docker wait "$n" > H-exec/exit.txt
docker rm "$n" > /dev/null
check "jcmd -l inside the container shows the app as pid 1" grep -q -E '^1 NativeLab' H-exec/jcmd-l.txt
check "NMT Other grew by +256MB committed" grep -q -E '^- +Other \(reserved=[0-9]+MB \+256MB, committed=[0-9]+MB \+256MB\)' H-exec/summary-diff.txt
echo "INFO Java Heap line: $(grep 'Java Heap' H-exec/summary-diff.txt | sed 's/^ *//')"
echo "INFO memory.current bytes: $(cat H-exec/memory-current.txt); docker stats: $(cat H-exec/stats.txt)"

echo "== I kernel log for the -Xmx1g container"
id=$(state D-heap-1g Id)
check "container Id parsed (${#id} hex digits)" test "${#id}" = 64
mkdir I-dmesg
docker run --rm "$img" dmesg > I-dmesg/no-cap.txt 2>&1
check "without CAP_SYSLOG: dmesg: read kernel buffer failed: Operation not permitted" has I-dmesg/no-cap.txt "dmesg: read kernel buffer failed: Operation not permitted"
docker run --rm --cap-add SYSLOG "$img" dmesg > I-dmesg/all.txt 2>&1
# the oom-kill line names the container's cgroup; the kernel prints the "Killed process" line next
awk -v id="$id" 'next_one { print; next_one = 0 } index($0, id) && /oom-kill:/ { print; next_one = 1 }' I-dmesg/all.txt > I-dmesg/lines.txt
check "exactly 2 kernel lines for this container" test "$(wc -l < I-dmesg/lines.txt)" = 2
check "dmesg oom-kill line names the container's cgroup and task=java" grep -q -E "oom-kill:constraint=CONSTRAINT_MEMCG.*$id.*task=java" I-dmesg/lines.txt
check "dmesg says Memory cgroup out of memory: Killed process ... (java)" grep -q -E 'Memory cgroup out of memory: Killed process [0-9]+ \(java\)' I-dmesg/lines.txt
rm -f I-dmesg/all.txt

echo "== result: $fails failed check(s)"
exit $((fails > 0))
