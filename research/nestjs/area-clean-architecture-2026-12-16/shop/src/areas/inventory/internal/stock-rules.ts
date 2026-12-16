/** Private to the inventory area: the rule that decides whether stock may be taken. */
export function canTake(onHand: number, qty: number): boolean {
  return Number.isInteger(qty) && qty > 0 && onHand >= qty;
}
