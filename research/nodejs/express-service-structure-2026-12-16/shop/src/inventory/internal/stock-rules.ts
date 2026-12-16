// Private to inventory: the stock rule. Not exported by any public file of the area.
export function remainingAfter(inStock: number, qty: number): number | 'out-of-stock' {
  if (!Number.isInteger(qty) || qty <= 0) throw new RangeError('qty must be a positive integer');
  return qty > inStock ? 'out-of-stock' : inStock - qty;
}
