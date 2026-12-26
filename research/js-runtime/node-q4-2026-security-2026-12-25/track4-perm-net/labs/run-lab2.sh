#!/bin/sh
set -u
MODE="${1:-chdir}"
mkdir -p /tmp/allowed /tmp/denied
cd /tmp/allowed
node --permission --allow-fs-read='*' --allow-fs-write=/tmp/allowed --max-old-space-size=64 /labs/lab2-heapsnapshot-bypass.mjs /tmp/allowed /tmp/denied "$MODE" 2>&1
rc=$?
echo "exit_code=$rc"
echo "files_in_allowed=$(ls -1 /tmp/allowed | tr '\n' ' ')"
echo "files_in_denied=$(ls -1 /tmp/denied | tr '\n' ' ')"
for f in /tmp/denied/*.heapsnapshot /tmp/allowed/*.heapsnapshot; do
  if [ -f "$f" ]; then
    sz=$(wc -c < "$f")
    hits=$(grep -c "SYNTHETIC_HEAP_SECRET_LAB2_9f3c7a" "$f" || true)
    echo "snapshot_file=$f bytes=$sz secret_matches=$hits"
  fi
done
