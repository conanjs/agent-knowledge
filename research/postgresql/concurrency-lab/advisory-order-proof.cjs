'use strict';

// Run only against the dedicated disposable PostgreSQL container.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { performance } = require('node:perf_hooks');
const { Client } = require('pg');

const port = Number(process.argv[2]);
assert(port > 0);
const output = process.argv[3];
assert(output);
const iterations = Number(process.env.BENCH_ITERATIONS || 256);
const config = { host: '127.0.0.1', port, user: 'postgres', database: 'postgres' };
const namespace = 80259;
const original = `SELECT pg_advisory_xact_lock($1, hashtext(bl_no))
  FROM (SELECT UNNEST($2::text[]) AS bl_no ORDER BY 1) sorted_bl_nos`;
const ordered = `SELECT pg_advisory_xact_lock($1, lock_key)
  FROM (SELECT DISTINCT hashtext(bl_no) AS lock_key
        FROM unnest($2::text[]) AS bl_no) lock_keys
  ORDER BY lock_key`;
const keysSql = `SELECT DISTINCT hashtext(bl_no) AS lock_key
  FROM unnest($1::text[]) AS bl_no ORDER BY lock_key`;
const collision = ['BL0270589', 'BL0300000', 'BL0333387'];
const clients = [];
const report = { date: new Date().toISOString(), config: { port, namespace }, original, ordered };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connect() {
  const client = new Client(config);
  await client.connect();
  clients.push(client);
  await client.query("SET statement_timeout = '10s'");
  await client.query("SET lock_timeout = '5s'");
  return client;
}

async function waitFor(monitor, pid, hash) {
  const deadline = performance.now() + 4000;
  while (performance.now() < deadline) {
    const result = await monitor.query(
      `SELECT pid, classid::text, objid::text, granted
       FROM pg_locks WHERE locktype = 'advisory'
       AND pid = $1 AND classid = $2::oid AND objid = $3::oid AND NOT granted`,
      [pid, namespace, hash >>> 0],
    );
    if (result.rowCount) return result.rows;
    await sleep(2);
  }
  throw new Error(`Timed out waiting for PID ${pid} on hash ${hash}`);
}

async function deterministicProof(monitor) {
  const [block1, block2, a, b] = await Promise.all(
    Array.from({ length: 4 }, () => connect()),
  );
  const hashes = (await monitor.query(
    'SELECT bl, hashtext(bl) AS hash FROM unnest($1::text[]) AS bl',
    [collision],
  )).rows;
  report.hashes = hashes;
  assert.equal(hashes[0].hash, hashes[2].hash);
  assert.notEqual(hashes[0].hash, hashes[1].hash);
  const h1 = hashes[0].hash;
  const h2 = hashes[1].hash;
  await Promise.all([block1, block2, a, b].map((c) => c.query('BEGIN')));
  await block1.query('SELECT pg_advisory_xact_lock($1,$2)', [namespace, h1]);
  await block2.query('SELECT pg_advisory_xact_lock($1,$2)', [namespace, h2]);
  const capture = async (client, bls) => {
    try {
      await client.query(original, [namespace, bls]);
      return { result: 'success' };
    } catch (error) {
      return { result: 'error', code: error.code, message: error.message, detail: error.detail };
    } finally {
      await client.query('ROLLBACK');
    }
  };
  const promiseA = capture(a, [collision[0], collision[1]]);
  await waitFor(monitor, a.processID, h1);
  const promiseB = capture(b, [collision[1], collision[2]]);
  await waitFor(monitor, b.processID, h2);
  await block1.query('COMMIT');
  await waitFor(monitor, a.processID, h2);
  report.beforeRelease = (await monitor.query(
    `SELECT pid, objid::text, granted FROM pg_locks
     WHERE locktype='advisory' AND classid=$1::oid ORDER BY pid, granted DESC`,
    [namespace],
  )).rows;
  await block2.query('COMMIT');
  const outcomes = await Promise.all([promiseA, promiseB]);
  assert.equal(outcomes.filter((r) => r.code === '40P01').length, 1);
  assert.equal(outcomes.filter((r) => r.result === 'success').length, 1);
  report.deterministicProof = {
    method: 'Exact unmodified repository SQL; two temporary blocker transactions coordinate arrival only',
    a: [collision[0], collision[1]], b: [collision[1], collision[2]],
    pids: { a: a.processID, b: b.processID },
    outcomes,
  };
}

