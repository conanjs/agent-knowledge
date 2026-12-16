import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { Tx } from '../../../platform/database';
import { OrderEntity } from './order.entity';

/** Private to the orders area: the only code that reads or writes the orders table. */
@Injectable()
export class OrdersStore {
  insert(tx: Tx, order: Pick<OrderEntity, 'sku' | 'qty' | 'totalCents'>): Promise<OrderEntity> {
    return tx.getRepository(OrderEntity).save({ ...order, paymentToken: null });
  }

  async setPaymentToken(tx: Tx, id: number, token: string): Promise<void> {
    await tx.getRepository(OrderEntity).update({ id }, { paymentToken: token });
  }

  recent(manager: EntityManager, limit: number): Promise<OrderEntity[]> {
    return manager.getRepository(OrderEntity).find({ order: { id: 'ASC' }, take: limit });
  }
}
