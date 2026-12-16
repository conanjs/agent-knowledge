import type { Sku } from '@alt/kernel';

export interface StockTaker { take(s: Sku, qty: number): void }
export const place = (stock: StockTaker, s: Sku, qty: number) => (stock.take(s, qty), { sku: s, qty });
