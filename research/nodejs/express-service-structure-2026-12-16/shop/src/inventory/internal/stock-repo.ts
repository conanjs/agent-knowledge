import type { Db, Tx } from '../../platform/db/db.ts';

// Private to inventory: the only file that names the products and sales tables for writing.
export async function lockStock(tx: Tx, sku: string): Promise<number | undefined> {
  const { rows } = await tx.query('SELECT in_stock FROM products WHERE sku = $1 FOR UPDATE', [sku]);
  return rows[0]?.in_stock;
}
export async function setStock(db: Db, sku: string, inStock: number): Promise<void> {
  await db.query('UPDATE products SET in_stock = $2 WHERE sku = $1', [sku, inStock]);
}
export async function findProduct(db: Db, sku: string) {
  const { rows } = await db.query('SELECT sku, name, in_stock FROM products WHERE sku = $1', [sku]);
  return rows[0] as { sku: string; name: string; in_stock: number } | undefined;
}
export async function belowThreshold(db: Db, threshold: number): Promise<string[]> {
  const { rows } = await db.query('SELECT sku FROM products WHERE in_stock < $1 ORDER BY sku', [threshold]);
  return rows.map((r) => r.sku);
}
/** Records the event ID and adds the sale in the caller's transaction; false when the ID was seen before. */
export async function addSaleOnce(tx: Tx, consumer: string, eventId: string, sku: string, qty: number): Promise<boolean> {
  const seen = await tx.query(
    'INSERT INTO processed_events (consumer, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [consumer, eventId],
  );
  if (seen.rowCount === 0) return false;
  await addSale(tx, sku, qty);
  return true;
}
export async function addSale(db: Db, sku: string, qty: number): Promise<void> {
  await db.query(
    'INSERT INTO sales (sku, units_sold) VALUES ($1, $2) ON CONFLICT (sku) DO UPDATE SET units_sold = sales.units_sold + $2',
    [sku, qty],
  );
}
