// Re-run of transactions-and-unit-of-work.md "Plain TypeORM checks" and How it works items 2-5.
import 'reflect-metadata';
import { Column, DataSource, Entity, Logger as TOLogger, PrimaryGeneratedColumn, VersionColumn } from 'typeorm';
import { PG, sleep, versions } from './common.js';

@Entity('tx_users')
class User {
  @PrimaryGeneratedColumn() id: number;
  @Column({ type: 'text' }) name: string;
}

@Entity('vc_docs')
class VDoc {
  @PrimaryGeneratedColumn() id: number;
  @Column({ type: 'text' }) title: string;
  @VersionColumn() version: number;
}

const statements: string[] = [];
class CaptureLogger implements TOLogger {
  logQuery(q: string) { statements.push(q); }
  logQueryError() {} logQuerySlow() {} logSchemaBuild() {} logMigration() {} log() {}
}

const opts = { type: 'postgres' as const, host: PG.host, port: PG.port, username: PG.user, password: PG.password, database: PG.database, entities: [User, VDoc], synchronize: true, logging: true as const, logger: new CaptureLogger() };

async function count(ds: DataSource) { return (await ds.query('SELECT count(*)::int AS n FROM tx_users'))[0].n; }

async function main() {
  console.log(versions());
  const ds = new DataSource(opts);
  await ds.initialize();
  await ds.query('TRUNCATE tx_users');

  // 1. callback form, callback throws
  try {
    await ds.transaction(async (m) => { await m.save(User, { name: 'a' }); throw new Error('boom'); });
    console.log('callback throws: resolved');
  } catch (e: any) { console.log(`callback throws: caller gets ${JSON.stringify(e.message)}; rows ${await count(ds)}`); }

  // 2. the docs' QueryRunner sample (rollback in catch, no rethrow), second save fails (name NOT NULL)
  async function createMany(users: Array<Partial<User>>) {
    const queryRunner = ds.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      await queryRunner.manager.save(User, users[0]);
      await queryRunner.manager.save(User, users[1]);
      await queryRunner.commitTransaction();
    } catch (err) {
      await queryRunner.rollbackTransaction();
    } finally {
      await queryRunner.release();
    }
  }
  const outcome = await createMany([{ name: 'ok' }, { name: null as any }]).then(() => 'resolved', (e) => `rejected ${e.message}`);
  console.log(`docs QueryRunner sample, second save fails: caller sees ${outcome}; rows ${await count(ds)}`);

  // 3. dataSource.transaction inside dataSource.transaction, outer throws
  await ds.query('TRUNCATE tx_users');
  try {
    await ds.transaction(async (m) => {
      await m.save(User, { name: 'outer' });
      await ds.transaction(async (m2) => { await m2.save(User, { name: 'inner' }); });
      throw new Error('outer fails');
    });
  } catch { /* expected */ }
  const rows3 = await ds.query('SELECT name FROM tx_users ORDER BY id');
  console.log(`ds.transaction inside ds.transaction, outer throws: rows ${JSON.stringify(rows3.map((r: any) => r.name))}`);

  // 4. outer manager.transaction inside dataSource.transaction, outer throws
  await ds.query('TRUNCATE tx_users');
  statements.length = 0;
  try {
    await ds.transaction(async (m) => {
      await m.save(User, { name: 'outer' });
      await m.transaction(async (m2) => { await m2.save(User, { name: 'inner' }); });
      throw new Error('outer fails');
    });
  } catch { /* expected */ }
  const txStmts = statements.filter((s) => /SAVEPOINT|ROLLBACK|COMMIT|START TRANSACTION|BEGIN/i.test(s));
  console.log(`manager.transaction inside ds.transaction, outer throws: statements ${JSON.stringify(txStmts)}; rows ${await count(ds)}`);

  // 5. Promise.all of two 200 ms queries on one transaction's manager
  await ds.transaction(async (m) => {
    const t0 = Date.now();
    const r = await Promise.all([
      m.query('SELECT pg_backend_pid() AS pid, pg_sleep(0.2)'),
      m.query('SELECT pg_backend_pid() AS pid, pg_sleep(0.2)'),
    ]);
    console.log(`Promise.all on one tx manager: pids ${r[0][0].pid} ${r[1][0].pid}; elapsed ${Date.now() - t0} ms`);
  });
  await ds.destroy();

  // 6. pool of 2, two QueryRunners connected and not released
  const small = new DataSource({ ...opts, synchronize: false, extra: { max: 2 } });
  await small.initialize();
  const q1 = small.createQueryRunner(); const q2 = small.createQueryRunner();
  await q1.connect(); await q2.connect();
  const t0 = Date.now();
  let doneAt = -1;
  const third = small.query('SELECT 1').then(() => { doneAt = Date.now() - t0; });
  await sleep(2000);
  console.log(`pool of 2: third query done after 2000 ms? ${doneAt >= 0 ? doneAt : 'still waiting'}`);
  await q1.release(); await q2.release();
  await third;
  console.log(`pool of 2: third query ran ${doneAt} ms after it was sent`);
  await small.destroy();

  // 7. @VersionColumn and a stale save()
  const vds = new DataSource({ ...opts, synchronize: false });
  await vds.initialize();
  await vds.query('TRUNCATE vc_docs');
  const created = await vds.manager.save(VDoc, { title: 'v1' });
  const a = await vds.manager.findOneByOrFail(VDoc, { id: created.id });
  const b = await vds.manager.findOneByOrFail(VDoc, { id: created.id });
  a.title = 'from-a'; await vds.manager.save(a);
  b.title = 'from-b';
  const outcomeV = await vds.manager.save(b).then(() => 'saved without error', (e) => `${e.constructor.name}: ${e.message}`);
  const final = await vds.manager.findOneByOrFail(VDoc, { id: created.id });
  console.log(`version column: a saved (version ${a.version}); stale b (loaded at version 1): ${outcomeV}; final ${JSON.stringify(final)}`);
  await vds.destroy();
}
main().catch((e) => { console.error(e); process.exit(1); });
