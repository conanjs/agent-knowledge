// A test waits on a promise nothing resolves; only its own 1000 ms timeout is pending.
import { test } from 'node:test';
test('waits forever, timeout 1000 ms', { timeout: 1000 }, async () => { await new Promise(() => {}); });
test('next test in the same file', () => {});
