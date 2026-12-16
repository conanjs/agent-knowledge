import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DomainError, type Sku, cents } from '../../kernel';
import { inTransaction } from '../../platform/database';
import { Outbox } from '../../platform/outbox';
import { ORDER_PLACED, toOrderPlacedEvent } from './internal/dto/order-placed.event';
import type { OrderEntity } from './internal/order.entity';
import { OrdersConfig } from './orders.config';
import { OrdersFeed } from './internal/orders.feed';
import { PaymentGateway, StockReserver } from './orders.ports';
import { OrdersStore } from './internal/orders.store';

export interface PlaceOrder {
  readonly sku: Sku;
  readonly qty: number;
}

/** The use case coordinator of the orders area. */
@Injectable()
export class OrdersService {
  constructor(
    private readonly config: OrdersConfig,
    private readonly dataSource: DataSource,
    private readonly store: OrdersStore,
    private readonly stock: StockReserver,
    private readonly payments: PaymentGateway,
    private readonly outbox: Outbox,
    private readonly feed: OrdersFeed,
  ) {}

  /**
   * Places an order: stock, the order row, the payment token and the event
   * row are written in one transaction that this method opens and passes on.
   */
  async place(command: PlaceOrder): Promise<OrderEntity> {
    if (command.qty > this.config.maxQty) {
      throw new DomainError('invalid', 'qty_over_limit', `at most ${this.config.maxQty} units per order`);
    }
    const order = await inTransaction(this.dataSource, async (tx) => {
      const { unitPriceCents } = await this.stock.take(tx, command.sku, command.qty);
      const total = cents(unitPriceCents * command.qty);
      const created = await this.store.insert(tx, { sku: command.sku, qty: command.qty, totalCents: total });
      const { token } = await this.payments.authorize(total, `order-${created.id}`);
      await this.store.setPaymentToken(tx, created.id, token);
      created.paymentToken = token;
      await this.outbox.add(tx, ORDER_PLACED, toOrderPlacedEvent(created));
      return created;
    });
    this.feed.publish(order); // after the commit
    return order;
  }

  recent(limit: number): Promise<OrderEntity[]> {
    return this.store.recent(this.dataSource.manager, limit);
  }
}
