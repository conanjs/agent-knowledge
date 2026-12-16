import type { Order } from '../domain/order';

/** What a use case returns: plain data, not the Order. The payment token is not part of it. */
export interface OrderView {
  readonly id: number;
  readonly sku: string;
  readonly qty: number;
  readonly totalCents: number;
}

export function toOrderView(order: Order): OrderView {
  return { id: order.id, sku: order.sku, qty: order.qty, totalCents: order.total };
}
