#!/usr/bin/env bash
# The one-package build beside option E's, and what an installed enclosing workspace does to option E.
# Needs BOTH installs: "bash scripts/lab.sh install" (the lab's workspace, shop/node_modules) and "bash scripts/lab.sh e-install".
# Usage (from the lab folder): bash scripts/lab.sh e-baseline     Remove shop/node_modules afterwards.
set -euo pipefail
. scripts/lib.sh
E=$SHOP/e-packages
[ -d "$SHOP/node_modules" ] || { echo "shop/node_modules is missing: run bash scripts/lab.sh install first." >&2; exit 2; }
tsc() { "$SHOP/node_modules/.bin/tsc" "$@"; }
header "The same service as one package (shop/bc-files), built beside option E. TypeScript $(tsc -v | cut -d' ' -f2); every time is one observation, not a benchmark"
timed() {
  printf '$ %s\n' "$*"
  local start end code
  start=$(date +%s%N); set +e; "$@" 2>&1 | head -5; code=${PIPESTATUS[0]}; set -e; end=$(date +%s%N)
  echo "[exit $code; $(awk "BEGIN { printf \"%.1f\", ($end - $start) / 1000000000 }") s]"
}
cd "$SHOP/bc-files"
h "T1 a clean build: one command, one tsconfig"
rm -rf dist
timed tsc -p tsconfig.build.json
echo "files in dist/: $(find dist -type f | wc -l)"
h "T2 the same command after an edit inside one method of src/areas/orders/orders.service.ts"
cp src/areas/orders/orders.service.ts src/areas/orders/orders.service.ts.saved
sed -i '0,/^  constructor/s//  private readonly editedForTheLab = 1;\n  constructor/' src/areas/orders/orders.service.ts
echo "~ $(grep -n 'editedForTheLab' src/areas/orders/orders.service.ts)"
timed tsc -p tsconfig.build.json
mv src/areas/orders/orders.service.ts.saved src/areas/orders/orders.service.ts
rm -rf dist

h "W1 option E inside an installed enclosing workspace: the kernel package imports zod, which it does not declare (U1 of out/e-packages.txt)"
cd "$E"
echo "shop/node_modules/zod exists: $([ -e "$SHOP/node_modules/zod" ] && echo yes || echo no); packages/kernel/node_modules/zod exists: $([ -e packages/kernel/node_modules/zod ] && echo yes || echo no)"
printf '%s\n' "import { z } from 'zod';" "export const schema = z.string();" > packages/kernel/src/u1-undeclared.ts
set +e
printf 'tsc -b                    : '; out=$(node_modules/.bin/tsc -b packages/kernel 2>&1); echo "exit $? $(echo "$out" | head -1)"
printf 'node require()            : '; out=$(cd packages/kernel/dist && node -e "require('zod')" 2>&1); echo "exit $? $(echo "$out" | grep -E "^Error" | head -1)"
set -e
rm -f packages/kernel/src/u1-undeclared.ts
rm -rf packages/kernel/dist
