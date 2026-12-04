import { test } from 'node:test';
test('passes', () => {});
test('fails', () => { throw new Error('reporter demo failure'); });
test('skipped', { skip: true }, () => {});
test('todo', { todo: true }, () => {});
