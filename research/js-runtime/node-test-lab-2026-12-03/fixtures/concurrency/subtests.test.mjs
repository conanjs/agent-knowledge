// A waits for a promise that only B resolves. If A and B cannot run at the same
// time, A hits its 1000 ms timeout and fails; if they can, both pass. This checks
// whether two tests overlap without measuring any time.
import { test, describe, it, after } from 'node:test';

// A ref'd interval keeps the event loop alive while A waits, so the outcome does
// not depend on whether the runner's own timeout timer keeps the process alive
// (see deadlock.test.mjs for that case).
const keepAlive = setInterval(() => {}, 1000);
after(() => clearInterval(keepAlive));

function gate() {
  let open;
  const opened = new Promise((resolve) => { open = resolve; });
  return { opened, open };
}

for (const concurrency of [undefined, false, true, 2]) {
  test(`test() subtests, concurrency=${concurrency}`, { concurrency }, async (t) => {
    const g = gate();
    const a = t.test('A waits for B', { timeout: 1000 }, async () => { await g.opened; });
    const b = t.test('B opens the gate', async () => { g.open(); });
    await Promise.all([a, b]);
  });
}

for (const concurrency of [undefined, true]) {
  describe(`describe(), concurrency=${concurrency}`, { concurrency }, () => {
    const g = gate();
    it('A waits for B', { timeout: 1000 }, async () => { await g.opened; });
    it('B opens the gate', async () => { g.open(); });
  });
}
