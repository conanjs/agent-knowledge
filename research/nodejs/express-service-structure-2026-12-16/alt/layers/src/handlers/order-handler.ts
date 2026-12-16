import { orderService } from '../services/order-service.ts';

export function postOrder(body: { sku: string; qty: number }): { status: number; body: unknown } {
  return { status: 201, body: orderService.place(body.sku, body.qty) };
}
