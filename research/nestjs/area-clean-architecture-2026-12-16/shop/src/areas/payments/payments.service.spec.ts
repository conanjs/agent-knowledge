import { describe, expect, it } from 'vitest';
import { cents } from '../../kernel';
import { Secret } from '../../platform/config';
import type { PaymentsConfig } from './payments.config';
import { PaymentsService } from './payments.service';
import type { ChargeOutcome, ProviderClient } from './internal/provider/provider.client';

const config: PaymentsConfig = { providerUrl: 'http://provider.test', apiKey: new Secret('sk_test_unit'), timeoutMs: 100, maxAttempts: 2 };

/** A stand-in for the provider client: answers from a list and records the keys it was given. */
function fakeProvider(answers: ChargeOutcome[]): { client: ProviderClient; keys: (string | undefined)[] } {
  const keys: (string | undefined)[] = [];
  const client = { charge: async (_amount: number, key?: string) => (keys.push(key), answers.shift()!) } as unknown as ProviderClient;
  return { client, keys };
}

describe('PaymentsService.authorize', () => {
  it('repeats a call that got no answer, with the same idempotency key', async () => {
    const provider = fakeProvider([{ kind: 'unavailable', cause: 'timeout' }, { kind: 'approved', chargeId: 'ch_1' }]);
    await expect(new PaymentsService(config, provider.client).authorize(cents(300), 'order-1')).resolves.toEqual({ token: 'ch_1' });
    expect(provider.keys).toEqual(['order-1', 'order-1']);
  });
  it('does not repeat a refusal', async () => {
    const provider = fakeProvider([{ kind: 'declined', reason: 'insufficient_funds' }]);
    await expect(new PaymentsService(config, provider.client).authorize(cents(300), 'order-2')).rejects.toMatchObject({ code: 'payment_declined' });
    expect(provider.keys).toHaveLength(1);
  });
});
