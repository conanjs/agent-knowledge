import { describe, it } from 'node:test';
describe('database', { tags: ['db'] }, () => {
  it('reads a row', () => {});
  it('writes a row', { tags: ['integration'] }, () => {});
});
it('untagged', () => {});
it('fast one', { tags: ['Fast'] }, () => {});
