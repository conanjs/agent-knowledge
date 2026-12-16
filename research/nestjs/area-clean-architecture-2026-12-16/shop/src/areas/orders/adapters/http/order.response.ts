import type { OrderView } from '../../application/order-view';

/** Response DTO: what a client sees of an order. */
export class OrderResponse {
  id: number;
  sku: string;
  qty: number;
  total_cents: number;

  static from(order: OrderView): OrderResponse {
    const dto = new OrderResponse();
    dto.id = order.id;
    dto.sku = order.sku;
    dto.qty = order.qty;
    dto.total_cents = order.totalCents;
    return dto;
  }
}
