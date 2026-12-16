import assert from 'node:assert/strict';
import { test } from 'node:test';
import { remainingAfter } from './stock-rules.ts';

// A private function is tested by a test file beside it: same folder, a relative import.
test('remainingAfter refuses more than is in stock', () => {
  assert.equal(remainingAfter(10, 3), 7);
  assert.equal(remainingAfter(2, 3), 'out-of-stock');
  assert.throws(() => remainingAfter(2, 0), RangeError);
});
