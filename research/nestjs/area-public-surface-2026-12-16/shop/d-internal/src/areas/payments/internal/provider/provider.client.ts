import { Injectable } from '@nestjs/common';
import { PaymentsConfig } from '../../payments.config';
import type { ProviderChargeRequest, ProviderChargeResponse, ProviderErrorResponse } from './provider.dto';

export type ChargeOutcome =
  | { readonly kind: 'approved'; readonly chargeId: string }
  | { readonly kind: 'declined'; readonly reason: string }
  | { readonly kind: 'unavailable'; readonly cause: string };

/** Outbound adapter: the only code that knows the provider's URL, headers and JSON. */
@Injectable()
export class ProviderClient {
  calls = 0;

  constructor(private readonly config: PaymentsConfig) {}

  /** One HTTP call with a time limit. It never throws for an answer or a failure of the provider. */
  async charge(amountMinor: number, idempotencyKey: string | undefined): Promise<ChargeOutcome> {
    this.calls += 1;
    const body: ProviderChargeRequest = { amount_minor: amountMinor, currency: 'EUR', capture: false };
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      authorization: `Bearer ${this.config.apiKey.reveal()}`,
    };
    if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;
    let response: Response;
    try {
      response = await fetch(new URL('/v1/charges', this.config.providerUrl), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : 'Error';
      return { kind: 'unavailable', cause: name === 'TimeoutError' ? `no answer within ${this.config.timeoutMs} ms` : 'connection failed' };
    }
    if (response.status === 201) {
      const ok = (await response.json()) as ProviderChargeResponse;
      return { kind: 'approved', chargeId: ok.charge_id };
    }
    if (response.status === 402) {
      const refused = (await response.json()) as ProviderErrorResponse;
      return { kind: 'declined', reason: refused.error.decline_code ?? refused.error.type };
    }
    await response.body?.cancel();
    return { kind: 'unavailable', cause: `provider answered ${response.status}` };
  }
}
