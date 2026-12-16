// Expected not to compile: an order id where a SKU is required. Both are plain values at run time.
import { createInventory } from '../../src/inventory/inventory.ts';
import { orderId } from '../../src/kernel/kernel.ts';
import type { Pool } from '../../src/platform/db/db.ts';

declare const pool: Pool;
await createInventory({ pool }).product(orderId(7));
await createInventory({ pool }).product('pen');
