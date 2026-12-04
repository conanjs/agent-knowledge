import { test } from 'node:test';
import assert from 'node:assert';
import { add, sign } from '../src/math.mjs';
test('add', () => assert.strictEqual(add(2, 3), 5));
test('sign of a positive number', () => assert.strictEqual(sign(5), 1));
