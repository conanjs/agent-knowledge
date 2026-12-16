// A deep import of another area's private file. tsc accepts it; Node.js runs it.
import { getStock, setStock } from '../inventory/internal/stock-repo.ts';

export function placeRush(sku: string, qty: number): { sku: string; qty: number } {
  setStock(sku, getStock(sku) - qty); // goes around inventory's rule
  return { sku, qty };
}
