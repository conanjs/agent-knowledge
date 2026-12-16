import type { Sku } from '../../kernel/src/index';
import { stock } from './store';

export function take(sku: Sku, qty: number): void {
  const left = (stock.get(sku) ?? 0) - qty;
  if (left < 0) throw new Error('out of stock');
  stock.set(sku, left);
}
