#!/usr/bin/env bash
# Probes P1 to P6 for one option. Usage (from the lab folder): bash scripts/lab.sh option <a|b|c|d>
# Every probe adds files to the option's source tree, runs the four tools and removes the files again.
set -euo pipefail
. scripts/lib.sh
opt=${1:?option: a, b, c or d}
case "$opt" in
a) NAME='A. Barrel: index.ts per area'; DIR=a-barrel; ESL=eslint.config.mjs; CORE=eslint.core.config.mjs; DC=.dependency-cruiser.cjs
   PRIV=''; INV_ENTRY='inventory'; ORD_CFG='orders'; PAY_ENTRY='payments'; SHIP_ENTRY='shipping' ;;
b) NAME='B. No barrel, explicit list: area-public-files.json'; DIR=bc-files; ESL=eslint.b.config.mjs; CORE=eslint.core.b.config.mjs; DC=.dependency-cruiser.b.cjs
   PRIV=''; INV_ENTRY='inventory/inventory.service'; ORD_CFG='orders/orders.config'; PAY_ENTRY='payments/payments.service'; SHIP_ENTRY='shipping/shipping.module' ;;
c) NAME='C. No barrel, naming pattern: public-suffixes.json'; DIR=bc-files; ESL=eslint.c.config.mjs; CORE=eslint.core.c.config.mjs; DC=.dependency-cruiser.c.cjs
   PRIV=''; INV_ENTRY='inventory/inventory.service'; ORD_CFG='orders/orders.config'; PAY_ENTRY='payments/payments.service'; SHIP_ENTRY='shipping/shipping.module' ;;
d) NAME='D. No barrel, folder convention: internal/ is private'; DIR=d-internal; ESL=eslint.config.mjs; CORE=eslint.core.config.mjs; DC=.dependency-cruiser.cjs
   PRIV='internal/'; INV_ENTRY='inventory/inventory.service'; ORD_CFG='orders/orders.config'; PAY_ENTRY='payments/payments.service'; SHIP_ENTRY='shipping/shipping.module' ;;
*) echo "unknown option: $opt" >&2; exit 2 ;;
esac
cd "$SHOP/$DIR"
tsc() { "$BIN/tsc" "$@"; }
eslint() { "$BIN/eslint" "$@"; }
depcruise() { "$BIN/depcruise" "$@"; }
version_of() { sed -n 's/.*"version": "\(.*\)".*/\1/p' "$SHOP/node_modules/$1/package.json" | head -1; }
header "Option $NAME (shop/$DIR). TypeScript $(tsc -v | cut -d' ' -f2), ESLint $(eslint -v), eslint-plugin-boundaries $(version_of eslint-plugin-boundaries), dependency-cruiser $(depcruise --version)"
echo "# rule files: $ESL (ESLint with eslint-plugin-boundaries), $CORE (ESLint core, no-restricted-imports), $DC (dependency-cruiser); one run per probe"

