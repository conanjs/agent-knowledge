import type { OrderEntity } from '../order.entity';

/** Event DTO: the wire contract of "orders.order-placed.v1". A change that breaks readers is a new type name. */
export const ORDER_PLACED = 'orders.order-placed.v1';

export interface OrderPlacedEvent {
  readonly orderId: number;
  readonly sku: string;
  readonly qty: number;
  readonly totalCents: number;
}

export function toOrderPlacedEvent(order: OrderEntity): OrderPlacedEvent {
  return { orderId: order.id, sku: order.sku, qty: order.qty, totalCents: order.totalCents };
}
