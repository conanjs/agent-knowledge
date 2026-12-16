#!/usr/bin/env bash
# P8: what one import pulls in, through the barrel and through the file. Usage (from the lab folder): bash scripts/lab.sh loaded
set -euo pipefail
. scripts/lib.sh
header "P8: files loaded by one require() of the compiled service (CommonJS), counted from require.cache after reflect-metadata; one run each, no timing"
for dir in a-barrel bc-files d-internal; do (cd "$SHOP/$dir" && rm -rf dist && "$BIN/tsc" -p tsconfig.build.json); done
count() { (cd "$SHOP/$1" && node "$LAB/scripts/count-loaded.cjs" dist "${@:2}"); }
h "a consumer that needs one name of the orders area: ordersSection (the settings section)"
echo '--- option A: the only import the rules allow from outside is the folder (index.js)'; count a-barrel areas/orders/index --own
echo '--- options B and C: the file that declares it'; count bc-files areas/orders/orders.config --own
echo '--- option D: the file that declares it'; count d-internal areas/orders/orders.config --own
h "a consumer that needs one name of the payments area: PaymentsConfig"
echo '--- option A'; count a-barrel areas/payments/index --own
echo '--- options B and C'; count bc-files areas/payments/payments.config --own
h "the whole program: the root module of the API and of the worker"
for dir in a-barrel bc-files d-internal; do echo "--- shop/$dir"; count "$dir" api.module; count "$dir" worker.module; done
h "the import graph dependency-cruiser sees (src and test)"
(cd "$SHOP/a-barrel" && echo "option A:        $("$BIN/depcruise" src test --config .dependency-cruiser.cjs 2>&1 | grep -o '[0-9]* modules, [0-9]* dependencies cruised')")
(cd "$SHOP/bc-files" && echo "options B and C: $("$BIN/depcruise" src test --config .dependency-cruiser.b.cjs 2>&1 | grep -o '[0-9]* modules, [0-9]* dependencies cruised')")
(cd "$SHOP/d-internal" && echo "option D:        $("$BIN/depcruise" src test --config .dependency-cruiser.cjs 2>&1 | grep -o '[0-9]* modules, [0-9]* dependencies cruised')")
h "names importable from outside, per area: the names index.ts re-exports (A) against every export of the public files (B, C, D)"
cd "$SHOP"
for area in orders inventory payments; do
  a=$(grep -o '{[^}]*}' a-barrel/src/areas/$area/index.ts | tr -d '{}' | tr ',' '\n' | sed -E 's/^ *(type )?//; s/ *$//' | grep -c .)
  b=$(node -e "const l=require('./bc-files/area-public-files.json')['$area'];let n=0;for(const f of l){n+=(require('fs').readFileSync('bc-files/src/areas/$area/'+f,'utf8').match(/^export /gm)||[]).length}console.log(n)")
  echo "$area: index.ts re-exports $a names; the public files export $b names"
done
