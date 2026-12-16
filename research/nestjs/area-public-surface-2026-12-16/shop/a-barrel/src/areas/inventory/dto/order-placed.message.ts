import { z } from 'zod';

/**
 * The inventory area's own view of the "order placed" message: only the
 * fields it reads. It does not import the orders area's event class.
 */
export const orderPlacedMessage = z.object({
  eventId: z.string().min(1),
  type: z.literal('orders.order-placed.v1'),
  data: z.object({ sku: z.string().min(1), qty: z.number().int().positive() }),
});
export type OrderPlacedMessage = z.infer<typeof orderPlacedMessage>;
