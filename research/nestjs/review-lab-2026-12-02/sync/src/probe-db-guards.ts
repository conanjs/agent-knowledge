// Re-run of the deep dive's section 4.1 (four designs), 4.3 (lock_timeout), section 6 (hashtext type, text-sorted deadlock).
import 'reflect-metadata';
import { Pool, PoolClient } from 'pg';
import { DataSource } from 'typeorm';
import { PG, sleep, versions } from './common.js';

const pool = new Pool({ ...PG, max: 40 });
const NS = 42;

type Design = (c: PoolClient, round: number, sub: string, keys: string[]) => Promise<string>;

async function check(c: PoolClient, round: number, keys: string[]) {
  const { rows } = await c.query('SELECT doc FROM sub_items WHERE round = $1 AND doc = ANY($2)', [round, keys]);
  return rows.map((r) => r.doc as string);
}
async function insertAll(c: PoolClient, round: number, sub: string, keys: string[]) {
  for (const k of keys) await c.query('INSERT INTO sub_items(round, doc, submission) VALUES ($1, $2, $3)', [round, k, sub]);
}

const noLock: Design = async (c, round, sub, keys) => {
  await c.query('BEGIN');
  try {
    const used = await check(c, round, keys);
    if (used.length) { await c.query('ROLLBACK'); return `rejected (${used.join(',')})`; }
    await sleep(50);
    await insertAll(c, round, sub, keys);
    await c.query('COMMIT');
    return 'inserted';
  } catch (e) { await c.query('ROLLBACK'); throw e; }
};

const autocommitLock: Design = async (c, round, sub, keys) => {
  for (const k of [...keys].sort()) await c.query('SELECT pg_advisory_xact_lock($1, hashtext($2))', [NS, `${round}:${k}`]);
  return noLock(c, round, sub, keys);
};

const lockThenCheck: Design = async (c, round, sub, keys) => {
  await c.query('BEGIN');
  try {
    await c.query("SET LOCAL lock_timeout = '5s'");
    const { rows } = await c.query('SELECT DISTINCT hashtext(k) AS h FROM unnest($1::text[]) AS k ORDER BY 1', [keys.map((k) => `${round}:${k}`)]);
    for (const r of rows) await c.query('SELECT pg_advisory_xact_lock($1, $2)', [NS, r.h]);
    const used = await check(c, round, keys);
    if (used.length) { await c.query('ROLLBACK'); return `rejected (${used.join(',')})`; }
    await sleep(50);
    await insertAll(c, round, sub, keys);
    await c.query('COMMIT');
    return 'inserted';
  } catch (e) { await c.query('ROLLBACK'); throw e; }
};

async function runDesign(name: string, d: Design) {
  let dup = 0; let round1 = '';
  for (let round = 1; round <= 20; round++) {
    const c1 = await pool.connect(); const c2 = await pool.connect();
    try {
      const [r1, r2] = await Promise.all([d(c1, round, 'S1', ['K1', 'K2']), d(c2, round, 'S2', ['K3', 'K2'])]);
      if (round === 1) round1 = `S1 ${r1}, S2 ${r2}`;
    } finally { c1.release(); c2.release(); }
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM sub_items WHERE round = $1 AND doc = 'K2'", [round]);
    if (rows[0].n > 1) dup++;
  }
  console.log(`${name}: rounds with K2 stored twice = ${dup} of 20; round 1: ${round1}`);
  await pool.query('TRUNCATE sub_items');
}

async function uniqueRun() {
  const clients = await Promise.all(Array.from({ length: 20 }, () => pool.connect()));
  const res = await Promise.allSettled(clients.map((c, i) => c.query('INSERT INTO sub_items_u(doc, submission) VALUES ($1, $2)', ['K2', `S${i}`])));
  clients.forEach((c) => c.release());
  const ok = res.filter((r) => r.status === 'fulfilled').length;
  const codes = res.filter((r) => r.status === 'rejected').map((r: any) => r.reason.code);
  const byCode: Record<string, number> = {};
  for (const c of codes) byCode[c] = (byCode[c] ?? 0) + 1;
  console.log(`unique constraint, 20 concurrent inserts of K2: inserted ${ok}, errors ${JSON.stringify(byCode)}`);
}

