// Re-run of transactions-and-unit-of-work.md worked example (field-based request-scoped unit of work)
// and the deep dive's 4.2 and 4.3 (500 for an unmapped QueryFailedError).
import 'reflect-metadata';
import { Controller, Get, Injectable, Module, Param, Scope } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { PG, sleep, versions } from './common.js';

let t0 = Date.now();
const timeline: string[] = [];
const mark = (s: string) => timeline.push(`${Date.now() - t0}: ${s}`);
const counts = { uow: 0, repo: 0, service: 0 };

@Injectable({ scope: Scope.REQUEST })
class UnitOfWork {
  private manager?: EntityManager;
  private label?: string;
  constructor(private readonly ds: DataSource) { counts.uow++; }
  getManager(): { m: EntityManager; via: string } { return this.manager ? { m: this.manager, via: this.label! } : { m: this.ds.manager, via: 'autocommit' }; }
  async withTransaction<T>(label: string, work: () => Promise<T>): Promise<T> {
    const qr = this.ds.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    this.manager = qr.manager; this.label = label;
    mark(`${label} starts, field = ${label}`);
    try {
      const r = await work();
      await qr.commitTransaction(); mark(`${label} commits`);
      return r;
    } catch (e) {
      await qr.rollbackTransaction(); mark(`${label} rolls back`);
      throw e;
    } finally {
      this.manager = undefined; this.label = undefined;
      await qr.release();
    }
  }
}

@Injectable()
class DocRepository {
  constructor(private readonly uow: UnitOfWork) { counts.repo++; }
  async insert(ref: string) {
    const { m, via } = this.uow.getManager();
    await m.query('INSERT INTO uow_docs(ref, via) VALUES ($1, $2)', [ref, via]);
    mark(`${ref} inserts through ${via}`);
  }
}

@Injectable()
class SubmissionService {
  constructor(private readonly uow: UnitOfWork, private readonly repo: DocRepository) { counts.service++; }
  one(ref: string) { return this.uow.withTransaction(ref, () => this.repo.insert(ref)); }
  async staggeredAThrows() {
    const a = this.uow.withTransaction('A', async () => { await sleep(25); await this.repo.insert('A'); await sleep(5); throw new Error('A fails'); });
    const b = sleep(5).then(() => this.uow.withTransaction('B', async () => { await sleep(55); await this.repo.insert('B'); await sleep(10); }));
    return Promise.allSettled([a, b]);
  }
  async togetherBThrows() {
    const a = this.uow.withTransaction('A', async () => { await sleep(20); await this.repo.insert('A'); });
    const b = this.uow.withTransaction('B', async () => { await sleep(40); await this.repo.insert('B'); throw new Error('B fails'); });
    return Promise.allSettled([a, b]);
  }
  async nested() {
    return this.uow.withTransaction('outer', async () => {
      await this.repo.insert('outer-1');
      await this.uow.withTransaction('inner', () => this.repo.insert('inner'));
      await this.repo.insert('outer-2');
      throw new Error('outer fails');
    }).catch(() => 'outer failed');
  }
}

@Controller()
class ProbeController {
  constructor(private readonly svc: SubmissionService, private readonly ds: DataSource) {}
  @Get('one/:ref') async one(@Param('ref') ref: string) { await this.svc.one(ref); return 'ok'; }
  @Get('staggered') async staggered() { await this.svc.staggeredAThrows(); return 'ok'; }
  @Get('together') async together() { await this.svc.togetherBThrows(); return 'ok'; }
  @Get('nested') async nested() { await this.svc.nested(); return 'ok'; }
  @Get('locktimeout') async lockTimeout() {
    const holder = this.ds.createQueryRunner(); await holder.connect(); await holder.startTransaction();
    await holder.query("SELECT pg_advisory_xact_lock(42, hashtext('K9'))");
    setTimeout(() => { holder.commitTransaction().then(() => holder.release()); }, 1000);
    return this.ds.transaction(async (m) => {
      await m.query("SET LOCAL lock_timeout = '200ms'");
      await m.query("SELECT pg_advisory_xact_lock(42, hashtext('K9'))");
      return 'got lock';
    });
  }
}

@Module({
  imports: [TypeOrmModule.forRoot({ type: 'postgres', host: PG.host, port: PG.port, username: PG.user, password: PG.password, database: PG.database })],
  controllers: [ProbeController],
  providers: [UnitOfWork, DocRepository, SubmissionService],
})
class AppModule {}

async function rows(ds: DataSource) {
  const r = await ds.query('SELECT ref, via FROM uow_docs ORDER BY id');
  await ds.query('TRUNCATE uow_docs');
  return r.map((x: any) => `${x.ref}(${x.via})`).join(', ') || 'none';
}

async function main() {
  console.log(versions());
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const url = await app.getUrl();
  const ds = app.get(DataSource);
  await ds.query('DROP TABLE IF EXISTS uow_docs; CREATE TABLE uow_docs (id serial PRIMARY KEY, ref text, via text)');

  const c0 = { ...counts };
  await Promise.all([1, 2, 3, 4, 5].map((i) => fetch(`${url}/one/r${i}`).then((r) => r.text())));
  console.log(`5 concurrent requests: rows ${await rows(ds)}; constructed per 5 requests: uow ${counts.uow - c0.uow}, repo ${counts.repo - c0.repo}, service ${counts.service - c0.service}`);

  for (const [name, path, runs] of [['staggered, A throws', 'staggered', 1], ['together, B throws', 'together', 3], ['nested, outer throws', 'nested', 1]] as const) {
    for (let i = 1; i <= runs; i++) {
      timeline.length = 0; t0 = Date.now();
      await fetch(`${url}/${path}`).then((r) => r.text());
      console.log(`${name} run ${i}: rows ${await rows(ds)}\n   timeline: ${timeline.join(' | ')}`);
    }
  }
  const lt = await fetch(`${url}/locktimeout`);
  console.log(`unmapped QueryFailedError 55P03: HTTP ${lt.status} ${await lt.text()}`);
  await app.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
