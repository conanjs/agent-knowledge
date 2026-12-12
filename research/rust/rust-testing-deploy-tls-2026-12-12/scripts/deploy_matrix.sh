#!/usr/bin/env bash
# Usage: scripts/deploy_matrix.sh <target-dir> <round label>
# Clean-builds deploy-lab once per profile (deleting that profile's folder first),
# then prints build seconds, .exe size, .pdb size and the program's output.
set -u
tdir=$1; round=$2
for p in release rel-strip rel-lto rel-cu1 rel-abort deploy; do
  rm -rf "$tdir/$p"
  t0=$(date +%s.%N)
  cargo +stable build -q -p deploy-lab --profile "$p" --target-dir "$tdir" || { echo "$p: build failed"; continue; }
  t1=$(date +%s.%N)
  exe="$tdir/$p/deploy-lab.exe"; pdb="$tdir/$p/deploy_lab.pdb"
  pdbsize=$([ -f "$pdb" ] && stat -c %s "$pdb" || echo none)
  printf '%s %-10s build %6.1f s  exe %9d bytes  pdb %s  run: %s\n' "$round" "$p" "$(awk "BEGIN{print $t1-$t0}")" "$(stat -c %s "$exe")" "$pdbsize" "$("$exe")"
done
