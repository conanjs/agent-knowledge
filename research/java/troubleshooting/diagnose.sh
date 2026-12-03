#!/usr/bin/env bash
# Runs every in-process case of the leak, hang and OutOfMemoryError runbook against one JDK and
# asserts the lines the runbook tells a reader to look for. Prints PASS, FAIL or INFO per check and
# keeps every tool output under <work-dir>/<case>/. Heap dumps are checked, then deleted.
# Usage: bash diagnose.sh <jdk-bin-dir> <new-work-dir>
#   Windows (Git Bash): bash diagnose.sh "$JAVA_HOME/bin" "$TEMP/leaks"
#   Linux container:    bash /src/diagnose.sh /opt/java/openjdk/bin /work/run
# No timing is measured; waits only poll for a line in a log.
set -uo pipefail
bin=$1
work=$2
here=$(cd "$(dirname "$0")" && pwd)
if [[ -e $work ]]; then echo "work dir $work must not exist" >&2; exit 2; fi
mkdir -p "$work" && cd "$work" || exit 2
fails=0
pass() { echo "PASS $*"; }
fail() { echo "FAIL $*"; fails=$((fails + 1)); }
check() { local desc=$1; shift; if "$@"; then pass "$desc"; else fail "$desc"; fi; }
has() { grep -q -F -- "$2" "$1"; }
hasnt() { ! grep -q -F -- "$2" "$1"; }
count() { grep -c -F -- "$2" "$1"; }
wait_for() { # file, fixed string; up to 60 s
  local i
  for ((i = 0; i < 600; i++)); do
    if [[ -f $1 ]] && grep -q -F -- "$2" "$1"; then return 0; fi
    sleep 0.1
  done
  echo "timeout waiting for '$2' in $1" >&2
  return 1
}
pid_of() { sed -n 's/.*pid=\([0-9][0-9]*\).*/\1/p' "$1" | head -1; }
owner_listed() { grep -A1 "Locked ownable synchronizers" "$1" | grep -q -F 'ReentrantLock$NonfairSync'; }
both() { grep -q -F -- "$2" "$1" && grep -q -F -- "$3" "$1"; }
hprof_ok() { [[ $(head -c 18 "$1") == "JAVA PROFILE 1.0.2" ]]; }

echo "== environment"
uname -srm
"$bin/java" -version 2>&1
"$bin/javac" --release 21 -d classes "$here/LeakLab.java" "$here/HangLab.java" "$here/NativeLab.java" || exit 2
cp="$PWD/classes"

echo "== 1 heap histogram twice, jmap, JFR old-object sample, live heap dump"
mkdir 1-histogram && cd 1-histogram || exit 2
"$bin/java" -Xmx64m -XX:StartFlightRecording=settings=profile -cp "$cp" LeakLab . 2 > app.txt 2>&1 &
app=$!
wait_for app.txt "PAUSED round=1"
pid=$(pid_of app.txt)
"$bin/jcmd" "$pid" GC.class_histogram > histo-1.txt
touch go1
wait_for app.txt "PAUSED round=2"
"$bin/jcmd" "$pid" GC.class_histogram > histo-2.txt
"$bin/jmap" -histo:live "$pid" > jmap-histo-2.txt
"$bin/jcmd" "$pid" help JFR.dump > help-jfr-dump.txt
"$bin/jcmd" "$pid" JFR.dump filename=singular.jfr path-to-gc-root=true > jfr-dump-singular.txt 2>&1
echo "jcmd exit=$?" >> jfr-dump-singular.txt
"$bin/jcmd" "$pid" JFR.dump filename=leak.jfr path-to-gc-roots=true > jfr-dump.txt
"$bin/jcmd" "$pid" GC.heap_info > heap-info.txt
"$bin/jcmd" "$pid" GC.heap_dump live.hprof > heap-dump.txt
"$bin/jfr" print --events jdk.OldObjectSample leak.jfr > old-object-samples.txt
touch go2
wait "$app"
echo "app exit=$?" >> app.txt
s1=$(awk '$4 == "LeakLab$Session" {print $2}' histo-1.txt)
s2=$(awk '$4 == "LeakLab$Session" {print $2}' histo-2.txt)
check "histogram 1 counts 10000 LeakLab\$Session (got $s1)" test "$s1" = 10000
check "histogram 2 counts 20000 LeakLab\$Session (got $s2)" test "$s2" = 20000
check "histogram 2 rank 1 by bytes is [B" test "$(awk '$1 == "1:" {print $4}' histo-2.txt)" = "[B"
check "jmap -histo:live counts 20000 LeakLab\$Session" test "$(awk '$4 == "LeakLab$Session" {print $2}' jmap-histo-2.txt)" = 20000
check "jcmd help JFR.dump lists path-to-gc-roots" has help-jfr-dump.txt "path-to-gc-roots"
check "the singular path-to-gc-root is rejected" has jfr-dump-singular.txt "Unknown argument 'path-to-gc-root' in diagnostic command."
check "and no recording is written for it" test ! -e singular.jfr
echo "INFO jcmd exit code after the rejected option: $(sed -n 's/^jcmd exit=//p' jfr-dump-singular.txt)"
chains=$(count old-object-samples.txt "SESSIONS : java.lang.Class Class Name: LeakLab")
check "OldObjectSample events with a path through LeakLab.SESSIONS: $chains (>0)" test "$chains" -gt 0
check "OldObjectSample allocation stack names LeakLab.main" has old-object-samples.txt "LeakLab.main(String[])"
check "GC.heap_dump wrote an HPROF file" hprof_ok live.hprof
echo "INFO live heap dump bytes: $(wc -c < live.hprof)"
rm -f live.hprof
cd ..

