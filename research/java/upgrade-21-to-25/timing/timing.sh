#!/usr/bin/env bash
# Speed and memory checks of the JDK 21 -> 25 upgrade lab. Run them only on a quiet machine (no other jobs),
# because the functional lab (run.sh) deliberately measures nothing:
#   1. startup: wall-clock milliseconds of `UpgradeLab noop` from one jar, a fresh JVM per run, on JDK 21,
#      on JDK 25, and on JDK 25 with an AOT cache (JEP 483, created in one step as in JEP 514) trained on
#      the same command. The time includes the shell's own process start-up, equal for every configuration;
#   2. footprint: heap taken by 2,000,000 small records on JDK 21, on JDK 25, and on JDK 25 with
#      -XX:+UseCompactObjectHeaders (JEP 519), with a fixed heap and the Serial collector.
# Each run's number is printed, then the median per configuration.
# Usage: bash timing.sh <jdk21-bin-dir> <jdk25-bin-dir> <new-work-dir> [startup runs, default 21]
set -uo pipefail
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
b21=$1
b25=$2
work=$3
runs=${4:-21}
here=$(cd "$(dirname "$0")/.." && pwd)
host() { if command -v cygpath > /dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
if [[ -e $work ]]; then echo "work dir $work must not exist" >&2; exit 2; fi
mkdir -p "$work" && cd "$work" || exit 2
src=$(host "$here")
"$b21/javac" --release 21 -nowarn -d classes "$src/UpgradeLab.java" "$src/timing/Footprint.java" > build.txt 2>&1 || { cat build.txt; exit 1; }
"$b21/jar" --create --file app.jar -C classes .
"$b25/java" -XX:AOTCacheOutput=app.aot -cp app.jar UpgradeLab noop > aot-create.txt 2>&1 || { cat aot-create.txt; exit 1; }

ms() { local t0 t1; t0=$(date +%s%N); "$@" > /dev/null 2>&1 || return 1; t1=$(date +%s%N); echo $(((t1 - t0) / 1000000)); }
median() { sort -n | awk '{ v[NR] = $1 } END { print v[int((NR + 1) / 2)] }'; }
startup() {
  local label=$1; shift
  local out=startup-$label.txt
  : > "$out"
  for ((i = 1; i <= runs; i++)); do ms "$@" >> "$out" || { echo "startup $label: run $i failed"; return 1; }; done
  echo "startup $label: median $(median < "$out") ms over $runs runs: $(tr '\n' ' ' < "$out")"
}
footprint() {
  local label=$1; shift
  local out=footprint-$label.txt
  for i in 1 2 3; do "$@" -Xms512m -Xmx512m -XX:+UseSerialGC -cp app.jar Footprint 2000000 >> "$out" 2>&1 || { echo "footprint $label failed"; cat "$out"; return 1; }; done
  echo "footprint $label: $(tr -d '\r' < "$out" | sed -n 's/.*heapDeltaBytes=\([0-9]*\).*/\1/p' | median) bytes (median of 3); last line: $(tail -n 1 "$out" | tr -d '\r')"
}

echo "# $("$b21/java" -version 2>&1 | head -n 1 | tr -d '\r') | $("$b25/java" -version 2>&1 | head -n 1 | tr -d '\r') | $(date -u +%FT%TZ)"
startup jdk21 "$b21/java" -cp app.jar UpgradeLab noop
startup jdk25 "$b25/java" -cp app.jar UpgradeLab noop
startup jdk25-aot "$b25/java" -XX:AOTCache=app.aot -XX:AOTMode=on -cp app.jar UpgradeLab noop
footprint jdk21 "$b21/java"
footprint jdk25 "$b25/java"
footprint jdk25-coh "$b25/java" -XX:+UseCompactObjectHeaders
