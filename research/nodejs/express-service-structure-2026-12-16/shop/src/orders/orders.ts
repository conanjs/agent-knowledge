import { randomUUID } from 'node:crypto';
import { cents, orderId } from '../kernel/kernel.ts';
import type { Cents, Sku } from '../kernel/kernel.ts';
import type { Pool, Tx } from '../platform/db/db.ts';
import { ORDERS_PLACED, toPlacedEvent } from './events.ts';
import * as repo from './internal/orders-repo.ts';
import type { Order, PlaceInput } from './order.ts';


// What orders needs from the rest of the program, in orders' own words. The composition root
// passes in whatever has these shapes; orders imports no other business area.
export interface StockTaker {
  take(tx: Tx, sku: Sku, qty: number): Promise<void>;
}
export interface Authorizer {
  authorize(amount: Cents): Promise<{ token: string }>;
}
export interface EventRecorder {
  record(tx: Tx, topic: string, eventId: string, payload: string): Promise<void>;
}
export interface Broadcaster {
  broadcast(message: string): void;
}

export type OrdersDeps = { pool: Pool; stock: StockTaker; payments: Authorizer; events: EventRecorder; live: Broadcaster };

/** The public surface of the orders area. */
export function createOrders(deps: OrdersDeps) {
  return {
    /** The coordinator: it opens the transaction and hands it to every write. */
    async place(input: PlaceInput): Promise<Order> {
      const total = cents(input.qty * input.unitCents);
      const order = await deps.pool.inTx(async (tx) => {
        await deps.stock.take(tx, input.sku, input.qty);
        const { token } = await deps.payments.authorize(total);
        const row = await repo.insertOrder(tx, { sku: input.sku, qty: input.qty, total_cents: total, payment_token: token });
        const placed: Order = { id: orderId(Number(row.id)), sku: input.sku, qty: row.qty, totalCents: total, paymentToken: token };
        const eventId = randomUUID();
        await deps.events.record(tx, ORDERS_PLACED, eventId, JSON.stringify(toPlacedEvent(placed, eventId)));
        return placed;
      });
      // after the commit: a live notice, which may be missed
      deps.live.broadcast(JSON.stringify({ type: 'order_placed', order_id: order.id, sku: order.sku, qty: order.qty }));
      return order;
    },
    async recent(limit: number): Promise<Order[]> {
      const rows = await repo.recentOrders(deps.pool, limit);
      return rows.map((r) => ({
        id: orderId(Number(r.id)),
        sku: r.sku as Sku,
        qty: r.qty,
        totalCents: r.total_cents as Cents,
        paymentToken: r.payment_token,
      }));
    },
  };
}
export type Orders = ReturnType<typeof createOrders>;
