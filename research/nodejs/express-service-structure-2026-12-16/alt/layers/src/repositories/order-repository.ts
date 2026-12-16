import type { Order } from '../models/models.ts';

const orders: Order[] = [];
export const orderRepository = {
  insert(sku: string, qty: number): Order {
    const order = { id: orders.length + 1, sku, qty };
    orders.push(order);
    return order;
  },
  count: () => orders.length,
};
