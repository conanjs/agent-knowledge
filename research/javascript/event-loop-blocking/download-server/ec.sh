#!/bin/sh
# ec.sh <node|bun|deno>: runs end-costs.mjs (no server, no network) in that runtime's container.
LAB=$(cd "$(dirname "$0")/.." && pwd)
case "$1" in
  node) exec docker run --rm --network none -v "$LAB":/lab -w /lab node:24.22.1-bookworm-slim node /lab/download-server/end-costs.mjs ;;
  bun)  exec docker run --rm --network none -v "$LAB":/lab -w /lab oven/bun:1.4.5 bun /lab/download-server/end-costs.mjs ;;
  deno) exec docker run --rm --network none -v "$LAB":/lab -w /lab -e DENO_NO_UPDATE_CHECK=1 denoland/deno:alpine-2.9.8 run -A /lab/download-server/end-costs.mjs ;;
  *) echo "usage: ec.sh node|bun|deno" >&2; exit 2 ;;
esac
