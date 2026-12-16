// The only import back to orders.ts is a type: Node.js strips it, so nothing loads in a cycle at run time.
import type { Order } from './orders.ts';

export function toPlacedEvent(order: Order) {
  return { type: 'orders.placed', orderId: order.id, totalCents: order.totalCents };
}
