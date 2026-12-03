#!/bin/sh
# run-case.sh <client command ...>: runs INSIDE one container (network none, loopback only):
#   1. server.mjs (Node.js 24.22.1, $NODE) in the background: serves the bytes, writes the ports to $DLS_DIR/ports.json;
#   2. pinger.mjs ($NODE) in the background: pings the client's cheap endpoint every 10 ms;
#   3. the client command in the foreground (client.mjs in Node.js, Bun or Deno): prints its result line;
#   4. the pinger's summary line is appended to stdout after the client exits.
# $NODE is `node` in the Node.js image, and a Node.js 24.22.1 binary copied from the local node image into
# download-server/data/node-bin (mounted at /nb) in the Bun and Deno images.
NODE=${NODE:-node}
export DLS_DIR=$(mktemp -d)
export DLS_LAB=${DLS_LAB:-/lab}
$NODE "$DLS_LAB/download-server/server.mjs" > "$DLS_DIR/server.out" 2> "$DLS_DIR/server.err" &
SP=$!
i=0
while [ ! -s "$DLS_DIR/ports.json" ]; do
  i=$((i + 1)); [ "$i" -gt 600 ] && { echo '{"kind":"run-case","error":"server did not start"}'; cat "$DLS_DIR/server.err" >&2; exit 6; }
  sleep 0.05
done
$NODE "$DLS_LAB/download-server/pinger.mjs" > "$DLS_DIR/pinger.out" 2> "$DLS_DIR/pinger.err" &
PP=$!
"$@"
RC=$?
wait $PP
cat "$DLS_DIR/pinger.out"
cat "$DLS_DIR/pinger.err" "$DLS_DIR/server.err" >&2
kill $SP 2>/dev/null
exit $RC
