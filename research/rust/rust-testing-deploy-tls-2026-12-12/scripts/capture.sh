#!/usr/bin/env bash
# Usage: CRATES="rustls argon2" scripts/capture.sh <out-file> <command...>
# Runs the command from the lab root and writes a UTF-8, LF file under out/
# with a header (command, date, toolchain, crate versions from Cargo.lock).
# Home and repository paths and the user name are replaced by <HOME>, <REPO>, <USER>, and the
# Docker build-context folder of the 2026-12-13 scripts ($CTX, when set) by <CTX>.
set -u
cd "$(dirname "$0")/.."
out="out/$1"; shift
repo_win=$(cd ../../.. && pwd -W | sed 's|/|\\\\|g')
repo_fwd=$(cd ../../.. && pwd -W)
repo_posix=$(cd ../../.. && pwd)
user=$(basename "$HOME")
versions=""
for c in ${CRATES:-}; do
  v=$(awk -v n="$c" '$0=="name = \""n"\"" {getline; gsub(/version = |"/,""); printf "%s%s", sep, $0; sep="/"}' Cargo.lock)
  versions="$versions $c $v,"
done
{
  echo "# command: $*"
  echo "# date: $(date -u +%Y-%m-%d)"
  echo "# toolchain: $(rustc +stable -V) / $(cargo +stable -V)"
  echo "# host: Windows 11 x64 native, x86_64-pc-windows-msvc, Intel Core i7-10750H (6 cores, 12 threads), 32 GiB RAM"
  [ -n "$versions" ] && echo "# crates (Cargo.lock):${versions%,}"
  echo
  "$@" 2>&1
  echo "# exit code: $?"
} | sed -e "s|${CTX:-@no-ctx@}|<CTX>|g" -e "s|$repo_win|<REPO>|g" -e "s|$repo_fwd|<REPO>|g" -e "s|$repo_posix|<REPO>|g" \
        -e "s|C:\\\\Users\\\\$user|<HOME>|g" -e "s|C:/Users/$user|<HOME>|g" -e "s|/c/Users/$user|<HOME>|g" \
        -e "s|$user|<USER>|g" -e 's/\r$//' > "$out"
echo "wrote $out"
