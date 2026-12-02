import assert from 'node:assert/strict';
import test from 'node:test';
import { parseKeys, decide } from './contract.mts';

const slot = (id, fields = {}) => Object.freeze({ id, open: true, paid: true, confirmed: true, ...fields });
const decided = (ids, rows, taken = []) => decide(Object.freeze(ids), Object.freeze(rows), new Set(taken));

test('parse original size before deduplication; retain the first canonical position', () => {
  assert.deepEqual(parseKeys([' s2 ', 'S1', 's2']), { kind: 'keys', ids: ['S2', 'S1'] });
  assert.deepEqual(parseKeys(Array(10).fill('s2')), { kind: 'keys', ids: ['S2'] });
  for (const raw of [null, [], Array(11).fill('s2'), 'S1']) {
    assert.deepEqual(parseKeys(raw), { kind: 'bad-input', reason: 'size' });
  }
  for (const bad of ['', ' ', 's-1', 'ß', null, 2, 'S'.repeat(9)]) {
    assert.deepEqual(parseKeys(['ok', bad]), { kind: 'bad-input', reason: 'format' });
  }
});

test('normalization is idempotent on valid input and never edits the input', () => {
  const alphabet = [' x ', 'X', 'z9'];
  for (const a of alphabet) for (const b of alphabet) for (const c of alphabet) {
    const raw = Object.freeze([a, b, c]);
    const parsed = parseKeys(raw);
    assert.equal(parsed.kind, 'keys');
    assert.deepEqual(parseKeys(parsed.ids), parsed);
    assert.deepEqual(raw, [a, b, c]);
  }
});

test('one first-stage issue per key, in input order; stage two is skipped for the whole batch', () => {
  assert.deepEqual(decided(['S2', 'S1', 'S3'], [
    slot('S1', { open: false }), slot('S2', { paid: false }),
  ], ['S1']), { kind: 'refused', phase: 'availability', issues: [
    { id: 'S1', reason: 'closed' }, { id: 'S3', reason: 'missing' },
  ] });
});

test('all second-stage issues per key, in public rule order', () => {
  const rows = [slot('S1', { confirmed: false }), slot('S2', { paid: false, confirmed: false })];
  assert.deepEqual(decided(['S2', 'S1'], rows), { kind: 'refused', phase: 'confirmation', issues: [
    { id: 'S2', reason: 'unpaid' }, { id: 'S2', reason: 'unconfirmed' }, { id: 'S1', reason: 'unconfirmed' },
  ] });
});

test('a repeated row is an adapter error, not a random winner or a business rejection', () => {
  assert.throws(() => decided(['S1'], [slot('S1'), slot('S1', { open: false })]), /duplicate row/);
});

test('concatenating decisions on two chunks does not preserve a batch-wide stage barrier', () => {
  const rows = [slot('S1', { open: false }), slot('S2', { paid: false })];
  const parts = ['S1', 'S2'].flatMap(id => decided([id], rows).issues);
  const whole = decided(['S1', 'S2'], rows);
  assert.deepEqual(parts.map(i => i.reason), ['closed', 'unpaid']);
  assert.deepEqual(whole.issues, [{ id: 'S1', reason: 'closed' }]);
});

test('across 16 flag/claim combinations: availability wins, otherwise collect or accept', () => {
  for (let mask = 0; mask < 16; mask++) {
    const [open, paid, confirmed, taken] = [1, 2, 4, 8].map(bit => Boolean(mask & bit));
    const row = slot('S1', { open, paid, confirmed });
    const actual = decided(['S1'], [row], taken ? ['S1'] : []);
    const reasons = !open ? ['closed'] : taken ? ['taken'] : [
      ...(!paid ? ['unpaid'] : []), ...(!confirmed ? ['unconfirmed'] : []),
    ];
    if (!reasons.length) assert.deepEqual(actual, { kind: 'ready', ids: ['S1'] });
    else assert.deepEqual(actual, {
      kind: 'refused', phase: !open || taken ? 'availability' : 'confirmation',
      issues: reasons.map(reason => ({ id: 'S1', reason })),
    });
  }
});

test('permuting unique lookup rows cannot reorder or alter a decision', () => {
  const ids = ['S3', 'S1', 'S2'];
  const rows = ids.map(id => slot(id, { paid: id === 'S3' }));
  const baseline = decided(ids, rows);
  for (const a of rows) for (const b of rows) {
    if (a !== b) assert.deepEqual(decided(ids, [a, b, ...rows.filter(r => r !== a && r !== b)]), baseline);
  }
});

test('Promise.all rejection leaves an already-started sibling alive', async () => {
  const gate = Promise.withResolvers();
  const trace = [];
  const other = gate.promise.then(() => trace.push('sibling finished'));
  await assert.rejects(Promise.all([Promise.reject(new Error('lookup unavailable')), other]), /unavailable/);
  assert.deepEqual(trace, []);
  gate.resolve();
  await other;
  assert.deepEqual(trace, ['sibling finished']);
});
