import { test } from 'node:test';
import assert from 'node:assert';
import { double } from './math.mjs';
test('math.test: double(2)', () => assert.strictEqual(double(2), 4));
