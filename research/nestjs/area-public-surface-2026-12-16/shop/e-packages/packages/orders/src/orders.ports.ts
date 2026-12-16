import type { Cents, Sku } from '@shop/kernel';
import type { Tx } from '@shop/platform/database';

// What the orders area needs from the rest of the program, in its own words.
// An abstract class, not an interface: an interface is erased by the compiler
// and leaves nothing for Nest to use as an injection token.

export abstract class StockReserver {
  /** Takes `qty` units inside the caller's transaction, or throws a DomainError. */
  abstract take(tx: Tx, sku: Sku, qty: number): Promise<{ unitPriceCents: Cents }>;
}

export abstract class PaymentGateway {
  abstract authorize(amount: Cents, idempotencyKey: string): Promise<{ token: string }>;
}
