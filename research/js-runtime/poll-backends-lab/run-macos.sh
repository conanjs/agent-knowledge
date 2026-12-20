#!/bin/sh
# Run from this folder on macOS. Builds the tracing library (macos/kevent-trace.c) into /tmp and runs the same
# scripts as the Linux part under it. No root is needed. Output: macos/kevent-*.txt (the trace and the scripts'
# MARK lines, in the order they happened, because both are written to file descriptor 2).
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
OUT="$HERE/macos"
LIB=/tmp/kevent-trace.dylib
cc -Wall -dynamiclib -o "$LIB" "$OUT/kevent-trace.c"
cd "$HERE"
{
  echo "node: $(node -v)"; echo "libuv: $(node -p process.versions.uv)"; echo "system: macOS $(sw_vers -productVersion) $(uname -m)"
  echo "compiler: $(cc --version | head -1)"; echo "date (UTC): $(date -u +%Y-%m-%dT%H:%MZ)"
  echo "entitlements of the node binary that let macOS load the tracing library:"
  codesign -d --entitlements - "$(command -v node)" 2>&1 | grep -E "allow-dyld-environment-variables|disable-library-validation" | sed 's/^[[:space:]]*/  /'
} > "$OUT/versions.txt"

wait_listening() { until grep -q listening "$1" 2>/dev/null; do sleep 0.1; done; }
traced() { DYLD_INSERT_LIBRARIES="$LIB" "$@"; }

# one TCP server, one chunk: with Node's default flags, then with V8's memory reducer turned off
for variant in default no-memory-reducer; do
  flag=""; [ "$variant" = no-memory-reducer ] && flag="--no-memory-reducer"
  rm -f /tmp/pbl-stdout.txt
  traced node $flag tcp-one-chunk.cjs 47001 > /tmp/pbl-stdout.txt 2> "$OUT/kevent-tcp-one-chunk-$variant.txt" &
  wait_listening /tmp/pbl-stdout.txt; sleep 0.5
  node tcp-client.cjs 47001 > /dev/null
  wait
done

# the poll timeout in three states (memory reducer off, so that only the script's own timers count)
rm -f /tmp/pbl-stdout.txt
traced node --no-memory-reducer poll-timeout.cjs 47002 > /tmp/pbl-stdout.txt 2> "$OUT/kevent-poll-timeout.txt" &
wait_listening /tmp/pbl-stdout.txt; sleep 0.5
node -e "require('net').connect(47002,'127.0.0.1').on('error',()=>{}).resume()"
wait

# one fs.readFile and one fs.stat
traced node --no-memory-reducer read-file.cjs > /dev/null 2> "$OUT/kevent-read-file.txt"
echo "done: $OUT"