async function lock(client, method, bls, delay = 0) {
  const query = async (sql, params) => {
    if (delay) await sleep(delay);
    return client.query(sql, params);
  };
  if (method === 'original') return query(original, [namespace, bls]);
  if (method === 'ordered_sql') return query(ordered, [namespace, bls]);
  if (method === 'server_loop') {
    return query('SELECT lab_lock_bls($1,$2)', [namespace, bls]);
  }
  const { rows } = await query(keysSql, [bls]);
  for (const { lock_key } of rows) {
    await query('SELECT pg_advisory_xact_lock($1,$2)', [namespace, lock_key]);
  }
}

async function stress(monitor, workers) {
  const methods = ['original', 'ordered_sql', 'client_loop', 'server_loop'];
  report.stress = [];
  for (const method of methods) {
    let ok = 0;
    const errors = {};
    for (let i = 0; i < 200; i++) {
      const outcomes = await Promise.all(workers.slice(0, 2).map(async (client, index) => {
        await client.query('BEGIN');
        try {
          await lock(client, method, index ? collision.slice(1) : collision.slice(0, 2));
          await client.query('COMMIT');
          return 'ok';
        } catch (error) {
          await client.query('ROLLBACK');
          return error.code;
        }
      }));
      for (const outcome of outcomes) {
        if (outcome === 'ok') ok++;
        else errors[outcome] = (errors[outcome] || 0) + 1;
      }
    }
    report.stress.push({ method, transactions: 400, ok, errors });
  }
  report.remainingLocks = (await monitor.query(
    `SELECT count(*)::int AS n FROM pg_locks
     WHERE locktype='advisory' AND classid=$1::oid`, [namespace],
  )).rows[0].n;
  assert.equal(report.remainingLocks, 0);
  for (const result of report.stress.filter((r) => r.method !== 'original')) {
    assert.deepEqual(result.errors, {});
  }
}

async function orderedInterleaving(monitor, workers) {
  report.orderedInterleaving = [];
  const blocker = await connect();
  for (const method of ['ordered_sql', 'client_loop', 'server_loop']) {
    const [a, b] = workers;
    const h1 = report.hashes[0].hash;
    const h2 = report.hashes[1].hash;
    await blocker.query('BEGIN');
    await blocker.query('SELECT pg_advisory_xact_lock($1,$2)', [namespace, h2]);
    await Promise.all([a, b].map((c) => c.query('BEGIN')));
    const run = async (client, bls) => {
      try {
        await lock(client, method, bls);
        await client.query('COMMIT');
        return 'ok';
      } catch (error) {
        await client.query('ROLLBACK');
        return error.code;
      }
    };
    const promiseA = run(a, collision.slice(0, 2));
    await waitFor(monitor, a.processID, h2);
    const promiseB = run(b, collision.slice(1));
    await waitFor(monitor, b.processID, h1);
    const locks = (await monitor.query(
      `SELECT pid, objid::text, granted FROM pg_locks WHERE locktype='advisory'
       AND classid=$1::oid ORDER BY pid, granted DESC`, [namespace],
    )).rows;
    await blocker.query('COMMIT');
    const outcomes = await Promise.all([promiseA, promiseB]);
    assert.deepEqual(outcomes, ['ok', 'ok']);
    report.orderedInterleaving.push({ method, locks, outcomes });
  }
}

