// Transactions and isolation scenarios. Usage: node tx.mjs <version> [scenario,...]
import { runScenarios, sleep, pgLocks } from './lib.mjs';

const acct = async (a) => {
  await a.q('DROP TABLE IF EXISTS acct; CREATE TABLE acct (id int PRIMARY KEY, bal int NOT NULL); INSERT INTO acct VALUES (1, 100), (2, 100), (3, 100)', [], { quiet: true });
};

const scenarios = {
  async defaults(lab, a) {
    await a.q(`SELECT version()`);
    for (const g of ['default_transaction_isolation', 'transaction_isolation', 'deadlock_timeout', 'lock_timeout', 'statement_timeout',
      'idle_in_transaction_session_timeout', 'idle_session_timeout', 'max_locks_per_transaction', 'max_connections', 'max_prepared_transactions',
      'max_pred_locks_per_transaction', 'log_lock_waits', 'autovacuum_max_workers', 'max_worker_processes']) {
      await a.q(`SHOW ${g}`);
    }
    await a.q(`SELECT name, setting FROM pg_settings WHERE name IN ('transaction_timeout', 'log_lock_failures') ORDER BY 1`);
  },

  async abortedTxn(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int)', [], { quiet: true });
    const s = await lab.session('S1');
    await s.q('BEGIN');
    await s.q('INSERT INTO t VALUES (1)');
    await s.q('SELECT 1/0');
    await s.q('SELECT 1');
    await s.q(`SELECT state FROM pg_stat_activity WHERE pid = pg_backend_pid()`);
    const r = await a.q(`SELECT state FROM pg_stat_activity WHERE pid = $1`, [s.pid]);
    await s.q('COMMIT');
    await s.q('SELECT count(*) FROM t');
  },

  async savepoint(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int)', [], { quiet: true });
    const s = await lab.session('S1');
    await s.q('BEGIN');
    await s.q('INSERT INTO t VALUES (1)');
    await s.q('SAVEPOINT a');
    await s.q('INSERT INTO t VALUES (2)');
    await s.q('SELECT 1/0');
    await s.q('ROLLBACK TO SAVEPOINT a');
    await s.q('INSERT INTO t VALUES (3)');
    await s.q('COMMIT');
    await s.q('SELECT array_agg(id ORDER BY id) FROM t');
  },

  async simpleQueryImplicitTxn(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int)', [], { quiet: true });
    const s = await lab.session('S1');
    await s.q('INSERT INTO t VALUES (10); SELECT 1/0;', [], { label: 'one simple-query string: INSERT 10; SELECT 1/0' });
    await s.q('SELECT count(*) FROM t WHERE id = 10');
    await s.q('INSERT INTO t VALUES (20)', [], { label: 'separate statement: INSERT 20' });
    await s.q('SELECT 1/0', [], { label: 'separate statement: SELECT 1/0' });
    await s.q('SELECT count(*) FROM t WHERE id = 20');
  },

  async noDirtyRead(lab, a) {
    await acct(a);
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s1.q('BEGIN');
    await s1.q('UPDATE acct SET bal = 999 WHERE id = 1');
    await s2.q('BEGIN ISOLATION LEVEL READ UNCOMMITTED');
    await s2.q('SHOW transaction_isolation');
    await s2.q('SELECT bal FROM acct WHERE id = 1');
    await s2.q('COMMIT');
    await s1.q('ROLLBACK');
  },

  async nonRepeatableAndPhantom(lab, a) {
    for (const level of ['READ COMMITTED', 'REPEATABLE READ']) {
      await acct(a);
      lab.note(`level ${level}`);
      const s1 = await lab.session(`S1-${level === 'READ COMMITTED' ? 'rc' : 'rr'}`);
      const s2 = await lab.session(`S2-${level === 'READ COMMITTED' ? 'rc' : 'rr'}`);
      await s1.q(`BEGIN ISOLATION LEVEL ${level}`);
      await s1.q('SELECT bal FROM acct WHERE id = 1');
      await s1.q('SELECT count(*) FROM acct WHERE bal >= 100');
      await s2.q('UPDATE acct SET bal = 200 WHERE id = 1');
      await s2.q('INSERT INTO acct VALUES (4, 500)');
      await s1.q('SELECT bal FROM acct WHERE id = 1');
      await s1.q('SELECT count(*) FROM acct WHERE bal >= 100');
      await s1.q('COMMIT');
      await s1.q('SELECT bal FROM acct WHERE id = 1');
    }
  },

  async rrSnapshotStart(lab, a) {
    await acct(a);
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    lab.note('case 1: BEGIN RR, no statement yet, S2 commits, then S1 first SELECT');
    await s1.q('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await s2.q('UPDATE acct SET bal = 111 WHERE id = 1');
    await s1.q('SELECT bal FROM acct WHERE id = 1');
    await s1.q('COMMIT');
    lab.note('case 2: BEGIN RR; SET LOCAL lock_timeout; S2 commits; S1 SELECT');
    await s1.q('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await s1.q(`SET LOCAL lock_timeout = '5s'`);
    await s2.q('UPDATE acct SET bal = 222 WHERE id = 1');
    await s1.q('SELECT bal FROM acct WHERE id = 1');
    await s1.q('COMMIT');
    lab.note('case 3: BEGIN RR; SELECT 1; S2 commits; S1 SELECT');
    await s1.q('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await s1.q('SELECT 1');
    await s2.q('UPDATE acct SET bal = 333 WHERE id = 1');
    await s1.q('SELECT bal FROM acct WHERE id = 1');
    await s1.q('COMMIT');
    lab.note('case 4: BEGIN RR; LOCK TABLE acct IN ACCESS SHARE MODE; S2 commits; S1 SELECT');
    await s1.q('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await s1.q('LOCK TABLE acct IN ACCESS SHARE MODE');
    await s2.q('UPDATE acct SET bal = 444 WHERE id = 1');
    await s1.q('SELECT bal FROM acct WHERE id = 1');
    await s1.q('COMMIT');
  },

  async lostUpdate(lab, a) {
    await acct(a);
    lab.note('A: read-modify-write in the application, READ COMMITTED');
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s1.q('BEGIN');
    const b1 = (await s1.q('SELECT bal FROM acct WHERE id = 1')).rows[0].bal;
    await s2.q('BEGIN');
    const b2 = (await s2.q('SELECT bal FROM acct WHERE id = 1')).rows[0].bal;
    await s1.q('UPDATE acct SET bal = $1 WHERE id = 1', [b1 + 10], { label: `UPDATE acct SET bal = ${b1 + 10} (read ${b1} + 10)` });
    const p = s2.q('UPDATE acct SET bal = $1 WHERE id = 1', [b2 + 10], { label: `UPDATE acct SET bal = ${b2 + 10} (read ${b2} + 10)` });
    await sleep(500);
    await s1.q('COMMIT');
    await p;
    await s2.q('COMMIT');
    await a.q('SELECT bal FROM acct WHERE id = 1');

    await acct(a);
    lab.note('B: UPDATE ... SET bal = bal + 10 in both, READ COMMITTED');
    await s1.q('BEGIN');
    await s1.q('UPDATE acct SET bal = bal + 10 WHERE id = 1');
    await s2.q('BEGIN');
    const p2 = s2.q('UPDATE acct SET bal = bal + 10 WHERE id = 1');
    await sleep(500);
    await s1.q('COMMIT');
    await p2;
    await s2.q('COMMIT');
    await a.q('SELECT bal FROM acct WHERE id = 1');

    await acct(a);
    lab.note('C: read-modify-write, REPEATABLE READ');
    await s1.q('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const c1 = (await s1.q('SELECT bal FROM acct WHERE id = 1')).rows[0].bal;
    await s2.q('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const c2 = (await s2.q('SELECT bal FROM acct WHERE id = 1')).rows[0].bal;
    await s1.q('UPDATE acct SET bal = $1 WHERE id = 1', [c1 + 10], { label: `UPDATE acct SET bal = ${c1 + 10}` });
    const p3 = s2.q('UPDATE acct SET bal = $1 WHERE id = 1', [c2 + 10], { label: `UPDATE acct SET bal = ${c2 + 10}` });
    await sleep(500);
    await s1.q('COMMIT');
    await p3;
    await s2.q('ROLLBACK');
    await a.q('SELECT bal FROM acct WHERE id = 1');

    await acct(a);
    lab.note('D: REPEATABLE READ, first updater rolls back');
    await s1.q('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await s1.q('UPDATE acct SET bal = bal + 10 WHERE id = 1');
    await s2.q('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const p4 = s2.q('UPDATE acct SET bal = bal + 10 WHERE id = 1');
    await sleep(500);
    await s1.q('ROLLBACK');
    await p4;
    await s2.q('COMMIT');
    await a.q('SELECT bal FROM acct WHERE id = 1');
  },

  async rcHitsExample(lab, a) {
    await a.q('DROP TABLE IF EXISTS website; CREATE TABLE website (hits int); INSERT INTO website VALUES (9), (10)', [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s1.q('BEGIN');
    await s1.q('UPDATE website SET hits = hits + 1');
    const p = s2.q('DELETE FROM website WHERE hits = 10');
    await sleep(500);
    await s1.q('COMMIT');
    await p;
    await a.q('SELECT array_agg(hits ORDER BY hits) FROM website');
  },

  async writeSkew(lab, a) {
    for (const level of ['REPEATABLE READ', 'SERIALIZABLE']) {
      await a.q(`DROP TABLE IF EXISTS doctors; CREATE TABLE doctors (name text PRIMARY KEY, on_call bool NOT NULL); INSERT INTO doctors VALUES ('alice', true), ('bob', true)`, [], { quiet: true });
      lab.note(`level ${level}`);
      const tag = level === 'SERIALIZABLE' ? 'ser' : 'rr';
      const s1 = await lab.session(`S1-${tag}`);
      const s2 = await lab.session(`S2-${tag}`);
      await s1.q(`BEGIN ISOLATION LEVEL ${level}`);
      await s2.q(`BEGIN ISOLATION LEVEL ${level}`);
      await s1.q('SELECT count(*) FROM doctors WHERE on_call');
      await s2.q('SELECT count(*) FROM doctors WHERE on_call');
      await s1.q(`UPDATE doctors SET on_call = false WHERE name = 'alice'`);
      await s2.q(`UPDATE doctors SET on_call = false WHERE name = 'bob'`);
      if (level === 'SERIALIZABLE') {
        await a.q(`SELECT a.application_name AS app, l.locktype, l.mode, count(*) FROM pg_locks l JOIN pg_stat_activity a USING (pid) WHERE l.mode = 'SIReadLock' AND a.pid = ANY($1) GROUP BY 1, 2, 3 ORDER BY 1, 2`, [[s1.pid, s2.pid]]);
      }
      await s1.q('COMMIT');
      await s2.q('COMMIT');
      await a.q('SELECT name, on_call FROM doctors ORDER BY name');
    }
  },

  async docsSumExample(lab, a) {
    for (const level of ['REPEATABLE READ', 'SERIALIZABLE']) {
      await a.q(`DROP TABLE IF EXISTS mytab; CREATE TABLE mytab (class int, value int); INSERT INTO mytab VALUES (1, 10), (1, 20), (2, 100), (2, 200)`, [], { quiet: true });
      lab.note(`level ${level}`);
      const tag = level === 'SERIALIZABLE' ? 'ser' : 'rr';
      const A = await lab.session(`A-${tag}`);
      const B = await lab.session(`B-${tag}`);
      await A.q(`BEGIN ISOLATION LEVEL ${level}`);
      await B.q(`BEGIN ISOLATION LEVEL ${level}`);
      const sa = (await A.q('SELECT SUM(value) AS s FROM mytab WHERE class = 1')).rows[0].s;
      const sb = (await B.q('SELECT SUM(value) AS s FROM mytab WHERE class = 2')).rows[0].s;
      await A.q('INSERT INTO mytab VALUES (2, $1)', [sa], { label: `INSERT INTO mytab VALUES (2, ${sa})` });
      await B.q('INSERT INTO mytab VALUES (1, $1)', [sb], { label: `INSERT INTO mytab VALUES (1, ${sb})` });
      await A.q('COMMIT');
      await B.q('COMMIT');
      await a.q('SELECT class, value FROM mytab ORDER BY class, value');
    }
  },

  async sequences(lab, a) {
    await a.q('DROP SEQUENCE IF EXISTS sq; CREATE SEQUENCE sq', [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s1.q('BEGIN');
    await s1.q(`SELECT nextval('sq')`);
    await s2.q(`SELECT nextval('sq')`);
    await s1.q('ROLLBACK');
    await s1.q(`SELECT nextval('sq')`);
  },

  async statementTimeout(lab, a) {
    const s = await lab.session('S1');
    await s.q(`SET statement_timeout = '500ms'`);
    await s.q('SELECT pg_sleep(2)');
    await s.q('BEGIN');
    await s.q('SELECT pg_sleep(2)');
    await s.q('SELECT 1');
    await s.q('ROLLBACK');
  },

  async idleInTxnTimeout(lab, a) {
    const s = await lab.session('S1');
    await s.q(`SET idle_in_transaction_session_timeout = '500ms'`);
    await s.q('BEGIN');
    await s.q('SELECT 1');
    await sleep(1200);
    await s.q('SELECT 2');
  },

  async transactionTimeout(lab, a) {
    const s = await lab.session('S1');
    const r = await s.q(`SET transaction_timeout = '700ms'`);
    if (r.error) return;
    await s.q('BEGIN');
    await s.q('SELECT pg_sleep(0.2)');
    await sleep(1000);
    await s.q('SELECT 2');
    const s2 = await lab.session('S2');
    await s2.q(`SET transaction_timeout = '500ms'`);
    await s2.q('SELECT pg_sleep(1)', [], { label: 'single-statement (implicit) transaction: SELECT pg_sleep(1)' });
    await sleep(200);
    await s2.q('SELECT 3');
  },

  async readOnlyTxn(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int)', [], { quiet: true });
    const s = await lab.session('S1');
    await s.q('BEGIN READ ONLY');
    await s.q('INSERT INTO t VALUES (1)');
    await s.q('ROLLBACK');
  },

  async deferrable(lab, a) {
    await acct(a);
    const w = await lab.session('W-ser-rw');
    const r = await lab.session('R-deferrable');
    await w.q('BEGIN ISOLATION LEVEL SERIALIZABLE');
    await w.q('SELECT sum(bal) FROM acct');
    await w.q('UPDATE acct SET bal = bal + 1 WHERE id = 1');
    await r.q('BEGIN ISOLATION LEVEL SERIALIZABLE READ ONLY DEFERRABLE');
    const p = r.q('SELECT sum(bal) FROM acct');
    await sleep(700);
    await a.q('SELECT pg_safe_snapshot_blocking_pids($1) AS blockers, $2::int AS w_pid', [r.pid, w.pid]);
    await a.q(`SELECT wait_event_type, wait_event, state FROM pg_stat_activity WHERE pid = $1`, [r.pid]);
    await w.q('COMMIT');
    await p;
    await r.q('COMMIT');
  },
};

const [version, only] = [process.argv[2], process.argv[3]?.split(',')];
await runScenarios(version, scenarios, only);
