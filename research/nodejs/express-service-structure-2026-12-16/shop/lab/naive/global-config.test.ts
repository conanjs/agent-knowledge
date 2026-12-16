import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allowed, config } from './global-config.ts';

test('a low limit refuses an order of 2', () => {
  config.maxQty = 1; // the only way to give this test its own configuration
  assert.equal(allowed(2), false);
});
test('the default limit accepts an order of 2', () => {
  assert.equal(allowed(2), true);
});
