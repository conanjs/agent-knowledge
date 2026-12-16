import type { OrderEntity } from '../order.entity';

/** Response DTO: what a client sees of an order. The payment token is not part of it. */
export class OrderResponse {
  id: number;
  sku: string;
  qty: number;
  total_cents: number;

  static from(order: OrderEntity): OrderResponse {
    const dto = new OrderResponse();
    dto.id = order.id;
    dto.sku = order.sku;
    dto.qty = order.qty;
    dto.total_cents = order.totalCents;
    return dto;
  }
}
