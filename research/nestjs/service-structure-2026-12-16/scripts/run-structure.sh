#!/usr/bin/env bash
# Layout and boundaries (S1 to S8, W1 to W10). S8 needs PostgreSQL (bash scripts/lab.sh up).
# Usage (from the lab folder): bash scripts/lab.sh structure
set -euo pipefail
. scripts/lib.sh
TSC=$LAB/node_modules/.bin/tsc
version_of() { sed -n 's/.*"version": "\(.*\)".*/\1/p' "$SHOP/node_modules/$1/package.json" | head -1; }
tsc() { "$TSC" "$@"; }
eslint() { "$BIN/eslint" "$@"; }
depcruise() { "$BIN/depcruise" "$@"; }
header "Layout and boundaries: TypeScript $(tsc -v | cut -d' ' -f2), ESLint $(eslint -v), eslint-plugin-boundaries $(version_of eslint-plugin-boundaries), typescript-eslint $(version_of typescript-eslint), dependency-cruiser $(depcruise --version)"

cd "$SHOP"
h "S1: the final layout (c): what imports what, and the three checks on it"
echo '--- files (shop/src, shop/test)'; tree . | grep -E '^  (src|test)/'
echo '--- imports between the folders of src/ (from dependency-cruiser, type-only imports included, spec files left out)'
depcruise src --config .dependency-cruiser.cjs --output-type json | node "$LAB/scripts/import-summary.cjs"
run tsc -p tsconfig.json
run eslint src test
run eslint -c eslint.core.config.mjs src
run depcruise src --config .dependency-cruiser.cjs

h "S2: layout (a), folders by technical layer (alt/layers)"
cd "$LAB/alt/layers"; tree . | grep '^  src/'
echo '--- folders that hold a file with "order" in its name:'; find src -name '*order*' | sed 's#/[^/]*$##' | sort -u | sed 's/^/  /'
tsc -p tsconfig.json; run node dist/main.js

cd "$SHOP"
h "S3: one broken rule per variant file, and what each tool says (shop/, scripts/variants/)"
# variant <destination folder in shop/> <file in scripts/variants> [second file]
variant() {
  local dest=$1 first=$2; shift
  printf '\n### %s -> shop/%s/\n' "$first" "$dest"
  grep -E '^(//|import)' "$LAB/scripts/variants/$first" | head -2
  for f in "$@"; do cp "$LAB/scripts/variants/$f" "$dest/"; done
  set +e
  printf 'tsc (type-check)          : '; out=$(tsc -p tsconfig.json 2>&1); echo "exit $? $(echo "$out" | head -1)"
  printf 'eslint boundaries plugin  : '; out=$(eslint src 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"
  printf 'eslint no-restricted-imp. : '; out=$(eslint -c eslint.core.config.mjs src 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"
  printf 'dependency-cruiser        : '; out=$(depcruise src --config .dependency-cruiser.cjs 2>&1); echo "exit $? $(echo "$out" | grep -E '^ +error ' | head -1 | sed -E 's/ +/ /g')"
  set -e
  for f in "$@"; do rm -f "${dest:?}/${f:?}"; done
}
variant src/areas/orders v1-deep-import.ts
variant src/areas/orders v2-area-index.ts
variant src/areas/orders v3-type-only.ts
variant src/kernel v4-kernel-up.ts
variant src/platform/http v5-platform-up.ts
variant src v6-root-deep.ts
variant src/queries/order-summaries v7-query-area.ts
variant src/areas/orders v8-cycle-a.ts v8-cycle-b.ts
echo; echo '--- v3 again with dependency-cruiser told to look at the compiled output only (tsPreCompilationDeps: false)'
cp "$LAB/scripts/variants/v3-type-only.ts" src/areas/orders/
sed 's/tsPreCompilationDeps: true/tsPreCompilationDeps: false/' .dependency-cruiser.cjs > .dependency-cruiser.post.cjs
run depcruise src --config .dependency-cruiser.post.cjs
rm -f src/areas/orders/v3-type-only.ts .dependency-cruiser.post.cjs
echo '--- after the variants were removed'; run tsc -p tsconfig.json

h "S4: what a Nest module's exports protects, and how a port is bound (shop/lab/wiring.ts)"
tsc -p tsconfig.lab.json
node dist-lab/lab/wiring.js

h "S5: import cycles"
echo '--- CommonJS, two files that require each other (alt/cycles/cjs)'; run node "$LAB/alt/cycles/cjs/main.js"
echo '--- ES modules, the same two classes (alt/cycles/esm)'
printf '$ node alt/cycles/esm/main.mjs\n'; node "$LAB/alt/cycles/esm/main.mjs" 2>&1 | grep -v -E '^ +at |^$|^Node.js' || true
echo '--- two Nest modules in two files that import each other, compiled to CommonJS (shop/lab/cycle/a-*, b-*)'
run node dist-lab/lab/cycle/run-plain.js
echo '--- the same with forwardRef() on both imports arrays and on both constructor parameters (c-*, d-*)'
run node dist-lab/lab/cycle/run-forwardref.js
echo '--- the tools on shop/lab/cycle'
run depcruise lab/cycle --config .dependency-cruiser.cjs
printf 'tsc -p tsconfig.lab.json (run at the start of S4): exit 0\n'

h "S6: TypeScript project references (alt/references)"
cd "$LAB/alt/references"; rm -rf kernel/dist inventory/dist orders/dist; find . -name "*.tsbuildinfo" -delete
echo '--- orders imports inventory, and its tsconfig references only kernel'
printf '$ tsc -b orders/tsconfig.noref.json\n'
set +e; tsc -b orders/tsconfig.noref.json 2>&1 | grep -E "error TS"; echo "[exit ${PIPESTATUS[0]}]"; set -e
echo '--- the reference is added; a second file imports inventory/src/store.ts, which inventory means to keep private'
run tsc -b orders/tsconfig.ref.json
echo '--- inventory references orders and orders references inventory'
run tsc -b orders/tsconfig.cycle.json

h "S7: workspace packages with an exports map (alt/wspkg, pnpm workspace, node_modules linked per package)"
cd "$LAB/alt/wspkg/packages"; rm -rf kernel/dist inventory/dist orders/dist app/dist
for p in kernel inventory orders app; do (cd $p && tsc -p tsconfig.json); done
echo '--- the four packages build in dependency order, and the app wires them'; run node app/dist/main.js
echo '--- orders imports @wspkg/inventory, which its package.json does not list'
(cd orders && run tsc -p tsconfig.undeclared.json && run node variants/undeclared.cjs)
echo '--- the app imports a file of @wspkg/inventory that its exports map does not name'
(cd app && run tsc -p tsconfig.deep.json && run node variants/deep.cjs)

cd "$SHOP"
echo
node dist-lab/lab/convention.js | sed -n '/^## S8/,$p'
