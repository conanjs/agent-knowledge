import type { Cents, Sku, TransactionHandle } from '../../kernel';

// What the orders area needs from other areas, in its own words. These two
// ports belong to the application ring (the use cases call them), and they are
// public because the program root binds them: so they lie in the area folder
// and not under application/. They import the kernel and nothing else.
//
// Abstract classes, not interfaces: the root binds each with a provider, and
// a provider needs a token that exists at run time.

export abstract class StockReserver {
  /** Takes `qty` units inside the caller's transaction, or throws a DomainError. */
  abstract take(tx: TransactionHandle, sku: Sku, qty: number): Promise<{ unitPriceCents: Cents }>;
}

export abstract class PaymentGateway {
  abstract authorize(amount: Cents, idempotencyKey: string): Promise<{ token: string }>;
}
