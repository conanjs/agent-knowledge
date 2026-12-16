import { Injectable } from '@nestjs/common';
import { type Cents, DomainError } from '../../kernel';
import { PaymentsConfig } from './payments.config';
import { ProviderClient } from './internal/provider/provider.client';

/** The payments area's facade. Callers see a token or a DomainError, never the provider. */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly config: PaymentsConfig,
    private readonly provider: ProviderClient,
  ) {}

  /**
   * Authorizes an amount. A call that got no answer is repeated with the same
   * idempotency key, so the provider can recognise the repeat.
   */
  async authorize(amount: Cents, idempotencyKey: string): Promise<{ token: string }> {
    let cause = '';
    for (let attempt = 1; attempt <= this.config.maxAttempts; attempt += 1) {
      const outcome = await this.provider.charge(amount, idempotencyKey);
      if (outcome.kind === 'approved') return { token: outcome.chargeId };
      if (outcome.kind === 'declined') throw new DomainError('declined', 'payment_declined', 'the payment was declined');
      cause = outcome.cause;
    }
    throw new DomainError('unavailable', 'payment_unavailable', `the payment provider did not answer (${cause})`);
  }
}
