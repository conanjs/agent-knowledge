#!/usr/bin/env bash
# Usage: scripts/capture.sh <out-file> <command...>
# Runs the command from the lab root and writes a UTF-8, LF file under out/
# with a header (command, date, toolchains). Home and repository paths and the
# user name are replaced by <HOME>, <REPO> and <USER>.
set -u
export RUSTUP_AUTO_INSTALL=0   # never let rustup download a toolchain or component
cd "$(dirname "$0")/.."
out="out/$1"; shift
repo_win=$(cd ../../.. && pwd -W | sed 's|/|\\\\|g')
repo_fwd=$(cd ../../.. && pwd -W)
repo_posix=$(cd ../../.. && pwd)
user=$(basename "$HOME")
{
  echo "# command: $*"
  echo "# date: $(date -u +%Y-%m-%d)"
  echo "# rustc/cargo (stable): $(rustc +stable -V) / $(cargo +stable -V)"
  echo "# clippy: $(cargo +1.100.0 clippy -V) (toolchain 1.100.0, the only installed toolchain with Clippy and rustfmt)"
  echo "# host: Windows 11 x64 native, x86_64-pc-windows-msvc"
  echo
  "$@" 2>&1
  echo "# exit code: $?"
} | sed -e "s|$repo_win|<REPO>|g" -e "s|$repo_fwd|<REPO>|g" -e "s|$repo_posix|<REPO>|g" \
        -e "s|C:\\\\Users\\\\$user|<HOME>|g" -e "s|C:/Users/$user|<HOME>|g" -e "s|/c/Users/$user|<HOME>|g" \
        -e "s|$user|<USER>|g" -e 's/\r$//' > "$out"
echo "wrote $out"
