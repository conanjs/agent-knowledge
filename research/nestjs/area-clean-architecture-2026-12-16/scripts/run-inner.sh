#!/usr/bin/env bash
# P5: a text search that shows what domain/, application/ and orders.ports.ts import.
# Usage (from the lab folder): bash scripts/lab.sh inner
set -euo pipefail
. scripts/lib.sh
cd "$SHOP"
O=src/areas/orders
INNER="$O/domain $O/application $O/orders.ports.ts"
header "P5: what the inner rings of the orders area import (a text search with GNU grep $(grep --version | head -1 | sed 's/.* //'))"
echo "# searched: $INNER"
h "files searched"
find $INNER -type f | sort
h "an import of @nestjs, typeorm or pg (no line is expected, and grep then exits 1)"
run grep -rnE "(from|import|require\() *['\"](@nestjs|typeorm|pg)(/|['\"])" $INNER
h "a decorator, reflect-metadata, a Node.js module, process.env, the clock or random numbers (no line is expected)"
run grep -rnE "^\s*@[A-Za-z]+\(|reflect-metadata|['\"]node:|process\.env|new Date|Date\.now|Math\.random|randomUUID" $INNER
h "every import source of those files, with the number of import statements"
grep -rhoE "^import .* from '[^']+'" $INNER | sed -E "s/.* from '([^']+)'/\1/" | sort | uniq -c
h "the same for the files that are not unit tests"
grep -hoE "^import .* from '[^']+'" $(find $INNER -type f ! -name '*.spec.ts') | sed -E "s/.* from '([^']+)'/\1/" | sort | uniq -c
h "for comparison: the packages the outer ring of the area imports (adapters/, orders.module.ts, orders.config.ts)"
grep -rhoE "^import .* from '[^.'][^']*'" $O/adapters $O/orders.module.ts $O/orders.config.ts | sed -E "s/.* from '([^']+)'/\1/" | sort | uniq -c
