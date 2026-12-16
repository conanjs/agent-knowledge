import type { Sku } from '../../kernel/src/kernel.ts';
import { getStock, setStock } from './internal/stock-repo.ts';

export function take(s: Sku, qty: number): void {
  if (qty > getStock(s)) throw new Error('out of stock');
  setStock(s, getStock(s) - qty);
}
