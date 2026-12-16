#!/usr/bin/env bash
# P3: the boundary of an area, with the public files marked by their place (directly in the area folder).
# Usage (from the lab folder): bash scripts/lab.sh boundary
set -euo pipefail
. scripts/lib.sh
cd "$SHOP"
tools_header "P3: the area boundary with a place-based marker (public = the files directly in src/areas/<area>/; every subfolder is private)"

h "imports the boundary forbids"
probe "B1 another area imports a file of a ring of orders" src/areas/inventory/b1.ts "import { Order } from '../orders/domain/order';" "export const b1 = Order.name;"
probe "B2 another area imports a public file of orders" src/areas/inventory/b2.ts "import { StockReserver } from '../orders/orders.ports';" "export const b2 = StockReserver.name;"
probe "B3 a program root imports a use case (a private ring file)" src/b3-root.ts "import { PlaceOrder } from './areas/orders/application/place-order';" "export const b3 = PlaceOrder.name;"
probe "B4 a program root imports an adapter" src/b4-root.ts "import { OrderRow } from './areas/orders/adapters/persistence/order.row';" "export const b4 = OrderRow.name;"
probe "B5 a program root imports a private file of a flat area" src/b5-root.ts "import { InventoryStore } from './areas/inventory/internal/inventory.store';" "export const b5 = InventoryStore.name;"
probe "B6 a file under test/ imports the domain class" test/b6-test.ts "import { Order } from '../src/areas/orders/domain/order';" "export const b6 = Order.name;"
printf '\n### B7 a new subfolder with a name no rule file knows (rules/), and a program root that imports from it\n'
add src/areas/orders/rules/pricing.ts "export function priceWithTax(cents: number): number {" "  return Math.round(cents * 1.1);" "}"
add src/b7-root.ts "import { priceWithTax } from './areas/orders/rules/pricing';" "export const b7 = priceWithTax(100);"
echo "edited besides the two new files: nothing"
four; cleanup

h "imports the boundary allows (the counter-case: every tool is expected to exit 0)"
probe "C1 a program root imports the three public files of orders" src/c1-root.ts "import { ordersSection } from './areas/orders/orders.config';" "import { OrdersModule } from './areas/orders/orders.module';" "import { StockReserver } from './areas/orders/orders.ports';" "export const c1 = [ordersSection, OrdersModule.name, StockReserver.name];"

h "the fail-open case: a helper saved in the public place"
printf '\n### F1 a helper meant to be private, created directly in the area folder, and a program root that imports it\n'
add src/areas/orders/pricing.ts "export function priceWithTax(cents: number): number {" "  return Math.round(cents * 1.1);" "}"
add src/f1-root.ts "import { priceWithTax } from './areas/orders/pricing';" "export const f1 = priceWithTax(100);"
echo "edited besides the two new files: nothing"
four; cleanup
printf '\n### F2 the same place is outside the inner rings: the helper imports a framework package, and no tool objects\n'
add src/areas/orders/pricing.ts "import { DataSource } from 'typeorm';" "export const pricingSource = DataSource.name;"
four; cleanup
printf '\n### F3 ... but a use case that imports the helper is refused (the helper is not in domain/, application/ or a *.ports.ts file)\n'
add src/areas/orders/pricing.ts "export function priceWithTax(cents: number): number {" "  return Math.round(cents * 1.1);" "}"
add src/areas/orders/application/f3.ts "import { priceWithTax } from '../pricing';" "export const f3 = priceWithTax(100);"
four; cleanup
printf '\n### F4 a file named *.ports.ts in the area folder is public and of the application ring at once: a root imports it, a use case imports it\n'
add src/areas/orders/pricing.ports.ts "export abstract class TaxTable {" "  abstract rate(): number;" "}"
add src/f4-root.ts "import { TaxTable } from './areas/orders/pricing.ports';" "export const f4 = TaxTable.name;"
add src/areas/orders/application/f4.ts "import type { TaxTable } from '../pricing.ports';" "export type F4 = TaxTable;"
four; cleanup

h "after every probe: the tree is clean again"
run depcruise src test --config "$DC"
