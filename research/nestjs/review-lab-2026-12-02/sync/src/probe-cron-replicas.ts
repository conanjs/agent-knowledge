// Re-run of replicas-and-scheduled-jobs.md worked example and edge cases.
// Parent: node dist/probe-cron-replicas.js ; child (forked): same file with REPLICA and VARIANT set.
import 'reflect-metadata';
import { fork } from 'node:child_process';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Cron, ScheduleModule } from '@nestjs/schedule';
import { Pool } from 'pg';
import { PG, sleep, versions } from './common.js';

const replicaId = process.env.REPLICA ?? 'parent';
const variant = process.env.VARIANT ?? '';
// Simulated clock skew for replica r2 only: every Date.now() in that process (luxon/cron and the tick label) is shifted.
const skewMs = replicaId === 'r2' ? Number(process.env.SKEW_R2 ?? 0) : 0;
if (skewMs) { const realNow = Date.now; Date.now = () => realNow() + skewMs; }
let pool: Pool;
let active = 0; let maxActive = 0;

async function record(job: string) {
  await pool.query('INSERT INTO cron_runs(job, replica, at) VALUES ($1, $2, now())', [job, replicaId]);
}

@Injectable() class PlainJob {
  @Cron('* * * * * *', { name: 'plain' }) async plain() { await record('plain'); }
}
@Injectable() class ClaimedJob {
  @Cron('* * * * * *', { name: 'claimed' }) async claimed() {
    const tick = new Date(Math.floor(Date.now() / 1000) * 1000);
    const { rowCount } = await pool.query('INSERT INTO cron_ticks (job, tick, replica) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', ['claimed', tick, replicaId]);
    if (rowCount === 1) await record('claimed');
  }
}
@Injectable() class SlowJob {
  @Cron('* * * * * *', { name: 'slow' }) async slow() {
    active++; maxActive = Math.max(maxActive, active); await record('slow');
    await sleep(2500); active--;
  }
}
@Injectable() class SlowWfcJob {
  @Cron('* * * * * *', { name: 'slow-wfc', waitForCompletion: true }) async slow() {
    active++; maxActive = Math.max(maxActive, active); await record('slow-wfc');
    await sleep(2500); active--;
  }
}
@Injectable() class ThrowJob {
  runs = 0;
  @Cron('* * * * * *', { name: 'throws' }) async throws() { this.runs++; await record('throws'); throw new Error(`job failed on run ${this.runs}`); }
}
@Injectable() class ShutdownJob {
  @Cron('* * * * * *', { name: 'shutdown', waitForCompletion: process.env.WFC === '1' }) async long() {
    await record('shutdown-start'); await sleep(2500); await record('shutdown-end');
  }
}

const jobs: Record<string, any> = { plain: PlainJob, claimed: ClaimedJob, slow: SlowJob, 'slow-wfc': SlowWfcJob, throws: ThrowJob, shutdown: ShutdownJob };

async function child() {
  pool = new Pool({ ...PG, max: 5 });
  @Module({ imports: [ScheduleModule.forRoot()], providers: [jobs[variant]] }) class AppModule {}
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  process.on('message', async (m: any) => {
    if (m === 'stop') {
      const t = Date.now();
      await app.close();
      const closeMs = Date.now() - t;
      await pool.end();
      process.send!({ replicaId, maxActive, closeMs });
      process.exit(0);
    }
  });
  process.send!('ready');
}

async function runVariant(v: string, replicas: number, seconds: number, extraEnv: Record<string, string> = {}, stopAfterMs?: number) {
  const admin = new Pool({ ...PG, max: 2 });
  await admin.query('TRUNCATE cron_runs; TRUNCATE cron_ticks');
  const children = Array.from({ length: replicas }, (_, i) => fork(__filename, [], { env: { ...process.env, REPLICA: `r${i + 1}`, VARIANT: v, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] }));
  const out: string[] = [];
  children.forEach((c) => { c.stdout!.on('data', (d) => out.push(String(d))); c.stderr!.on('data', (d) => out.push(String(d))); });
  await Promise.all(children.map((c) => new Promise((r) => c.once('message', r))));
  await sleep(stopAfterMs ?? seconds * 1000);
  const results: any[] = await Promise.all(children.map((c) => new Promise((r) => { c.on('message', (m) => { if (typeof m === 'object') r(m); }); c.send('stop'); })));
  const { rows } = await admin.query("SELECT job, replica, to_char(date_trunc('second', at), 'HH24:MI:SS') AS s FROM cron_runs ORDER BY at");
  const secs = new Set(rows.filter((r) => !r.job.endsWith('-end')).map((r) => r.s));
  const by = [...new Set(rows.map((r) => r.replica))].sort().join(' and ');
  console.log(`${v}${Object.keys(extraEnv).length ? ' ' + JSON.stringify(extraEnv) : ''}: replicas ${replicas}, ~${seconds} s, runs ${rows.filter((r) => !r.job.endsWith('-end')).length} (by ${by}), distinct seconds ${secs.size}, max concurrent per process ${JSON.stringify(results.map((r) => r.maxActive))}, close ms ${JSON.stringify(results.map((r) => r.closeMs))}`);
  if (v === 'shutdown') console.log(`   rows: ${JSON.stringify(rows.map((r) => `${r.job}@${r.s}`))}`);
  if (v === 'claimed' || v === 'plain') {
    const per: Record<string, number> = {};
    for (const r of rows) per[r.replica] = (per[r.replica] ?? 0) + 1;
    console.log(`   runs per replica: ${JSON.stringify(per)}`);
    if (extraEnv.SKEW_R2) {
      const t = await admin.query("SELECT replica, to_char(tick, 'SS') AS label, to_char(at, 'SS.MS') AS true_time FROM cron_ticks ORDER BY at");
      const labels = t.rows.map((r) => r.label);
      console.log(`   claimed ticks (label@true time by replica): ${t.rows.map((r) => `${r.label}@${r.true_time}:${r.replica}`).join(' ')}; distinct labels ${new Set(labels).size} of ${labels.length}`);
    }
  }
  if (out.length && (v === 'throws')) console.log(`   child output:\n${out.join('').split('\n').slice(0, 8).map((l) => '     ' + l).join('\n')}`);
  await admin.end();
}

async function parent() {
  console.log(versions());
  const admin = new Pool({ ...PG, max: 2 });
  await admin.query('DROP TABLE IF EXISTS cron_runs; CREATE TABLE cron_runs (id serial PRIMARY KEY, job text, replica text, at timestamptz)');
  await admin.query('DROP TABLE IF EXISTS cron_ticks; CREATE TABLE cron_ticks (job text, tick timestamptz, replica text, at timestamptz DEFAULT clock_timestamp(), PRIMARY KEY (job, tick))');
  await admin.end();
  if (process.env.ONLY === 'claimed') { for (let i = 0; i < 3; i++) await runVariant('claimed', 3, 8); return; }
  if (process.env.ONLY === 'skew') {
    for (const s of ['600', '1400', '-600']) await runVariant('claimed', 2, 8, { SKEW_R2: s });
    return;
  }
  await runVariant('plain', 2, 5);
  await runVariant('claimed', 3, 8);
  await runVariant('slow', 1, 6);
  await runVariant('slow-wfc', 1, 6);
  await runVariant('throws', 1, 2.5);
  await runVariant('shutdown', 1, 1.5, { WFC: '0' }, 1500);
  await runVariant('shutdown', 1, 1.5, { WFC: '1' }, 1500);
}

if (process.env.VARIANT) child().catch((e) => { console.error(e); process.exit(1); });
else parent().catch((e) => { console.error(e); process.exit(1); });
