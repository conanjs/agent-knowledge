import { describe, expect, it } from 'vitest';
import { cents, parseSku } from '../../../kernel';
import { Order, assertQuantity, priceOrder } from './order';

describe('the order rules (domain ring)', () => {
  it('prices an order as unit price times quantity', () => {
    expect(priceOrder(parseSku('pen'), 2, cents(150))).toEqual({ sku: 'pen', qty: 2, total: 300 });
  });
  it('refuses a quantity over the limit, zero and fractions', () => {
    expect(() => assertQuantity(5, { maxQty: 5 })).not.toThrow();
    expect(() => assertQuantity(6, { maxQty: 5 })).toThrow(expect.objectContaining({ code: 'qty_over_limit' }));
    expect(() => assertQuantity(0, { maxQty: 5 })).toThrow(expect.objectContaining({ code: 'qty_invalid' }));
    expect(() => assertQuantity(1.5, { maxQty: 5 })).toThrow(expect.objectContaining({ code: 'qty_invalid' }));
  });
  it('records one payment and refuses a second', () => {
    const order = new Order(7, parseSku('pen'), 2, cents(300));
    expect(order.paymentKey).toBe('order-7');
    order.recordPayment('tok_1');
    expect(order.paymentToken).toBe('tok_1');
    expect(() => order.recordPayment('tok_2')).toThrow(expect.objectContaining({ code: 'already_paid' }));
  });
});
