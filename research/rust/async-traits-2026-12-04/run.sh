#!/usr/bin/env bash
# Builds and runs every program in src/ and writes the raw outputs to out/.
# Usage (Git Bash on Windows, from this folder): bash run.sh
set -u
cd "$(dirname "$0")"
mkdir -p out build
{ rustc -vV; cargo -V; } > out/versions.txt 2>&1
for f in src/a*.rs; do
  n=$(basename "$f" .rs)
  log="out/$n.txt"
  if [ "$n" = a08_public_lint ]; then
    echo "\$ rustc --edition 2024 --crate-type lib $f -o build/lib$n.rlib" > "$log"
    rustc --edition 2024 --crate-type lib "$f" -o "build/lib$n.rlib" >> "$log" 2>&1
    echo "[rustc exit code: $?]" >> "$log"
    continue
  fi
  echo "\$ rustc --edition 2024 $f -o build/$n.exe" > "$log"
  rustc --edition 2024 "$f" -o "build/$n.exe" >> "$log" 2>&1
  echo "[rustc exit code: $?]" >> "$log"
  if [ -f "build/$n.exe" ]; then
    echo "\$ build/$n.exe" >> "$log"
    "./build/$n.exe" >> "$log" 2>&1
    echo "[program exit code: $?]" >> "$log"
  fi
done
