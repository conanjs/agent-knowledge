import { z } from 'zod';

// Private to payments: the provider's paths, header names, JSON shapes and status codes.
const ChargeResponse = z.object({ charge_id: z.string(), amount_minor: z.number().int(), status: z.literal('succeeded') });
const ErrorResponse = z.object({ error: z.object({ code: z.string() }) });

export class ProviderError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(`provider answered ${status} ${code}`);
    this.status = status;
    this.code = code;
  }
}

export async function createCharge(
  opts: { baseUrl: string; apiKey: string; signal: AbortSignal; idempotencyKey?: string },
  amountMinor: number,
): Promise<{ chargeId: string }> {
  const res = await fetch(new URL('/v1/charges', opts.baseUrl), {
    method: 'POST',
    signal: opts.signal,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${opts.apiKey}`,
      ...(opts.idempotencyKey ? { 'idempotency-key': opts.idempotencyKey } : {}),
    },
    body: JSON.stringify({ amount_minor: amountMinor, currency: 'usd' }),
  });
  const body: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const parsed = ErrorResponse.safeParse(body);
    throw new ProviderError(res.status, parsed.success ? parsed.data.error.code : 'unknown');
  }
  return { chargeId: ChargeResponse.parse(body).charge_id };
}
