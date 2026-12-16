#!/usr/bin/env bash
# Option E: how the packages are built, what a rebuild costs, and exports maps that point at source files.
# Usage (from the lab folder): bash scripts/lab.sh e-build
# Every time below is one wall-clock observation on one machine, not a benchmark.
set -euo pipefail
. scripts/lib.sh
E=$SHOP/e-packages
BIN=$E/node_modules/.bin
[ -d "$SHOP/node_modules" ] && { echo "shop/node_modules exists; remove it first (see README)." >&2; exit 2; }
cd "$E"
tsc() { "$BIN/tsc" "$@"; }
header "Option E: building the seven packages (shop/e-packages). TypeScript $(tsc -v | cut -d' ' -f2); every time is one observation, not a benchmark"
wipe() { find packages -name dist -prune -exec rm -rf {} +; }
# timed <command...>: runs it, prints what project references report, the exit code and the wall-clock time
timed() {
  printf '$ %s\n' "$*"
  local start end code
  start=$(date +%s%N); set +e; "$@" > "$E/build.log" 2>&1; code=$?; set -e; end=$(date +%s%N)
  grep -E 'error TS|ERR_|Building project|is up to date|Updating unchanged|Scope|packages/[a-z]+ build' "$E/build.log" | sed -E "s/^\[[^]]+\] //; s/^[0-9:]+ ?[AP]?M? - //" | awk '/error TS/ { if (++errors > 3) next } { print }' | head -24 || true
  [ "$(grep -c 'error TS' "$E/build.log")" -gt 3 ] && echo "... $(grep -c 'error TS' "$E/build.log") lines with 'error TS' in all: $(grep -o 'error TS[0-9]*' "$E/build.log" | sort | uniq -c | tr -s ' ' | tr '\n' ';')"
  echo "[exit $code; $(awk "BEGIN { printf \"%.1f\", ($end - $start) / 1000000000 }") s]"
  rm -f "$E/build.log"
}

h "what the layout adds: configuration files"
echo "workspace root: $(ls package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json tsconfig.json eslint.config.mjs .dependency-cruiser.cjs vitest.config.mts | tr '\n' ' ')"
for pkg in $(ls packages); do echo "packages/$pkg: $(cd "packages/$pkg" && for f in package.json tsconfig*.json; do printf '%s %s lines; ' "$f" "$(wc -l < "$f")"; done)"; done
echo "lines of package.json and tsconfig*.json in the seven packages: $(cat packages/*/package.json packages/*/tsconfig*.json | wc -l); in the workspace root (package.json, pnpm-workspace.yaml, tsconfig.base.json, tsconfig.json): $(cat package.json pnpm-workspace.yaml tsconfig.base.json tsconfig.json | wc -l)"
echo "the same service as one package, shop/bc-files with its share of shop/package.json: package.json $(wc -l < "$SHOP/package.json") lines, tsconfig.json $(wc -l < "$SHOP/bc-files/tsconfig.json"), tsconfig.build.json $(wc -l < "$SHOP/bc-files/tsconfig.build.json"), area-public-files.json $(wc -l < "$SHOP/bc-files/area-public-files.json")"

h "B1 a clean build with project references: one command from the workspace root"
wipe
timed tsc -b --verbose
echo "files in the seven dist/ folders: $(find packages -path '*/dist/*' -type f | wc -l)"

h "B2 the same command again, nothing edited"
timed tsc -b --verbose

h "B3 after an edit inside one method of packages/orders/src/orders.service.ts (its .d.ts does not change)"
cp packages/orders/src/orders.service.ts packages/orders/src/orders.service.ts.saved
sed -i '0,/^  constructor/s//  private readonly editedForTheLab = 1;\n  constructor/' packages/orders/src/orders.service.ts
echo "~ $(grep -n 'editedForTheLab' packages/orders/src/orders.service.ts)"
timed tsc -b --verbose
mv packages/orders/src/orders.service.ts.saved packages/orders/src/orders.service.ts

h "B4 after an edit that changes what a public file of the orders package declares (a new export in orders.config.ts)"
cp packages/orders/src/orders.config.ts packages/orders/src/orders.config.ts.saved
echo "export const ORDERS_DEBUG_DEFAULTS = { maxQty: 1 };" >> packages/orders/src/orders.config.ts
timed tsc -b --verbose
mv packages/orders/src/orders.config.ts.saved packages/orders/src/orders.config.ts
tsc -b

h "B5 a clean build without tsc -b: tsc -p in each package, in dependency order"
wipe
echo '--- pnpm -r run build runs the build script of every package in that order; on this machine it stopped before the first script:'
printf '$ pnpm -r run build\n'; set +e; pnpm -r run build 2>&1 | tr -d '\r' | grep -vE '^\s*$' | sed -E 's/^ +[│╰─▶ ]*//' | tr -d '\n' | sed -E 's/[0-9a-f]{64}\.[0-9a-f-]+\.jsonl/<hash>.jsonl/; s/$/\n/'; echo "[exit ${PIPESTATUS[0]}]"; set -e
echo "(the path pnpm names is longer than 260 characters here, the limit of Windows paths without the long-path setting; the lab folder lies deep in a temporary folder)"
echo '--- the same order by hand: seven commands'
start=$(date +%s%N)
for pkg in kernel platform orders inventory payments queries app; do run tsc -p "packages/$pkg/tsconfig.json"; done
echo "[seven commands; $(awk "BEGIN { printf \"%.1f\", ($(date +%s%N) - $start) / 1000000000 }") s]"
echo "files in the seven dist/ folders: $(find packages -path '*/dist/*' -type f | wc -l) (the *.spec.ts files are not type-checked by these commands)"

h "B6 one package alone on a clean tree: the app package before the packages it imports are built"
wipe
timed tsc -p packages/app/tsconfig.json
wipe
tsc -b

h "B7 an exports map that points at source files (the orders package: ./src/<file>.ts in place of ./dist/<file>.js and .d.ts)"
cp packages/orders/package.json packages/orders/package.json.saved
node -e "const fs=require('fs');const f='packages/orders/package.json';const j=JSON.parse(fs.readFileSync(f,'utf8'));for(const k of Object.keys(j.exports))j.exports[k]='./src/'+k.slice(2)+'.ts';fs.writeFileSync(f,JSON.stringify(j,null,2)+'\n')"
echo "~ packages/orders/package.json exports: $(node -e "console.log(JSON.stringify(require('./packages/orders/package.json').exports))")"
timed tsc -b --force
printf '$ node packages/app/dist/main.js   (it loads @shop/orders/orders.module through the edited map)\n'
set +e; (cd packages/app && node dist/main.js 2>&1 | grep -E "orders\.module\.ts:|^@|SyntaxError" | head -3); echo "[exit ${PIPESTATUS[0]}]"
printf '$ vitest run\n'; "$BIN/vitest" run 2>&1 | grep -E '^ *(Test Files|Tests) |Error' | head -4; echo "[exit ${PIPESTATUS[0]}]"; set -e
mv packages/orders/package.json.saved packages/orders/package.json
find packages -name node_modules -prune -o -name dist -prune -o \( -name '*.js' -o -name '*.d.ts' \) -print | sort | sed 's/^/stray output removed: /'
find packages -name node_modules -prune -o -name dist -prune -o \( -name '*.js' -o -name '*.d.ts' \) -exec rm -f {} +
wipe
