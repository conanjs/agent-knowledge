import { test } from 'node:test';
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
test('stable', () => { appendFileSync(process.env.LAB_LOG, 'stable body ran\n'); });
test('fails on the first run only', () => {
  appendFileSync(process.env.LAB_LOG, 'flaky body ran\n');
  if (!existsSync(process.env.LAB_MARKER)) { writeFileSync(process.env.LAB_MARKER, '1'); throw new Error('first run fails'); }
});
