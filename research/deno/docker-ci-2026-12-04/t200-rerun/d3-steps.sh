#!/bin/sh
# Runs inside denoland/deno:alpine-2.9.8 with the original lab folder mounted at /w.
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
deno --version; echo
fresh() { rm -rf /tmp/app; cp -r /w/app /tmp/app; cd /tmp/app; }
cov() { run deno test --allow-net --coverage=cov/; echo '$ deno coverage --lcov cov/ > cov.lcov'; deno coverage --lcov cov/ > cov.lcov; echo "[exit $?]"; echo; run ls cov; }

echo "## D3a (control, as the original lab): deno.json without an exclude"
fresh; run cat deno.json; cov
echo '$ deno fmt --check 2>&1 | tail -3'; deno fmt --check > /tmp/fmt.txt 2>&1; e=$?; tail -3 /tmp/fmt.txt; echo "[exit $e]"; echo

echo "## D3b: \"fmt\": { \"exclude\": [\"cov/\"] } added to deno.json"
fresh
printf '{\n  "tasks": {\n    "start": "deno run --allow-net=0.0.0.0:8000 main.ts"\n  },\n  "fmt": { "lineWidth": 100, "exclude": ["cov/"] },\n  "lint": { "rules": { "tags": ["recommended"] } }\n}\n' > deno.json
run cat deno.json; cov
run deno fmt --check

echo "## D3c: original deno.json, the CLI flag --ignore=cov/ instead"
fresh; cov
run deno fmt --check --ignore=cov/
