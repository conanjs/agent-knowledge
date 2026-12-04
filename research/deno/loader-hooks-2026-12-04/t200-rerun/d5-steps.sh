#!/bin/sh
# Runs inside denoland/deno:alpine-2.9.8, --network none, this folder mounted at /w.
# d5/hooks.mjs is ../c6/hooks.mjs: async resolve/load hooks that serve "virtual:async".
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
deno --version; echo
cd /w/d5
echo "## D5a: baseline, module.register() then import (as the original c6 extra case)"
run deno run --allow-read main-register-works.mjs
echo "## D5b: --experimental-loader as a deno run flag, space and = forms"
run deno run --allow-read --experimental-loader ./hooks.mjs main-import.mjs
run deno run --allow-read --experimental-loader=./hooks.mjs main-import.mjs
echo "## D5c: the --loader alias"
run deno run --allow-read --loader ./hooks.mjs main-import.mjs
echo "## D5d: NODE_OPTIONS=--experimental-loader"
echo '$ NODE_OPTIONS="--experimental-loader ./hooks.mjs" deno run --allow-read --allow-env main-import.mjs'
NODE_OPTIONS="--experimental-loader ./hooks.mjs" deno run --allow-read --allow-env main-import.mjs 2>&1; echo "[exit $?]"; echo
echo "## D5e: child_process spawn of process.execPath with --experimental-loader (Node-style argv)"
run deno run -A spawn.mjs
