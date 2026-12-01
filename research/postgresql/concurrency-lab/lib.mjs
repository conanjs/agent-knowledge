// Multi-session PostgreSQL lab harness: each scenario drives several connections and logs
// [start→end] session statement -> result (wait) with times relative to the scenario start.
import pg from 'pg';

export const PORTS = { 16: 55416, 17: 55417, 18: 55418, 19: 55419 };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 150);
const fmt = (rows) => {
  if (!rows || !rows.length) return '';
  const j = JSON.stringify(rows.length > 12 ? rows.slice(0, 12).concat([{ more: rows.length - 12 }]) : rows);
  return j.length > 900 ? j.slice(0, 900) + '…' : j;
};

export class Lab {
  constructor(version) {
    this.version = version;
    this.port = PORTS[version];
    this.t0 = Date.now();
    this.lines = [];
    this.sessions = [];
  }
  t() { return ((Date.now() - this.t0) / 1000).toFixed(3); }
  note(msg) { this.lines.push(`[${this.t()}] -- ${msg}`); }
  restart() { this.t0 = Date.now(); }
  async session(name, { database = 'postgres', quiet = false } = {}) {
    const c = new pg.Client({ host: '127.0.0.1', port: this.port, user: 'postgres', database, application_name: name });
    c.on('error', (e) => this.lines.push(`[${this.t()}] ${name} CLIENT-ERROR ${e.code ?? ''} ${e.message}`));
    c.on('notice', (n) => this.lines.push(`[${this.t()}] ${name} NOTICE ${n.message}`));
    c.on('notification', (n) => this.lines.push(`[${this.t()}] ${name} NOTIFICATION channel=${n.channel} payload=${JSON.stringify(n.payload)}`));
    await c.connect();
    const pid = (await c.query('SELECT pg_backend_pid() AS p')).rows[0].p;
    const s = new Session(this, name, c, pid);
    this.sessions.push(s);
    if (!quiet) this.lines.push(`[${this.t()}] ${name} connected pid=${pid} db=${database}`);
    return s;
  }
  async close() {
    for (const s of this.sessions) { try { await s.c.end(); } catch { /* already closed */ } }
    this.sessions = [];
  }
}

export class Session {
  constructor(lab, name, c, pid) { Object.assign(this, { lab, name, c, pid }); }
  async q(sql, params, { quiet = false, label } = {}) {
    const start = Date.now();
    const ts = this.lab.t();
    try {
      const r = await this.c.query(sql, params);
      const res = Array.isArray(r) ? r[r.length - 1] : r;
      if (!quiet) this.lab.lines.push(`[${ts}→${this.lab.t()}] ${this.name} ${label ?? short(sql)} -> ${res.command ?? ''} ${res.rowCount ?? ''} ${fmt(res.rows)} (${((Date.now() - start) / 1000).toFixed(3)}s)`);
      return res;
    } catch (e) {
      this.lab.lines.push(`[${ts}→${this.lab.t()}] ${this.name} ${label ?? short(sql)} -> ERROR ${e.code ?? '-'} ${e.message}${e.detail ? ' | DETAIL ' + e.detail.replace(/\s+/g, ' ') : ''} (${((Date.now() - start) / 1000).toFixed(3)}s)`);
      return { error: e, rows: [] };
    }
  }
  async val(sql, params) {
    const r = await this.c.query(sql, params);
    return r.rows[0] ? Object.values(r.rows[0])[0] : undefined;
  }
}

// Runs every named scenario of a module on one version; prints a block per scenario.
export async function runScenarios(version, scenarios, only) {
  for (const [name, fn] of Object.entries(scenarios)) {
    if (only && !only.includes(name)) continue;
    const lab = new Lab(version);
    try {
      const admin = await lab.session('admin', { quiet: true });
      lab.admin = admin;
      lab.restart();
      await fn(lab, admin);
    } catch (e) {
      lab.lines.push(`SCENARIO-FAILED ${e.code ?? ''} ${e.stack}`);
    } finally {
      await lab.close();
    }
    console.log(`\n### ${name} [PostgreSQL ${version}]`);
    for (const l of lab.lines) console.log(l);
  }
}

export async function pgLocks(s, pids, extra = '') {
  return s.q(
    `SELECT l.pid, a.application_name AS app, l.locktype, l.mode, l.granted,
            CASE WHEN l.locktype = 'relation' THEN l.relation::regclass::text END AS rel,
            l.classid, l.objid, l.objsubid, l.transactionid::text AS xid, l.page, l.tuple, l.fastpath
       FROM pg_locks l LEFT JOIN pg_stat_activity a ON a.pid = l.pid
      WHERE l.pid = ANY($1) ${extra}
      ORDER BY a.application_name, l.locktype, l.mode`,
    [pids],
    { label: 'pg_locks snapshot' },
  );
}
