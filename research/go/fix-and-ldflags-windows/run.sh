#!/bin/bash
# Lists the go fix and go vet analyzers of one Go toolchain and checks what the
# linker's -s and -w flags remove. No timings.
# Usage (Git Bash): bash run.sh "<path to go.exe>"   ; writes out/*.txt next to this script
set -u
GO="$1"
export GOTOOLCHAIN=local
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/out"
mkdir -p "$OUT"

"$GO" version > "$OUT/go-version.txt" 2>&1
"$GO" env GOOS GOARCH >> "$OUT/go-version.txt" 2>&1

# 1. Analyzers: go fix and go vet, as their tools list them.
"$GO" help fix > "$OUT/go-help-fix.txt" 2>&1
"$GO" tool fix help > "$OUT/go-tool-fix-help.txt" 2>&1
"$GO" tool vet help > "$OUT/go-tool-vet-help.txt" 2>&1
for tool in fix vet; do
  awk '/^Registered analyzers:/{f=1;next} /^By default/{f=0} f && NF {print $1}' \
    "$OUT/go-tool-$tool-help.txt" > "$OUT/$tool-analyzers.txt"
  echo "$tool: $(wc -l < "$OUT/$tool-analyzers.txt") registered analyzers" >> "$OUT/analyzer-counts.txt"
done

# 2. Linker -s and -w: the linker's own report (-v) and the sections of the PE file.
( cd "$HERE/pesections" && "$GO" build -o "$OUT/pesections.exe" . )
cd "$HERE/ldflags"
: > "$OUT/ldflags-v.txt"
for flags in "" "-s" "-w" "-s -w" "-s -w=0"; do
  name="hello$(echo "$flags" | tr -d ' =-').exe"; [ "$flags" = "-s -w" ] && name="helloSW.exe"
  echo "== go build -ldflags='$flags -v' -> $name" >> "$OUT/ldflags-v.txt"
  "$GO" build -o "$OUT/$name" -ldflags="$flags -v" . 2>&1 | grep -E "symbol table|DWARF" >> "$OUT/ldflags-v.txt"
done
cd "$OUT"
./pesections.exe hello.exe hellos.exe hellow.exe helloSW.exe hellosw0.exe > "$OUT/ldflags-sections.txt" 2>&1
rm -f "$OUT"/*.exe
