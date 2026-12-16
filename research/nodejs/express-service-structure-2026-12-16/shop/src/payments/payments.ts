import { randomUUID } from 'node:crypto';
import type { Cents } from '../kernel/kernel.ts';
import type { PaymentsConfig } from './config.ts';
import { createCharge, ProviderError } from './internal/provider-client.ts';

export class PaymentDeclined extends Error {
  constructor() {
    super('payment declined'); // the area's own words: no provider code in it
  }
}
export class PaymentUnavailable extends Error {
  constructor(cause: unknown) {
    super('payment provider unavailable', { cause });
  }
}

/** `idempotency: 'none'` and `retry: false` exist only for the lab's comparison runs. */
export type PaymentsOptions = { idempotency?: 'key' | 'none'; retry?: boolean };

/** The public surface of the payments area. */
export function createPayments(config: PaymentsConfig, options: PaymentsOptions = {}) {
  return {
    /** Charges the amount: one deadline for all attempts, one idempotency key for all attempts. */
    async authorize(amount: Cents): Promise<{ token: string }> {
      const signal = AbortSignal.timeout(config.TIMEOUT_MS);
      const idempotencyKey = options.idempotency === 'none' ? undefined : randomUUID();
      const attempts = options.retry === false ? 1 : config.ATTEMPTS;
      let last: unknown;
      for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
          const { chargeId } = await createCharge(
            { baseUrl: config.PROVIDER_URL, apiKey: config.API_KEY.reveal(), signal, idempotencyKey },
            amount,
          );
          return { token: chargeId };
        } catch (err) {
          if (err instanceof ProviderError && err.status === 402) throw new PaymentDeclined();
          last = err;
          if (signal.aborted) break; // the deadline covers the retries too
        }
      }
      throw new PaymentUnavailable(last);
    },
  };
}
export type Payments = ReturnType<typeof createPayments>;
