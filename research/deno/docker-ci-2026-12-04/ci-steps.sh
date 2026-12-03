#!/bin/sh
# The documented CI steps, run in denoland/deno:alpine-2.9.8 on a copy of app/.
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
deno --version; echo
rm -rf /tmp/app; cp -r /w/app /tmp/app; cd /tmp/app
run deno ci
run ls
run deno fmt --check
run deno lint
run deno test --allow-net --coverage=cov/
echo '$ deno coverage --lcov cov/ > cov.lcov'; deno coverage --lcov cov/ > cov.lcov; echo "[exit $?]"; head -5 cov.lcov; echo
run deno coverage cov/
echo "## deno fmt --check run AFTER the coverage step (cov/ now exists)"
run deno fmt --check
rm -rf cov cov.lcov
echo "## a formatting violation"
printf 'export const x = {a:1}\n' > bad.ts
run deno fmt --check
echo "## a lint violation"
printf 'export function f() { var y = 1; return y; }\n' > bad.ts
run deno lint bad.ts
rm bad.ts
echo "## deno ci after adding a jsr dependency without refreshing the lockfile (offline)"
printf '{ "imports": { "@std/assert": "jsr:@std/assert@1.0.13" } }\n' > deno.json
run deno ci
