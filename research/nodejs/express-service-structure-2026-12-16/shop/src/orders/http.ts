import { Router } from 'express';
import { z } from 'zod';
import { cents, sku } from '../kernel/kernel.ts';
import { parseBody } from '../platform/http/http.ts';
import type { OrdersConfig } from './config.ts';
import type { Order, PlaceInput } from './order.ts';

/** Request DTO: the only fields a client may send. strictObject refuses any other key. */
export const CreateOrderRequest = z.strictObject({
  sku: z.string().regex(/^[a-z0-9-]{1,32}$/),
  qty: z.number().int().positive(),
  unit_cents: z.number().int().nonnegative(),
});
export type CreateOrderRequest = z.infer<typeof CreateOrderRequest>;

/** Response DTO: what a client may see. The payment token is not in it. */
export type OrderResponse = { id: number; sku: string; qty: number; total_cents: number };
export const toResponse = (o: Order): OrderResponse => ({ id: o.id, sku: o.sku, qty: o.qty, total_cents: o.totalCents });

/** What the router needs from the area: one method. A test passes a stub. */
export interface Placer {
  place(input: PlaceInput): Promise<Order>;
}

/** Inbound HTTP adapter of the orders area. Errors reach the application's error middleware. */
export function ordersRouter(deps: { orders: Placer; config: OrdersConfig }): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const dto = parseBody(CreateOrderRequest.refine((b) => b.qty <= deps.config.MAX_QTY, {
      path: ['qty'],
      error: `must be at most ${deps.config.MAX_QTY}`,
    }), req.body);
    const order = await deps.orders.place({ sku: sku(dto.sku), qty: dto.qty, unitCents: cents(dto.unit_cents) });
    res.status(201).json(toResponse(order));
  });
  return router;
}
