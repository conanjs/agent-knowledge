#!/bin/sh
# Runs the trust-policy lab with no network. Usage, from the host:
#   docker run --rm --network none -e NO_COLOR=1 -v <lab>:/w -w /w denoland/deno:alpine-2.9.8 sh run.sh
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
show() { echo "\$ cat $1"; cat "$1"; echo; }
echo "## deno --version"; deno --version; echo
echo "## t1: .npmrc with the trust policy, install offline"
cd /w/t1; show .npmrc; show deno.json
run deno install
echo "## t2: same project without .npmrc"
cd /w/t2; run deno install
echo "## t1: verbose resolution log, lines about npmrc, trust or age"
cd /w/t1; echo '$ deno install --log-level=debug 2>&1 | grep -iE "npmrc|trust|release.age|minimum" | head -20'
deno install --log-level=debug 2>&1 | grep -iE "npmrc|trust|release.age|minimum" | head -20; echo
echo "## t3: deno ci without deno.lock"
cd /w/t3; run deno ci
echo "## t4: deno ci with a lockfile missing the jsr entry"
cd /w/t4; show deno.lock; run deno ci
echo "## t4: deno install --frozen (same project)"
run deno install --frozen
echo "## t5: minimum dependency age values"
cd /w/t5
run deno install
run deno install --minimum-dependency-age=PT72H
run deno install --minimum-dependency-age=0
run deno install --minimum-dependency-age=3days
echo '{ "minimumDependencyAge": "soon" }' > deno.json; show deno.json; run deno install
echo '{ "minimumDependencyAge": "P3D" }' > deno.json
echo "## t6: deno audit offline"
cd /w/t6
run deno audit
run deno audit --ignore-registry-errors
echo "## help text: trust and age options"
echo '$ deno install --help | grep -iE -A2 "minimum-dependency-age|frozen|trust"'
deno install --help | grep -iE -A2 "minimum-dependency-age|frozen|trust"; echo
echo '$ deno ci --help'; deno ci --help; echo
