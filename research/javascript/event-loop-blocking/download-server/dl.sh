#!/bin/sh
# dl.sh <node|bun|deno> <client args ...>: one download-server case in one container (network none).
# Example: sh download-server/dl.sh node variant=fetch-ab size=256m
# The server and the pinger are always Node.js 24.22.1; only the client (the measured process) changes runtime.
# Certificates: the client trusts certs/cert.pem explicitly (NODE_EXTRA_CA_CERTS for fetch in Node.js and Bun, --cert
# for Deno's fetch, a `ca` option for node:https); verification is never disabled.
LAB=$(cd "$(dirname "$0")/.." && pwd)
RT=$1; shift
# <runtime>-gctrace: the same run with the engine's GC log on (Bun: BUN_JSC_logGC=1 on stderr; Deno: --trace-gc on stdout).
# For counting garbage collections only: the log lines are printed synchronously and cost time themselves.
BUNGC=""
case "$RT" in
  bun-gctrace) RT=bun; BUNGC="-e BUN_JSC_logGC=1" ;;
  deno-gctrace) RT=deno; DENO_FLAGS="--v8-flags=--trace-gc" ;;
  node-gctrace) RT=node; NODE_GC="--trace-gc" ;;
  # deno-ei<N>: Deno with DENO_TOKIO_EVENT_INTERVAL=N (Tokio polls for I/O events every N scheduler ticks; Deno's default 61)
  deno-ei*) DENOENV="-e DENO_TOKIO_EVENT_INTERVAL=${RT#deno-ei}"; RT=deno ;;
esac
NB="$LAB/download-server/data/node-bin"
case "$RT" in
  node) exec docker run --rm --network none -v "$LAB":/lab -w /lab -e NODE_EXTRA_CA_CERTS=/lab/certs/cert.pem \
          node:24.22.1-bookworm-slim sh /lab/download-server/run-case.sh node ${NODE_GC} /lab/download-server/client.mjs "$@" ;;
  bun)  exec docker run --rm --network none -v "$LAB":/lab -v "$NB":/nb -w /lab -e NODE=/nb/node \
          -e NODE_EXTRA_CA_CERTS=/lab/certs/cert.pem ${BUNGC} \
          oven/bun:1.4.5 sh /lab/download-server/run-case.sh bun /lab/download-server/client.mjs "$@" ;;
  deno) exec docker run --rm --network none -v "$LAB":/lab -v "$NB":/nb -w /lab -e DENO_NO_UPDATE_CHECK=1 ${DENOENV} \
          -e "NODE=env LD_LIBRARY_PATH=/nb/lib:/usr/local/lib/glibc /nb/node" --entrypoint sh \
          denoland/deno:alpine-2.9.8 /lab/download-server/run-case.sh \
          deno run -A --cert /lab/certs/cert.pem ${DENO_FLAGS} /lab/download-server/client.mjs "$@" ;;
  *) echo "usage: dl.sh node|bun|deno variant=… [scheme=…] [size=…] [rate=…]" >&2; exit 2 ;;
esac
