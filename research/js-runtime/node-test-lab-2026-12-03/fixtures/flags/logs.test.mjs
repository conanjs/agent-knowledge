import { test } from 'node:test';
import { appendFileSync } from 'node:fs';
test('logs its pid', () => appendFileSync(process.env.LAB_LOG, `test body pid=${process.pid}\n`));
