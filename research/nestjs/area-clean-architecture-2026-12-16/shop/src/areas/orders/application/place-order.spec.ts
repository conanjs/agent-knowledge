import { describe, expect, it } from 'vitest';
import { DomainError, type TransactionHandle, cents, parseSku } from '../../../kernel';
import { type NewOrder, Order } from '../domain/order';
import type { OrderView } from './order-view';
import { PlaceOrder } from './place-order';

/** Builds the use case with `new` and a fake behind every port: no Nest, no database, no other area, no HTTP. */
function build(payment: () => Promise<{ token: string }>) {
  const tx = { name: 'the one transaction' } as unknown as TransactionHandle;
  const seen: Record<string, unknown> = {};
  const notified: number[] = [];
  const useCase = new PlaceOrder(
    { maxQty: 5 },
    { run: (work) => work(tx) },
    {
      add: async (given, draft: NewOrder) => ((seen.added = given), new Order(1, draft.sku, draft.qty, draft.total)),
      savePayment: async (given, order) => void ((seen.saved = given), (seen.token = order.paymentToken)),
      recent: async () => [],
    },
    { take: async (given) => ((seen.stock = given), { unitPriceCents: cents(150) }) },
    { authorize: payment },
    { orderPlaced: async (given) => void (seen.event = given) },
    { committed: (order: OrderView) => void notified.push(order.id) },
  );
  return { useCase, tx, seen, notified };
}

describe('PlaceOrder (application ring)', () => {
  it('passes its one transaction to the stock port, the repository and the event publisher', async () => {
    const { useCase, tx, seen, notified } = build(async () => ({ token: 'tok_1' }));
    const order = await useCase.execute({ sku: parseSku('pen'), qty: 2 });
    expect(order).toEqual({ id: 1, sku: 'pen', qty: 2, totalCents: 300 });
    expect([seen.stock, seen.added, seen.saved, seen.event]).toEqual([tx, tx, tx, tx]);
    expect(seen.token).toBe('tok_1');
    expect(notified).toEqual([1]);
  });
  it('refuses a quantity over the limit before any port is called', async () => {
    const { useCase, seen } = build(async () => ({ token: 'tok_1' }));
    await expect(useCase.execute({ sku: parseSku('pen'), qty: 6 })).rejects.toMatchObject({ code: 'qty_over_limit' });
    expect(seen).toEqual({});
  });
  it('writes no event and tells no listener when the payment is declined', async () => {
    const { useCase, seen, notified } = build(async () => {
      throw new DomainError('declined', 'payment_declined', 'the payment was declined');
    });
    await expect(useCase.execute({ sku: parseSku('pen'), qty: 2 })).rejects.toBeInstanceOf(DomainError);
    expect(seen.event).toBeUndefined();
    expect(notified).toEqual([]);
  });
});
