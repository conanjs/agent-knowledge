// Expected not to compile: the composition root passes something that lacks the method orders asks for.
import { createOrders } from '../../src/orders/orders.ts';
import type { Pool } from '../../src/platform/db/db.ts';
import { record } from '../../src/platform/outbox/outbox.ts';

declare const pool: Pool;
const warehouse = { reserve: async (_sku: string, _qty: number) => {} };
createOrders({ pool, stock: warehouse, payments: { authorize: async () => ({ token: 't' }) }, events: { record }, live: { broadcast() {} } });
