import { type OrderView, toOrderView } from './order-view';
import type { OrderRepository } from './ports';

/** Use case: the most recent orders, oldest first. */
export class ListRecentOrders {
  constructor(private readonly orders: OrderRepository) {}

  async execute(limit: number): Promise<OrderView[]> {
    return (await this.orders.recent(limit)).map(toOrderView);
  }
}