# four [core config] [dependency-cruiser config] [boundaries config]: one line per tool, exit code and first error
four() {
  local core=${1:-$CORE} dc=${2:-$DC} esl=${3:-$ESL} out
  set +e
  printf 'tsc (type-check)          : '; out=$(tsc -p tsconfig.json 2>&1); echo "exit $? $(echo "$out" | head -1)"
  printf 'eslint boundaries plugin  : '; out=$(eslint -c "$esl" src test 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"
  printf 'eslint no-restricted-imp. : '; out=$(eslint -c "$core" src test 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"
  printf 'dependency-cruiser        : '; out=$(depcruise src test --config "$dc" 2>&1); echo "exit $? $(echo "$out" | grep -E '^ +error |no dependency violations' | head -1 | sed -E 's/ +/ /g')"
  set -e
}
ADDED=()
# add <path> <line>...: writes a file of the given lines, prints it, and remembers it for cleanup
add() {
  local path=$1; shift
  mkdir -p "$(dirname "$path")"; printf '%s\n' "$@" > "$path"; ADDED+=("$path")
  printf '+ %s\n' "$path"; printf '    %s\n' "$@"
}
cleanup() { for f in "${ADDED[@]}"; do rm -f "${f:?}"; done; ADDED=(); rm -rf src/areas/shipping; }
# save <file> / restore <file>: for the probes that edit an existing file
save() { cp "$1" "$1.saved"; }
restore() { mv "$1.saved" "$1"; }

h "P1: the clean service"
echo "files under src/areas/: $(find src/areas -type f | wc -l); index.ts files under src/areas/: $(find src/areas -name index.ts | wc -l)"
run tsc -p tsconfig.json
run eslint -c "$ESL" src test
run eslint -c "$CORE" src test
run depcruise src test --config "$DC"

h "P2: one boundary violation per probe"
p2() { printf '\n### %s\n' "$1"; shift; add "$@"; four; cleanup; }
p2 "V1 an area imports another area's private file" src/areas/orders/v1-deep-import.ts \
  "import { InventoryStore } from '../inventory/${PRIV}inventory.store';" "export const reachedIntoInventory = InventoryStore.name;"
p2 "V2 an area imports another area's public entry" src/areas/orders/v2-area-entry.ts \
  "import { InventoryService } from '../$INV_ENTRY';" "export const usesInventoryFacade = InventoryService.name;"
p2 "V3 a type-only import of another area's private entity" src/areas/orders/v3-type-only.ts \
  "import type { StockEntity } from '../inventory/${PRIV}stock.entity';" "export function onHand(row: StockEntity): number {" "  return row.onHand;" "}"
p2 "V4 kernel/ imports an area" src/kernel/v4-kernel-up.ts \
  "import { OrdersConfig } from '../areas/$ORD_CFG';" "export const kernelKnowsOrders = OrdersConfig.name;"
p2 "V5 platform/ imports an area" src/platform/http/v5-platform-up.ts \
  "import { PaymentsService } from '../../areas/$PAY_ENTRY';" "export const platformKnowsPayments = PaymentsService.name;"
p2 "V6 a program root imports an area's private file" src/v6-root-deep.ts \
  "import { InventoryStore } from './areas/inventory/${PRIV}inventory.store';" "export const rootReachedDeep = InventoryStore.name;"
p2 "V7 queries/ imports an area" src/queries/order-summaries/v7-query-area.ts \
  "import { InventoryService } from '../../areas/$INV_ENTRY';" "export const queryKnowsInventory = InventoryService.name;"
p2 "V9 a file under test/ imports an area's private file" test/v9-test-deep.ts \
  "import { InventoryStore } from '../src/areas/inventory/${PRIV}inventory.store';" "export const testReachedDeep = InventoryStore.name;"

h "P6: a cycle between two files inside one area (V8 of the main lab)"
add src/areas/orders/v8-cycle-a.ts "import { b } from './v8-cycle-b';" "export const a = 'a';" "export const seenFromA = b;"
add src/areas/orders/v8-cycle-b.ts "import { a } from './v8-cycle-a';" "export const b = 'b';" "export const seenFromB = a;"
four; cleanup

h "P3: a file of an area imports the area's own public entry"
CTRL=src/areas/orders/${PRIV}orders.controller.ts
if [ "$opt" = a ]; then
  printf '\n### X1 orders.controller.ts imports OrdersService from %s instead of %s (index.ts reaches the controller through orders.module.ts)\n' "'./index'" "'./orders.service'"
  save "$CTRL"; sed -i "s#from './orders.service'#from './index'#" "$CTRL"; grep -n "index'" "$CTRL"
  four
  echo '--- the same with the three rule files that add "no file of an area imports its own index.ts"'
  four eslint.core.own-index.config.mjs .dependency-cruiser.own-index.cjs eslint.own-index.config.mjs
  restore "$CTRL"
  printf '\n### X2 a new file that imports %s and that no other file imports\n' "'./index'"
  add src/areas/orders/x2-own-index.ts "import { OrdersService } from './index';" "export const viaOwnIndex = OrdersService.name;"
  four
  echo '--- the same with the three rule files that add "no file of an area imports its own index.ts"'
  four eslint.core.own-index.config.mjs .dependency-cruiser.own-index.cjs eslint.own-index.config.mjs
  echo '--- the plugin policy without "checkInternals: true" (the first attempt at that rule file)'
  sed '/checkInternals/d' eslint.own-index.config.mjs > eslint.tmp.config.mjs
  set +e; printf 'eslint boundaries plugin  : '; out=$(eslint -c eslint.tmp.config.mjs src test 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"; set -e
  rm -f eslint.tmp.config.mjs
  cleanup
  printf '\n### the clean service under the three added rule files\n'
  four eslint.core.own-index.config.mjs .dependency-cruiser.own-index.cjs eslint.own-index.config.mjs
else
  printf '\n### X1 orders.controller.ts imports OrdersService from %s (there is no index.ts)\n' "'./index'"
  save "$CTRL"; sed -i "s#from '\(\.\./\|\./\)orders.service'#from './index'#" "$CTRL"; grep -n "index'" "$CTRL"
  four; restore "$CTRL"
  printf '\n### X2 a new file that imports the folder itself\n'
  add src/areas/orders/x2-own-folder.ts "import { OrdersService } from '.';" "export const viaOwnFolder = OrdersService.name;"
  four; cleanup
  printf '\n### X3 a new file that imports the public file by its name (the ordinary import inside an area)\n'
  add src/areas/orders/x3-own-file.ts "import { OrdersService } from './orders.service';" "export const viaOwnFile = OrdersService.name;"
  four; cleanup
fi

h "P4: adding a file to an area"
printf '\n### N1 a new private file, and a program root that imports it\n'
add "src/areas/orders/${PRIV}pricing.ts" "export function priceWithTax(cents: number): number {" "  return Math.round(cents * 1.1);" "}"
add src/n1-outside.ts "import { priceWithTax } from './areas/orders/${PRIV}pricing';" "export const n1 = priceWithTax(100);"
echo "edited besides the new file: nothing"
four; cleanup

printf '\n### N2 a new public file orders.events.ts, nothing else edited, and a program root that imports it\n'
add src/areas/orders/orders.events.ts "export const ORDER_EVENTS = ['orders.order-placed.v1'] as const;"
if [ "$opt" = a ]; then
  add src/n2-outside.ts "import { ORDER_EVENTS } from './areas/orders';" "export const n2 = ORDER_EVENTS.length;"
  four
  echo '--- the root imports the file itself instead'
  rm src/n2-outside.ts
  add src/n2-outside.ts "import { ORDER_EVENTS } from './areas/orders/orders.events';" "export const n2 = ORDER_EVENTS.length;"
  four
  printf '\n### N3 the same after the one edit that makes the file public: a line in src/areas/orders/index.ts\n'
  rm src/n2-outside.ts
  add src/n2-outside.ts "import { ORDER_EVENTS } from './areas/orders';" "export const n2 = ORDER_EVENTS.length;"
  save src/areas/orders/index.ts; echo "export { ORDER_EVENTS } from './orders.events';" >> src/areas/orders/index.ts; echo "~ src/areas/orders/index.ts: $(tail -1 src/areas/orders/index.ts)"
  four; restore src/areas/orders/index.ts
else
  add src/n2-outside.ts "import { ORDER_EVENTS } from './areas/orders/orders.events';" "export const n2 = ORDER_EVENTS.length;"
  four
  case "$opt" in
  b) printf '\n### N3 the same after the one edit that makes the file public: an entry in area-public-files.json\n'
     save area-public-files.json; sed -i 's#"orders.config.ts"\]#"orders.config.ts", "orders.events.ts"]#' area-public-files.json; echo "~ area-public-files.json: $(grep orders area-public-files.json | sed 's/^ *//')"
     four; restore area-public-files.json ;;
  c) printf '\n### N3 the same after the one edit that makes the file public: the suffix "events" in public-suffixes.json\n'
     save public-suffixes.json; sed -i 's#"handler"\]#"handler", "events"]#' public-suffixes.json; echo "~ public-suffixes.json: $(cat public-suffixes.json)"
     four; restore public-suffixes.json
     echo '--- or no edit at all when the new public file takes a suffix that is already public (orders-events.ports.ts)'
     cleanup
     add src/areas/orders/orders-events.ports.ts "export const ORDER_EVENTS = ['orders.order-placed.v1'] as const;"
     add src/n2-outside.ts "import { ORDER_EVENTS } from './areas/orders/orders-events.ports';" "export const n2 = ORDER_EVENTS.length;"
     four ;;
  d) echo '(N3: no edit is needed, a file directly in the area folder is public)' ;;
  esac
