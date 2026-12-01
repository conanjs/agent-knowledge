// Lock scenarios. Usage: node locks.mjs <version> [scenario,...]
import { runScenarios, sleep, pgLocks } from './lib.mjs';

const TABLE_MODES = ['ACCESS SHARE', 'ROW SHARE', 'ROW EXCLUSIVE', 'SHARE UPDATE EXCLUSIVE', 'SHARE', 'SHARE ROW EXCLUSIVE', 'EXCLUSIVE', 'ACCESS EXCLUSIVE'];
// Table 13.2 of the manual: requested (row) x existing (column), 1 = conflict.
const DOCS_TABLE = [
  [0, 0, 0, 0, 0, 0, 0, 1],
  [0, 0, 0, 0, 0, 0, 1, 1],
  [0, 0, 0, 0, 1, 1, 1, 1],
  [0, 0, 0, 1, 1, 1, 1, 1],
  [0, 0, 1, 1, 0, 1, 1, 1],
  [0, 0, 1, 1, 1, 1, 1, 1],
  [0, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1],
];
const ROW_MODES = ['FOR KEY SHARE', 'FOR SHARE', 'FOR NO KEY UPDATE', 'FOR UPDATE'];
// Table 13.3: requested (row) x current (column).
const DOCS_ROW = [
  [0, 0, 0, 1],
  [0, 0, 1, 1],
  [0, 1, 1, 1],
  [1, 1, 1, 1],
];

