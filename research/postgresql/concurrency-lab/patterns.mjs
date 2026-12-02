// Synchronization pattern scenarios. Usage: node patterns.mjs <version> [scenario,...]
import pg from 'pg';
import { runScenarios, sleep, PORTS } from './lib.mjs';

const scenarios = {
  async queueSkipLocked(lab, a) {
    const reset = () => a.q(`DROP TABLE IF EXISTS jobs; CREATE TABLE jobs (id int PRIMARY KEY, status text NOT NULL, worker text); INSERT INTO jobs SELECT g, 'queued', NULL FROM generate_series(1, 6) g`, [], { quiet: true });
    for (const mode of ['FOR UPDATE SKIP LOCKED', 'FOR UPDATE']) {
      await reset();
      lab.note(`3 workers, claim query: SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1 ${mode}; each job takes 500 ms`);
      const workers = await Promise.all(['W1', 'W2', 'W3'].map((n) => lab.session(`${n}-${mode === 'FOR UPDATE' ? 'plain' : 'skip'}`, { quiet: true })));
      const start = Date.now();
      await Promise.all(workers.map(async (w) => {
        for (;;) {
          await w.c.query('BEGIN');
          const t0 = Date.now();
          const r = await w.c.query(`SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1 ${mode}`);
          const waited = ((Date.now() - t0) / 1000).toFixed(3);
          if (!r.rows.length) {
            await w.c.query('COMMIT');
            lab.note(`${w.name} claim returned 0 rows after waiting ${waited}s -> stops`);
            return;
          }
          const id = r.rows[0].id;
          lab.note(`${w.name} claimed job ${id} (claim waited ${waited}s)`);
          await sleep(500);
          await w.c.query(`UPDATE jobs SET status = 'done', worker = $1 WHERE id = $2`, [w.name, id]);
          await w.c.query('COMMIT');
        }
      }));
      lab.note(`all workers stopped after ${((Date.now() - start) / 1000).toFixed(3)}s`);
      await a.q(`SELECT status, count(*), string_agg(id::text, ',' ORDER BY id) AS ids FROM jobs GROUP BY status ORDER BY status`);
    }
  },

  async upsertCounter(lab, a) {
    await a.q('DROP TABLE IF EXISTS counters; CREATE TABLE counters (k text PRIMARY KEY, n int NOT NULL)', [], { quiet: true });
    const N = 4; const ITER = 200;
    const sessions = await Promise.all(Array.from({ length: N }, (_, i) => lab.session(`C${i + 1}`, { quiet: true })));
    let errors = {};
    await Promise.all(sessions.map(async (s) => {
      for (let i = 0; i < ITER; i++) {
        try { await s.c.query(`INSERT INTO counters VALUES ('upsert', 1) ON CONFLICT (k) DO UPDATE SET n = counters.n + 1`); } catch (e) { errors[e.code] = (errors[e.code] ?? 0) + 1; }
      }
    }));
    lab.note(`ON CONFLICT DO UPDATE: ${N} sessions x ${ITER} increments, errors ${JSON.stringify(errors)}`);
    await a.q(`SELECT n FROM counters WHERE k = 'upsert'`);
    errors = {};
    await Promise.all(sessions.map(async (s) => {
      for (let i = 0; i < ITER; i++) {
        try {
          const r = await s.c.query(`SELECT n FROM counters WHERE k = 'naive'`);
          if (!r.rows.length) await s.c.query(`INSERT INTO counters VALUES ('naive', 1)`);
          else await s.c.query(`UPDATE counters SET n = $1 WHERE k = 'naive'`, [r.rows[0].n + 1]);
        } catch (e) { errors[e.code] = (errors[e.code] ?? 0) + 1; }
      }
    }));
    lab.note(`naive SELECT then INSERT or UPDATE n = read + 1: ${N} sessions x ${ITER} attempts, errors ${JSON.stringify(errors)}`);
    await a.q(`SELECT n FROM counters WHERE k = 'naive'`);
  },

  async optimisticVersion(lab, a) {
    await a.q(`DROP TABLE IF EXISTS doc; CREATE TABLE doc (id int PRIMARY KEY, version int NOT NULL, body text); INSERT INTO doc VALUES (1, 1, 'v1')`, [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s1.q('SELECT version, body FROM doc WHERE id = 1');
    await s2.q('SELECT version, body FROM doc WHERE id = 1');
    await s1.q('BEGIN');
    await s1.q(`UPDATE doc SET body = 'from S1', version = version + 1 WHERE id = 1 AND version = 1`);
    const p = s2.q(`UPDATE doc SET body = 'from S2', version = version + 1 WHERE id = 1 AND version = 1`);
    await sleep(400);
    await s1.q('COMMIT');
    await p;
    await a.q('SELECT version, body FROM doc WHERE id = 1');
  },

  async listenNotify(lab, a) {
    const l = await lab.session('L');
    const s = await lab.session('S');
    await l.q('LISTEN jobs');
    await s.q('BEGIN');
    await s.q(`NOTIFY jobs, 'a'`);
    await s.q(`NOTIFY jobs, 'a'`);
    await s.q(`NOTIFY jobs, 'b'`);
    await sleep(400);
    lab.note('S commits now');
    await s.q('COMMIT');
    await sleep(300);
    await s.q('BEGIN');
    await s.q(`NOTIFY jobs, 'c'`);
    await s.q('ROLLBACK');
    await s.q(`SELECT pg_notify('jobs', 'd')`);
    await sleep(300);
    await s.q(`SELECT pg_notify('jobs', repeat('x', 7999))`, [], { label: 'pg_notify with a 7999-byte payload' });
    await s.q(`SELECT pg_notify('jobs', repeat('x', 8000))`, [], { label: 'pg_notify with an 8000-byte payload' });
    await sleep(300);
    lab.note('LISTEN inside an open transaction');
    const l2 = await lab.session('L2');
    await l2.q('BEGIN');
    await l2.q('LISTEN late');
    await s.q(`NOTIFY late, 'before L2 commits'`);
    await sleep(300);
    await l2.q('COMMIT');
    await s.q(`NOTIFY late, 'after L2 commits'`);
    await sleep(300);
  },

  async preparedDisabled(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int PRIMARY KEY, v int); INSERT INTO t VALUES (1, 0)', [], { quiet: true });
    const s = await lab.session('S1');
    await s.q('BEGIN');
    await s.q('UPDATE t SET v = 1 WHERE id = 1');
    await s.q(`PREPARE TRANSACTION 'tx1'`);
    await s.q('ROLLBACK');
  },

  async sessionTryLock(lab, a) {
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s1.q('BEGIN');
    await s1.q('SELECT pg_try_advisory_lock(42)');
    await s1.q('ROLLBACK');
    await s2.q('SELECT pg_try_advisory_lock(42)', [], { label: 'S2 pg_try_advisory_lock(42) after S1 ROLLBACK' });
    await s1.c.end();
    lab.note('S1 disconnected');
    await sleep(200);
    await s2.q('SELECT pg_try_advisory_lock(42)', [], { label: 'S2 pg_try_advisory_lock(42) after S1 disconnect' });
    await s2.q('SELECT pg_advisory_unlock(42)');
  },
};

// Two-phase commit needs max_prepared_transactions > 0: run against the extra container given by PG2PC_PORT.
const twoPhase = {
  async preparedHoldsLocks(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int PRIMARY KEY, v int); INSERT INTO t VALUES (1, 0)', [], { quiet: true });
    await a.q('SHOW max_prepared_transactions');
    const s1 = await lab.session('S1');
    await s1.q('BEGIN');
    await s1.q('UPDATE t SET v = 1 WHERE id = 1');
    await s1.q(`PREPARE TRANSACTION 'tx1'`);
    await s1.q('SELECT 1', [], { label: 'S1 SELECT 1 (after PREPARE, session free again)' });
    await s1.c.end();
    lab.note('S1 disconnected');
    const s2 = await lab.session('S2');
    await s2.q(`SET lock_timeout = '500ms'`);
    await s2.q('UPDATE t SET v = 2 WHERE id = 1');
    await a.q('SELECT gid, owner, database FROM pg_prepared_xacts');
    await a.q(`SELECT locktype, mode, granted, pid, virtualtransaction FROM pg_locks WHERE pid IS NULL ORDER BY locktype, mode`);
    await s2.q(`COMMIT PREPARED 'tx1'`);
    await s2.q('UPDATE t SET v = 2 WHERE id = 1');
    await a.q('SELECT v FROM t WHERE id = 1');
  },
};

const [version, only] = [process.argv[2], process.argv[3]?.split(',')];
if (process.env.PG2PC_PORT) {
  PORTS[version] = Number(process.env.PG2PC_PORT);
  await runScenarios(version, twoPhase, only);
} else {
  await runScenarios(version, scenarios, only);
}
