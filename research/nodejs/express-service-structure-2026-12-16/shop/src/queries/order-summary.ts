import type { Db } from '../platform/db/db.ts';

/** Read model for the "recent orders" screen: one read-only query over two areas' tables. */
export type OrderSummary = { orderId: number; sku: string; name: string; qty: number; inStock: number };

export async function orderSummaries(db: Db, limit: number): Promise<OrderSummary[]> {
  const { rows } = await db.query(
    `SELECT o.id, o.sku, p.name, o.qty, p.in_stock
       FROM orders o JOIN products p ON p.sku = o.sku
      ORDER BY o.id LIMIT $1`,
    [limit],
  );
  return rows.map((r) => ({ orderId: Number(r.id), sku: r.sku, name: r.name, qty: r.qty, inStock: r.in_stock }));
}
