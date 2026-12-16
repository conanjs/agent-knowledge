// Shared kernel: value types every business area uses. No input or output, no rule of one area.
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

export type OrderId = Brand<number, 'OrderId'>;
export type Sku = Brand<string, 'Sku'>;
export type Cents = Brand<number, 'Cents'>;

export const orderId = (n: number): OrderId => n as OrderId;

export function sku(s: string): Sku {
  if (!/^[a-z0-9-]{1,32}$/.test(s)) throw new RangeError('sku: 1 to 32 characters of a-z, 0-9 or -');
  return s as Sku;
}

export function cents(n: number): Cents {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('cents: a non-negative integer');
  return n as Cents;
}
