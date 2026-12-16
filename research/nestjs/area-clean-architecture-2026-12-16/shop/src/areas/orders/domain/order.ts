import { type Cents, DomainError, type Sku, cents } from '../../../kernel';

/** The limits an order must respect. The values come from outside; the rule is here. */
export interface OrderLimits {
  readonly maxQty: number;
}

/** An order that passed the quantity rule and has a price, but no id yet: the database gives the id. */
export interface NewOrder {
  readonly sku: Sku;
  readonly qty: number;
  readonly total: Cents;
}

/** Rule: a whole number of units, at least 1 and at most the limit. */
export function assertQuantity(qty: number, limits: OrderLimits): void {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new DomainError('invalid', 'qty_invalid', 'the quantity is a whole number of at least 1');
  }
  if (qty > limits.maxQty) {
    throw new DomainError('invalid', 'qty_over_limit', `at most ${limits.maxQty} units per order`);
  }
}

/** Rule: the total is the unit price times the quantity. */
export function priceOrder(sku: Sku, qty: number, unitPrice: Cents): NewOrder {
  return { sku, qty, total: cents(unitPrice * qty) };
}

/** The order as the business rules see it. A plain class: no decorator, no column, no framework. */
export class Order {
  private token: string | null;

  constructor(
    readonly id: number,
    readonly sku: Sku,
    readonly qty: number,
    readonly total: Cents,
    paymentToken: string | null = null,
  ) {
    this.token = paymentToken;
  }

  get paymentToken(): string | null {
    return this.token;
  }

  /** The key the payment provider uses to recognise a repeated request for this order. */
  get paymentKey(): string {
    return `order-${this.id}`;
  }

  /** Rule: an order is paid once. */
  recordPayment(token: string): void {
    if (this.token !== null) {
      throw new DomainError('conflict', 'already_paid', `order ${this.id} already has a payment`);
    }
    this.token = token;
  }
}
