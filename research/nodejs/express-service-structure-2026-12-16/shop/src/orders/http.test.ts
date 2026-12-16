import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cents, orderId, sku } from '../kernel/kernel.ts';
import { CreateOrderRequest, toResponse } from './http.ts';

// Unit tests sit beside the code they test and need no server and no database.
test('the response DTO pins the wire text and leaves the payment token out', () => {
  const order = { id: orderId(7), sku: sku('pen'), qty: 2, totalCents: cents(300), paymentToken: 'tok_secret' };
  assert.equal(JSON.stringify(toResponse(order)), '{"id":7,"sku":"pen","qty":2,"total_cents":300}');
});

test('the request DTO refuses a field it does not list', () => {
  const result = CreateOrderRequest.safeParse({ sku: 'pen', qty: 1, unit_cents: 150, id: 999 });
  assert.equal(result.success, false);
  assert.equal(result.error?.issues[0]?.code, 'unrecognized_keys');
});
