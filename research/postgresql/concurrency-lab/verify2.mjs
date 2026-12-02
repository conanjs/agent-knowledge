// Extra checks for the advisory-locks review. Usage: node verify2.mjs <version>
import { runScenarios, sleep } from './lib.mjs';

const NS = 80259;
const scenarios = {
  async divByZeroRelease(lab, a) {
    await a.q('DROP TABLE IF EXISTS tl; CREATE TABLE tl (id int PRIMARY KEY); INSERT INTO tl VALUES (1)', [], { quiet: true });
    const s = await lab.session('S');
    const o = await lab.session('O');
    await s.q('BEGIN');
    await s.q('SELECT pg_advisory_xact_lock($1, hashtext($2))', [NS, 'ABC1'], { label: 'S lock ABC1' });
    await s.q('LOCK TABLE tl IN ACCESS EXCLUSIVE MODE');
    await s.q('SELECT * FROM tl WHERE id = 1 FOR UPDATE');
    await s.q('SELECT 1/0');
    await a.q(`SELECT state, (SELECT count(*) FROM pg_locks l WHERE l.pid = $1) AS locks_held FROM pg_stat_activity WHERE pid = $1`, [s.pid], { label: 'state and lock count of S' });
    await o.q(`SET lock_timeout = '300ms'`);
    await o.q('SELECT pg_try_advisory_xact_lock($1, hashtext($2))', [NS, 'ABC1'], { label: 'O try ABC1 before S ROLLBACK' });
    await o.q('SELECT count(*) FROM tl', [], { label: 'O SELECT count(*) FROM tl before S ROLLBACK' });
    await o.q('UPDATE tl SET id = 1 WHERE id = 1', [], { label: 'O UPDATE the row S had locked, before S ROLLBACK' });
    await s.q('ROLLBACK');
  },

  async autocommit(lab, a) {
    const s = await lab.session('S');
    const o = await lab.session('O');
    await s.q(`SET LOCAL lock_timeout = '5s'`, [], { label: 'S SET LOCAL outside a transaction block' });
    await s.q('SHOW lock_timeout');
    await s.q('SELECT pg_advisory_xact_lock($1, hashtext($2))', [NS, 'ABC1'], { label: 'S lock ABC1 in autocommit' });
    await a.q(`SELECT count(*) AS s_advisory FROM pg_locks WHERE pid = $1 AND locktype = 'advisory'`, [s.pid]);
    await o.q('SELECT pg_try_advisory_xact_lock($1, hashtext($2))', [NS, 'ABC1'], { label: 'O try ABC1 after the S statement' });
  },

  async keyForms(lab, a) {
    const s = await lab.session('S');
    const o = await lab.session('O');
    await s.q('BEGIN');
    await s.q('SELECT pg_advisory_xact_lock($1, hashtext($2))', [NS, 'ABC1'], { label: 'S lock int pair (80259, hashtext(ABC1))' });
    await o.q(`SELECT pg_try_advisory_xact_lock(((80259::bigint << 32) | (hashtext('ABC1')::bigint & 4294967295)))`, [], { label: 'O try bigint (80259 << 32) | hash' });
    await a.q(`SELECT pid = $1 AS is_s, classid, objid, objsubid FROM pg_locks WHERE locktype = 'advisory' ORDER BY objsubid`, [s.pid]);
    await s.q('COMMIT');
  },

  async sharedQueue(lab, a) {
    const s1 = await lab.session('S1-shared');
    const s2 = await lab.session('S2-exclusive');
    const s3 = await lab.session('S3-shared');
    await s1.q('BEGIN');
    await s1.q('SELECT pg_advisory_xact_lock_shared(7)');
    await s2.q('BEGIN');
    const p2 = s2.q('SELECT pg_advisory_xact_lock(7)');
    await sleep(300);
    await s3.q('BEGIN');
    const p3 = s3.q('SELECT pg_advisory_xact_lock_shared(7)');
    await sleep(300);
    await a.q(`SELECT a.application_name AS app, l.mode, l.granted, pg_blocking_pids(l.pid) AS blocked_by FROM pg_locks l JOIN pg_stat_activity a USING (pid) WHERE l.locktype = 'advisory' ORDER BY 1`);
    lab.note(`pids: S1=${s1.pid} S2=${s2.pid} S3=${s3.pid}`);
    await sleep(400);
    await s1.q('COMMIT');
    await p2;
    await sleep(300);
    await s2.q('COMMIT');
    await p3;
    await s3.q('COMMIT');
  },
};

await runScenarios(process.argv[2], scenarios, process.argv[3]?.split(','));
