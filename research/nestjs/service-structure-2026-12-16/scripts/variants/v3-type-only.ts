// Placed in src/areas/orders/: a type-only import of another area's private entity.
import type { StockEntity } from '../inventory/stock.entity';

export function onHand(row: StockEntity): number {
  return row.onHand;
}
