// Hook order across nested suites and test-context hooks; the order is written
// to the file named by LAB_LOG when the process exits.
import { describe, it, before, after, beforeEach, afterEach, test } from 'node:test';
import { writeFileSync } from 'node:fs';

const log = [];
process.on('exit', () => writeFileSync(process.env.LAB_LOG, log.join('\n') + '\n'));

describe('outer', () => {
  before(() => log.push('outer before'));
  after(() => log.push('outer after'));
  beforeEach((t) => log.push(`outer beforeEach (${t.name})`));
  afterEach((t) => log.push(`outer afterEach (${t.name})`));
  it('o1', () => log.push('o1 body'));
  describe('inner', () => {
    before(() => log.push('inner before'));
    after(() => log.push('inner after'));
    beforeEach((t) => log.push(`inner beforeEach (${t.name})`));
    afterEach((t) => log.push(`inner afterEach (${t.name})`));
    it('i1', () => log.push('i1 body'));
    it('i2 throws', () => { log.push('i2 body'); throw new Error('i2 failed on purpose'); });
  });
  it('o2', () => log.push('o2 body'));
});

test('t with subtests', async (t) => {
  t.before(() => log.push('t.before'));
  t.beforeEach((c) => log.push(`t.beforeEach (${c.name})`));
  t.afterEach((c) => log.push(`t.afterEach (${c.name})`));
  t.after(() => log.push('t.after'));
  await t.test('s1', () => log.push('s1 body'));
  await t.test('s2', () => log.push('s2 body'));
  log.push('t body end');
});

test('subtest not awaited', (t) => {
  t.test('late subtest', async () => {
    await new Promise((r) => setTimeout(r, 50));
    log.push('late subtest body finished');
  });
});

test('subtest not awaited, 1000 ms, parent returns at once', (t) => {
  t.test('late subtest 1000 ms', async () => {
    await new Promise((r) => setTimeout(r, 1000));
    log.push('late subtest 1000 ms body finished');
  });
  log.push('parent of 1000 ms subtest returned');
});

test('callback and promise together', async (t, done) => {
  done();
});

test('callback style passes', (t, done) => {
  setImmediate(done);
});
