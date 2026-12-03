// Waits up to 3 s for the marker file that b-writes.test.mjs creates.
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
test('a-waits sees the marker from b-writes', async () => {
  for (let i = 0; i < 60; i++) {
    if (existsSync(process.env.LAB_MARKER)) return;
    await sleep(50);
  }
  throw new Error('marker not found: b-writes did not run while a-waits was running');
});
