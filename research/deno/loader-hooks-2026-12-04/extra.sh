#!/bin/sh
# Second pass, same container and flags as run.sh.
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
echo "## c1: resolve hook aliasing a bare name reached through dynamic import()"
cd /w/c1; run deno run --import ./loader.mjs main-dynamic.mjs
echo "## c1map: bare name declared in deno.json imports, then re-pointed by the resolve hook (static import)"
cd /w/c1map; run deno run --import ./loader.mjs main.mjs
echo "## c1map: same without the loader"
run deno run main.mjs
echo "## c6: does module.register() actually run async hooks?"
cd /w/c6; run deno run --allow-read main-register-works.mjs
echo "## c1: dynamic import() again, with --allow-read"
cd /w/c1; run deno run --allow-read --import ./loader.mjs main-dynamic.mjs
echo "## c6: Module.register (the class property) and the default export"
cd /w/c6; run deno eval 'import m, { Module } from "node:module"; console.log(typeof Module.register, typeof m.register, typeof m.registerHooks)'
