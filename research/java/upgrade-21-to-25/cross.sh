#!/usr/bin/env bash
# Artifacts built by JDK 21 and then run on JDK 25, as happens when only the runtime is upgraded:
# a jar compiled by javac 21, class files compiled with JDK 21 preview features, a dynamic CDS archive
# written by JDK 21, and the service-practices fixtures compiled by javac 21.
# Usage: bash cross.sh <jdk21-bin-dir> <jdk25-bin-dir> <new-work-dir>
#   Windows (Git Bash): both JDKs installed side by side.
#   Linux: inside the JDK 25 image with the JDK 21 directory mounted, see container-cross in the doc.
set -uo pipefail
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
b21=$1
b25=$2
work=$3
here=$(cd "$(dirname "$0")" && pwd)
host() { if command -v cygpath > /dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
if [[ -e $work ]]; then echo "work dir $work must not exist" >&2; exit 2; fi
mkdir -p "$work" && cd "$work" || exit 2
src=$(host "$here")
rec() {
  local f=$1; shift
  local shown=("${@/#$b21\//jdk21/}")
  shown=("${shown[@]/#$b25\//jdk25/}")
  { printf '$'; printf ' %s' "${shown[@]}"; printf '\n'; "$@" 2>&1; echo "exit=$?"; echo; } >> "$f"
}
f=x01-cross.txt
rec $f "$b21/java" -version
rec $f "$b25/java" -version

echo "== jar built by javac 21, run on 25"
rec $f "$b21/javac" --release 21 -nowarn -d c21 "$src/UpgradeLab.java"
"$b21/jar" --create --file app21.jar --main-class UpgradeLab -C c21 .
rec $f "$b25/java" -cp app21.jar UpgradeLab removed
rec $f "$b25/java" -cp app21.jar UpgradeLab unsafe

echo "== JDK 21 preview class files on 25"
rec $f "$b21/javac" --release 21 --enable-preview -d pv21 "$src/preview21/StringTemplate21.java" "$src/preview21/ScopedValue21.java"
"$b25/javap" -v pv21/StringTemplate21.class | grep -E 'minor version|major version' | tr -d '\r' >> $f
rec $f "$b25/java" -cp pv21 StringTemplate21
rec $f "$b25/java" --enable-preview -cp pv21 StringTemplate21
rec $f "$b25/java" --enable-preview -cp pv21 ScopedValue21

echo "== dynamic CDS archive written by 21, used by 25"
rec $f "$b21/java" -XX:ArchiveClassesAtExit=dyn21.jsa -cp app21.jar UpgradeLab work
rec $f "$b25/java" -XX:SharedArchiveFile=dyn21.jsa -cp app21.jar UpgradeLab work
rec $f "$b25/java" -Xshare:on -XX:SharedArchiveFile=dyn21.jsa -cp app21.jar UpgradeLab work

echo "== service-practices fixtures compiled by javac 21, run on 25"
g=x02-fixtures.txt
sp="$src/../service-practices"
rec $g "$b21/javac" --release 21 -d sp21 "$sp/PracticesLab.java" "$sp/LanguageLab.java" "$sp/PagingLab.java" "$sp/AsyncLab.java"
for c in LanguageLab PagingLab AsyncLab; do rec $g "$b25/java" -cp sp21 $c; done
rec $g "$b25/java" -cp sp21 PracticesLab sp21/work.jfr
rec $g "$b25/jfr" summary sp21/work.jfr
grep -E '^(PASS|OBSERVED|FAIL)|lab.LookupWork' $g > x02-fixtures-lines.txt || true

w=$(host "$work")
for out in x0*.txt; do
  for pair in "$w|<work>" "$src|<src>"; do
    p=${pair%|*}
    r=${pair#*|}
    pb=${p//\//\\}
    pbe=${pb//\\/\\\\}
    sed -i -e "s#file:/\{0,1\}$p#file:$r#g" -e "s#$p#$r#g" -e "s#$pbe#$r#g" "$out"
  done
done
echo "done: $(ls x0*.txt | wc -l) output files in $work"
