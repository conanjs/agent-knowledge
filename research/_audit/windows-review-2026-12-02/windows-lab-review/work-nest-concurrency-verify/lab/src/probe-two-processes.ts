import 'reflect-metadata';
import { Injectable, Module, OnModuleDestroy } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { fork } from 'node:child_process';
import { Mutex } from 'async-mutex';
import { Pool } from 'pg';

const PG = { host: 'kbrevw-nest-concurrency-verify-pg', user: 'postgres', password: 'lab', database: 'lab', max: 10 };

@Injectable()
class CounterRepo implements OnModuleDestroy {
  pool = new Pool(PG);
  mutex = new Mutex();
  async mutexReadThenWrite() {
    await this.mutex.runExclusive(async () => {
      const { rows } = await this.pool.query('SELECT n FROM counters WHERE id = 1');
      await this.pool.query('UPDATE counters SET n = $1 WHERE id = 1', [rows[0].n + 1]);
    });
  }
  async atomic() { await this.pool.query('UPDATE counters SET n = n + 1 WHERE id = 1'); }
  async forUpdate() {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query('SELECT n FROM counters WHERE id = 1 FOR UPDATE');
      await c.query('UPDATE counters SET n = $1 WHERE id = 1', [rows[0].n + 1]);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
  onModuleDestroy() { return this.pool.end(); }
}
@Module({ providers: [CounterRepo] }) class AppModule {}

async function worker(mode: string) {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const repo = app.get(CounterRepo);
  process.send!('ready');
  await new Promise((r) => process.once('message', r));
  const fn = mode === 'mutex' ? () => repo.mutexReadThenWrite() : mode === 'atomic' ? () => repo.atomic() : () => repo.forUpdate();
  await Promise.all(Array.from({ length: 100 }, fn));
  await app.close();
  process.send!('done');
}

async function main() {
  const pool = new Pool(PG);
  await pool.query('CREATE TABLE IF NOT EXISTS counters (id int PRIMARY KEY, n int NOT NULL)');
  for (const mode of ['mutex', 'atomic', 'forupdate']) {
    for (let run = 1; run <= 3; run++) {
      await pool.query('INSERT INTO counters VALUES (1, 0) ON CONFLICT (id) DO UPDATE SET n = 0');
      const kids = [fork(__filename, ['worker', mode]), fork(__filename, ['worker', mode])];
      await Promise.all(kids.map((k) => new Promise((r) => k.once('message', r))));
      const done = kids.map((k) => new Promise((r) => k.once('message', r)));
      kids.forEach((k) => k.send('go'));
      await Promise.all(done);
      const { rows } = await pool.query('SELECT n FROM counters WHERE id = 1');
      console.log(`two processes, ${mode}, run ${run}: expected 200, observed ${rows[0].n}`);
    }
  }
  await pool.end();
}
if (process.argv[2] === 'worker') worker(process.argv[3]); else main();
