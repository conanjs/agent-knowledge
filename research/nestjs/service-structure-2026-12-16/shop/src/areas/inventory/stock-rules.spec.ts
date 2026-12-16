import { describe, expect, it } from 'vitest';
// A spec sits in the area's folder, so it may import the area's private files directly.
import { canTake } from './stock-rules';

describe('canTake (private to the inventory area)', () => {
  it('allows a quantity up to what is on hand', () => {
    expect(canTake(10, 10)).toBe(true);
  });
  it('refuses more than what is on hand, zero and fractions', () => {
    expect(canTake(10, 11)).toBe(false);
    expect(canTake(10, 0)).toBe(false);
    expect(canTake(10, 1.5)).toBe(false);
  });
});
