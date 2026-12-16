#!/usr/bin/env bash
# P8: what the compiler checks of a use case that Nest builds through useFactory, and what Nest does with a plain class.
# Usage (from the lab folder): bash scripts/lab.sh wiring
set -euo pipefail
. scripts/lib.sh
cd "$SHOP"
M=src/areas/orders/orders.module.ts
header "P8: the wiring of plain use-case classes. TypeScript $(tsc -v | cut -d' ' -f2), NestJS $(version_of @nestjs/core)"
check() { set +e; out=$(tsc -p tsconfig.json 2>&1); echo "tsc: exit $? $(echo "$out" | head -1)"; set -e; }
h "W1 the factory passes an adapter that does not fit the port (the feed where the repository belongs)"
cp $M $M.saved; sed -i 's/unitOfWork, orders, stock, payments, events, feed),/unitOfWork, feed, stock, payments, events, feed),/' $M; grep -n 'new PlaceOrder' $M | sed -E 's/^([0-9]+): +/line \1: /'
check; mv $M.saved $M
h "W2 two entries of the inject array change places (StockReserver and PaymentGateway); the factory is unchanged"
cp $M $M.saved; sed -i 's/TypeOrmOrderRepository, StockReserver, PaymentGateway, OutboxOrderEvents/TypeOrmOrderRepository, PaymentGateway, StockReserver, OutboxOrderEvents/' $M; grep -n 'inject: \[OrdersConfig' $M | sed -E 's/^([0-9]+): +/line \1: /'
check; mv $M.saved $M
echo "the type Nest gives useFactory (node_modules/@nestjs/common/interfaces/modules/provider.interface.d.ts): $(grep -E '^\s*useFactory:' node_modules/@nestjs/common/interfaces/modules/provider.interface.d.ts | sed 's/^ *//')"
h "W3 a class without @Injectable() listed as a plain provider, and the same class behind useFactory (scripts/plain-provider-probe.cjs)"
run node "$LAB/scripts/plain-provider-probe.cjs"
h "W4 a program root binds the port StockReserver to a class without its method (bindPort compares the shapes)"
add src/w4-root.ts "import { PaymentsService } from './areas/payments/payments.service';" "import { StockReserver } from './areas/orders/orders.ports';" "import { bindPort } from './platform/di';" "export const w4 = bindPort(StockReserver, PaymentsService);"
check; cleanup
h "W5 a use case passes a value that is not a transaction handle to a port (the pool is not in its reach; a plain object stands in)"
add src/areas/orders/application/w5.ts "import type { Sku } from '../../../kernel';" "import type { StockReserver } from '../orders.ports';" "export function w5(stock: StockReserver, sku: Sku) {" "  return stock.take({ name: 'not a transaction' }, sku, 1);" "}"
check; cleanup
h "after the probes: the tree is clean again"
run tsc -p tsconfig.json
