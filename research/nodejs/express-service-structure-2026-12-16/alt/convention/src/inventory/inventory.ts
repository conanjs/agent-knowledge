import { MAX_QTY } from '../orders/orders.ts'; // inventory -> orders: one half of a cycle
import { getStock, setStock } from './internal/stock-repo.ts';

export const inStock = (sku: string) => getStock(sku);
export function take(sku: string, qty: number): void {
  if (qty > MAX_QTY || qty > getStock(sku)) throw new Error('out of stock'); // MAX_QTY is read when called
  setStock(sku, getStock(sku) - qty);
}
