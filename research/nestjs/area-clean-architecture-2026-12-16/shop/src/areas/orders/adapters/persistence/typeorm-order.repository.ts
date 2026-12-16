import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { TransactionHandle } from '../../../../kernel';
import { asTx } from '../../../../platform/database';
import type { OrderRepository } from '../../application/ports';
import type { NewOrder, Order } from '../../domain/order';
import { toNewRow, toOrder } from './order.mapper';
import { OrderRow } from './order.row';

/** Gateway adapter: the only code that reads or writes the orders table. */
@Injectable()
export class TypeOrmOrderRepository implements OrderRepository {
  constructor(private readonly dataSource: DataSource) {}

  async add(tx: TransactionHandle, order: NewOrder): Promise<Order> {
    return toOrder(await asTx(tx).getRepository(OrderRow).save(toNewRow(order)));
  }

  async savePayment(tx: TransactionHandle, order: Order): Promise<void> {
    await asTx(tx).getRepository(OrderRow).update({ id: order.id }, { paymentToken: order.paymentToken });
  }

  async recent(limit: number): Promise<Order[]> {
    const rows = await this.dataSource.manager.getRepository(OrderRow).find({ order: { id: 'ASC' }, take: limit });
    return rows.map(toOrder);
  }
}