echo "== 2 heap OutOfMemoryError with -XX:+HeapDumpOnOutOfMemoryError"
mkdir 2-heap-oom && cd 2-heap-oom || exit 2
"$bin/java" -Xmx64m -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=. -cp "$cp" LeakLab . 0 > app.txt 2>&1
code=$?
echo "app exit=$code" >> app.txt
pid=$(pid_of app.txt)
check "message names Java heap space" has app.txt "java.lang.OutOfMemoryError: Java heap space"
check "VM printed Dumping heap to" has app.txt "Dumping heap to"
check "VM printed Heap dump file created" has app.txt "Heap dump file created"
check "dump java_pid$pid.hprof exists and is HPROF" hprof_ok "java_pid$pid.hprof"
check "exit code 1 (uncaught error in main), got $code" test "$code" = 1
rm -f ./*.hprof
cd ..

echo "== 3 the same with -XX:+ExitOnOutOfMemoryError"
mkdir 3-exit-on-oom && cd 3-exit-on-oom || exit 2
"$bin/java" -Xmx64m -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=. -XX:+ExitOnOutOfMemoryError -cp "$cp" LeakLab . 0 > app.txt 2>&1
code=$?
echo "app exit=$code" >> app.txt
pid=$(pid_of app.txt)
check "VM printed Terminating due to java.lang.OutOfMemoryError: Java heap space" has app.txt "Terminating due to java.lang.OutOfMemoryError: Java heap space"
check "heap dump still written first" hprof_ok "java_pid$pid.hprof"
check "exit code 3, got $code" test "$code" = 3
rm -f ./*.hprof
cd ..

echo "== 4 JFR started at launch, then a heap OutOfMemoryError"
mkdir 4-jfr-after-oom && cd 4-jfr-after-oom || exit 2
mkdir recordings
"$bin/java" -Xmx64m -XX:StartFlightRecording=dumponexit=true,filename=recordings -cp "$cp" LeakLab . 0 > app.txt 2>&1
echo "app exit=$?" >> app.txt
n=$(find recordings -name '*.jfr' | wc -l)
full=$(find recordings -name '*.jfr' -size +0 | wc -l)
echo "INFO recordings written after the OutOfMemoryError with dumponexit=true: $n, of which non-empty: $full"
for f in recordings/*.jfr; do
  [[ -e $f ]] || continue
  echo "INFO $f is $(wc -c < "$f") bytes; jfr summary says: $("$bin/jfr" summary "$f" 2>&1 | head -1)"
done
cd ..

echo "== 5 direct-buffer OutOfMemoryError with the same flags"
mkdir 5-direct-oom && cd 5-direct-oom || exit 2
"$bin/java" -Xmx64m -XX:MaxDirectMemorySize=32m -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=. -XX:+ExitOnOutOfMemoryError -cp "$cp" NativeLab . 64 false > app.txt 2>&1
code=$?
echo "app exit=$code" >> app.txt
check "message names direct buffer memory and the limit" has app.txt "Cannot reserve 1048576 bytes of direct buffer memory (allocated: 33554432, limit: 33554432)"
check "thrown from java.nio.Bits.reserveMemory" has app.txt "at java.base/java.nio.Bits.reserveMemory"
check "no heap dump" hasnt app.txt "Dumping heap"
check "no Terminating due to line" hasnt app.txt "Terminating due to"
check "exit code 1, got $code" test "$code" = 1
check "no .hprof file" test -z "$(find . -name '*.hprof')"
cd ..

echo "== 6 Native Memory Tracking around 64 MiB of direct buffers"
mkdir 6-nmt && cd 6-nmt || exit 2
"$bin/java" -Xmx64m -XX:MaxDirectMemorySize=128m -XX:NativeMemoryTracking=summary -cp "$cp" NativeLab . 64 true > app.txt 2>&1 &
app=$!
wait_for app.txt "BEFORE"
pid=$(pid_of app.txt)
"$bin/jcmd" "$pid" VM.native_memory baseline > baseline.txt
"$bin/jcmd" "$pid" VM.native_memory summary scale=MB > summary-before.txt
touch go1
wait_for app.txt "ALLOCATED"
"$bin/jcmd" "$pid" VM.native_memory summary scale=MB > summary-after.txt
"$bin/jcmd" "$pid" VM.native_memory summary.diff scale=MB > summary-diff.txt
"$bin/jcmd" "$pid" GC.heap_info > heap-info.txt
touch go2
wait "$app"
echo "app exit=$?" >> app.txt
grown=$(grep -E '^- .*committed=[0-9]+MB \+64MB' summary-diff.txt | sed -E 's/^- *([^(]*[^ (]) *\(.*/\1/')
check "exactly one NMT category grew by +64MB committed: '$grown'" test "$(printf '%s\n' "$grown" | grep -c .)" = 1
check "Java Heap reserved=64MB" grep -q -E 'Java Heap \(reserved=64MB' summary-after.txt
check "NMT total committed grew by +64MB" grep -q -E '^Total: reserved=[0-9]+MB \+64MB, committed=[0-9]+MB \+64MB' summary-diff.txt
cd ..

