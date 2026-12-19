#!/bin/sh
# Runs every probe in the lab image and saves its output in out/.
set -u
cd "$(dirname "$0")"
mkdir -p out
for f in probes/p*.py; do
  n=$(basename "$f" .py)
  docker run --rm -v "$(pwd)/probes:/lab:ro" kb-fastapi-lab:0.168.1 python "/lab/$n.py" > "out/$n.txt" 2>&1
  echo "== $n"; cat "out/$n.txt"
done
