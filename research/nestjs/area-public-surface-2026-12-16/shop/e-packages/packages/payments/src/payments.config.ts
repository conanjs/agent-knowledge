import { z } from 'zod';
import { Secret, defineSection } from '@shop/platform/config';

export class PaymentsConfig {
  readonly providerUrl: string;
  readonly apiKey: Secret;
  readonly timeoutMs: number;
  readonly maxAttempts: number;
}

export const paymentsSection = defineSection(
  PaymentsConfig,
  z.object({
    PAYMENTS_PROVIDER_URL: z.url(),
    PAYMENTS_API_KEY: z.string().min(8),
    PAYMENTS_TIMEOUT_MS: z.coerce.number().int().min(10).max(30_000).default(2_000),
    PAYMENTS_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(2),
  }),
  (e) => ({
    providerUrl: e.PAYMENTS_PROVIDER_URL,
    apiKey: new Secret(e.PAYMENTS_API_KEY),
    timeoutMs: e.PAYMENTS_TIMEOUT_MS,
    maxAttempts: e.PAYMENTS_MAX_ATTEMPTS,
  }),
);
