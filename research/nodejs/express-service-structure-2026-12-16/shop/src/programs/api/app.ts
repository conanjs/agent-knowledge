import express from 'express';
import type { Express } from 'express';
import { OutOfStock } from '../../inventory/inventory.ts';
import type { OrdersConfig } from '../../orders/config.ts';
import { ordersRouter } from '../../orders/http.ts';
import type { Placer } from '../../orders/http.ts';
import { PaymentDeclined, PaymentUnavailable } from '../../payments/payments.ts';
import type { Db } from '../../platform/db/db.ts';
import { jsonBody, problemHandler } from '../../platform/http/http.ts';
import { orderSummaries } from '../../queries/order-summary.ts';

export type AppDeps = {
  orders: Placer;
  ordersConfig: OrdersConfig;
  db: Db;
  maxBodyBytes: number;
  log: (err: unknown) => void;
};

/** Errors of every business area, mapped where all of them are known: the composition root. */
function statusOf(err: unknown): [number, string] | undefined {
  if (err instanceof OutOfStock) return [409, 'out_of_stock'];
  if (err instanceof PaymentDeclined) return [402, 'payment_declined'];
  if (err instanceof PaymentUnavailable) return [503, 'payment_unavailable'];
  return undefined;
}

/**
 * The application factory. It connects to nothing and listens on nothing: everything it needs
 * arrives in `deps`, so a test builds an app from stubs.
 */
export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.get('/healthz', (_req, res) => void res.json({ ok: true }));
  app.use(jsonBody(deps.maxBodyBytes));
  app.use('/orders', ordersRouter({ orders: deps.orders, config: deps.ordersConfig }));
  app.get('/order-summaries', async (_req, res) => void res.json(await orderSummaries(deps.db, 50)));
  app.use((_req, res) => void res.status(404).json({ error: 'not_found' }));
  app.use(problemHandler(statusOf, deps.log)); // last: after every route
  return app;
}
