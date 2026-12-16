import { expect, test } from 'vitest';
import { remainingAfter } from './stock-rules.ts';

test('taking more than there is', () => {
  expect(remainingAfter(2, 5)).toBe('out-of-stock');
});
test('taking what is there', () => {
  expect(remainingAfter(5, 2)).toBe(3);
});