echo "== 7 two deadlocks: monitors and ReentrantLocks"
mkdir 7-deadlock && cd 7-deadlock || exit 2
"$bin/java" -cp "$cp" HangLab . deadlock > app.txt 2>&1 &
app=$!
wait_for app.txt "READY"
pid=$(pid_of app.txt)
"$bin/jcmd" "$pid" Thread.print > thread-print.txt
"$bin/jcmd" "$pid" Thread.print -l > thread-print-l.txt
"$bin/jstack" -l "$pid" > jstack-l.txt
touch stop
wait "$app"
check "Thread.print reports Found 2 deadlocks." has thread-print.txt "Found 2 deadlocks."
check "two 'Found one Java-level deadlock' blocks" test "$(count thread-print.txt "Found one Java-level deadlock:")" = 2
check "monitor cycle names the lock class" has thread-print.txt "a HangLab\$StockLock),"
check "ReentrantLock cycle shown as ownable synchronizer" has thread-print.txt "waiting for ownable synchronizer"
check "plain Thread.print has no 'Locked ownable synchronizers' sections" hasnt thread-print.txt "Locked ownable synchronizers"
check "-l lists the ReentrantLock each thread holds" owner_listed thread-print-l.txt
check "jstack -l reports the same Found 2 deadlocks." has jstack-l.txt "Found 2 deadlocks."
cd ..

echo "== 8 thread-pool starvation (no lock cycle)"
mkdir 8-starvation && cd 8-starvation || exit 2
"$bin/java" -cp "$cp" HangLab . starvation > app.txt 2>&1 &
app=$!
wait_for app.txt "READY"
pid=$(pid_of app.txt)
"$bin/jcmd" "$pid" Thread.print -l > dump-1.txt
sleep 2
"$bin/jcmd" "$pid" Thread.print -l > dump-2.txt
touch stop
wait "$app"
check "app saw 0 of 2 outer tasks done and 2 queued" has app.txt "outerTasks=2 done=0 queued=2"
check "no deadlock reported" hasnt dump-1.txt "deadlock"
for t in orders-pool-1 orders-pool-2; do
  sed -n "/^\"$t\"/,/^\$/p" dump-1.txt | sed -E 's/(cpu|elapsed)=[^ ]*//g' > "$t-1.txt"
  sed -n "/^\"$t\"/,/^\$/p" dump-2.txt | sed -E 's/(cpu|elapsed)=[^ ]*//g' > "$t-2.txt"
  check "$t is WAITING (parking) in FutureTask.get" both "$t-1.txt" "WAITING (parking)" "FutureTask.get"
  check "$t has the same stack in both dumps" cmp -s "$t-1.txt" "$t-2.txt"
done
cd ..

echo "== 9 virtual threads in the two thread dumps"
mkdir 9-virtual && cd 9-virtual || exit 2
"$bin/java" -cp "$cp" HangLab . virtual > app.txt 2>&1 &
app=$!
wait_for app.txt "READY"
pid=$(pid_of app.txt)
"$bin/jcmd" "$pid" Thread.print > thread-print.txt
"$bin/jcmd" "$pid" Thread.dump_to_file -format=json threads.json > dump-to-file.txt
"$bin/jcmd" "$pid" help Thread.dump_to_file > help-dump-to-file.txt
touch stop
wait "$app"
check "Thread.print lists 0 of the 200 virtual threads" test "$(count thread-print.txt '"vt-request-')" = 0
check "Thread.dump_to_file JSON lists all 200" test "$(count threads.json '"vt-request-')" = 200
echo "INFO JSON lines with a \"state\" field: $(count threads.json '"state":'), with \"parkBlocker\": $(count threads.json '"parkBlocker":')"
cd ..

echo "== result: $fails failed check(s)"
exit $((fails > 0))
