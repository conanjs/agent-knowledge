import assert from 'node:assert/strict';
import { test } from 'node:test';
// A test outside the area that reaches into its private folder.
import { getStock } from '../src/inventory/internal/stock-repo.ts';

test('reads private storage from outside the area', () => assert.equal(typeof getStock('pen'), 'number'));
