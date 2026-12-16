export function remainingAfter(inStock: number, qty: number): number | 'out-of-stock' {
  return qty > inStock ? 'out-of-stock' : inStock - qty;
}
