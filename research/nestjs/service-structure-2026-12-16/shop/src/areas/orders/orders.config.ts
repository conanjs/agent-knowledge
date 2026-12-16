import { z } from 'zod';
import { defineSection } from '../../platform/config';

export class OrdersConfig {
  readonly maxQty: number;
  readonly wsMaxBufferedBytes: number;
}

export const ordersSection = defineSection(
  OrdersConfig,
  z.object({
    ORDERS_MAX_QTY: z.coerce.number().int().min(1).max(10_000).default(100),
    ORDERS_WS_MAX_BUFFERED_BYTES: z.coerce.number().int().min(1024).default(1_048_576),
  }),
  (e) => ({ maxQty: e.ORDERS_MAX_QTY, wsMaxBufferedBytes: e.ORDERS_WS_MAX_BUFFERED_BYTES }),
);
