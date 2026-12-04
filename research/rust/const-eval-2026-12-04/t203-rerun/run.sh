#!/usr/bin/env bash
# T-203 re-run of the const-eval lab: does an unused `static TABLE = make_table()` stay in the binary
# (d01, with c06 as the used control and d02 with #[used] as the counter-case), and does a static have
# one address (d03)?
# Usage (Git Bash on Windows, from any folder): bash run.sh smoke | bash run.sh main | bash run.sh evaluated
# Same setup as ../run.sh (rustc --edition 2024, debug and -O, host toolchain), plus a private CARGO_HOME
# and CARGO_NET_OFFLINE=true as in ../t200-rerun/run.sh. Nothing is downloaded.
set -u
cd "$(dirname "$0")"
STAGE=${1:-}
export CARGO_HOME=$PWD/build/cargo-home
export CARGO_NET_OFFLINE=true
unset RUSTFLAGS CARGO_ENCODED_RUSTFLAGS
PY=/c/Users/doqua/.pyenv/pyenv-win/versions/3.13.0/python.exe

# build SRC NAME MODE FLAGS...: compile SRC, run it if it built; log to out/NAME.MODE.txt in ../run.sh's format.
build() {
  local src=$1 n=$2 mode=$3; shift 3
  local log="out/$n.$mode.txt"
  echo "\$ rustc --edition 2024 $* $src -o build/$n.$mode.exe" > "$log"
  rustc --edition 2024 "$@" "$src" -o "build/$n.$mode.exe" >> "$log" 2>&1
  echo "[rustc exit code: $?]" >> "$log"
  if [ -f "build/$n.$mode.exe" ]; then
    echo "\$ build/$n.$mode.exe" >> "$log"
    "./build/$n.$mode.exe" >> "$log" 2>&1
    echo "[program exit code: $?]" >> "$log"
  fi
}

case "$STAGE" in
smoke)
  rm -rf build out && mkdir -p build out "$CARGO_HOME"
  { rustc -vV; cargo -V; echo "CARGO_HOME=$CARGO_HOME"; echo "CARGO_NET_OFFLINE=$CARGO_NET_OFFLINE"; "$PY" -VV; } > out/00_smoke.txt 2>&1
  grep -q '^release: 1.100.1$' out/00_smoke.txt \
    || { echo "SMOKE FAILED: rustc is not 1.100.1" | tee -a out/00_smoke.txt; exit 1; }
  # The byte search must find the table in the original c06 (the table is used there).
  build ../src/c06_table_const.rs 00_smoke_c06_table_const release -O
  "$PY" -I find_table.py build/00_smoke_c06_table_const.release.exe >> out/00_smoke.txt 2>&1
  grep -q '00_smoke_c06_table_const.release.exe: .* whole table: 1 ' out/00_smoke.txt \
    || { echo "SMOKE FAILED: the table was not found once in c06's release .exe" | tee -a out/00_smoke.txt; exit 1; }
  echo "smoke ok" | tee -a out/00_smoke.txt
  ;;
main)
  [ -f out/00_smoke.txt ] || { echo "run the smoke stage first"; exit 1; }
  if compgen -G 'out/d0*' >/dev/null || compgen -G 'out/c06*' >/dev/null; then echo "out/ already holds main-stage output: move it to out/superseded/<name>/ first"; exit 1; fi
  # Claim 5: c06 (used, control), d01 (unused), d02 (unused, #[used]); debug and -O.
  for v in "c06_table_const:../src/c06_table_const.rs" "d01_static_unused:src/d01_static_unused.rs" \
           "d02_static_unused_used_attr:src/d02_static_unused_used_attr.rs"; do
    n=${v%%:*}; src=${v#*:}
    for mode in debug release; do
      opt=""; [ $mode = release ] && opt="-O"
      # shellcheck disable=SC2086
      build "$src" "$n" $mode $opt
      # shellcheck disable=SC2086
      rustc --edition 2024 $opt --emit=asm "$src" -o "out/$n.$mode.s" > "out/$n.$mode.emit-asm.txt" 2>&1
      echo "[rustc --edition 2024 $opt --emit=asm exit code: $?]" >> "out/$n.$mode.emit-asm.txt"
    done
  done
  {
    echo "# Byte search for the CRC-32 table in each linked .exe (find_table.py):"
    "$PY" -I find_table.py build/c06_table_const.debug.exe build/c06_table_const.release.exe \
      build/d01_static_unused.debug.exe build/d01_static_unused.release.exe \
      build/d02_static_unused_used_attr.debug.exe build/d02_static_unused_used_attr.release.exe
    echo
    echo "# Byte search in each .s file is not meaningful (the table is text there); instead, every line"
    echo "# of each .s file that names TABLE, with its line number:"
    for f in out/c06_table_const.*.s out/d01_static_unused.*.s out/d02_static_unused_used_attr.*.s; do
      echo "== $f ($(grep -c 'TABLE' "$f") lines)"
      grep -n 'TABLE' "$f" | cut -c1-160
    done
  } > out/d_table_presence.txt 2>&1
  # The linker command rustc runs for d01 and d02, in debug and -O (to see /OPT:REF and friends).
  for n in d01_static_unused d02_static_unused_used_attr; do
    for mode in debug release; do
      opt=""; [ $mode = release ] && opt="-O"
      # shellcheck disable=SC2086
      rustc --edition 2024 $opt --print link-args "src/$n.rs" -o "build/$n.$mode.linkargs.exe" > "out/$n.$mode.link-args.txt" 2>&1
      echo "[rustc --print link-args exit code: $?]" >> "out/$n.$mode.link-args.txt"
    done
  done
  # Claim 6: one address for a static.
  build src/d03_static_address.rs d03_static_address debug
  build src/d03_static_address.rs d03_static_address release -O
  ;;
evaluated)
  # Added after the main stage: is an unused static's initializer evaluated? (d04)
  [ -f out/d_table_presence.txt ] || { echo "run the main stage first"; exit 1; }
  if compgen -G 'out/d04*' >/dev/null; then echo "out/ already holds d04 output: move it to out/superseded/<name>/ first"; exit 1; fi
  build src/d04_unused_static_evaluated.rs d04_unused_static_evaluated debug
  build src/d04_unused_static_evaluated.rs d04_unused_static_evaluated release -O
  ;;
*) echo "usage: bash run.sh smoke|main|evaluated"; exit 2 ;;
esac
