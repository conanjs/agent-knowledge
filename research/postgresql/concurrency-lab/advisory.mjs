// Re-tests every measured claim of knowledge/postgresql/advisory-locks.md. Usage: node advisory.mjs <version> [scenario,...]
import { runScenarios, sleep, pgLocks } from './lib.mjs';

const NS = 80259;
const LOCK_SQL = `SELECT pg_advisory_xact_lock($1, hashtext(key)) FROM (SELECT UNNEST($2::text[]) AS key ORDER BY 1) sorted_keys`;
const lockKeys = (s, keys, label) => s.q(LOCK_SQL, [NS, keys], { label: label ?? `lock [${keys.join(',')}]` });
const lockOne = (s, key) => s.q('SELECT pg_advisory_xact_lock($1, hashtext($2))', [NS, key], { label: `lock ${key}` });

const scenarios = {
  async catalog(lab, a) {
    await a.q(`SELECT k, hashtext(k) FROM unnest(ARRAY['ABC1','MNO5','XYZ9','EFG2','FGH3','BL0270589','BL0333387','BL0300000']) k`);
    await a.q(`SELECT p.oid::regprocedure AS fn, p.provolatile, p.proparallel, p.prorettype::regtype AS returns FROM pg_proc p WHERE proname IN ('pg_advisory_xact_lock', 'hashtext') ORDER BY 1::text`);
    await a.q(`SELECT relkind FROM pg_class WHERE oid = 'pg_catalog.pg_locks'::regclass`);
    await a.q(`SELECT position('pg_lock_status' in pg_get_viewdef('pg_locks')) > 0 AS uses_pg_lock_status`);
    await a.q(`SHOW max_locks_per_transaction`);
    await a.q(`SHOW max_connections`);
    await a.q(`SHOW max_prepared_transactions`);
    await a.q(`EXPLAIN (COSTS OFF) ${LOCK_SQL.replace('$1', '80259').replace('$2::text[]', `'{XYZ9,ABC1,MNO5}'::text[]`)}`);
  },

  async objsubid(lab, a) {
    const s = await lab.session('S1');
    await s.q('BEGIN');
    await s.q('SELECT pg_advisory_xact_lock(80259, 1214360990)');
    await s.q('SELECT pg_advisory_xact_lock(42::bigint)');
    await s.q('SELECT pg_advisory_xact_lock(-311865738, -1)', [], { label: 'pg_advisory_xact_lock(-311865738, -1)' });
    await a.q(`SELECT classid, objid, objsubid, mode, granted FROM pg_locks WHERE locktype = 'advisory' AND pid = $1 ORDER BY objsubid, classid, objid`, [s.pid]);
    await s.q('COMMIT');
  },

  async workedExample(lab, a) {
    const t1 = await lab.session('T1');
    const t2 = await lab.session('T2');
    const t3 = await lab.session('T3');
    await t1.q('BEGIN');
    await lockKeys(t1, ['XYZ9', 'ABC1', 'MNO5']);
    await sleep(700);
    await t2.q('BEGIN');
    const p2 = lockKeys(t2, ['ABC1', 'EFG2', 'FGH3']);
    await sleep(500);
    await t3.q('BEGIN');
    await lockKeys(t3, ['EFG2']);
    await t3.q('COMMIT');
    await a.q(`SELECT a.application_name AS app, l.classid, l.objid, l.objsubid, l.granted FROM pg_locks l JOIN pg_stat_activity a USING (pid) WHERE l.locktype = 'advisory' ORDER BY a.application_name, l.objid`);
    await sleep(1800);
    await t1.q('COMMIT');
    await p2;
    await a.q(`SELECT a.application_name AS app, count(*) FROM pg_locks l JOIN pg_stat_activity a USING (pid) WHERE l.locktype = 'advisory' GROUP BY 1`);
    await t2.q('COMMIT');
  },

  async perAcquisition(lab, a) {
    const h1 = await lab.session('H1');
    const h2 = await lab.session('H2');
    const w = await lab.session('W');
    await h1.q('BEGIN'); await lockOne(h1, 'ABC1');
    await h2.q('BEGIN'); await lockOne(h2, 'MNO5');
    await w.q('BEGIN');
    await w.q(`SET LOCAL lock_timeout = '3s'`);
    const p = lockKeys(w, ['MNO5', 'ABC1'], 'W lock [MNO5,ABC1] (ABC1 first in sorted order)');
    await sleep(2000);
    await h1.q('COMMIT');
    await sleep(2000);
    await h2.q('COMMIT');
    await p;
    await w.q('COMMIT');
    lab.note('second case: one key held 7 s, limit 5 s');
    await h1.q('BEGIN'); await lockOne(h1, 'ABC1');
    await w.q('BEGIN');
    await w.q(`SET LOCAL lock_timeout = '5s'`);
    const p2 = lockKeys(w, ['ABC1']);
    await p2;
    await w.q('SELECT 1');
    await w.q('ROLLBACK');
    await h1.q('COMMIT');
  },

  async timeoutScope(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int PRIMARY KEY); INSERT INTO t VALUES (1)', [], { quiet: true });
    const h = await lab.session('H');
    const s = await lab.session('S');
    const o = await lab.session('O-no-SET');
    await h.q('BEGIN');
    await h.q('SELECT * FROM t WHERE id = 1 FOR UPDATE');
    await lockOne(h, 'ABC1');
    await s.q('BEGIN');
    await s.q(`SET LOCAL lock_timeout = '1s'`);
    await s.q('SELECT pg_sleep(1.5)');
    await s.q('SELECT * FROM t WHERE id = 1 FOR UPDATE');
    await s.q('ROLLBACK');
    await s.q('SHOW lock_timeout', [], { label: 'S SHOW lock_timeout after ROLLBACK' });
    await s.q('BEGIN');
    await s.q(`SET LOCAL lock_timeout = '1s'`);
    await s.q('COMMIT');
    await s.q('SHOW lock_timeout', [], { label: 'S SHOW lock_timeout after COMMIT' });
    const p = o.q('SELECT pg_advisory_xact_lock($1, hashtext($2))', [NS, 'ABC1'], { label: 'O lock ABC1 (no lock_timeout set)' });
    await sleep(2500);
    await h.q('COMMIT');
    await p;
  },

  async releaseOnError(lab, a) {
    const h = await lab.session('H');
    const s = await lab.session('S');
    const o = await lab.session('O');
    await h.q('BEGIN'); await lockOne(h, 'MNO5');
    await s.q('BEGIN');
    await s.q(`SET LOCAL lock_timeout = '1s'`);
    await lockOne(s, 'ABC1');
    await lockOne(s, 'MNO5');
    await a.q(`SELECT state FROM pg_stat_activity WHERE pid = $1`, [s.pid], { label: 'state of S' });
    await a.q(`SELECT count(*) AS s_advisory_locks FROM pg_locks WHERE pid = $1 AND locktype = 'advisory'`, [s.pid]);
    await o.q('SELECT pg_try_advisory_xact_lock($1, hashtext($2))', [NS, 'ABC1'], { label: 'O try ABC1 while S is aborted, before ROLLBACK' });
    await s.q('ROLLBACK');
    await h.q('COMMIT');
  },

  async savepoints(lab, a) {
    const s = await lab.session('S');
    const o = await lab.session('O');
    await s.q('BEGIN');
    await lockOne(s, 'ABC1');
    await s.q('SAVEPOINT sp');
    await lockOne(s, 'MNO5');
    await s.q('ROLLBACK TO SAVEPOINT sp');
    await o.q('SELECT pg_try_advisory_lock($1, hashtext($2))', [NS, 'MNO5'], { label: 'O session-try MNO5 (taken after the savepoint)' });
    await o.q('SELECT pg_try_advisory_lock($1, hashtext($2))', [NS, 'ABC1'], { label: 'O session-try ABC1 (taken before the savepoint)' });
    await s.q('SAVEPOINT sp2');
    await s.q(`SET LOCAL lock_timeout = '500ms'`);
    await lockOne(s, 'MNO5');
    await s.q('ROLLBACK TO SAVEPOINT sp2');
    await s.q('SELECT 1', [], { label: 'S SELECT 1 after ROLLBACK TO SAVEPOINT sp2' });
    await s.q('COMMIT');
    await o.q('SELECT pg_advisory_unlock_all()');
  },

  async secondDatabase(lab, a) {
    await a.q('DROP DATABASE IF EXISTS otherdb', [], { quiet: true });
    await a.q('CREATE DATABASE otherdb', [], { quiet: true });
    const s = await lab.session('S-postgres');
    const o = await lab.session('O-otherdb', { database: 'otherdb' });
    await s.q('BEGIN');
    await lockOne(s, 'ABC1');
    await o.q('SELECT pg_try_advisory_xact_lock($1, hashtext($2))', [NS, 'ABC1'], { label: 'O (otherdb) try ABC1' });
    await o.q(`SELECT d.datname, l.objid, l.granted, l.pid = $1 AS is_s FROM pg_locks l JOIN pg_database d ON d.oid = l.database WHERE l.locktype = 'advisory' ORDER BY 1`, [s.pid], { label: 'O reads pg_locks' });
    await s.q('COMMIT');
    await o.c.end();
    await a.q('DROP DATABASE otherdb', [], { quiet: true });
  },

  async twoFlows(lab, a) {
    const setup = () => a.q('DROP TABLE IF EXISTS login_req, nonlogin_req; CREATE TABLE login_req (bl text); CREATE TABLE nonlogin_req (bl text)', [], { quiet: true });
    const flow = async (s, table, { lock, level = 'READ COMMITTED', hold = 0 }) => {
      await s.q(`BEGIN ISOLATION LEVEL ${level}`);
      if (lock) { await s.q(`SET LOCAL lock_timeout = '5s'`); await lockKeys(s, ['ABC1']); }
      const r = await s.q(`SELECT (SELECT count(*) FROM login_req WHERE bl = 'ABC1') + (SELECT count(*) FROM nonlogin_req WHERE bl = 'ABC1') AS existing`);
      if (!r.error && Number(r.rows[0].existing) === 0) await s.q(`INSERT INTO ${table} VALUES ('ABC1')`);
      if (hold) await sleep(hold);
      return s.q('COMMIT');
    };
    const cases = [
      ['A has no lock, B locks (READ COMMITTED)', { lock: false }, { lock: true }],
      ['both lock (READ COMMITTED)', { lock: true }, { lock: true }],
      ['both lock, B at REPEATABLE READ', { lock: true }, { lock: true, level: 'REPEATABLE READ' }],
      ['both lock, both SERIALIZABLE', { lock: true, level: 'SERIALIZABLE' }, { lock: true, level: 'SERIALIZABLE' }],
      ['both lock, A READ COMMITTED, B SERIALIZABLE', { lock: true }, { lock: true, level: 'SERIALIZABLE' }],
    ];
    let i = 0;
    for (const [title, fa, fb] of cases) {
      await setup();
      i++;
      lab.note(`case ${i}: ${title}`);
      const A = await lab.session(`A${i}`);
      const B = await lab.session(`B${i}`);
      const pa = flow(A, 'login_req', { ...fa, hold: 1000 });
      await sleep(300);
      const pb = flow(B, 'nonlogin_req', fb);
      await Promise.all([pa, pb]);
      await a.q(`SELECT (SELECT count(*) FROM login_req) AS login_rows, (SELECT count(*) FROM nonlogin_req) AS nonlogin_rows`);
    }
  },

  async collisionDeadlock(lab, a) {
    await a.q(`SELECT k, hashtext(k) AS h FROM unnest(ARRAY['BL0270589','BL0300000','BL0333387']) k ORDER BY k`);
    lab.note('case 1: keys sorted by text, locked one statement per key with a pause (application loop)');
    const t1 = await lab.session('T1');
    const t2 = await lab.session('T2');
    const run = async (s, keys) => {
      await s.q('BEGIN');
      for (const k of keys) { const r = await lockOne(s, k); if (r.error) return s.q('ROLLBACK'); await sleep(300); }
      return s.q('COMMIT');
    };
    await Promise.all([run(t1, ['BL0270589', 'BL0300000']), (async () => { await sleep(100); return run(t2, ['BL0300000', 'BL0333387']); })()]);
    lab.note('case 2: the same keys, sorted by hash value and de-duplicated');
    const byHash = async (s, keys) => {
      const r = await s.c.query('SELECT array_agg(h ORDER BY h) AS hs FROM (SELECT DISTINCT hashtext(k) AS h FROM unnest($1::text[]) k) d', [keys]);
      await s.q('BEGIN');
      for (const h of r.rows[0].hs) { const x = await s.q('SELECT pg_advisory_xact_lock($1, $2)', [NS, h], { label: `lock hash ${h}` }); if (x.error) return s.q('ROLLBACK'); await sleep(300); }
      return s.q('COMMIT');
    };
    await Promise.all([byHash(t1, ['BL0270589', 'BL0300000']), (async () => { await sleep(100); return byHash(t2, ['BL0300000', 'BL0333387']); })()]);
    lab.note('case 3: the single-statement query (text order), 300 rounds of two simultaneous statements, deadlock_timeout 50ms');
    await t1.c.query(`SET deadlock_timeout = '50ms'`);
    await t2.c.query(`SET deadlock_timeout = '50ms'`);
    const counts = { ok: 0 };
    for (let r = 0; r < 300; r++) {
      const one = async (s, keys) => {
        await s.c.query('BEGIN');
        try { await s.c.query(LOCK_SQL, [NS, keys]); counts.ok++; } catch (e) { counts[e.code] = (counts[e.code] ?? 0) + 1; }
        await s.c.query('ROLLBACK');
      };
      await Promise.all([one(t1, ['BL0270589', 'BL0300000']), one(t2, ['BL0300000', 'BL0333387'])]);
    }
    lab.note(`statement outcomes over 600 statements: ${JSON.stringify(counts)}`);
  },

  async sameKeyTwice(lab, a) {
    const s = await lab.session('S');
    const w = await lab.session('W');
    await s.q('BEGIN');
    await lockOne(s, 'ABC1');
    await w.q('BEGIN');
    const p = lockOne(w, 'ABC1');
    await sleep(300);
    await lockOne(s, 'ABC1');
    await s.q('COMMIT');
    await p;
    await w.q('COMMIT');
  },
};

const [version, only] = [process.argv[2], process.argv[3]?.split(',')];
await runScenarios(version, scenarios, only);
