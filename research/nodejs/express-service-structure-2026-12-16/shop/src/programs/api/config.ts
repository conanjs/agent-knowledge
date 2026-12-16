import { ordersSection } from '../../orders/config.ts';
import { paymentsSection } from '../../payments/config.ts';
import { loadConfig } from '../../platform/config/env.ts';
import { databaseSection } from '../../platform/db/config.ts';
import { httpSection } from '../../platform/http/config.ts';
import { wsSection } from '../../platform/ws/config.ts';

/** The root configuration of the api program: one entry per owner. Nothing imports this but main.ts. */
export const loadApiConfig = (vars: Record<string, string | undefined>) =>
  loadConfig(vars, {
    http: httpSection,
    database: databaseSection,
    ws: wsSection,
    orders: ordersSection,
    payments: paymentsSection,
  });
export type ApiConfig = ReturnType<typeof loadApiConfig>;
