// The lab's driver: runs in a container on the lab network, sends requests to the two app
// instances (app-a, app-b), and counts what happened in PostgreSQL and Redis. One step per run:
//   node dist/driver.js <step> [args]
import Redis from 'ioredis';
import { Pool } from 'pg';
import { DATABASE_URL, REDIS_URL, sleep } from './common';

const BASE: Record<string, string> = { a: 'http://app-a:3000', b: 'http://app-b:3000' };
const pool = new Pool({ connectionString: DATABASE_URL, max: 4 });
const redis = new Redis(REDIS_URL);
const out = (...parts: unknown[]) => console.log(...parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))));
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows as T[];
const now = () => Math.floor(Date.now() / 1000);

interface Res {
  instance: string;
  status: number;
  body: any;
  replayed: string | null;
  retryAfter: string | null;
}

async function call(instance: string, method: string, path: string, init: { headers?: Record<string, string>; body?: unknown } = {}): Promise<Res> {
  const res = await fetch(BASE[instance] + path, {
    method,
    headers: { 'content-type': 'application/json', ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { instance, status: res.status, body, replayed: res.headers.get('idempotent-replayed'), retryAfter: res.headers.get('retry-after') };
}

async function until(what: string, check: () => Promise<boolean>, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(250);
  }
}

const tally = (items: string[]) => items.reduce<Record<string, number>>((acc, k) => ((acc[k] = (acc[k] ?? 0) + 1), acc), {});

const steps: Record<string, (...args: string[]) => Promise<void>> = {
  async 'wait-up'(feature) {
    await until('both instances', async () => {
      for (const i of ['a', 'b']) {
        try {
          if ((await call(i, 'GET', `/${feature}/stats`)).status !== 200) return false;
        } catch {
          return false;
        }
      }
      return true;
    }, 120_000);
    out('both instances answer');
  },

  async 'wait-one'(instance, feature) {
    await until(instance, async () => {
      try {
        return (await call(instance, 'GET', `/${feature}/stats`)).status === 200;
      } catch {
        return false;
      }
    }, 120_000);
    out(`${instance} answers`);
  },

  // ---- @nestjs/locks ----
  async 'locks-cron'(minRuns = '8') {
    const from = now() + 1;
    await until('decorated runs', async () => Number((await q(`SELECT count(DISTINCT tick) AS n FROM lab_job_runs WHERE job = 'one' AND tick >= $1`, [from]))[0]!.n) >= Number(minRuns));
    const to = now() - 1;
    await sleep(1500); // let the runs of the last tick in the window land
    const rows = await q<{ job: string; instance: string; runs: string; ticks: string }>(
      `SELECT job, instance, count(*) AS runs, count(DISTINCT tick) AS ticks FROM lab_job_runs WHERE tick BETWEEN $1 AND $2 GROUP BY 1, 2 ORDER BY 1, 2`,
      [from, to],
    );
    const perTick = await q<{ job: string; runs_in_tick: string; ticks: string }>(
      `SELECT job, runs_in_tick, count(*) AS ticks FROM (SELECT job, tick, count(*) AS runs_in_tick FROM lab_job_runs WHERE tick BETWEEN $1 AND $2 GROUP BY 1, 2) t GROUP BY 1, 2 ORDER BY 1, 2`,
      [from, to],
    );
    out(`window: ${to - from + 1} ticks (seconds ${from}..${to})`);
    for (const r of rows) out(`runs: job=${r.job} instance=${r.instance} runs=${r.runs} distinct_ticks=${r.ticks}`);
    for (const r of perTick) out(`ticks by runs: job=${r.job} runs_in_tick=${r.runs_in_tick} ticks=${r.ticks}`);
    for (const i of ['a', 'b']) out('stats', (await call(i, 'GET', '/locks/stats')).body);
  },

  async 'locks-contend'(rounds = '5', perInstance = '10', hold = '500') {
    await q('TRUNCATE lab_sections');
    const statuses: string[] = [];
    let example409: unknown;
    for (let r = 0; r < Number(rounds); r++) {
      const calls = ['a', 'b'].flatMap((i) => Array.from({ length: Number(perInstance) }, () => call(i, 'POST', `/locks/critical?hold=${hold}`)));
      for (const res of await Promise.all(calls)) {
        statuses.push(`${res.instance}:${res.status}`);
        if (res.status === 409) example409 ??= res.body;
      }
    }
    const [s] = await q<{ sections: string; max_holders: string; tokens: string }>(
      'SELECT count(*) AS sections, max(holders) AS max_holders, count(DISTINCT fencing_token) AS tokens FROM lab_sections',
    );
    out(`requests: ${statuses.length} (${rounds} rounds x ${perInstance} per instance x 2 instances, withLock() without wait, hold ${hold} ms)`);
    out('status by instance', tally(statuses));
    out(`sections run: ${s!.sections}, max holders at once: ${s!.max_holders}, distinct fencing tokens: ${s!.tokens}`);
    out('example 409 body', example409 ?? null);
  },

  async 'locks-wait'(perInstance = '5', hold = '100') {
    await q('TRUNCATE lab_sections');
    const calls = ['a', 'b'].flatMap((i) => Array.from({ length: Number(perInstance) }, () => call(i, 'POST', `/locks/critical?wait=30s&hold=${hold}`)));
    const results = await Promise.all(calls);
    const rows = await q<{ instance: string; fencing_token: string; holders: number }>('SELECT instance, fencing_token, holders FROM lab_sections ORDER BY id');
    out(`requests: ${results.length} (withLock() with wait 30s, hold ${hold} ms)`);
    out('status by instance', tally(results.map((r) => `${r.instance}:${r.status}`)));
    out(`sections run: ${rows.length}, max holders at once: ${Math.max(...rows.map((r) => r.holders))}`);
    out(`fencing tokens in run order: ${rows.map((r) => `${r.instance}${r.fencing_token}`).join(' ')}`);
    const tokens = rows.map((r) => Number(r.fencing_token));
    out(`tokens strictly increasing in run order: ${tokens.every((t, k) => k === 0 || t > tokens[k - 1]!)}`);
  },

  async 'locks-acquire'() {
    await redis.del('lab:holders');
    const holder = call('a', 'POST', '/locks/critical?hold=3000');
    await until('a holding the lock', async () => (await redis.get('lab:holders')) === '1', 20_000);
    const tryB = await call('b', 'POST', '/locks/critical?mode=acquire');
    const tryB2 = await call('b', 'POST', '/locks/critical');
    const a = await holder;
    out('a (withLock, hold 3000 ms):', a.status, a.body);
    out('b acquire() while a holds it:', tryB.status, tryB.body);
    out('b withLock() without wait while a holds it:', tryB2.status, tryB2.body);
  },

  async 'locks-owner'() {
    const [last] = await q<{ instance: string; fencing_token: string; tick: string }>(`SELECT instance, fencing_token, tick FROM lab_job_runs WHERE job = 'one' ORDER BY id DESC LIMIT 1`);
    out(`OWNER=${last!.instance}`);
    out(`last decorated run: instance=${last!.instance} tick=${last!.tick} fencing_token=${last!.fencing_token}`);
    const locks = await q('SELECT key, owner IS NOT NULL AS held, fencing_token FROM locks ORDER BY key').catch(() => []);
    out('locks table', locks);
  },

  async 'locks-handover'(killed, survivor) {
    // Every decorated run after the killed owner's last one.
    const [lastRun] = await q<{ tick: string }>(`SELECT max(tick) AS tick FROM lab_job_runs WHERE job = 'one' AND instance = $1`, [killed]);
    const after = Number(lastRun!.tick);
    await until('survivor runs', async () => Number((await q(`SELECT count(*) AS n FROM lab_job_runs WHERE job = 'one' AND instance = $1 AND tick > $2`, [survivor, after]))[0]!.n) >= 4, 90_000);
    await sleep(1500);
    const rows = await q<{ instance: string; runs: string; first_tick: string; min_token: string; max_token: string }>(
      `SELECT instance, count(*) AS runs, min(tick) AS first_tick, min(fencing_token) AS min_token, max(fencing_token) AS max_token FROM lab_job_runs WHERE job = 'one' AND tick > $1 GROUP BY 1 ORDER BY 1`,
      [after],
    );
    const [lastKilled] = await q<{ tick: string; fencing_token: string }>(`SELECT tick, fencing_token FROM lab_job_runs WHERE job = 'one' AND instance = $1 ORDER BY id DESC LIMIT 1`, [killed]);
    const [twice] = await q<{ n: string }>(`SELECT count(*) AS n FROM (SELECT tick FROM lab_job_runs WHERE job = 'one' GROUP BY tick HAVING count(*) > 1) t`);
    out(`killed=${killed}; its last decorated run: tick=${lastKilled?.tick} fencing_token=${lastKilled?.fencing_token}`);
    for (const r of rows) out(`after the kill: instance=${r.instance} runs=${r.runs} first_tick=${r.first_tick} fencing_tokens=${r.min_token}..${r.max_token}`);
    out(`ticks with more than one decorated run, whole run: ${twice!.n}`);
    out('stats', (await call(survivor, 'GET', '/locks/stats')).body);
  },

  async 'locks-sticky'(restarted) {
    const from = now() + 1;
    await until('more decorated runs', async () => Number((await q(`SELECT count(DISTINCT tick) AS n FROM lab_job_runs WHERE job = 'one' AND tick >= $1`, [from]))[0]!.n) >= 6, 60_000);
    const rows = await q<{ job: string; instance: string; runs: string }>(`SELECT job, instance, count(*) AS runs FROM lab_job_runs WHERE tick >= $1 GROUP BY 1, 2 ORDER BY 1, 2`, [from]);
    out(`after ${restarted} restarted, from second ${from}:`);
    for (const r of rows) out(`runs: job=${r.job} instance=${r.instance} runs=${r.runs}`);
    out('stats of the restarted instance', (await call(restarted, 'GET', '/locks/stats')).body);
  },

  // ---- @nestjs/idempotency ----
  async 'idem-all'(handlerMs = '1000') {
    const pay = (i: string, order: string, key: string | null, method = 'card-1') =>
      call(i, 'POST', `/idem/pay/${order}`, { headers: key ? { 'idempotency-key': key } : {}, body: { method } });
    const runs = async (order: string) => Number((await q(`SELECT count(*) AS n FROM lab_charges WHERE order_id = $1`, [order]))[0]!.n);
    const line = (r: Res) => `${r.instance} ${r.status}${r.replayed ? ` replayed=${r.replayed}` : ''}${r.retryAfter ? ` retry-after=${r.retryAfter}` : ''} ${JSON.stringify(r.body)}`;
    const run = Date.now().toString(36);

    const noKey = await pay('a', 'o-nokey', null);
    out('1. no key:', line(noKey), `handler runs=${await runs('o-nokey')}`);

    const k1 = `k1-${run}`;
    const first = await pay('a', 'o-k1', k1);
    out('2. first request, key k1, to a:', line(first));
    const retries: Res[] = [];
    for (const i of ['b', 'a', 'b', 'a', 'b', 'a']) retries.push(await pay(i, 'o-k1', k1));
    for (const r of retries) out('   retry:', line(r));
    const same = retries.filter((r) => JSON.stringify(r.body) === JSON.stringify(first.body)).length;
    out(`   retries: ${retries.length}, status ${JSON.stringify(tally(retries.map((r) => String(r.status))))}, Idempotent-Replayed: true on ${retries.filter((r) => r.replayed === 'true').length}, body equal to the first on ${same}; handler runs for k1=${await runs('o-k1')}`);

    const reused = await pay('b', 'o-k1', k1, 'card-2');
    out('3. key k1 with a different body, to b:', line(reused), `handler runs for k1=${await runs('o-k1')}`);

    const k2 = `k2-${run}`;
    const burst = await Promise.all(['a', 'b'].flatMap((i) => Array.from({ length: 5 }, () => pay(i, 'o-k2', k2))));
    const fresh = burst.filter((r) => r.status < 300 && !r.replayed);
    out(`4. key k2, 10 concurrent requests (5 to a, 5 to b), handler pauses ${handlerMs} ms:`);
    out('   status by instance', tally(burst.map((r) => `${r.instance}:${r.status}${r.replayed ? ':replayed' : ''}`)));
    out('   409 bodies', tally(burst.filter((r) => r.status === 409).map((r) => `${r.body?.code} retry-after=${r.retryAfter}`)));
    out(`   handler runs for k2=${await runs('o-k2')}`);
    await sleep(Number(handlerMs) + 1000);
    const later = await Promise.all(['a', 'b'].flatMap((i) => Array.from({ length: 5 }, () => pay(i, 'o-k2', k2))));
    const reference = JSON.stringify((fresh[0] ?? later.find((r) => !r.replayed))?.body);
    out('5. key k2, 10 more requests after the first finished:');
    out('   status by instance', tally(later.map((r) => `${r.instance}:${r.status}${r.replayed ? ':replayed' : ''}`)));
    out(`   body equal to the first 2xx on ${later.filter((r) => JSON.stringify(r.body) === reference).length} of ${later.length}; handler runs for k2=${await runs('o-k2')}`);
    const charges = await q(`SELECT order_id, instance, count(*) AS runs FROM lab_charges GROUP BY 1, 2 ORDER BY 1, 2`);
    out('lab_charges (handler runs) by order and instance', charges);
    for (const i of ['a', 'b']) out('stats', (await call(i, 'GET', '/idem/stats')).body);
  },

  // ---- @nestjs/outbox ----
  async 'outbox-load'(perInstance = '20') {
    const n = Number(perInstance);
    const results = await Promise.all(['a', 'b'].flatMap((i) => Array.from({ length: n }, () => call(i, 'POST', '/outbox/orders?topic=order.placed'))));
    const committed = results.filter((r) => r.body?.committed === true).length;
    const entries = async () => (await redis.xrange('lab:outbox', '-', '+')).filter(([, f]) => f[f.indexOf('topic') + 1] === 'order.placed');
    await until('all published', async () => (await entries()).length >= committed, 60_000);
    await sleep(2000);
    const list = await entries();
    const ids = list.map(([, f]) => f[f.indexOf('id') + 1]!);
    const byId = tally(ids);
    out(`orders placed: ${results.length} (${n} to a, ${n} to b, concurrently), committed: ${committed}, rows in lab_orders: ${(await q(`SELECT count(*) AS n FROM lab_orders WHERE topic = 'order.placed'`))[0]!.n}`);
    out(`stream entries: ${list.length}, distinct message ids: ${Object.keys(byId).length}, ids with more than one entry: ${Object.values(byId).filter((c) => c > 1).length}`);
    out('entries by publishing instance', tally(list.map(([, f]) => f[f.indexOf('instance') + 1]!)));
    out('messages added by instance', tally(results.map((r) => r.instance)));
    await printOutboxTables();
  },

  async 'outbox-rollback'(perInstance = '5') {
    const n = Number(perInstance);
    const results = await Promise.all(['a', 'b'].flatMap((i) => Array.from({ length: n }, () => call(i, 'POST', '/outbox/orders?topic=order.rolledback&fail=1'))));
    await sleep(4000); // several poll intervals: a relay that saw the message would have published it
    const list = (await redis.xrange('lab:outbox', '-', '+')).filter(([, f]) => f[f.indexOf('topic') + 1] === 'order.rolledback');
    out(`transactions that added a message, then threw: ${results.length}; responses committed=false: ${results.filter((r) => r.body?.committed === false).length}`);
    out(`rows in lab_orders for them: ${(await q(`SELECT count(*) AS n FROM lab_orders WHERE topic = 'order.rolledback'`))[0]!.n}`);
    out(`stream entries for them: ${list.length}, by instance ${JSON.stringify(tally(list.map(([, f]) => f[f.indexOf('instance') + 1]!)))}`);
    for (const i of ['a', 'b']) out('stats', (await call(i, 'GET', '/outbox/stats')).body);
  },

  async 'outbox-kill-start'(mode, via = 'a') {
    const res = await call(via, 'POST', `/outbox/orders?topic=kill.${mode}`);
    out(`MESSAGE=${res.body.messageId}`);
    out(`added through ${via}: ${JSON.stringify(res.body)}`);
  },

  async 'outbox-kill-check'(messageId, killed) {
    const entries = async () => (await redis.xrange('lab:outbox', '-', '+')).filter(([, f]) => f[f.indexOf('id') + 1] === messageId);
    await until('a publish by the survivor', async () => (await entries()).some(([, f]) => f[f.indexOf('instance') + 1] !== killed), 90_000);
    await sleep(2000);
    const list = await entries();
    out(`message ${messageId}, killed instance ${killed} (hung: ${await redis.get(`lab:hung:${messageId}`)})`);
    out(`stream entries for it: ${list.length}`);
    for (const [entryId, f] of list) out(`   entry ${entryId}: instance=${f[f.indexOf('instance') + 1]} attempt=${f[f.indexOf('attempt') + 1]}`);
    await printOutboxTables(messageId);
  },

  async 'outbox-consume'(via) {
    const res = await call(via, 'POST', '/outbox/consume');
    out(`consumer with an inbox, through ${via}:`, res.status, res.body);
    const all = await redis.xrange('lab:outbox', '-', '+');
    const byId = tally(all.map(([, f]) => f[f.indexOf('id') + 1]!));
    const [effects] = await q<{ rows: string; ids: string }>('SELECT count(*) AS rows, count(DISTINCT message_id) AS ids FROM lab_effects');
    out(`stream: ${all.length} entries for ${Object.keys(byId).length} message ids; ids published more than once: ${Object.entries(byId).filter(([, c]) => c > 1).map(([id, c]) => `${id} x${c}`).join(', ') || 'none'}`);
    out(`effect rows: ${effects!.rows} for ${effects!.ids} distinct message ids`);
    for (const i of ['a', 'b']) {
      try {
        out('stats', (await call(i, 'GET', '/outbox/stats')).body);
      } catch {
        out(`stats: ${i} does not answer`);
      }
    }
  },
};

async function printOutboxTables(messageId?: string) {
  try {
    const m = await q(`SELECT count(*) AS n FROM nest_outbox.messages ${messageId ? 'WHERE id::text = $1' : ''}`, messageId ? [messageId] : []);
    const d = await q(`SELECT count(*) AS n FROM nest_outbox.dead_letters ${messageId ? 'WHERE id::text = $1' : ''}`, messageId ? [messageId] : []);
    out(`nest_outbox.messages rows${messageId ? ' for it' : ''}: ${m[0]!.n}, nest_outbox.dead_letters rows${messageId ? ' for it' : ''}: ${d[0]!.n}`);
  } catch (error) {
    out(`nest_outbox tables: ${(error as Error).message}`);
  }
}

async function main() {
  const [step, ...args] = process.argv.slice(2);
  const fn = steps[step!];
  if (!fn) throw new Error(`unknown step ${step}`);
  try {
    await fn(...args);
  } finally {
    await pool.end();
    redis.disconnect();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
