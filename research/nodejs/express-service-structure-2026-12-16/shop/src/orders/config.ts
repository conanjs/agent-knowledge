import { env, section } from '../platform/config/env.ts';
import type { ConfigOf } from '../platform/config/env.ts';

/** ORDERS_* */
export const ordersSection = section('ORDERS_', {
  MAX_QTY: env.int({ default: 100, min: 1 }),
});
export type OrdersConfig = ConfigOf<{ o: typeof ordersSection }>['o'];
