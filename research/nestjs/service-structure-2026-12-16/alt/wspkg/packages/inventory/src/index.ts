import type { Sku } from '@wspkg/kernel';
import { stock } from './store';

export function take(sku: Sku, qty: number): void {
  const left = (stock.get(sku) ?? 0) - qty;
  if (left < 0) throw new Error('out of stock');
  stock.set(sku, left);
}
export const onHand = (sku: Sku): number => stock.get(sku) ?? 0;
