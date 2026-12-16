import { stock } from '../../inventory/src/store';

export function takeWithoutTheRule(sku: string, qty: number): void {
  stock.set(sku, (stock.get(sku) ?? 0) - qty);
}
