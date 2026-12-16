import { Injectable } from '@nestjs/common';
import { Stock } from '../entities/stock.entity';

@Injectable()
export class StockRepository {
  private readonly rows = new Map<string, Stock>([['pen', { sku: 'pen', name: 'Pen', onHand: 10, unitPriceCents: 150 }]]);
  find(sku: string): Stock | undefined {
    return this.rows.get(sku);
  }
  save(row: Stock): void {
    this.rows.set(row.sku, row);
  }
}
