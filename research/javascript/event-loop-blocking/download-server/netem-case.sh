#!/bin/sh
# netem-case.sh <lo|d10|d25l1> <node|bun|deno> <client args ...>: one download-server case over a delayed / lossy link.
# Layout (no network: every container shares one network namespace that has only loopback):
#   1. holder: linlab:1 (has tc), --network none --cap-add NET_ADMIN, an anonymous volume /dls for the shared files;
#   2. netem on loopback, ONLY for the data server's port 18080 (both directions: sport and dport filters into a netem band
#      of a prio qdisc); everything else on loopback (the pinger -> client cheap endpoint) stays plain, so the pinger still
#      measures the client's responsiveness, not the link. netem on lo delays each direction: RTT = 2 x delay.
#        lo    : no qdisc (plain loopback, the control)
#        d10   : delay 10ms            (RTT about 20 ms)
#        d25l1 : delay 25ms loss 1%    (RTT about 50 ms, 1% loss in each direction)
#   3. server.mjs + pinger.mjs (Node.js 24.22.1) in one container joined to that namespace (--network container:<holder>);
#   4. the measured client.mjs (node, bun or deno image) in another container joined to it, in the foreground.
# Output (stdout): the client's result line, the pinger's line, then {"kind":"netem",…} with tc's counters for the netem band.
# Containers are started with --rm and stopped with `docker kill` on exit, so nothing is left behind.
LAB=$(cd "$(dirname "$0")/.." && pwd)
COND=$1; RT=$2; shift 2
ID="dls-net-$$"
SRV="$ID-srv"
NB="$LAB/download-server/data/node-bin"
cleanup() { docker kill "$SRV" "$ID" > /dev/null 2>&1; }
trap cleanup EXIT INT TERM
case "$COND" in
  lo) NETEM="" ;;
  d10) NETEM="delay 10ms" ;;
  d25l1) NETEM="delay 25ms loss 1%" ;;
  *) echo "usage: netem-case.sh lo|d10|d25l1 node|bun|deno <client args>" >&2; exit 2 ;;
esac
docker run -d --rm --name "$ID" --network none --cap-add NET_ADMIN -v /dls linlab:1 sleep 900 > /dev/null || exit 7
if [ -n "$NETEM" ]; then
  docker exec "$ID" sh -c "tc qdisc add dev lo root handle 1: prio bands 3 priomap 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 \
    && tc qdisc add dev lo parent 1:3 handle 30: netem $NETEM \
    && tc filter add dev lo protocol ip parent 1:0 prio 1 u32 match ip sport 18080 0xffff flowid 1:3 \
    && tc filter add dev lo protocol ip parent 1:0 prio 1 u32 match ip dport 18080 0xffff flowid 1:3" || exit 7
fi
docker run -d --rm --name "$SRV" --network container:"$ID" --volumes-from "$ID" -v "$LAB":/lab:ro \
  -e DLS_DIR=/dls -e DLS_LAB=/lab -e DLS_HTTP_PORT=18080 -e DLS_HTTPS_PORT=18443 node:24.22.1-bookworm-slim \
  sh -c 'node /lab/download-server/server.mjs & node /lab/download-server/pinger.mjs > /dls/pinger.out 2> /dls/pinger.err; kill $! 2>/dev/null' > /dev/null || exit 7
i=0
until docker exec "$ID" test -s /dls/ports.json; do
  i=$((i + 1)); [ "$i" -gt 150 ] && { echo '{"kind":"netem","error":"server did not start"}'; exit 6; }
  sleep 0.2
done
COMMON="--rm --network container:$ID --volumes-from $ID -v $LAB:/lab:ro -w /lab -e DLS_DIR=/dls -e DLS_LAB=/lab"
case "$RT" in
  node) docker run $COMMON -e NODE_EXTRA_CA_CERTS=/lab/certs/cert.pem node:24.22.1-bookworm-slim \
          node /lab/download-server/client.mjs "$@" ;;
  bun)  docker run $COMMON -e NODE_EXTRA_CA_CERTS=/lab/certs/cert.pem oven/bun:1.4.5 \
          bun /lab/download-server/client.mjs "$@" ;;
  deno) docker run $COMMON -e DENO_NO_UPDATE_CHECK=1 --entrypoint deno denoland/deno:alpine-2.9.8 \
          run -A --cert /lab/certs/cert.pem /lab/download-server/client.mjs "$@" ;;
  *) echo "unknown runtime $RT" >&2; exit 2 ;;
esac
RC=$?
docker wait "$SRV" > /dev/null 2>&1
docker exec "$ID" cat /dls/pinger.out
docker exec "$ID" cat /dls/pinger.err >&2
STATS=$(docker exec "$ID" tc -s qdisc show dev lo | tr '\n' ' ' | sed 's/"/ /g')
echo "{\"kind\":\"netem\",\"condition\":\"$COND\",\"netem\":\"$NETEM\",\"tc\":\"$STATS\"}"
exit $RC
