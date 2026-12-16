import { Injectable } from '@nestjs/common';
import type { TransactionHandle } from '../../../../kernel';
import { asTx } from '../../../../platform/database';
import { Outbox } from '../../../../platform/outbox';
import type { OrderEventPublisher } from '../../application/ports';
import type { Order } from '../../domain/order';
import { ORDER_PLACED, toOrderPlacedEvent } from './order-placed.event';

/** Gateway adapter: the event becomes a row of the outbox table, in the caller's transaction. */
@Injectable()
export class OutboxOrderEvents implements OrderEventPublisher {
  constructor(private readonly outbox: Outbox) {}

  async orderPlaced(tx: TransactionHandle, order: Order): Promise<void> {
    await this.outbox.add(asTx(tx), ORDER_PLACED, toOrderPlacedEvent(order));
  }
}
