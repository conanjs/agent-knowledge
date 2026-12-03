import { test } from 'node:test';
import { appendFileSync } from 'node:fs';
test('iso-2 bumps a global counter', (t) => {
  globalThis.__labCounter = (globalThis.__labCounter ?? 0) + 1;
  appendFileSync(process.env.LAB_LOG, `iso-2 counter=${globalThis.__labCounter} pid=${process.pid} workerId=${t.workerId} NODE_TEST_CONTEXT=${process.env.NODE_TEST_CONTEXT}\n`);
});
