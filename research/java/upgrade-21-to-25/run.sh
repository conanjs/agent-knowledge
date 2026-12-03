#!/usr/bin/env bash
# Runs every per-JDK check of the JDK 21 -> 25 upgrade lab against one JDK and writes one file per
# check under <work-dir>: each command is echoed as "$ ..." (JDK path left out), then its stdout and
# stderr, then "exit=<code>". The same script runs natively (Git Bash on Windows) and in a Linux
# container. No timing is measured: the only waits are a 3-second liveness bound in the pinning check
# and short polls for jstat and the CPU-time sampler.
# Usage: bash run.sh <jdk-bin-dir> <new-work-dir>
#   Windows (Git Bash): bash run.sh "$JDK/bin" "D:/labs/run-win-25"
#   Linux container:    bash /src/run.sh /opt/java/openjdk/bin /work/run
set -uo pipefail
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
bin=$1
work=$2
here=$(cd "$(dirname "$0")" && pwd)
host() { if command -v cygpath > /dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
if [[ -e $work ]]; then echo "work dir $work must not exist" >&2; exit 2; fi
mkdir -p "$work" && cd "$work" || exit 2
src=$(host "$here")
jhome=$(cd "$bin/.." && pwd)
# rec <file> <command...>: append the command line, its output and its exit code to <file>
rec() {
  local f=$1; shift
  local shown=("${1#"$bin"/}" "${@:2}")
  shown=("${shown[@]/#$jhome/<jdk>}")
  { printf '$'; printf ' %s' "${shown[@]}"; printf '\n'; "$@" 2>&1; echo "exit=$?"; echo; } >> "$f"
}
# recg <file> <regex> <command...>: like rec, but keeps only the output lines that match <regex>
recg() {
  local f=$1 re=$2; shift 2
  local shown=("${1#"$bin"/}" "${@:2}")
  { printf '$'; printf ' %s' "${shown[@]}"; printf " | grep -E '%s'\n" "$re"; "$@" 2>&1 | grep -E -- "$re"; echo "exit=${PIPESTATUS[0]}"; echo; } >> "$f"
}
J="$bin/java"
JC="$bin/javac"
feature=$("$J" -XshowSettings:properties -version 2>&1 | sed -n 's/^ *java.specification.version = //p' | tr -d '\r')
echo "JDK feature release: $feature"

echo "== 00 environment and build"
f=00-env.txt
rec $f "$J" -version
rec $f "$JC" -version
rec $f "$JC" --release 21 -Xlint:all -d classes "$src/UpgradeLab.java"
# The same source compiled against the JDK's own API: methods removed after 21 no longer compile.
rec $f "$JC" --release "$feature" -Xlint:removal -d classes-own "$src/UpgradeLab.java"
rec $f "$J" -cp classes UpgradeLab env
rec $f ls "$jhome"
for d in "$jhome/lib/server" "$jhome/bin/server"; do [[ -d $d ]] && rec $f ls "$d"; done

echo "== 01 launch options a JDK 21 service may carry"
f=01-flags.txt
while IFS= read -r line; do
  [[ -z $line || $line == \#* ]] && continue
  read -r -a opts <<< "$line"
  rec $f "$J" "${opts[@]}" -cp classes UpgradeLab noop
done << 'EOF'
-Xshare:auto
-Djava.security.manager=allow
-Djava.security.manager
-Djava.security.manager=disallow
-XX:+UseZGC
-XX:+UseZGC -XX:+ZGenerational
-XX:+UseZGC -XX:-ZGenerational
-XX:+UseShenandoahGC -XX:ShenandoahGCMode=generational
-XX:+UseCompactObjectHeaders
-XX:+UnlockExperimentalVMOptions -XX:+UseCompactObjectHeaders
-XX:AOTCache=missing.aot
--sun-misc-unsafe-memory-access=allow
--enable-native-access=ALL-UNNAMED
--illegal-native-access=allow
-Djava.locale.providers=COMPAT
-Djava.locale.providers=COMPAT,CLDR
-Djdk.tracePinnedThreads=full
--finalization=disabled
-XX:+EnableDynamicAgentLoading
-XX:+AlwaysActAsServerClassMachine
-XX:+UseContainerSupport
-XX:-UseBiasedLocking
-XX:LockingMode=2
-XX:-UseCompressedClassPointers
-XX:PerfDataSamplingInterval=100
-XX:+PrintGC
-XX:MaxPermSize=256m
-Xverify:none
-Xdebug
-Xnoagent
-verbosegc
EOF

echo "== 02 Security Manager"
f=02-sm.txt
rec $f "$J" -cp classes UpgradeLab sm
rec $f "$J" -Djava.security.manager=allow -cp classes UpgradeLab sm
rec $f "$J" -Djava.security.manager -cp classes UpgradeLab sm

echo "== 03 Subject.getSubject and Subject.current"
f=03-subject.txt
rec $f "$J" -cp classes UpgradeLab subject
rec $f "$J" -Djava.security.manager=allow -cp classes UpgradeLab subject

echo "== 04 sun.misc.Unsafe memory access"
f=04-unsafe.txt
rec $f "$J" -cp classes UpgradeLab unsafe
rec $f "$J" --sun-misc-unsafe-memory-access=allow -cp classes UpgradeLab unsafe
rec $f "$J" --sun-misc-unsafe-memory-access=deny -cp classes UpgradeLab unsafe

echo "== 05 JNI library loading"
f=05-jni.txt
rec $f "$J" -cp classes UpgradeLab jni
rec $f "$J" --enable-native-access=ALL-UNNAMED -cp classes UpgradeLab jni
rec $f "$J" --illegal-native-access=deny -cp classes UpgradeLab jni

echo "== 06 virtual threads blocking inside synchronized"
f=06-pinning.txt
one=(-Djdk.virtualThreadScheduler.parallelism=1 -Djdk.virtualThreadScheduler.maxPoolSize=1)
rec $f "$J" "${one[@]}" -Djdk.tracePinnedThreads=short -cp classes UpgradeLab pinning
rec $f "$J" "${one[@]}" -cp classes UpgradeLab pinning-lock
rec $f "$J" "${one[@]}" -XX:StartFlightRecording:filename=pin.jfr -cp classes UpgradeLab pinning
recg $f 'jdk.VirtualThreadPinned' "$bin/jfr" summary pin.jfr

echo "== 07 CompletableFuture default executor"
f=07-cf.txt
for n in 1 2 4; do rec $f "$J" -XX:ActiveProcessorCount=$n -cp classes UpgradeLab cf; done

echo "== 08 Socket.connect failure"
rec 08-socket.txt "$J" -cp classes UpgradeLab socket

echo "== 09 java.io.File"
f=09-file.txt
mkdir f1 f2
rec $f "$J" -cp classes UpgradeLab file f1
rec $f "$J" -Djdk.io.File.allowDeleteReadOnlyFiles=true -cp classes UpgradeLab file f2

echo "== 10 time zones"
f=10-tz.txt
rec $f "$J" -cp classes UpgradeLab tz
rec $f "$J" -Dsun.timezone.ids.oldmapping=true -cp classes UpgradeLab tz

echo "== 11 locale data"
f=11-locale.txt
rec $f "$J" -cp classes UpgradeLab locale
rec $f "$J" -Djava.locale.providers=COMPAT -cp classes UpgradeLab locale

echo "== 12 removed Thread methods"
rec 12-removed.txt "$J" -cp classes UpgradeLab removed

echo "== 13 finalization"
f=13-finalize.txt
rec $f "$J" -cp classes UpgradeLab finalize
rec $f "$J" --finalization=disabled -cp classes UpgradeLab finalize

echo "== 14 TLS defaults and exception messages"
rec 14-tls.txt "$J" -cp classes UpgradeLab tls

echo "== 15 jstat heap counters (PerfData)"
f=15-jstat.txt
for gc in -XX:+UseSerialGC -XX:+UseG1GC; do
  d=jstat-${gc#-XX:+Use}
  mkdir -p "$d"
  "$J" $gc -Xmx64m -cp classes UpgradeLab alloc "$d" > "$d/app.txt" 2>&1 &
  app=$!
  for ((i = 0; i < 300; i++)); do grep -q READY "$d/app.txt" 2> /dev/null && break; sleep 0.1; done
  pid=$(sed -n 's/.*pid=\([0-9]*\).*/\1/p' "$d/app.txt" | head -1)
  echo "# $gc, allocating; three samples one second apart" >> $f
  for s in 1 2 3; do sleep 1; rec $f "$bin/jstat" -gc "$pid"; done
  touch "$d/stop"
  wait $app
done

echo "== 16 JFR defaults and new events"
f=16-jfr.txt
rec $f "$J" -XX:StartFlightRecording:filename=ex.jfr -cp classes UpgradeLab exceptions
recg $f 'jdk.JavaExceptionThrow|jdk.JavaErrorThrow' "$bin/jfr" summary ex.jfr
for ev in jdk.FileRead jdk.SocketRead jdk.JavaExceptionThrow; do
  echo "# $ev in lib/jfr/default.jfc" >> $f
  sed -n "/<event name=\"$ev\">/,/<\/event>/p" "$jhome/lib/jfr/default.jfc" | tr -d '\r' >> $f
done
rec $f "$J" "-XX:StartFlightRecording:method-timing=UpgradeLab::work,filename=mt.jfr" -cp classes UpgradeLab work
recg $f 'method = |invocations = ' "$bin/jfr" print --events jdk.MethodTiming mt.jfr
rec $f "$J" "-XX:StartFlightRecording:jdk.CPUTimeSample#enabled=true,filename=cpu.jfr" -cp classes UpgradeLab spin
if [[ -f cpu.jfr ]]; then recg $f 'jdk.CPUTimeSample' "$bin/jfr" summary cpu.jfr; fi

echo "== 17 CDS and the AOT cache"
f=17-aot.txt
"$bin/jar" --create --file app.jar --main-class UpgradeLab -C classes .
rec $f "$J" -XX:ArchiveClassesAtExit=dyn.jsa -cp app.jar UpgradeLab work
rec $f "$J" -XX:SharedArchiveFile=dyn.jsa -Xlog:class+load:file=dyn-load.txt -cp app.jar UpgradeLab work
echo "# class-load lines for UpgradeLab from the dynamic archive run:" >> $f
grep -E 'UpgradeLab ' dyn-load.txt | sed 's/^\[[^]]*\]//' >> $f
rec $f "$J" -XX:AOTCacheOutput=app.aot -cp app.jar UpgradeLab work
rec $f "$J" -XX:AOTCache=app.aot -XX:AOTMode=on -Xlog:class+load:file=aot-load.txt -cp app.jar UpgradeLab work
echo "# class-load lines for UpgradeLab from the AOT cache run:" >> $f
grep -E 'UpgradeLab ' aot-load.txt 2> /dev/null | sed 's/^\[[^]]*\]//' >> $f
rec $f "$J" -XX:AOTCache=app.aot -XX:AOTMode=on -cp classes UpgradeLab work
rec $f "$J" -XX:AOTCache=app.aot -cp classes UpgradeLab work

echo "== 18 jlink"
f=18-jlink.txt
rec $f ls "$jhome/jmods"
"$bin/jlink" --help > jlink-help.txt 2>&1
echo "# jlink --help, last lines:" >> $f
tail -3 jlink-help.txt | tr -d '\r' >> $f
rec $f "$bin/jlink" --add-modules java.base --output rt-base
rec $f "rt-base/bin/java" -version
rec $f "$bin/jlink" --add-modules jdk.jlink --output rt-jlink

echo "== 19 jdeps and jdeprscan on the lab jar"
f=19-jdeps.txt
rec $f "$bin/jdeps" --jdk-internals app.jar
rec $f "$bin/jdeprscan" --for-removal app.jar

echo "== 20 annotation processor found on the class path"
f=20-proc.txt
mkdir -p proc-classes/META-INF/services
cp "$here/processor/javax.annotation.processing.Processor" proc-classes/META-INF/services/
"$JC" --release 21 -d proc-classes "$src/processor/LabProcessor.java"
"$bin/jar" --create --file proc.jar -C proc-classes .
rec $f "$JC" -cp proc.jar -d p1 "$src/processor/Plain.java"
rec $f "$JC" -proc:full -cp proc.jar -d p2 "$src/processor/Plain.java"

echo "== 21 Java 25 language and library features"
f=21-features.txt
rec $f "$JC" -d feat "$src/features/Features25.java"
[[ -f feat/Features25.class ]] && rec $f "$J" -cp feat Features25
rec $f "$J" "$src/features/Compact.java"
rec $f "$J" "$src/features/Compact21.java"
rec $f "$J" --enable-preview --source "$feature" "$src/features/Compact21.java"

echo "== 22 preview features of JDK 21"
f=22-preview.txt
rec $f "$JC" --release 21 --enable-preview -d pv "$src/preview21/ScopedValue21.java" "$src/preview21/StringTemplate21.java"
rec $f "$JC" -d pv-own "$src/preview21/ScopedValue21.java"
rec $f "$JC" -d pv-own "$src/preview21/StringTemplate21.java"
if [[ -f pv/StringTemplate21.class ]]; then
  rec $f "$J" --enable-preview -cp pv StringTemplate21
  rec $f "$J" --enable-preview -cp pv ScopedValue21
  rec $f "$J" -cp pv StringTemplate21
fi

echo "== 23 service-practices fixtures (plain Java part)"
f=23-fixtures.txt
sp="$src/../service-practices"
rec $f "$JC" --release 21 -d sp "$sp/PracticesLab.java" "$sp/LanguageLab.java" "$sp/PagingLab.java" "$sp/AsyncLab.java"
for c in LanguageLab PagingLab AsyncLab; do rec $f "$J" -cp sp $c; done
rec $f "$J" -cp sp PracticesLab sp/work.jfr
recg $f 'lab.LookupWork' "$bin/jfr" summary sp/work.jfr
grep -E '^(PASS|OBSERVED|FAIL)|lab.LookupWork' $f > 23-fixtures-lines.txt || true

# Replace the work and source directories in every output with <work> and <src>, in each form a JDK
# prints them: inside a file: URL, with forward slashes, and with backslashes. The JDK directory
# becomes <jdk>, in its Windows form and in the /d/... form that Git Bash tools such as ls print.
w=$(host "$work")
for out in [0-9][0-9]-*.txt; do
  for pair in "$w|<work>" "$src|<src>" "$(host "$jhome")|<jdk>" "$jhome|<jdk>"; do
    p=${pair%|*}
    r=${pair#*|}
    pb=${p//\//\\}
    pbe=${pb//\\/\\\\}
    sed -i -e "s#file:/\{0,1\}$p#file:$r#g" -e "s#$p#$r#g" -e "s#$pbe#$r#g" "$out"
  done
done
echo "done: $(ls [0-9][0-9]-*.txt | wc -l) output files in $work"
