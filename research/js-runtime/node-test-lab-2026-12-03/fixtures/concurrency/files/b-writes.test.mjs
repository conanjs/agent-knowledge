import { test } from 'node:test';
import { writeFileSync } from 'node:fs';
test('b-writes creates the marker', () => { writeFileSync(process.env.LAB_MARKER, 'b'); });
