import { take } from '../inventory/inventory.ts'; // orders -> inventory: the other half

export const MAX_QTY = 100;
export function place(sku: string, qty: number): { sku: string; qty: number } {
  take(sku, qty);
  return { sku, qty };
}
