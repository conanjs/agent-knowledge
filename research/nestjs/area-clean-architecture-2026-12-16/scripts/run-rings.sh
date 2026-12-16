#!/usr/bin/env bash
# P2: one forbidden import between rings per probe. Each probe adds one file, runs the four tools and removes the file.
# Usage (from the lab folder): bash scripts/lab.sh rings
set -euo pipefail
. scripts/lib.sh
cd "$SHOP"
O=src/areas/orders
tools_header "P2: the ring rules inside the orders area (shop/$O: domain/, application/ with orders.ports.ts, adapters/)"

h "the seven forbidden imports"
probe "R1 domain -> application" $O/domain/r1.ts "import { toOrderView } from '../application/order-view';" "export const r1 = toOrderView;"
probe "R2 domain -> adapters" $O/domain/r2.ts "import { OrderRow } from '../adapters/persistence/order.row';" "export const r2 = OrderRow.name;"
probe "R3 domain -> @nestjs/common" $O/domain/r3.ts "import { Injectable } from '@nestjs/common';" "@Injectable()" "export class R3 {}"
probe "R4 domain -> typeorm" $O/domain/r4.ts "import { Column } from 'typeorm';" "export const r4 = Column;"
probe "R5 application -> adapters" $O/application/r5.ts "import { TypeOrmOrderRepository } from '../adapters/persistence/typeorm-order.repository';" "export const r5 = TypeOrmOrderRepository.name;"
probe "R6 application -> @nestjs/common" $O/application/r6.ts "import { Injectable } from '@nestjs/common';" "@Injectable()" "export class R6 {}"
probe "R7 application -> typeorm" $O/application/r7.ts "import { DataSource } from 'typeorm';" "export const r7 = DataSource.name;"

h "more imports an inner ring must not have"
probe "R8 application -> pg" $O/application/r8.ts "import { Pool } from 'pg';" "export const r8 = Pool.name;"
probe "R9 domain -> a Node.js module (node:crypto)" $O/domain/r9.ts "import { randomUUID } from 'node:crypto';" "export const r9 = randomUUID;"
probe "R10 application -> platform/ (the transaction type of TypeORM)" $O/application/r10.ts "import type { Tx } from '../../../platform/database';" "export type R10 = Tx;"
probe "R11 application -> the area's settings class (orders.config.ts, a file of the outer ring)" $O/application/r11.ts "import { OrdersConfig } from '../orders.config';" "export const r11 = OrdersConfig.name;"
probe "R12 application -> adapters, type-only" $O/application/r12.ts "import type { OrderRow } from '../adapters/persistence/order.row';" "export type R12 = OrderRow;"
probe "R13 a ports file in the area folder -> typeorm" $O/r13.ports.ts "import type { EntityManager } from 'typeorm';" "export abstract class R13 {" "  abstract run(manager: EntityManager): void;" "}"
probe "R14 a unit test of the application ring -> @nestjs/testing" $O/application/r14.spec.ts "import { Test } from '@nestjs/testing';" "export const r14 = Test;"

h "imports the rings allow (the counter-cases: every tool is expected to exit 0)"
probe "A1 application -> domain" $O/application/a1.ts "import { Order } from '../domain/order';" "export const a1 = Order.name;"
probe "A2 application -> the area's ports file" $O/application/a2.ts "import { StockReserver } from '../orders.ports';" "export const a2 = StockReserver.name;"
probe "A3 domain -> kernel" $O/domain/a3.ts "import { cents } from '../../../kernel';" "export const a3 = cents(1);"
probe "A4 adapters -> application, domain, platform, @nestjs/common and typeorm" $O/adapters/persistence/a4.ts "import { Injectable } from '@nestjs/common';" "import { DataSource } from 'typeorm';" "import { asTx } from '../../../../platform/database';" "import { PlaceOrder } from '../../application/place-order';" "import { Order } from '../../domain/order';" "@Injectable()" "export class A4 {" "  names = [DataSource.name, asTx.name, PlaceOrder.name, Order.name];" "}"
probe "A5 a flat area (inventory): a private file imports typeorm and @nestjs/common; the ring rules do not apply to it" src/areas/inventory/internal/a5.ts "import { Injectable } from '@nestjs/common';" "import { DataSource } from 'typeorm';" "@Injectable()" "export class A5 {" "  name = DataSource.name;" "}"

h "after every probe: the tree is clean again"
run depcruise src test --config "$DC"
