#!/usr/bin/env bash
# Option E: every area is a workspace package with an exports map (shop/e-packages). Probes P1 to P6 of the
# other options, adapted, plus the probes only packages have. Usage (from the lab folder): bash scripts/lab.sh e
# Every probe adds files (or edits one), runs the tools and removes the files again.
set -euo pipefail
. scripts/lib.sh
E=$SHOP/e-packages
BIN=$E/node_modules/.bin
[ -d "$SHOP/node_modules" ] && { echo "shop/node_modules exists: Node.js would find undeclared packages there (see README). Remove it first." >&2; exit 2; }
cd "$E"
tsc() { "$BIN/tsc" "$@"; }
eslint() { "$BIN/eslint" "$@"; }
depcruise() { "$BIN/depcruise" "$@"; }
version_of() { sed -n 's/.*"version": "\(.*\)".*/\1/p' "$E/node_modules/$1/package.json" | head -1; }
header "Option E. Workspace packages with an exports map (shop/e-packages). TypeScript $(tsc -v | cut -d' ' -f2), ESLint $(eslint -v), dependency-cruiser $(depcruise --version)"
echo "# tools: tsc -b (project references, from the workspace root); node (one require() of the import path, from the importing package's dist/ folder);"
echo "# eslint.config.mjs (ESLint core, one no-restricted-imports pattern); .dependency-cruiser.cjs (three rules); one run per probe"

