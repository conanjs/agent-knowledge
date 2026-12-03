// T-157 probe: what node-postgres sees when the server ends a session.
// usage: node probe.mjs <host> <port> <label> <scenario[,scenario...]> [runs] [--debug-log]
// Scenarios: idle (idle_in_transaction_session_timeout), idle-busy (the same, but the event loop is kept busy
// for 1.5 s from just before the timeout fires, as on a loaded machine), txn (transaction_timeout, 17+), session (idle_session_timeout),
// terminate (pg_terminate_backend from a second session), stmt (statement_timeout: cancels, does not close).
// Per run it prints one line: every event on the raw socket and on the pg Client, with ms since the timeout
// was armed. "data[E FATAL 25P03]" means an ErrorResponse arrived; "end" means a FIN arrived (EOF);
// "sock-error ECONNRESET" means the socket read failed with a reset.
import pg from 'pg';

const [host, port, label, scenarioArg, runsArg, flag] = process.argv.slice(2);
const runs = Number(runsArg || 1);
const debugLog = flag === '--debug-log';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseMessages(buf, out) {
  // Backend messages: 1-byte type, 4-byte length (including itself), body.
  let i = 0;
  while (i + 5 <= buf.length) {
    const type = String.fromCharCode(buf[i]);
    const len = buf.readUInt32BE(i + 1);
    const body = buf.subarray(i + 5, Math.min(buf.length, i + 1 + len));
    if (type === 'E' || type === 'N') {
      const f = {};
      let j = 0;
      while (j < body.length && body[j] !== 0) {
        const code = String.fromCharCode(body[j]);
        const end = body.indexOf(0, j + 1);
        f[code] = body.subarray(j + 1, end).toString('utf8');
        j = end + 1;
      }
      out.push(`${type} ${f.V || f.S} ${f.C}`);
    } else {
      out.push(type);
    }
    i += 1 + len;
  }
  if (i < buf.length) out.push(`+${buf.length - i}B partial`);
}

async function connect(extra = {}) {
  const c = new pg.Client({
    host, port: Number(port), user: 'postgres', database: 'postgres',
    options: debugLog ? '-c log_disconnections=on -c log_min_messages=debug3' : undefined, ...extra,
  });
  await c.connect();
  return c;
}

async function one(scenario, run) {
  const ev = [];
  let t0 = null;
  const at = () => (t0 === null ? 'pre' : `+${Math.round(performance.now() - t0)}`);
  const c = await connect();
  const pid = c.processID;
  const s = c.connection.stream;
  s.on('data', (b) => { const m = []; parseMessages(b, m); ev.push(`${at()} data[${m.join(',')}]`); });
  s.on('end', () => ev.push(`${at()} end`));
  s.on('error', (e) => ev.push(`${at()} sock-error ${e.code}`));
  s.on('close', (h) => ev.push(`${at()} close(hadError=${h})`));
  c.on('error', (e) => ev.push(`${at()} pg-error ${e.code || ''} ${e.message}`.replace(/\s+/g, ' ')));
  const q = async (sql) => {
    try { const r = await c.query(sql); ev.push(`${at()} ok ${sql.slice(0, 40)}`); return r; }
    catch (e) { ev.push(`${at()} query-error ${e.code || ''} ${e.message}`.replace(/\s+/g, ' ')); }
  };
  if (scenario === 'idle' || scenario === 'idle-busy') {
    await q("SET idle_in_transaction_session_timeout = '500ms'");
    await q('BEGIN');
    await q('SELECT 1');
    t0 = performance.now();
    if (scenario === 'idle-busy') {
      const until = performance.now() + 1500;
      while (performance.now() < until); // no callback runs until the server has exited
      ev.push(`${at()} loop free`);
      await sleep(500);
    } else {
      await sleep(1500);
    }
  } else if (scenario === 'txn') {
    await q("SET transaction_timeout = '500ms'");
    await q('BEGIN');
    await q('SELECT 1');
    t0 = performance.now();
    await sleep(1500);
  } else if (scenario === 'session') {
    await q("SET idle_session_timeout = '500ms'");
    t0 = performance.now();
    await sleep(1500);
  } else if (scenario === 'terminate') {
    const k = await connect();
    t0 = performance.now();
    await k.query('SELECT pg_terminate_backend($1)', [pid]);
    ev.push(`${at()} terminate sent`);
    await k.end();
    await sleep(1000);
  } else if (scenario === 'stmt') {
    await q("SET statement_timeout = '300ms'");
    t0 = performance.now();
    await q('SELECT pg_sleep(1)');
    await q('SELECT 1');
    await c.end();
    ev.push(`${at()} client.end() done`);
    await sleep(200);
  }
  if (!s.destroyed) { ev.push(`${at()} still-open`); await c.end().catch(() => {}); }
  console.log(`${label} ${scenario} run${run} pid=${pid}: ${ev.filter((e) => !e.startsWith('pre ')).join(' | ')}`);
}

const admin = await connect();
const v = (await admin.query('SHOW server_version')).rows[0].server_version;
const ver = (await admin.query('SELECT version()')).rows[0].version;
await admin.end();
console.log(`# ${label} server_version=${v} | ${ver} | node ${process.version} ${process.platform}-${process.arch} | pg ${(await import('pg/package.json', { with: { type: 'json' } })).default.version} | ${new Date().toISOString()}`);
for (const sc of scenarioArg.split(',')) {
  if (sc === 'txn' && Number(v.split('.')[0]) < 17) { console.log(`${label} txn: skipped (no transaction_timeout before 17)`); continue; }
  for (let r = 1; r <= runs; r++) await one(sc, r);
}
