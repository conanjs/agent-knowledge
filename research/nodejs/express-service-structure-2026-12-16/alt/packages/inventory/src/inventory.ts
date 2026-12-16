import type { Sku } from '@alt/kernel';
import { getStock, setStock } from './internal/stock-repo.ts';

export const inStock = (s: Sku) => getStock(s);
export function take(s: Sku, qty: number): void {
  if (qty > getStock(s)) throw new Error('out of stock');
  setStock(s, getStock(s) - qty);
}
