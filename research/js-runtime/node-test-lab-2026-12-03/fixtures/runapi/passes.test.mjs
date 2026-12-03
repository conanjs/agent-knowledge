import { test } from 'node:test';
import { add } from './lib.mjs';
test('passes: add', () => { if (add(1, 2) !== 3) throw new Error('bad'); });
test('passes: second', () => {});
