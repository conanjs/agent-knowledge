import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { DomainError, parseSku } from '../../kernel';
import { Outbox } from '../../platform/outbox';
import { OrdersConfig } from './orders.config';
import { OrdersFeed } from './internal/orders.feed';
import { PaymentGateway, StockReserver } from './orders.ports';
import { OrdersService } from './orders.service';
import { OrdersStore } from './internal/orders.store';

/** Builds the use case with a fake behind every port: no database, no other area, no HTTP. */
async function build(payment: () => Promise<{ token: string }>) {
  const tx = { name: 'the one transaction' };
  const seen: Record<string, unknown> = {};
  const published: number[] = [];
  const moduleRef = await Test.createTestingModule({
    providers: [
      OrdersService,
      OrdersFeed,
      { provide: OrdersConfig, useValue: { maxQty: 5, wsMaxBufferedBytes: 1024 } },
      { provide: DataSource, useValue: { transaction: (work: (manager: unknown) => unknown) => work(tx) } },
      { provide: StockReserver, useValue: { take: async (given: unknown) => ((seen.stock = given), { unitPriceCents: 150 }) } },
      { provide: PaymentGateway, useValue: { authorize: payment } },
      { provide: Outbox, useValue: { add: async (given: unknown) => void (seen.outbox = given) } },
      {
        provide: OrdersStore,
        useValue: { insert: async (given: unknown, order: object) => ((seen.store = given), { id: 1, ...order }), setPaymentToken: async () => {} },
      },
    ],
  }).compile();
  moduleRef.get(OrdersFeed).subscribe((order) => published.push(order.id));
  return { service: moduleRef.get(OrdersService), tx, seen, published };
}

describe('OrdersService.place', () => {
  it('passes its one transaction to the stock port, the store and the outbox', async () => {
    const { service, tx, seen, published } = await build(async () => ({ token: 'tok_1' }));
    const order = await service.place({ sku: parseSku('pen'), qty: 2 });
    expect(order.totalCents).toBe(300);
    expect([seen.stock, seen.store, seen.outbox]).toEqual([tx, tx, tx]);
    expect(published).toEqual([1]);
  });
  it('refuses a quantity over the limit before any port is called', async () => {
    const { service, seen } = await build(async () => ({ token: 'tok_1' }));
    await expect(service.place({ sku: parseSku('pen'), qty: 6 })).rejects.toMatchObject({ code: 'qty_over_limit' });
    expect(seen).toEqual({});
  });
  it('writes no event and tells no listener when the payment is declined', async () => {
    const { service, seen, published } = await build(async () => {
      throw new DomainError('declined', 'payment_declined', 'the payment was declined');
    });
    await expect(service.place({ sku: parseSku('pen'), qty: 2 })).rejects.toBeInstanceOf(DomainError);
    expect(seen.outbox).toBeUndefined();
    expect(published).toEqual([]);
  });
});
