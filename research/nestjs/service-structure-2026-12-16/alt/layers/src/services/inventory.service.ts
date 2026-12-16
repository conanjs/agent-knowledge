import { ConflictException, Injectable } from '@nestjs/common';
import { StockRepository } from '../repositories/stock.repository';

@Injectable()
export class InventoryService {
  constructor(private readonly stock: StockRepository) {}

  /** The stock rule lives here: never take more than there is. */
  take(sku: string, qty: number): number {
    const row = this.stock.find(sku);
    if (!row || row.onHand < qty) throw new ConflictException('out of stock');
    row.onHand -= qty;
    this.stock.save(row);
    return row.unitPriceCents;
  }
}