function percentile(samples, p) {
  const sorted = [...samples].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * p) - 1].toFixed(3));
}

async function benchmark(workers) {
  const cases = [
    { count: 1, shared: false, delay: 0 },
    { count: 10, shared: false, delay: 0 },
    { count: 10, shared: true, delay: 0 },
    { count: 10, shared: false, delay: 2 },
  ];
  const methods = ['original', 'ordered_sql', 'client_loop', 'server_loop'];
  report.benchmark = [];
  for (const workload of cases) {
    for (let round = 0; round < 3; round++) {
      // Rotate method order to reduce systematic warm-cache/order bias.
      const rotated = methods.slice(round).concat(methods.slice(0, round));
      for (const method of rotated) {
        const samples = [];
        const start = performance.now();
        await Promise.all(workers.map(async (client, index) => {
          const bls = Array.from({ length: workload.count }, (_, k) =>
            `BENCH${workload.shared ? 0 : index}FILE${k}`,
          );
          for (let n = 0; n < iterations; n++) {
            const begin = performance.now();
            await client.query('BEGIN');
            await client.query("SET LOCAL lock_timeout = '5s'");
            await lock(client, method, bls, workload.delay);
            await client.query('COMMIT');
            samples.push(performance.now() - begin);
          }
        }));
        const ms = performance.now() - start;
        report.benchmark.push({
          method, ...workload, round: round + 1, transactions: samples.length,
          elapsedMs: Number(ms.toFixed(3)),
          tps: Number((samples.length * 1000 / ms).toFixed(1)),
          p50Ms: percentile(samples, .50), p95Ms: percentile(samples, .95),
        });
      }
    }
  }
}

async function main() {
  const monitor = await connect();
  report.environment = (await monitor.query(
    `SELECT version(), current_setting('default_transaction_isolation') AS isolation,
     current_setting('deadlock_timeout') AS deadlock_timeout,
     current_setting('max_connections') AS max_connections`,
  )).rows[0];
  await monitor.query(`CREATE OR REPLACE FUNCTION lab_lock_bls(ns integer, bls text[])
    RETURNS void LANGUAGE plpgsql AS $$
    DECLARE k integer;
    BEGIN
      FOR k IN SELECT DISTINCT hashtext(bl) FROM unnest(bls) bl ORDER BY 1 LOOP
        PERFORM pg_advisory_xact_lock(ns,k);
      END LOOP;
    END $$`);
  report.plan = (await monitor.query(
    'EXPLAIN (VERBOSE, COSTS OFF) ' + ordered, [namespace, collision],
  )).rows;
  await deterministicProof(monitor);
  console.log('Exact-query deterministic deadlock reproduced:', JSON.stringify(report.deterministicProof));
  const workers = await Promise.all(Array.from({ length: 4 }, () => connect()));
  await orderedInterleaving(monitor, workers);
  await stress(monitor, workers);
  console.log('Stress:', JSON.stringify(report.stress));
  // Warm up each path outside measured rounds.
  for (const method of ['original', 'ordered_sql', 'client_loop', 'server_loop']) {
    for (let n = 0; n < 20; n++) {
      await workers[0].query('BEGIN');
      await lock(workers[0], method, ['WARM1', 'WARM2']);
      await workers[0].query('COMMIT');
    }
  }
  await benchmark(workers);
  report.benchmarkSettings = {
    clients: 4, rounds: 3, transactionsPerClientPerRound: iterations,
    transaction: 'BEGIN; SET LOCAL lock_timeout=5s; lock stage; COMMIT',
    artificialDelay: 'delay=2 adds a timer wait before each lock-stage client query only; not a measured network RTT',
  };
}

main().catch((error) => {
  report.failure = { message: error.message, stack: error.stack };
  process.exitCode = 1;
}).finally(async () => {
  await Promise.all(clients.map((client) => client.end()));
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  console.log('Report:', output);
});
