#!/usr/bin/env bash
# Runs every program in src/ and writes the raw outputs to out/.
# Usage (Git Bash on Windows, from this folder): bash run.sh
set -u
cd "$(dirname "$0")"
mkdir -p out build
{ rustc -vV; cargo -V; } > out/versions.txt 2>&1
for f in src/c*.rs; do
  n=$(basename "$f" .rs)
  [ "$n" = c05b_wasm_lib ] && continue
  for mode in debug release; do
    opt=""; [ $mode = release ] && opt="-O"
    log="out/$n.$mode.txt"
    echo "\$ rustc --edition 2024 $opt $f -o build/$n.$mode.exe" > "$log"
    rustc --edition 2024 $opt "$f" -o "build/$n.$mode.exe" >> "$log" 2>&1
    echo "[rustc exit code: $?]" >> "$log"
    if [ -f "build/$n.$mode.exe" ]; then
      echo "\$ build/$n.$mode.exe" >> "$log"
      "./build/$n.$mode.exe" >> "$log" 2>&1
      echo "[program exit code: $?]" >> "$log"
    fi
  done
done
# Target properties: rustc knows every built-in target's cfg without its standard library.
log=out/c05_target_cfg.txt
: > "$log"
for t in x86_64-pc-windows-msvc wasm32-unknown-unknown; do
  echo "\$ rustc --print cfg --target $t | grep -E 'target_pointer_width|target_arch'" >> "$log"
  rustc --print cfg --target $t 2>&1 | grep -E 'target_pointer_width|target_arch' >> "$log"
done
echo "\$ rustup target list --installed" >> "$log"
rustup target list --installed >> "$log" 2>&1
log=out/c05b_wasm_lib.txt
echo "\$ rustc --edition 2024 --crate-type lib --target wasm32-unknown-unknown src/c05b_wasm_lib.rs -o build/c05b.rlib" > "$log"
rustc --edition 2024 --crate-type lib --target wasm32-unknown-unknown src/c05b_wasm_lib.rs -o build/c05b.rlib >> "$log" 2>&1
echo "[rustc exit code: $?]" >> "$log"
# Code size: assembly of the compile-time table against the run-time table (release).
log=out/c06_c07_asm_size.txt
: > "$log"
for n in c06_table_const c07_table_runtime; do
  rustc --edition 2024 -O --emit=asm "src/$n.rs" -o "build/$n.s" 2>> "$log"
  echo "== $n: rustc --edition 2024 -O --emit=asm" >> "$log"
  echo "assembly lines in the whole file: $(wc -l < build/$n.s)" >> "$log"
  echo "instruction lines (a tab, then a lower-case mnemonic): $(grep -cE '^\s+[a-z]' build/$n.s)" >> "$log"
  echo "functions (.text sections): $(grep -c 'section\s\.text' build/$n.s)" >> "$log"
  echo "the TABLE symbol, its section and the first 120 characters of its data:" >> "$log"
  grep -B2 -A2 -E '5TABLE:$' "build/$n.s" | cut -c1-120 >> "$log"
done
cp build/c06_table_const.s build/c07_table_runtime.s out/ 2>/dev/null
