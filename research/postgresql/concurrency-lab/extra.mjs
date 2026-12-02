// Extra lock and pattern checks. Usage: node extra.mjs <version>
import { runScenarios, sleep } from './lib.mjs';

const scenarios = {
  async upgradeDeadlock(lab, a) {
    await a.q('DROP TABLE IF EXISTS acc; CREATE TABLE acc (id int PRIMARY KEY, bal int); INSERT INTO acc VALUES (1, 100)', [], { quiet: true });
    const t1 = await lab.session('T1');
    const t2 = await lab.session('T2');
    await t1.q('BEGIN');
    await t2.q('BEGIN');
    await t1.q('SELECT bal FROM acc WHERE id = 1 FOR SHARE');
    await t2.q('SELECT bal FROM acc WHERE id = 1 FOR SHARE');
    const p1 = t1.q('UPDATE acc SET bal = bal + 1 WHERE id = 1');
    await sleep(300);
    const p2 = t2.q('UPDATE acc SET bal = bal + 1 WHERE id = 1');
    await Promise.all([p1, p2]);
    await t1.q('COMMIT');
    await t2.q('COMMIT');
    lab.note('same, but both take FOR UPDATE first (the most restrictive mode they will need)');
    await t1.q('BEGIN');
    await t2.q('BEGIN');
    await t1.q('SELECT bal FROM acc WHERE id = 1 FOR UPDATE');
    const p3 = t2.q('SELECT bal FROM acc WHERE id = 1 FOR UPDATE');
    await sleep(300);
    await t1.q('UPDATE acc SET bal = bal + 1 WHERE id = 1');
    await t1.q('COMMIT');
    await p3;
    await t2.q('UPDATE acc SET bal = bal + 1 WHERE id = 1');
    await t2.q('COMMIT');
    await a.q('SELECT bal FROM acc WHERE id = 1');
  },

  async claimUpdateReturning(lab, a) {
    await a.q(`DROP TABLE IF EXISTS jobs; CREATE TABLE jobs (id int PRIMARY KEY, status text NOT NULL, worker text); INSERT INTO jobs SELECT g, 'queued', NULL FROM generate_series(1, 6) g`, [], { quiet: true });
    const ws = await Promise.all(['W1', 'W2', 'W3'].map((n) => lab.session(n, { quiet: true })));
    const claim = `UPDATE jobs SET status = 'running', worker = $1
                    WHERE id = (SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
                    RETURNING id`;
    const start = Date.now();
    await Promise.all(ws.map(async (w) => {
      for (;;) {
        await w.c.query('BEGIN');
        const r = await w.c.query(claim, [w.name]);
        if (!r.rows.length) { await w.c.query('COMMIT'); return; }
        lab.note(`${w.name} claimed job ${r.rows[0].id}`);
        await sleep(300);
        await w.c.query(`UPDATE jobs SET status = 'done' WHERE id = $1`, [r.rows[0].id]);
        await w.c.query('COMMIT');
      }
    }));
    lab.note(`6 jobs of 300 ms, 3 workers: ${((Date.now() - start) / 1000).toFixed(3)} s`);
    await a.q(`SELECT worker, string_agg(id::text, ',' ORDER BY id) AS jobs FROM jobs GROUP BY worker ORDER BY worker`);
  },
};

await runScenarios(process.argv[2], scenarios, process.argv[3]?.split(','));
