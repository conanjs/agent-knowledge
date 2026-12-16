import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { Tx } from '../../../platform/database';
import { StockEntity } from './stock.entity';

/** Private to the inventory area: the only code that reads or writes the stock table. */
@Injectable()
export class InventoryStore {
  findForUpdate(tx: Tx, sku: string): Promise<StockEntity | null> {
    return tx.getRepository(StockEntity).findOne({ where: { sku }, lock: { mode: 'pessimistic_write' } });
  }

  find(manager: EntityManager, sku: string): Promise<StockEntity | null> {
    return manager.getRepository(StockEntity).findOne({ where: { sku } });
  }

  async decrement(tx: Tx, sku: string, qty: number): Promise<void> {
    await tx.getRepository(StockEntity).decrement({ sku }, 'onHand', qty);
  }
}
