import { test } from 'node:test';
// The only subtest is declared inside a callback that never runs.
test('skipped parent', { skip: true }, async (t) => {
  await t.test('only subtest', { only: true }, () => {});
});
test('plain test', () => {});
