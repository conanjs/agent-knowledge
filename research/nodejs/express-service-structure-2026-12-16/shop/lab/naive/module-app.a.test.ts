import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { app, close } from './module-app.ts';

after(close);
test('the app object exists', async () => {
  await new Promise((r) => setTimeout(r, 300)); // any test that takes a moment
  assert.equal(typeof app, 'function');
});
