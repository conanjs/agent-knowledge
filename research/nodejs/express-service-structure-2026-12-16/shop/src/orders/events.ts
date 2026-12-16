import type { Order } from './order.ts';

export const ORDERS_PLACED = 'orders.placed';

/** Event DTO: the wire contract of orders.placed. The publishing area owns it. */
export type PlacedEvent = {
  event_id: string;
  type: 'orders.placed';
  version: 1;
  order_id: number;
  sku: string;
  qty: number;
  total_cents: number;
};

export function toPlacedEvent(order: Order, eventId: string): PlacedEvent {
  return {
    event_id: eventId,
    type: 'orders.placed',
    version: 1,
    order_id: order.id,
    sku: order.sku,
    qty: order.qty,
    total_cents: order.totalCents,
  };
}
