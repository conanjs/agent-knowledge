// Quick re-run of the two numbers the deep dive cites from probe-singleton-races and probe-two-processes.
import 'reflect-metadata';
import { fork } from 'node:child_process';
import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Mutex } from 'async-mutex';
import { Pool } from 'pg';
import { PG, sleep, versions } from './common.js';

@Injectable() class CounterService {
  count = 0;
  async increment() { const v = this.count; await sleep(5); this.count = v + 1; }
}
@Controller() class C {
  constructor(private readonly svc: CounterService) {}
  @Get('inc') async inc() { await this.svc.increment(); return 'ok'; }
  @Get('value') value() { return String(this.svc.count); }
}
@Module({ controllers: [C], providers: [CounterService] }) class AppModule {}

async function childIncrements() {
  const pool = new Pool({ ...PG, max: 2 });
  const mutex = new Mutex();
  await Promise.all(Array.from({ length: 100 }, () => mutex.runExclusive(async () => {
    const { rows } = await pool.query('SELECT n FROM race_counter WHERE id = 1');
    await sleep(2);
    await pool.query('UPDATE race_counter SET n = $1 WHERE id = 1', [rows[0].n + 1]);
  })));
  await pool.end();
  process.send!('done');
}

async function parent() {
  console.log(versions());
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const url = await app.getUrl();
  await Promise.all(Array.from({ length: 100 }, () => fetch(`${url}/inc`).then((r) => r.text())));
  console.log(`singleton read-await-write, 100 concurrent requests: count = ${await fetch(`${url}/value`).then((r) => r.text())}`);
  await app.close();

  const pool = new Pool({ ...PG, max: 2 });
  await pool.query('DROP TABLE IF EXISTS race_counter; CREATE TABLE race_counter (id int PRIMARY KEY, n int); INSERT INTO race_counter VALUES (1, 0)');
  const kids = [1, 2].map(() => fork(__filename, [], { env: { ...process.env, CHILD: '1' } }));
  await Promise.all(kids.map((k) => new Promise((r) => k.once('message', r))));
  const { rows } = await pool.query('SELECT n FROM race_counter WHERE id = 1');
  console.log(`in-process mutex, 2 processes x 100 increments of one row: n = ${rows[0].n} of 200`);
  await pool.end();
}

if (process.env.CHILD) childIncrements().catch((e) => { console.error(e); process.exit(1); });
else parent().catch((e) => { console.error(e); process.exit(1); });
