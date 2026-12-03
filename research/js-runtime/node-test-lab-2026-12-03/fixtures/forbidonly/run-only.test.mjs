import { test } from 'node:test';
test('calls t.runOnly(true)', async (t) => {
  t.runOnly(true);
  await t.test('subtest with only', { only: true }, () => {});
  await t.test('subtest without only', () => {});
});
