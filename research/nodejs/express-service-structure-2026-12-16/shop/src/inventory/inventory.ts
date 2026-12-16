import { z } from 'zod';
import type { Sku } from '../kernel/kernel.ts';
import type { Pool, Tx } from '../platform/db/db.ts';
import * as repo from './internal/stock-repo.ts';
import { remainingAfter } from './internal/stock-rules.ts';

export class OutOfStock extends Error {
  constructor(sku: string) {
    super(`out of stock: ${sku}`);
  }
}
export class BadEvent extends Error {}

export type Product = { sku: string; name: string; inStock: number };

// What inventory reads of the orders.placed event: its own struct, three of the publisher's fields.
const OrderPlaced = z.object({ event_id: z.string().min(1), sku: z.string().min(1), qty: z.number().int().positive() });

/** The public surface of the inventory area. */
export function createInventory(deps: { pool: Pool }) {
  const CONSUMER = 'inventory';
  return {
    /** Lowers the stock inside the caller's transaction, or throws OutOfStock. */
    async take(tx: Tx, sku: Sku, qty: number): Promise<void> {
      const inStock = await repo.lockStock(tx, sku);
      if (inStock === undefined) throw new OutOfStock(sku);
      const left = remainingAfter(inStock, qty);
      if (left === 'out-of-stock') throw new OutOfStock(sku);
      await repo.setStock(tx, sku, left);
    },
    async product(sku: Sku): Promise<Product | undefined> {
      const row = await repo.findProduct(deps.pool, sku);
      return row && { sku: row.sku, name: row.name, inStock: row.in_stock };
    },
    lowStock: (threshold: number) => repo.belowThreshold(deps.pool, threshold),
    /** Inbound adapter for the orders.placed event: applies it once, however often it arrives. */
    async handleOrderPlaced(payload: string): Promise<{ applied: boolean }> {
      let json: unknown;
      try {
        json = JSON.parse(payload);
      } catch {
        throw new BadEvent('not JSON');
      }
      const event = OrderPlaced.safeParse(json);
      if (!event.success) throw new BadEvent(event.error.issues.map((i) => i.message).join('; '));
      const { event_id, sku, qty } = event.data;
      const applied = await deps.pool.inTx((tx) => repo.addSaleOnce(tx, CONSUMER, event_id, sku, qty));
      return { applied };
    },
    /** The consumer without the processed_events table, kept to show what a repeat does to it. */
    async handleOrderPlacedNaive(payload: string): Promise<void> {
      const { sku, qty } = OrderPlaced.parse(JSON.parse(payload));
      await repo.addSale(deps.pool, sku, qty);
    },
  };
}
export type Inventory = ReturnType<typeof createInventory>;
