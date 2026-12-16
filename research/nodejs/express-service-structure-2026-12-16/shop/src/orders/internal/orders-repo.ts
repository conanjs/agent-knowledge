import type { Db } from '../../platform/db/db.ts';

export type OrderRow = { id: string; sku: string; qty: number; total_cents: number; payment_token: string };

export async function insertOrder(db: Db, o: Omit<OrderRow, 'id'>): Promise<OrderRow> {
  const { rows } = await db.query(
    'INSERT INTO orders (sku, qty, total_cents, payment_token) VALUES ($1, $2, $3, $4) RETURNING id, sku, qty, total_cents, payment_token',
    [o.sku, o.qty, o.total_cents, o.payment_token],
  );
  return rows[0];
}
export async function recentOrders(db: Db, limit: number): Promise<OrderRow[]> {
  const { rows } = await db.query('SELECT id, sku, qty, total_cents, payment_token FROM orders ORDER BY id LIMIT $1', [limit]);
  return rows;
}
