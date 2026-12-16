import type { Sku } from '@wspkg/kernel';

/** The port: orders declares what it needs and depends on no other area package. */
export interface StockReserver {
  take(sku: Sku, qty: number): void;
}
export function placeOrder(stock: StockReserver, sku: Sku, qty: number): string {
  stock.take(sku, qty);
  return `ordered ${qty} ${sku}`;
}
