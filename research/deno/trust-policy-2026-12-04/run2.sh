#!/bin/sh
# Second pass: the trust policy, minimum age and deno ci against the local
# fake registry (registry.ts), still with --network none. Usage, from the host:
#   docker run --rm --network none -e NO_COLOR=1 -v <lab>:/w -w /w denoland/deno:alpine-2.9.8 sh run2.sh
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
show() { echo "\$ cat $1"; cat "$1"; echo; }
deno run -A /w/registry.ts 2>/tmp/registry.log &
sleep 3
REG='registry=http://127.0.0.1:4873/'
# new project: mk <case> <import specifier> [npmrc lines...]
mk() {
  c=$1; spec=$2; shift 2
  d=/tmp/p/$c; rm -rf $d; mkdir -p $d; cd $d
  export DENO_DIR=/tmp/dd-$c
  printf '{\n  "imports": { "dep": "%s" }\n}\n' "$spec" > deno.json
  echo 'import v from "dep"; console.log("resolved:", v);' > main.ts
  echo "$REG" > .npmrc
  for l in "$@"; do echo "$l" >> .npmrc; done
  echo "## case $c"; show .npmrc; show deno.json
}
lockline() { echo '$ grep -A6 "\"npm\"" deno.lock'; grep -A6 '"npm"' deno.lock; echo; }

mk r1 npm:tp-staged@^1.0.0
run deno install; run deno run main.ts; lockline
mk r2 npm:tp-staged@^1.0.0 trust-policy=no-downgrade
run deno install
mk r3 npm:tp-staged@^1.0.0 trust-policy=no-downgrade 'trust-policy-exclude[]=TP-STAGED'
run deno install; run deno run main.ts
mk r4 npm:tp-staged@^1.0.0 trust-policy=no-downgrade trust-policy-ignore-after=1440
run deno install; run deno run main.ts
mk r5 npm:tp-prov@^1.0.0 trust-policy=no-downgrade
run deno install
mk r6 npm:tp-up@^1.0.0 trust-policy=no-downgrade
run deno install; run deno run main.ts; show deno.lock
mk r7 npm:tp-staged@1.1.0 trust-policy=no-downgrade
run deno install
mk r8 npm:tp-staged@^1.0.0 trust-policy=strict
run deno install; run deno run main.ts
echo "## r9: lock 1.1.0 with the policy off, then turn it on and run deno ci"
mk r9 npm:tp-staged@^1.0.0
run deno install
echo "trust-policy=no-downgrade" >> .npmrc; show .npmrc
rm -rf node_modules /tmp/dd-r9; run deno ci

mk a1 npm:tp-age@^1.0.0
run deno install; run deno run main.ts
mk a2 npm:tp-age@^1.0.0 min-release-age=3
run deno install; run deno run main.ts
mk a3 npm:tp-age@^1.0.0 min-release-age=3
run deno install --minimum-dependency-age=P1D; run deno run main.ts
mk a4 npm:tp-age@^1.0.0 min-release-age=3
printf '{\n  "imports": { "dep": "npm:tp-age@^1.0.0" },\n  "minimumDependencyAge": "P1D"\n}\n' > deno.json; show deno.json
run deno install; run deno run main.ts
mk a5 npm:tp-age@^1.0.0
run deno install --minimum-dependency-age=0; run deno run main.ts
mk a6 npm:tp-age@^1.0.0
run deno install --minimum-dependency-age=3days

mk c1 npm:tp-age@^1.0.0
echo "## c1: deno ci with no deno.lock"; run deno ci; ls
mk c2 npm:tp-age@^1.0.0
run deno install
printf '{\n  "imports": { "dep": "npm:tp-age@^1.0.0", "up": "npm:tp-up@^1.0.0" }\n}\n' > deno.json
echo "## c2: dependency added to deno.json, lockfile not refreshed"; show deno.json
run deno ci
mk c3 npm:tp-age@^1.0.0
run deno install; rm -rf node_modules
echo "## c3: deno ci with an up-to-date lockfile"; run deno ci; run ls node_modules
echo "## registry log (last 15 lines)"; tail -15 /tmp/registry.log