# four <package> <import path>: one line per tool, exit code and first error
four() {
  local pkg=$1 spec=$2 out
  set +e
  printf 'tsc -b                    : '; out=$(tsc -b 2>&1); echo "exit $? $(echo "$out" | head -1)"
  printf 'node require()            : '; out=$(cd "packages/$pkg/dist" && node -e "try { require('reflect-metadata') } catch {} require('$spec')" 2>&1); echo "exit $? $(echo "$out" | grep -E "^ *code: |^Error: Cannot find module|^Error \[" | sed -E 's/^ +//; s/ in [A-Za-z]:.*//; s/ in \/.*//' | head -2 | tr '\n' ' ')"
  printf 'eslint no-restricted-imp. : '; out=$(eslint packages 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"
  printf 'dependency-cruiser        : '; out=$(depcruise packages --config .dependency-cruiser.cjs 2>&1); echo "exit $? $(echo "$out" | grep -E '^ +error |no dependency violations' | head -1 | sed -E 's/ +/ /g')"
  set -e
}
ADDED=()
# add <path> <line>...: writes a file of the given lines, prints it, and remembers it for cleanup
add() {
  local path=$1; shift
  mkdir -p "$(dirname "$path")"; printf '%s\n' "$@" > "$path"; ADDED+=("$path")
  printf '+ %s\n' "$path"; printf '    %s\n' "$@"
}
# cleanup: removes the added files and what tsc emitted for them
cleanup() {
  local f d
  for f in "${ADDED[@]}"; do
    rm -f "${f:?}"
    d=${f/\/src\//\/dist\/}; d=${d%.ts}
    [ "$d" != "${f%.ts}" ] && rm -f "$d.js" "$d.d.ts"
  done
  ADDED=()
  # tsc writes the output of a source file that lies outside rootDir beside that file; report and remove it
  local stray; stray=$(find packages -name node_modules -prune -o -name dist -prune -o \( -name '*.js' -o -name '*.d.ts' \) -print | sort)
  if [ -n "$stray" ]; then echo "files tsc wrote outside every dist/ folder (removed): $(echo $stray)"; rm -f $stray; fi
}
save() { cp "$1" "$1.saved"; }
restore() { mv "$1.saved" "$1"; }
p() { local title=$1 pkg=$2 spec=$3; shift 3; printf '\n### %s\n' "$title"; add "$@"; four "$pkg" "$spec"; cleanup; }

h "P1: the clean service"
echo "packages: $(ls packages | tr '\n' ' ')"
echo "package.json files: $(find . -name package.json -not -path '*/node_modules/*' | wc -l) (1 of the workspace root, 7 of the packages); tsconfig files: $(find . -name 'tsconfig*.json' -not -path '*/node_modules/*' | wc -l); source files under packages/*/src and packages/app/test: $(find packages -name '*.ts' -not -path '*/node_modules/*' -not -path '*/dist/*' | wc -l); index.ts files in the three area packages: $(find packages/orders packages/inventory packages/payments -name index.ts -not -path '*/node_modules/*' -not -path '*/dist/*' | wc -l)"
for pkg in orders inventory payments; do echo "exports of @shop/$pkg: $(node -e "console.log(Object.keys(require('./packages/$pkg/package.json').exports).join(' '))")"; done
find packages -name dist -prune -exec rm -rf {} +
run tsc -b
run eslint packages
run depcruise packages --config .dependency-cruiser.cjs

h "P2: one boundary violation per probe (the importing package does not declare the other one, except the app package, which declares all six)"
p "V1 an area imports another area's private file" orders '@shop/inventory/inventory.store' packages/orders/src/v1-deep-import.ts \
  "import { InventoryStore } from '@shop/inventory/inventory.store';" "export const reachedIntoInventory = InventoryStore.name;"
p "V2 an area imports another area's public entry, without declaring the package" orders '@shop/inventory/inventory.service' packages/orders/src/v2-area-entry.ts \
  "import { InventoryService } from '@shop/inventory/inventory.service';" "export const usesInventoryFacade = InventoryService.name;"
p "V3 a type-only import of another area's private entity" orders '@shop/inventory/stock.entity' packages/orders/src/v3-type-only.ts \
  "import type { StockEntity } from '@shop/inventory/stock.entity';" "export function onHand(row: StockEntity): number {" "  return row.onHand;" "}"
p "V4 the kernel package imports an area" kernel '@shop/orders/orders.config' packages/kernel/src/v4-kernel-up.ts \
  "import { OrdersConfig } from '@shop/orders/orders.config';" "export const kernelKnowsOrders = OrdersConfig.name;"
p "V5 the platform package imports an area" platform '@shop/payments/payments.service' packages/platform/src/http/v5-platform-up.ts \
  "import { PaymentsService } from '@shop/payments/payments.service';" "export const platformKnowsPayments = PaymentsService.name;"
p "V6 the app package (which declares @shop/inventory) imports an area's private file" app '@shop/inventory/inventory.store' packages/app/src/v6-root-deep.ts \
  "import { InventoryStore } from '@shop/inventory/inventory.store';" "export const rootReachedDeep = InventoryStore.name;"
p "V7 the queries package imports an area" queries '@shop/inventory/inventory.service' packages/queries/src/order-summaries/v7-query-area.ts \
  "import { InventoryService } from '@shop/inventory/inventory.service';" "export const queryKnowsInventory = InventoryService.name;"
p "V9 a file under the app package's test/ imports an area's private file" app '@shop/inventory/inventory.store' packages/app/test/v9-test-deep.ts \
  "import { InventoryStore } from '@shop/inventory/inventory.store';" "export const testReachedDeep = InventoryStore.name;"

h "P2b: paths that go around the package name"
p "C1 an area climbs into a neighbour's src/ folder (the neighbour is not declared)" orders '../../inventory/src/inventory.store' packages/orders/src/c1-climb-src.ts \
  "import { InventoryStore } from '../../inventory/src/inventory.store';" "export const climbed = InventoryStore.name;"
p "C2 the app package climbs into the src/ folder of a package it declares and references" app '../../inventory/src/inventory.store' packages/app/src/c2-climb-src.ts \
  "import { InventoryStore } from '../../inventory/src/inventory.store';" "export const climbed = InventoryStore.name;"
p "C3 the app package climbs into the dist/ folder of a package it declares" app '../../inventory/dist/inventory.store' packages/app/src/c3-climb-dist.ts \
  "import { InventoryStore } from '../../inventory/dist/inventory.store';" "export const climbed = InventoryStore.name;"
p "C4 an area climbs into the dist/ folder of an area it does not declare" orders '../../inventory/dist/inventory.store' packages/orders/src/c4-climb-dist.ts \
  "import { InventoryStore } from '../../inventory/dist/inventory.store';" "export const climbed = InventoryStore.name;"
p "C5 the app package names the dist/ folder through the package name" app '@shop/inventory/dist/inventory.store' packages/app/src/c5-name-dist.ts \
  "import { InventoryStore } from '@shop/inventory/dist/inventory.store';" "export const reached = InventoryStore.name;"
p "U1 a package imports an outside package it does not declare (the kernel package and zod)" kernel 'zod' packages/kernel/src/u1-undeclared.ts \
  "import { z } from 'zod';" "export const schema = z.string();"

h "P6: a cycle between two files inside one package"
add packages/orders/src/v8-cycle-a.ts "import { b } from './v8-cycle-b';" "export const a = 'a';" "export const seenFromA = b;"
add packages/orders/src/v8-cycle-b.ts "import { a } from './v8-cycle-a';" "export const b = 'b';" "export const seenFromB = a;"
four orders './v8-cycle-a'; cleanup

h "P3: a file of an area imports the area's own public entry"
CTRL=packages/orders/src/orders.controller.ts
printf '\n### X1 orders.controller.ts imports OrdersService from %s (there is no index.ts)\n' "'./index'"
save "$CTRL"; sed -i "s#from './orders.service'#from './index'#" "$CTRL"; grep -n "index'" "$CTRL"
four orders './index'; restore "$CTRL"
p "X2 a new file of the orders package imports the package by its own name" orders '@shop/orders/orders.service' packages/orders/src/x2-own-name.ts \
  "import { OrdersService } from '@shop/orders/orders.service';" "export const viaOwnName = OrdersService.name;"
p "X2b the same for a private file of the package" orders '@shop/orders/orders.store' packages/orders/src/x2b-own-name-private.ts \
  "import { OrdersStore } from '@shop/orders/orders.store';" "export const viaOwnName = OrdersStore.name;"
p "X3 a new file imports the file by its relative path (the ordinary import inside a package)" orders './orders.service' packages/orders/src/x3-own-file.ts \
  "import { OrdersService } from './orders.service';" "export const viaOwnFile = OrdersService.name;"

h "P4: adding a file to an area"
printf '\n### N1 a new private file, and the app package imports it\n'
add packages/orders/src/pricing.ts "export function priceWithTax(cents: number): number {" "  return Math.round(cents * 1.1);" "}"
add packages/app/src/n1-outside.ts "import { priceWithTax } from '@shop/orders/pricing';" "export const n1 = priceWithTax(100);"
echo "edited besides the new file: nothing"
four app '@shop/orders/pricing'; cleanup

printf '\n### N2 a new public file orders.events.ts, nothing else edited, and the app package imports it\n'
add packages/orders/src/orders.events.ts "export const ORDER_EVENTS = ['orders.order-placed.v1'] as const;"
add packages/app/src/n2-outside.ts "import { ORDER_EVENTS } from '@shop/orders/orders.events';" "export const n2 = ORDER_EVENTS.length;"
four app '@shop/orders/orders.events'
printf '\n### N3 the same after the one edit that makes the file public: an entry in the exports map of packages/orders/package.json (no install)\n'
add_export() { node -e "const fs=require('fs');const f='packages/orders/package.json';const j=JSON.parse(fs.readFileSync(f,'utf8'));j.exports['./orders.events']={types:'./dist/orders.events.d.ts',default:'./dist/orders.events.js'};fs.writeFileSync(f,JSON.stringify(j,null,2)+'\n')"; echo "~ packages/orders/package.json exports: $(node -e "console.log(Object.keys(require('./packages/orders/package.json').exports).join(' '))")"; }
save packages/orders/package.json; add_export
four app '@shop/orders/orders.events'; cleanup

printf '\n### N4 the slip: the exports map still names ./orders.events and the file is gone; the tree is otherwise clean\n'
echo "packages/orders/src/orders.events.ts exists: $([ -e packages/orders/src/orders.events.ts ] && echo yes || echo no)"
four app '@shop/orders/orders.service'
printf '\n### N4b with that entry still in the map, a helper is created under that name and the app package imports it\n'
add packages/orders/src/orders.events.ts "export const ORDER_EVENTS = ['orders.order-placed.v1'] as const;"
add packages/app/src/n4-outside.ts "import { ORDER_EVENTS } from '@shop/orders/orders.events';" "export const n4 = ORDER_EVENTS.length;"
four app '@shop/orders/orders.events'; cleanup; restore packages/orders/package.json

printf '\n### N5 a second name exported from a public file (orders.config.ts) that the area does not mean to publish\n'
save packages/orders/src/orders.config.ts; echo "export const ORDERS_DEBUG_DEFAULTS = { maxQty: 1 };" >> packages/orders/src/orders.config.ts
echo "~ packages/orders/src/orders.config.ts: $(tail -1 packages/orders/src/orders.config.ts)"
add packages/app/src/n5-outside.ts "import { ORDERS_DEBUG_DEFAULTS } from '@shop/orders/orders.config';" "export const n5 = ORDERS_DEBUG_DEFAULTS.maxQty;"
four app '@shop/orders/orders.config'; cleanup; restore packages/orders/src/orders.config.ts

printf '\n### N6 an exports map with a pattern and no list (the payments package): every file is public, the provider/ folder is not\n'
save packages/payments/package.json
node -e "const fs=require('fs');const f='packages/payments/package.json';const j=JSON.parse(fs.readFileSync(f,'utf8'));j.exports={'./provider/*':null,'./*':{types:'./dist/*.d.ts',default:'./dist/*.js'}};fs.writeFileSync(f,JSON.stringify(j,null,2)+'\n')"
echo "~ packages/payments/package.json exports: $(node -e "console.log(JSON.stringify(require('./packages/payments/package.json').exports))")"
echo '--- the clean service'
four app '@shop/payments/payments.service'
echo '--- the app package imports a file of the provider/ folder'
add packages/app/src/n6-outside.ts "import { ProviderClient } from '@shop/payments/provider/provider.client';" "export const n6 = ProviderClient.name;"
four app '@shop/payments/provider/provider.client'; cleanup
echo '--- a new helper directly in packages/payments/src/, and the app package imports it'
add packages/payments/src/pricing.ts "export function priceWithTax(cents: number): number {" "  return Math.round(cents * 1.1);" "}"
add packages/app/src/n6b-outside.ts "import { priceWithTax } from '@shop/payments/pricing';" "export const n6b = priceWithTax(100);"
four app '@shop/payments/pricing'; cleanup
restore packages/payments/package.json

h "P5: adding a whole new area, the package @shop/shipping"
install() { printf '$ pnpm install %s\n' "$*"; set +e; pnpm install "$@" 2>&1 | grep -v '^Progress' | grep -E 'ERR_|WARN|Scope|Lockfile|cyclic|Done|Packages:|^\+|^-' | sed -E 's/ in [0-9.]+m?s / in <time> /' | head -8; echo "[exit ${PIPESTATUS[0]}]"; set -e; }
printf '\n### A1 the new package (4 files) and the app package imports its module; no other file edited, no install\n'
add packages/shipping/package.json '{' '  "name": "@shop/shipping",' '  "private": true,' '  "version": "0.0.0",' '  "exports": {' '    "./shipping.module": { "types": "./dist/shipping.module.d.ts", "default": "./dist/shipping.module.js" },' '    "./shipping.service": { "types": "./dist/shipping.service.d.ts", "default": "./dist/shipping.service.js" }' '  },' '  "scripts": { "build": "tsc -p tsconfig.json" },' '  "dependencies": { "@nestjs/common": "12.6.3", "@nestjs/core": "12.6.3", "reflect-metadata": "0.2.2", "rxjs": "7.8.2" }' '}'
add packages/shipping/tsconfig.json '{' '  "extends": "../../tsconfig.base.json",' '  "compilerOptions": { "rootDir": "./src", "outDir": "./dist", "tsBuildInfoFile": "./dist/tsconfig.tsbuildinfo" },' '  "include": ["src"],' '  "exclude": ["src/**/*.spec.ts"]' '}'
add packages/shipping/src/shipping.service.ts "import { Injectable } from '@nestjs/common';" "@Injectable()" "export class ShippingService {}"
add packages/shipping/src/shipping.module.ts "import { Module } from '@nestjs/common';" "import { ShippingService } from './shipping.service';" "@Module({ providers: [ShippingService], exports: [ShippingService] })" "export class ShippingModule {}"
add packages/app/src/n-root-uses-shipping.ts "import { ShippingModule } from '@shop/shipping/shipping.module';" "export const rootUsesShipping = ShippingModule.name;"
four app '@shop/shipping/shipping.module'
printf '\n### A2 the three edits: the dependency in packages/app/package.json, the reference in packages/app/tsconfig.json, the reference in the root tsconfig.json\n'
for f in packages/app/package.json packages/app/tsconfig.json tsconfig.json pnpm-lock.yaml; do save "$f"; done
node -e "
const fs=require('fs');const edit=(f,fn)=>{const j=JSON.parse(fs.readFileSync(f,'utf8'));fn(j);fs.writeFileSync(f,JSON.stringify(j,null,2)+'\n')};
edit('packages/app/package.json',j=>{j.dependencies['@shop/shipping']='workspace:*'});
edit('packages/app/tsconfig.json',j=>{j.references.push({path:'../shipping'})});
edit('tsconfig.json',j=>{j.references.push({path:'packages/shipping'})});"
echo '--- before any install'
four app '@shop/shipping/shipping.module'
echo '--- the install CI runs: the lockfile does not know the new package'
install --frozen-lockfile --offline
echo '--- the install that rewrites the lockfile, from the local store only'
install --offline
echo "pnpm-lock.yaml: $(diff pnpm-lock.yaml.saved pnpm-lock.yaml | grep -c '^>') lines added, $(diff pnpm-lock.yaml.saved pnpm-lock.yaml | grep -c '^<') removed"
four app '@shop/shipping/shipping.module'
printf '\n### A3 an existing area imports the new package without declaring it (a violation)\n'
add packages/orders/src/a3-into-shipping.ts "import { ShippingService } from '@shop/shipping/shipping.service';" "export const ordersKnowsShipping = ShippingService.name;"
four orders '@shop/shipping/shipping.service'
rm -f packages/orders/src/a3-into-shipping.ts packages/orders/dist/a3-into-shipping.*
for f in packages/app/package.json packages/app/tsconfig.json tsconfig.json pnpm-lock.yaml; do restore "$f"; done
rm -rf packages/shipping; cleanup
install --frozen-lockfile --offline >/dev/null

h "P9: one area declares another, and then both declare each other"
for f in packages/orders/package.json packages/orders/tsconfig.json packages/inventory/package.json packages/inventory/tsconfig.json pnpm-lock.yaml; do save "$f"; done
declare_dep() { node -e "
const fs=require('fs');const edit=(f,fn)=>{const j=JSON.parse(fs.readFileSync(f,'utf8'));fn(j);fs.writeFileSync(f,JSON.stringify(j,null,2)+'\n')};
edit('packages/$1/package.json',j=>{j.dependencies['@shop/$2']='workspace:*'});
edit('packages/$1/tsconfig.json',j=>{j.references.push({path:'../$2'})});"; echo "~ packages/$1/package.json: \"@shop/$2\": \"workspace:*\"; packages/$1/tsconfig.json: { \"path\": \"../$2\" }"; }
printf '\n### D1 the orders package declares @shop/inventory (package.json and tsconfig.json) and imports its public entry\n'
declare_dep orders inventory
install --offline
add packages/orders/src/d1-declared.ts "import { InventoryService } from '@shop/inventory/inventory.service';" "export const usesInventoryFacade = InventoryService.name;"
four orders '@shop/inventory/inventory.service'
echo '--- and its private file'
rm packages/orders/src/d1-declared.ts
add packages/orders/src/d1-declared.ts "import { InventoryStore } from '@shop/inventory/inventory.store';" "export const reachedIntoInventory = InventoryStore.name;"
four orders '@shop/inventory/inventory.store'; cleanup
printf '\n### D2 the inventory package declares @shop/orders as well: a cycle of two packages\n'
declare_dep inventory orders
install --offline
run tsc -b
printf '$ pnpm -r run build\n'; set +e; pnpm -r run build 2>&1 | grep -E 'ERR_|WARN|cyclic|error TS|Scope' | head -5; echo "[exit ${PIPESTATUS[0]}]"; set -e
for f in packages/orders/package.json packages/orders/tsconfig.json packages/inventory/package.json packages/inventory/tsconfig.json pnpm-lock.yaml; do restore "$f"; done
install --frozen-lockfile --offline >/dev/null

h "after every probe: the tree is clean again"
find packages -name dist -prune -exec rm -rf {} +
run tsc -b
run depcruise packages --config .dependency-cruiser.cjs
echo "files of shop/e-packages that differ from the committed tree: $(git status --porcelain -- . | grep -vc '^ A ' || true)"
