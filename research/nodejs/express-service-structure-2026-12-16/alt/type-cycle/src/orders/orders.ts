import { toPlacedEvent } from './events.ts';

export interface Order {
  id: string;
  totalCents: number;
}

export function place(id: string, totalCents: number) {
  const order: Order = { id, totalCents };
  return toPlacedEvent(order);
}
