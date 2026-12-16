import { env, section } from '../platform/config/env.ts';
import type { ConfigOf } from '../platform/config/env.ts';

/** PAYMENTS_* : declared by the area that uses them. */
export const paymentsSection = section('PAYMENTS_', {
  PROVIDER_URL: env.url(),
  API_KEY: env.secret(),
  TIMEOUT_MS: env.int({ default: 2000, min: 1 }),
  ATTEMPTS: env.int({ default: 3, min: 1 }),
});
export type PaymentsConfig = ConfigOf<{ p: typeof paymentsSection }>['p'];