fi
cleanup

printf '\n### N4 the slip: a file meant to be private that is importable from outside with no rule file edited\n'
case "$opt" in
a) echo '(none found: a file of an area is importable from outside only through a line of index.ts; N1 and N2 are the two cases)' ;;
b) echo '(none found: a file of an area is importable from outside only through an entry of area-public-files.json; N1 and N2 are the two cases)' ;;
c) echo 'a private helper named with a public suffix: src/areas/orders/pricing.service.ts'
   add src/areas/orders/pricing.service.ts "export function priceWithTax(cents: number): number {" "  return Math.round(cents * 1.1);" "}"
   add src/n4-outside.ts "import { priceWithTax } from './areas/orders/pricing.service';" "export const n4 = priceWithTax(100);"
   four; cleanup ;;
d) echo 'a private helper created directly in the area folder and not under internal/: src/areas/orders/pricing.ts'
   add src/areas/orders/pricing.ts "export function priceWithTax(cents: number): number {" "  return Math.round(cents * 1.1);" "}"
   add src/n4-outside.ts "import { priceWithTax } from './areas/orders/pricing';" "export const n4 = priceWithTax(100);"
   four; cleanup ;;
esac

printf '\n### N5 a second name exported from a public file (orders.config.ts) that the area does not mean to publish\n'
save "src/areas/orders/orders.config.ts"; echo "export const ORDERS_DEBUG_DEFAULTS = { maxQty: 1 };" >> src/areas/orders/orders.config.ts
echo "~ src/areas/orders/orders.config.ts: $(tail -1 src/areas/orders/orders.config.ts)"
add src/n5-outside.ts "import { ORDERS_DEBUG_DEFAULTS } from './areas/$ORD_CFG';" "export const n5 = ORDERS_DEBUG_DEFAULTS.maxQty;"
four; cleanup; restore src/areas/orders/orders.config.ts