const scenarios = {
  async tableMatrix(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int)', [], { quiet: true });
    const s1 = await lab.session('S1', { quiet: true });
    const s2 = await lab.session('S2', { quiet: true });
    const got = [];
    for (let e = 0; e < 8; e++) {
      await s1.c.query('BEGIN');
      await s1.c.query(`LOCK TABLE t IN ${TABLE_MODES[e]} MODE`);
      for (let r = 0; r < 8; r++) {
        await s2.c.query('BEGIN');
        let conflict = 0;
        try { await s2.c.query(`LOCK TABLE t IN ${TABLE_MODES[r]} MODE NOWAIT`); } catch (err) { if (err.code === '55P03') conflict = 1; else throw err; }
        await s2.c.query('ROLLBACK');
        (got[r] ??= [])[e] = conflict;
      }
      await s1.c.query('ROLLBACK');
    }
    let diffs = 0;
    lab.note('requested (row) x existing (column); X = 55P03 with NOWAIT');
    for (let r = 0; r < 8; r++) {
      lab.note(`${TABLE_MODES[r].padEnd(24)} ${got[r].map((c) => (c ? 'X' : '.')).join(' ')}`);
      for (let e = 0; e < 8; e++) if (got[r][e] !== DOCS_TABLE[r][e]) { diffs++; lab.note(`DIFF requested ${TABLE_MODES[r]} vs existing ${TABLE_MODES[e]}`); }
    }
    lab.note(`cells that differ from Table 13.2: ${diffs} of 64`);
  },

  async rowMatrix(lab, a) {
    await a.q('DROP TABLE IF EXISTS r; CREATE TABLE r (id int PRIMARY KEY, v int); INSERT INTO r VALUES (1, 0)', [], { quiet: true });
    const s1 = await lab.session('S1', { quiet: true });
    const s2 = await lab.session('S2', { quiet: true });
    const got = [];
    const extra = {
      'UPDATE v (non-key)': 'UPDATE r SET v = v + 1 WHERE id = 1',
      'UPDATE id = same value': 'UPDATE r SET id = 1 WHERE id = 1',
      'UPDATE id = new value': 'UPDATE r SET id = 2 WHERE id = 1',
      DELETE: 'DELETE FROM r WHERE id = 1',
    };
    const extraGot = {};
    for (let e = 0; e < 4; e++) {
      await s1.c.query('BEGIN');
      await s1.c.query(`SELECT * FROM r WHERE id = 1 ${ROW_MODES[e]}`);
      for (let q = 0; q < 4; q++) {
        await s2.c.query('BEGIN');
        let conflict = 0;
        try { await s2.c.query(`SELECT * FROM r WHERE id = 1 ${ROW_MODES[q]} NOWAIT`); } catch (err) { if (err.code === '55P03') conflict = 1; else throw err; }
        await s2.c.query('ROLLBACK');
        (got[q] ??= [])[e] = conflict;
      }
      for (const [k, sql] of Object.entries(extra)) {
        await s2.c.query('BEGIN');
        await s2.c.query(`SET LOCAL lock_timeout = '200ms'`);
        let conflict = 0;
        try { await s2.c.query(sql); } catch (err) { if (err.code === '55P03') conflict = 1; else throw err; }
        await s2.c.query('ROLLBACK');
        (extraGot[k] ??= [])[e] = conflict;
      }
      await s1.c.query('ROLLBACK');
    }
    let diffs = 0;
    lab.note(`requested (row) x held by S1 (column: ${ROW_MODES.join(' | ')}); X = blocked`);
    for (let q = 0; q < 4; q++) {
      lab.note(`${ROW_MODES[q].padEnd(20)} ${got[q].map((c) => (c ? 'X' : '.')).join(' ')}`);
      for (let e = 0; e < 4; e++) if (got[q][e] !== DOCS_ROW[q][e]) { diffs++; lab.note(`DIFF requested ${ROW_MODES[q]} vs held ${ROW_MODES[e]}`); }
    }
    for (const [k, v] of Object.entries(extraGot)) lab.note(`${k.padEnd(20)} ${v.map((c) => (c ? 'X' : '.')).join(' ')}`);
    lab.note(`cells that differ from Table 13.3: ${diffs} of 16`);
  },

  async statementModes(lab, a) {
    await a.q(`DROP TABLE IF EXISTS t CASCADE; DROP TABLE IF EXISTS p CASCADE; DROP MATERIALIZED VIEW IF EXISTS mv;
      CREATE TABLE p (id int PRIMARY KEY); INSERT INTO p VALUES (1);
      CREATE TABLE t (id int PRIMARY KEY, v int, pid int); INSERT INTO t VALUES (1, 0, 1);
      CREATE MATERIALIZED VIEW mv AS SELECT id FROM t; CREATE UNIQUE INDEX ON mv (id);
      CREATE OR REPLACE FUNCTION trg() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RETURN NEW; END$$;`, [], { quiet: true });
    const s = await lab.session('S1', { quiet: true });
    const stmts = [
      'SELECT * FROM t', 'SELECT * FROM t FOR KEY SHARE', 'SELECT * FROM t FOR UPDATE', 'INSERT INTO t VALUES (2, 0, 1)', 'UPDATE t SET v = 1',
      'DELETE FROM t WHERE id = 1', 'MERGE INTO t USING (SELECT 1 AS id) s ON t.id = s.id WHEN MATCHED THEN UPDATE SET v = 2',
      'ANALYZE t', 'COMMENT ON TABLE t IS $$x$$', 'CREATE INDEX ON t (v)', 'CREATE TRIGGER tr BEFORE INSERT ON t FOR EACH ROW EXECUTE FUNCTION trg()',
      'ALTER TABLE t ADD CONSTRAINT fk FOREIGN KEY (pid) REFERENCES p (id) NOT VALID', 'ALTER TABLE t ADD CONSTRAINT ck CHECK (v >= 0) NOT VALID',
      'ALTER TABLE t ADD COLUMN c int', 'ALTER TABLE t ALTER COLUMN v SET DEFAULT 5', 'TRUNCATE t', 'LOCK TABLE t',
      'REFRESH MATERIALIZED VIEW CONCURRENTLY mv', 'REFRESH MATERIALIZED VIEW mv',
    ];
    for (const sql of stmts) {
      await s.c.query('BEGIN');
      try {
        await s.c.query(sql);
        const r = await s.c.query(`SELECT relation::regclass::text AS rel, string_agg(mode, ',' ORDER BY mode) AS modes FROM pg_locks
          WHERE pid = pg_backend_pid() AND locktype = 'relation' AND relation IN ('t'::regclass, 'p'::regclass, 'mv'::regclass) GROUP BY 1 ORDER BY 1`);
        lab.note(`${sql.slice(0, 80).padEnd(80)} => ${r.rows.map((x) => `${x.rel}:${x.modes}`).join('  ')}`);
      } catch (e) { lab.note(`${sql.slice(0, 80).padEnd(80)} => ERROR ${e.code} ${e.message}`); }
      await s.c.query('ROLLBACK');
    }
    // Commands that cannot run in a transaction block: hold a conflicting lock, then read the waiter's requested mode.
    const holder = await lab.session('H', { quiet: true });
    const runner = await lab.session('R', { quiet: true });
    const outside = ['VACUUM t', 'VACUUM FULL t', 'CREATE INDEX CONCURRENTLY t_v_cc ON t (v)', 'REINDEX TABLE CONCURRENTLY t', 'REPACK t'];
    for (const sql of outside) {
      await holder.c.query('BEGIN');
      await holder.c.query('LOCK TABLE t IN SHARE UPDATE EXCLUSIVE MODE');
      const p = runner.c.query(sql).then(() => 'ok', (e) => `ERROR ${e.code} ${e.message}`);
      await sleep(400);
      const r = await a.c.query(`SELECT string_agg(mode || CASE WHEN granted THEN '(granted)' ELSE '(waiting)' END, ',') AS m FROM pg_locks WHERE pid = $1 AND locktype = 'relation' AND relation = 't'::regclass`, [runner.pid]);
      await holder.c.query('ROLLBACK');
      const res = await p;
      lab.note(`${sql.padEnd(80)} => requests on t: ${r.rows[0].m ?? '(none seen)'}; result ${res}`);
    }
    await holder.c.query('BEGIN');
    await holder.c.query('LOCK TABLE t IN SHARE UPDATE EXCLUSIVE MODE');
    const p2 = runner.c.query('LOCK TABLE t').then(() => 'ok', (e) => `ERROR ${e.code} ${e.message}`);
    await sleep(200);
    await holder.c.query('ROLLBACK');
    lab.note(`LOCK TABLE outside a transaction block => ${await p2}`);
    await a.q('DROP MATERIALIZED VIEW IF EXISTS mv; DROP TABLE IF EXISTS t CASCADE; DROP TABLE IF EXISTS p CASCADE', [], { quiet: true });
  },

  async rowLocksStorage(lab, a) {
    await a.q('DROP TABLE IF EXISTS big; CREATE TABLE big (id int PRIMARY KEY, v int); INSERT INTO big SELECT g, 0 FROM generate_series(1, 10000) g', [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    const s3 = await lab.session('S3');
    await s1.q('BEGIN');
    await s1.q('SELECT count(*) FROM (SELECT * FROM big FOR UPDATE) x', [], { label: 'lock 10000 rows FOR UPDATE' });
    await a.q(`SELECT locktype, mode, count(*) FROM pg_locks WHERE pid = $1 GROUP BY 1, 2 ORDER BY 1, 2`, [s1.pid]);
    const p2 = s2.q('UPDATE big SET v = 2 WHERE id = 5');
    await sleep(300);
    const p3 = s3.q('UPDATE big SET v = 3 WHERE id = 5');
    await sleep(300);
    await pgLocks(a, [s2.pid, s3.pid], `AND l.locktype <> 'virtualxid' AND NOT (l.locktype = 'relation')`);
    await a.q(`SELECT application_name AS app, pg_blocking_pids(pid) AS blocked_by, wait_event_type, wait_event FROM pg_stat_activity WHERE pid = ANY($1) ORDER BY 1`, [[s2.pid, s3.pid]]);
    lab.note(`pids: S1=${s1.pid} S2=${s2.pid} S3=${s3.pid}`);
    await s1.q('COMMIT');
    await p2;
    await p3;
  },

  async fkKeyShare(lab, a) {
    await a.q('DROP TABLE IF EXISTS child; DROP TABLE IF EXISTS parent; CREATE TABLE parent (id int PRIMARY KEY, name text); CREATE TABLE child (id int PRIMARY KEY, parent_id int REFERENCES parent (id)); INSERT INTO parent VALUES (1, $$a$$)', [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s1.q('BEGIN');
    await s1.q('INSERT INTO child VALUES (1, 1)');
    await s2.q(`SET lock_timeout = '300ms'`);
    await s2.q(`UPDATE parent SET name = 'b' WHERE id = 1`);
    await s2.q('DELETE FROM parent WHERE id = 1');
    await s2.q('UPDATE parent SET id = 2 WHERE id = 1');
    await s2.q(`SELECT * FROM parent WHERE id = 1 FOR UPDATE NOWAIT`);
    await s2.q(`SELECT * FROM parent WHERE id = 1 FOR NO KEY UPDATE NOWAIT`);
    await s1.q('ROLLBACK');
  },

  async lockQueue(lab, a) {
    await a.q('DROP TABLE IF EXISTS q; CREATE TABLE q (id int); INSERT INTO q VALUES (1)', [], { quiet: true });
    lab.note('case 1: ALTER TABLE waits behind an open reader; a later SELECT waits behind the ALTER');
    const s1 = await lab.session('S1-reader');
    const s2 = await lab.session('S2-alter');
    const s3 = await lab.session('S3-reader');
    await s1.q('BEGIN');
    await s1.q('SELECT count(*) FROM q');
    const p2 = s2.q('ALTER TABLE q ADD COLUMN c int');
    await sleep(300);
    const p3 = s3.q('SELECT count(*) FROM q');
    await sleep(500);
    await pgLocks(a, [s1.pid, s2.pid, s3.pid], `AND l.locktype = 'relation' AND l.relation = 'q'::regclass`);
    await a.q(`SELECT application_name AS app, pg_blocking_pids(pid) AS blocked_by, wait_event_type, wait_event, state FROM pg_stat_activity WHERE pid = ANY($1) ORDER BY 1`, [[s1.pid, s2.pid, s3.pid]]);
    lab.note(`pids: S1=${s1.pid} S2=${s2.pid} S3=${s3.pid}`);
    await sleep(1200);
    await s1.q('COMMIT');
    await p2;
    await p3;

    lab.note('case 2: the same, but the ALTER runs with lock_timeout = 1s');
    await s1.q('BEGIN');
    await s1.q('SELECT count(*) FROM q');
    await s2.q(`SET lock_timeout = '1s'`);
    const p4 = s2.q('ALTER TABLE q ADD COLUMN d int');
    await sleep(300);
    const p5 = s3.q('SELECT count(*) FROM q');
    await p4;
    await p5;
    await sleep(300);
    await s1.q('COMMIT');
  },

  async deadlock(lab, a) {
    await a.q('DROP TABLE IF EXISTS accounts; CREATE TABLE accounts (acctnum int PRIMARY KEY, balance numeric); INSERT INTO accounts VALUES (11111, 1000), (22222, 1000)', [], { quiet: true });
    lab.note('case 1: opposite order (the manual example)');
    const t1 = await lab.session('T1');
    const t2 = await lab.session('T2');
    await t1.q('BEGIN');
    await t1.q('UPDATE accounts SET balance = balance + 100.00 WHERE acctnum = 11111');
    await t2.q('BEGIN');
    await t2.q('UPDATE accounts SET balance = balance + 100.00 WHERE acctnum = 22222');
    const p2 = t2.q('UPDATE accounts SET balance = balance - 100.00 WHERE acctnum = 11111');
    await sleep(300);
    const p1 = t1.q('UPDATE accounts SET balance = balance - 100.00 WHERE acctnum = 22222');
    await Promise.all([p1, p2]);
    await t1.q('COMMIT');
    await t2.q('COMMIT');
    lab.note(`pids: T1=${t1.pid} T2=${t2.pid}`);

    lab.note('case 2: same order in both transactions');
    await t1.q('BEGIN');
    await t1.q('UPDATE accounts SET balance = balance + 100.00 WHERE acctnum = 11111');
    await t2.q('BEGIN');
    const p3 = t2.q('UPDATE accounts SET balance = balance + 100.00 WHERE acctnum = 11111');
    await sleep(300);
    await t1.q('UPDATE accounts SET balance = balance - 100.00 WHERE acctnum = 22222');
    await sleep(1200);
    await t1.q('COMMIT');
    await p3;
    await t2.q('UPDATE accounts SET balance = balance - 100.00 WHERE acctnum = 22222');
    await t2.q('COMMIT');
  },

  async nowaitSkipLocked(lab, a) {
    await a.q(`DROP TABLE IF EXISTS jobs; CREATE TABLE jobs (id int PRIMARY KEY, status text); INSERT INTO jobs SELECT g, 'queued' FROM generate_series(1, 5) g`, [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s1.q('BEGIN');
    await s1.q('SELECT id FROM jobs WHERE id IN (1, 2) FOR UPDATE');
    await s2.q('SELECT id FROM jobs ORDER BY id FOR UPDATE NOWAIT');
    await s2.q('SELECT id FROM jobs ORDER BY id FOR UPDATE SKIP LOCKED');
    await s2.q('SELECT id FROM jobs ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED');
    await s2.q('SELECT id FROM jobs ORDER BY id');
    await s1.q('ROLLBACK');
  },

  async uniqueInsertWait(lab, a) {
    await a.q('DROP TABLE IF EXISTS u; CREATE TABLE u (k text PRIMARY KEY, n int DEFAULT 1)', [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    for (const end of ['COMMIT', 'ROLLBACK']) {
      const key = end === 'COMMIT' ? 'A' : 'B';
      lab.note(`first inserter ends with ${end}`);
      await s1.q('BEGIN');
      await s1.q(`INSERT INTO u VALUES ('${key}')`);
      const p = s2.q(`INSERT INTO u VALUES ('${key}')`);
      await sleep(400);
      await a.q(`SELECT l.locktype, l.mode, l.granted, l.transactionid::text AS xid, a.wait_event_type, a.wait_event FROM pg_locks l JOIN pg_stat_activity a USING (pid) WHERE l.pid = $1 AND NOT l.granted`, [s2.pid]);
      await s1.q(end);
      await p;
    }
  },

  async onConflict(lab, a) {
    await a.q('DROP TABLE IF EXISTS u; CREATE TABLE u (k text PRIMARY KEY, n int NOT NULL DEFAULT 1)', [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    lab.note('READ COMMITTED, DO NOTHING while the same key is uncommitted');
    await s1.q('BEGIN');
    await s1.q(`INSERT INTO u VALUES ('A')`);
    const p1 = s2.q(`INSERT INTO u VALUES ('A') ON CONFLICT (k) DO NOTHING`);
    await sleep(400);
    await s1.q('COMMIT');
    await p1;
    lab.note('READ COMMITTED, DO UPDATE while the same key is uncommitted');
    await s1.q('BEGIN');
    await s1.q(`INSERT INTO u VALUES ('C')`);
    const p2 = s2.q(`INSERT INTO u VALUES ('C') ON CONFLICT (k) DO UPDATE SET n = u.n + 1 RETURNING n`);
    await sleep(400);
    await s1.q('COMMIT');
    await p2;
    lab.note('REPEATABLE READ: conflicting row committed after the snapshot');
    for (const action of ['DO NOTHING', 'DO UPDATE SET n = u.n + 1']) {
      const key = action === 'DO NOTHING' ? 'D' : 'E';
      await s2.q('BEGIN ISOLATION LEVEL REPEATABLE READ');
      await s2.q('SELECT 1');
      await s1.q(`INSERT INTO u VALUES ('${key}')`);
      await s2.q(`INSERT INTO u VALUES ('${key}') ON CONFLICT (k) ${action}`);
      await s2.q('ROLLBACK');
    }
    lab.note('ON CONFLICT DO SELECT (PostgreSQL 19)');
    await s2.q(`INSERT INTO u VALUES ('A', 50) ON CONFLICT (k) DO SELECT RETURNING k, n`);
  },

  async savepointReleasesLocks(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int PRIMARY KEY, v int); INSERT INTO t VALUES (1, 0)', [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s2.q(`SET lock_timeout = '300ms'`);
    await s1.q('BEGIN');
    await s1.q('SAVEPOINT a');
    await s1.q('LOCK TABLE t IN ACCESS EXCLUSIVE MODE');
    await s1.q('SELECT * FROM t WHERE id = 1 FOR UPDATE');
    await s2.q('SELECT count(*) FROM t', [], { label: 'S2 SELECT count(*) FROM t (before ROLLBACK TO)' });
    await s1.q('ROLLBACK TO SAVEPOINT a');
    await s2.q('SELECT count(*) FROM t', [], { label: 'S2 SELECT count(*) FROM t (after ROLLBACK TO)' });
    await s2.q('UPDATE t SET v = 1 WHERE id = 1');
    await s1.q('COMMIT');
  },

  async forUpdateRecheck(lab, a) {
    for (const level of ['READ COMMITTED', 'REPEATABLE READ']) {
      await a.q(`DROP TABLE IF EXISTS jobs; CREATE TABLE jobs (id int PRIMARY KEY, status text); INSERT INTO jobs VALUES (1, 'new'), (2, 'new')`, [], { quiet: true });
      lab.note(`waiter at ${level}`);
      const tag = level === 'READ COMMITTED' ? 'rc' : 'rr';
      const s1 = await lab.session(`S1-${tag}`);
      const s2 = await lab.session(`S2-${tag}`);
      await s1.q('BEGIN');
      await s1.q(`UPDATE jobs SET status = 'done' WHERE id = 1`);
      await s2.q(`BEGIN ISOLATION LEVEL ${level}`);
      await s2.q('SELECT 1');
      const p = s2.q(`SELECT id, status FROM jobs WHERE status = 'new' ORDER BY id LIMIT 1 FOR UPDATE`);
      await sleep(400);
      await s1.q('COMMIT');
      await p;
      await s2.q('ROLLBACK');
    }
  },

  async fastpath(lab, a) {
    await a.q(`DO $$BEGIN FOR i IN 1..40 LOOP EXECUTE format('DROP TABLE IF EXISTS fp%s; CREATE TABLE fp%s (id int)', i, i); END LOOP; END$$`, [], { quiet: true });
    const s = await lab.session('S1');
    await s.q('BEGIN');
    for (let i = 1; i <= 40; i++) await s.c.query(`SELECT * FROM fp${i}`);
    await s.q(`SELECT count(*) FILTER (WHERE fastpath) AS fastpath_true, count(*) FILTER (WHERE NOT fastpath) AS fastpath_false FROM pg_locks WHERE pid = pg_backend_pid() AND locktype = 'relation' AND relation::regclass::text LIKE 'fp%'`, [], { label: 'AccessShare locks on 40 tables, by fastpath' });
    await s.q('SHOW max_locks_per_transaction');
    await s.q('ROLLBACK');
  },

  async logLockWaits(lab, a) {
    await a.q('DROP TABLE IF EXISTS t; CREATE TABLE t (id int PRIMARY KEY); INSERT INTO t VALUES (1)', [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s2.q('SHOW log_lock_waits');
    await s2.q(`SET log_lock_waits = on`);
    await s2.q(`SET deadlock_timeout = '300ms'`);
    await s1.q('BEGIN');
    await s1.q('SELECT * FROM t WHERE id = 1 FOR UPDATE');
    lab.note(`marker pid S2=${s2.pid}`);
    const p = s2.q('UPDATE t SET id = 1 WHERE id = 1');
    await sleep(800);
    await s1.q('COMMIT');
    await p;
    const f = await s2.q(`SELECT count(*) FROM pg_settings WHERE name = 'log_lock_failures'`);
    if (Number(f.rows[0].count)) {
      await s2.q('SET log_lock_failures = on');
      await s1.q('BEGIN');
      await s1.q('SELECT * FROM t WHERE id = 1 FOR UPDATE');
      await s2.q('SELECT * FROM t WHERE id = 1 FOR UPDATE NOWAIT');
      await s1.q('ROLLBACK');
    }
  },
};

const [version, only] = [process.argv[2], process.argv[3]?.split(',')];
await runScenarios(version, scenarios, only);
