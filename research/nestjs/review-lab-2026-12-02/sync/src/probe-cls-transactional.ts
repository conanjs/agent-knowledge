// Re-run of transactions-and-unit-of-work.md "The same three shapes with @nestjs-cls/transactional".
import 'reflect-metadata';
import { Controller, Get, Injectable, Module, Param } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClsModule } from 'nestjs-cls';
import { ClsPluginTransactional, Propagation, Transactional, TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { DataSource } from 'typeorm';
import { PG, sleep, versions } from './common.js';

const counts = { repo: 0, service: 0 };

@Injectable()
class DocRepository {
  constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) { counts.repo++; }
  async insert(ref: string) {
    const r = await this.txHost.tx.query('INSERT INTO cls_docs(ref, txid, active) VALUES ($1, txid_current(), $2) RETURNING txid', [ref, this.txHost.isTransactionActive()]);
    return r;
  }
}

@Injectable()
class SubmissionService {
  constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>, private readonly repo: DocRepository) { counts.service++; }
  @Transactional() async one(ref: string) { await this.repo.insert(ref); }
  async togetherBThrows() {
    const a = this.txHost.withTransaction(async () => { await sleep(20); await this.repo.insert('A'); });
    const b = this.txHost.withTransaction(async () => { await sleep(40); await this.repo.insert('B'); throw new Error('B fails'); });
    return Promise.allSettled([a, b]);
  }
  async staggeredAThrows() {
    const a = this.txHost.withTransaction(async () => { await sleep(25); await this.repo.insert('A'); await sleep(5); throw new Error('A fails'); });
    const b = sleep(5).then(() => this.txHost.withTransaction(async () => { await sleep(55); await this.repo.insert('B'); await sleep(10); }));
    return Promise.allSettled([a, b]);
  }
  async nested() {
    return this.txHost.withTransaction(async () => {
      await this.repo.insert('outer-1');
      await this.txHost.withTransaction(Propagation.Required, () => this.repo.insert('inner-required'));
      await this.txHost.withTransaction(Propagation.RequiresNew, () => this.repo.insert('inner-requires-new'));
      await this.repo.insert('outer-2');
      throw new Error('outer fails');
    }).catch(() => 'outer failed');
  }
  async outside() { await this.repo.insert('outside'); return this.txHost.isTransactionActive(); }
}

@Controller()
class ProbeController {
  constructor(private readonly svc: SubmissionService) {}
  @Get('one/:ref') async one(@Param('ref') ref: string) { await this.svc.one(ref); return 'ok'; }
  @Get('together') async together() { await this.svc.togetherBThrows(); return 'ok'; }
  @Get('staggered') async staggered() { await this.svc.staggeredAThrows(); return 'ok'; }
  @Get('nested') async nested() { await this.svc.nested(); return 'ok'; }
  @Get('outside') async outside() { return String(await this.svc.outside()); }
}

@Module({
  imports: [
    TypeOrmModule.forRoot({ type: 'postgres', host: PG.host, port: PG.port, username: PG.user, password: PG.password, database: PG.database }),
    ClsModule.forRoot({
      global: true,
      middleware: { mount: true },
      plugins: [new ClsPluginTransactional({ adapter: new TransactionalAdapterTypeOrm({ dataSourceToken: DataSource }) })],
    }),
  ],
  controllers: [ProbeController],
  providers: [DocRepository, SubmissionService],
})
class AppModule {}

async function rows(ds: DataSource) {
  const r = await ds.query('SELECT ref, txid::text, active FROM cls_docs ORDER BY id');
  await ds.query('TRUNCATE cls_docs');
  return r;
}

async function main() {
  console.log(versions());
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const url = await app.getUrl();
  const ds = app.get(DataSource);
  await ds.query('DROP TABLE IF EXISTS cls_docs; CREATE TABLE cls_docs (id serial PRIMARY KEY, ref text, txid bigint, active boolean)');
  const c0 = { ...counts };
  await Promise.all([1, 2, 3, 4, 5].map((i) => fetch(`${url}/one/r${i}`).then((r) => r.text())));
  const r5 = await rows(ds);
  console.log(`5 concurrent requests: ${r5.length} rows, ${new Set(r5.map((x: any) => x.txid)).size} distinct txids; constructed during them: repo ${counts.repo - c0.repo}, service ${counts.service - c0.service}`);
  for (const p of ['together', 'staggered', 'nested']) {
    await fetch(`${url}/${p}`).then((r) => r.text());
    console.log(`${p}: rows ${JSON.stringify((await rows(ds)).map((x: any) => x.ref))}`);
  }
  const active = await fetch(`${url}/outside`).then((r) => r.text());
  console.log(`outside: rows ${JSON.stringify((await rows(ds)).map((x: any) => `${x.ref} active=${x.active}`))}; isTransactionActive() after = ${active}`);
  await app.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