h "P5: adding a whole new area, shipping"
new_area() {
  add src/areas/shipping/shipping.service.ts "import { Injectable } from '@nestjs/common';" "@Injectable()" "export class ShippingService {}"
  add src/areas/shipping/shipping.module.ts "import { Module } from '@nestjs/common';" "import { ShippingService } from './shipping.service';" "@Module({ providers: [ShippingService], exports: [ShippingService] })" "export class ShippingModule {}"
  if [ "$opt" = a ]; then add src/areas/shipping/index.ts "export { ShippingModule } from './shipping.module';" "export { ShippingService } from './shipping.service';"; fi
  add src/n-root-uses-shipping.ts "import { ShippingModule } from './areas/$SHIP_ENTRY';" "export const rootUsesShipping = ShippingModule.name;"
}
printf '\n### A1 the new area and a program root that imports its module; no rule file edited\n'
new_area; four
if [ "$opt" = b ]; then
  printf '\n### A2 the same after the one edit: the area and its public files in area-public-files.json\n'
  save area-public-files.json; sed -i 's#"payments.config.ts"\]#"payments.config.ts"],\n  "shipping": ["shipping.module.ts", "shipping.service.ts"]#' area-public-files.json; echo "~ area-public-files.json: $(grep shipping area-public-files.json | sed 's/^ *//')"
  four
fi
SHIP_SVC=shipping/shipping.service; [ "$opt" = a ] && SHIP_SVC=shipping
printf '\n### A3 an existing area imports the new area (a violation); rule files as they are now\n'
add src/areas/orders/a3-into-shipping.ts "import { ShippingService } from '../$SHIP_SVC';" "export const ordersKnowsShipping = ShippingService.name;"
four
if [ "$opt" != b ]; then
  printf '\n### A4 the same after the one edit: the name of the new area in %s\n' "$CORE"
  save "$CORE"; sed -i "s#const areas = 'orders|inventory|payments'#const areas = 'orders|inventory|payments|shipping'#" "$CORE"; echo "~ $CORE: $(grep -m1 'const areas' "$CORE")"
  set +e; printf 'eslint no-restricted-imp. : '; out=$(eslint -c "$CORE" src test 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"; set -e
  restore "$CORE"
else
  restore area-public-files.json
fi
cleanup

h "after every probe: the tree is clean again"
run depcruise src test --config "$DC"
