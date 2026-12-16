// Expected not to compile: a pool where a transaction is required.
import { createInventory } from '../../src/inventory/inventory.ts';
import { sku } from '../../src/kernel/kernel.ts';
import type { Pool } from '../../src/platform/db/db.ts';

declare const pool: Pool;
await createInventory({ pool }).take(pool, sku('pen'), 1);