async function lockTimeout() {
  const ds = new DataSource({ type: 'postgres', ...PG, username: PG.user });
  await ds.initialize();
  const holder = await pool.connect();
  await holder.query('BEGIN');
  await holder.query("SELECT pg_advisory_xact_lock($1, hashtext('K9'))", [NS]);
  const release = sleep(1000).then(() => holder.query('COMMIT')).then(() => holder.release());
  const t0 = Date.now();
  try {
    await ds.transaction(async (m) => {
      await m.query("SET LOCAL lock_timeout = '200ms'");
      await m.query("SELECT pg_advisory_xact_lock($1, hashtext('K9'))", [NS]);
    });
    console.log('lock_timeout: no error');
  } catch (e: any) {
    console.log(`lock_timeout: after ${Date.now() - t0} ms: ${e.constructor.name} code=${e.code} message=${JSON.stringify(e.message)}`);
  }
  await release;
  await ds.destroy();
}

async function hashtextType() {
  const { rows } = await pool.query("SELECT pg_typeof(hashtext('K1'))::text AS t, version() AS v");
  console.log(`hashtext type: ${rows[0].t}; ${rows[0].v}`);
}

// Two different keys sharing one hashtext value; writers that sort by key text then lock in opposite id orders.
async function textSortDeadlock() {
  const { rows } = await pool.query(`
    SELECT h, array_agg(k ORDER BY k) AS ks FROM (
      SELECT 'doc-' || g AS k, hashtext('doc-' || g) AS h FROM generate_series(1, 400000) g) s
    GROUP BY h HAVING count(*) > 1 ORDER BY h LIMIT 2`);
  if (rows.length < 2) { console.log('deadlock: fewer than two colliding pairs found'); return; }
  const [p, q] = rows;
  console.log(`colliding pairs: ${p.ks.join(' & ')} -> ${p.h}; ${q.ks.join(' & ')} -> ${q.h}`);
  // choose one key from each pair so that writer 1's text order gives (p.h, q.h) and writer 2's gives (q.h, p.h)
  const cands: Array<[string, number]> = [[p.ks[0], p.h], [p.ks[1], p.h], [q.ks[0], q.h], [q.ks[1], q.h]];
  let w1: string[] | undefined; let w2: string[] | undefined;
  for (const a of cands.filter((x) => x[1] === p.h)) for (const b of cands.filter((x) => x[1] === q.h)) {
    for (const a2 of cands.filter((x) => x[1] === p.h && x[0] !== a[0])) for (const b2 of cands.filter((x) => x[1] === q.h && x[0] !== b[0])) {
      const s1 = [a, b].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map((x) => x[1]);
      const s2 = [a2, b2].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map((x) => x[1]);
      if (s1[0] !== s2[0]) { w1 = [a[0], b[0]]; w2 = [a2[0], b2[0]]; }
    }
  }
  if (!w1 || !w2) { console.log('deadlock: no opposite-order combination for these pairs'); return; }
  const lockByText = async (c: PoolClient, keys: string[]) => {
    await c.query('BEGIN');
    try {
      for (const k of [...keys].sort()) { await c.query('SELECT pg_advisory_xact_lock($1, hashtext($2))', [NS, k]); await sleep(100); }
      await c.query('COMMIT'); return 'committed';
    } catch (e: any) { await c.query('ROLLBACK'); return `${e.code} ${e.message}`; }
  };
  const c1 = await pool.connect(); const c2 = await pool.connect();
  const r = await Promise.all([lockByText(c1, w1), lockByText(c2, w2)]);
  c1.release(); c2.release();
  console.log(`text-sorted writers ${JSON.stringify(w1)} vs ${JSON.stringify(w2)}: ${JSON.stringify(r)}`);
}

async function main() {
  console.log(versions());
  await pool.query('DROP TABLE IF EXISTS sub_items; CREATE TABLE sub_items (id serial PRIMARY KEY, round int, doc text, submission text)');
  await pool.query('DROP TABLE IF EXISTS sub_items_u; CREATE TABLE sub_items_u (doc text PRIMARY KEY, submission text)');
  await hashtextType();
  await runDesign('check then insert, one transaction, no lock', noLock);
  await runDesign('advisory lock in autocommit, then check and insert in a transaction', autocommitLock);
  await runDesign('lock keys sorted by hash, check, insert, one transaction', lockThenCheck);
  await uniqueRun();
  await lockTimeout();
  await textSortDeadlock();
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
