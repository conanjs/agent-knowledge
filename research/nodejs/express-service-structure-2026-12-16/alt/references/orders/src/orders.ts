import type { Sku } from '../../kernel/src/kernel.ts';

export interface StockTaker { take(s: Sku, qty: number): void }
export const place = (stock: StockTaker, s: Sku, qty: number) => (stock.take(s, qty), { sku: s, qty });
