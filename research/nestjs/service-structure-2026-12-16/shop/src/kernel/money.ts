/** An amount of money in the smallest unit of one currency. */
export type Cents = number & { readonly __brand: 'Cents' };

export function cents(n: number): Cents {
  if (!Number.isSafeInteger(n) || n < 0) throw new TypeError(`not an amount in cents: ${n}`);
  return n as Cents;
}
