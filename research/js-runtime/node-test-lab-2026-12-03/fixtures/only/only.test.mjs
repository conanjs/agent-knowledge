import { test, describe, it } from 'node:test';

test('plain test (no only)', () => {});
test.only('test.only', async (t) => {
  await t.test('subtest of only test', () => {});
});
describe('suite without only', () => {
  it.only('it.only inside', () => {});
  it('sibling without only', () => {});
});
describe.only('describe.only', () => {
  it('child of describe.only', () => {});
});
