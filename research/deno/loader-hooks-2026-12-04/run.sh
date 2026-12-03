#!/bin/sh
# Runs every case of the loader-hooks lab. Usage, from the host:
#   docker run --rm --network none -e NO_COLOR=1 -v <lab>:/w -w /w denoland/deno:alpine-2.9.8 sh run.sh
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
echo "## deno --version"; deno --version; echo
echo "## c1: resolve hook aliases a bare name"
cd /w/c1; run deno run --import ./loader.mjs main.mjs
echo "## c1 without the loader"
run deno run main.mjs
echo "## c2: virtual module and .txt served as JSON (static imports)"
cd /w/c2; run deno run --allow-read --import ./loader.mjs main.mjs
echo "## c2: the same through dynamic import()"
run deno run --allow-read --import ./loader.mjs main-dynamic.mjs
echo "## c3: deno test --import with a mock loader"
cd /w/c3; run deno test --import ./mock-loader.mjs service_test.mjs
echo "## c3: deno test without the loader"
run deno test service_test.mjs
echo "## c4: generated source imports npm:lodash-es@latest, no deno.json"
cd /w/c4
GEN_SRC='import _ from "npm:lodash-es@latest"; export default _;' run deno run --allow-env --import ./loader.mjs main.mjs
echo "## c4: generated source imports a node: built-in"
GEN_SRC='import os from "node:os"; export const arch = os.arch();' run deno run --allow-env --allow-sys --import ./loader.mjs main.mjs
echo "## c4b: imports-map fix, generated source imports the mapped name (offline: npm registry not reachable)"
cd /w/c4b
GEN_SRC='import _ from "lodash-es"; export default _;' run deno run --allow-env --import ./loader.mjs main.mjs
echo "## c5: two loaders, A registered first, B second"
cd /w/c5; run deno run --import ./loader-a.mjs --import ./loader-b.mjs main.mjs
echo "## c5: order swapped"
run deno run --import ./loader-b.mjs --import ./loader-a.mjs main.mjs
echo "## c6: module.register"
cd /w/c6; run deno run main.mjs
echo "## c7: --preload is an alias of --import"
cd /w/c1; run deno run --preload ./loader.mjs main.mjs
