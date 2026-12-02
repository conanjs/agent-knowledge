import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Cron, ScheduleModule } from '@nestjs/schedule';
import { fork } from 'node:child_process';
import { Pool } from 'pg';

const PG = { host: process.env.PGHOST ?? '127.0.0.1', user: 'postgres', password: 'lab', database: 'lab', max: 4 };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const replicaId = process.argv[3] ?? 'main';
let running = 0, maxRunning = 0, starts = 0;
const pool = new Pool(PG);

@Injectable() class ClaimedJob {
  @Cron('* * * * * *', { name: 'claimed' })
  async claimed() {
    const tick = new Date(Math.floor(Date.now() / 1000) * 1000);
    const { rowCount } = await pool.query('INSERT INTO cron_ticks (job, tick, replica) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', ['claimed', tick, replicaId]);
    if (rowCount === 1) starts++;
  }
}
@Injectable() class SlowPlain {
  @Cron('* * * * * *', { name: 'slowplain' })
  async run() { starts++; running++; maxRunning = Math.max(maxRunning, running); await sleep(2500); running--; }
}
@Injectable() class SlowWait {
  @Cron('* * * * * *', { name: 'slowwait', waitForCompletion: true })
  async run() { starts++; running++; maxRunning = Math.max(maxRunning, running); await sleep(2500); running--; }
}
@Module({ imports: [ScheduleModule.forRoot()], providers: [ClaimedJob] }) class ClaimedModule {}
@Module({ imports: [ScheduleModule.forRoot()], providers: [SlowPlain] }) class PlainModule {}
@Module({ imports: [ScheduleModule.forRoot()], providers: [SlowWait] }) class WaitModule {}

async function runFor(mod: any, ms: number) {
  const app = await NestFactory.createApplicationContext(mod, { logger: false });
  await app.init();
  await sleep(ms);
  await app.close();
}

async function main() {
  if (process.argv[2] === 'replica') {
    await runFor(ClaimedModule, 8000);
    await pool.end();
    process.send!({ replicaId, starts });
    return;
  }
  for (const [name, mod] of [['no option', PlainModule], ['waitForCompletion', WaitModule]] as const) {
    starts = 0; maxRunning = 0; running = 0;
    await runFor(mod, 6000);
    console.log(`2.5 s job every second, ${name}, ~6 s: runs started ${starts}, max concurrent ${maxRunning}`);
    await sleep(3000);
  }
  await pool.query('DROP TABLE IF EXISTS cron_ticks');
  await pool.query('CREATE TABLE cron_ticks (job text, tick timestamptz, replica text, PRIMARY KEY (job, tick))');
  const kids = ['r1', 'r2', 'r3'].map((r) => fork(__filename, ['replica', r]));
  const res = await Promise.all(kids.map((k) => new Promise<any>((r) => k.once('message', r))));
  const { rows } = await pool.query(`SELECT replica, count(*)::int AS n FROM cron_ticks GROUP BY replica ORDER BY replica`);
  const total = rows.reduce((a: number, r: any) => a + r.n, 0);
  console.log('claimed, 3 replicas, ~8 s: total runs', total, 'by replica', JSON.stringify(rows), 'per child', JSON.stringify(res));
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
