// Snapshot checks. SNAP_VARIANT=changed alters one value to show a mismatch.
import { suite, test } from 'node:test';

const changed = process.env.SNAP_VARIANT === 'changed';

suite('snapshots', () => {
  test('object and number', (t) => {
    t.assert.snapshot({ a: 1, list: [1, 2], text: 'line1\nline2' });
    t.assert.snapshot(changed ? 6 : 5);
  });
  test('string with backtick and ${}', (t) => {
    t.assert.snapshot('a `tick` and ${x}');
  });
  test('fileSnapshot', (t) => {
    if (typeof t.assert.fileSnapshot !== 'function') { t.skip('no fileSnapshot'); return; }
    t.assert.fileSnapshot({ b: 2, text: 'x\ny' }, './snap-file.json');
  });
});
