import 'reflect-metadata';
import { Column, DataSource, Entity, Logger as TOLogger, PrimaryGeneratedColumn, VersionColumn } from 'typeorm';
import { PG } from './common.js';

@Entity('vc_docs2')
class VDoc {
  @PrimaryGeneratedColumn() id: number;
  @Column({ type: 'text' }) title: string;
  @VersionColumn() version: number;
}
const log: string[] = [];
class L implements TOLogger { logQuery(q: string, p?: any[]) { log.push(`${q} ${JSON.stringify(p ?? [])}`); } logQueryError() {} logQuerySlow() {} logSchemaBuild() {} logMigration() {} log() {} }

async function main() {
  const ds = new DataSource({ type: 'postgres', host: PG.host, port: PG.port, username: PG.user, password: PG.password, database: PG.database, entities: [VDoc], synchronize: true, logging: true, logger: new L() });
  await ds.initialize();
  await ds.query('TRUNCATE vc_docs2');
  const created = await ds.manager.save(VDoc, { title: 'v1' });
  const a = await ds.manager.findOneByOrFail(VDoc, { id: created.id });
  const b = await ds.manager.findOneByOrFail(VDoc, { id: created.id });
  a.title = 'from-a'; await ds.manager.save(a);
  console.log('after a:', JSON.stringify(await ds.manager.findOneByOrFail(VDoc, { id: created.id })));
  log.length = 0;
  b.title = 'from-b'; await ds.manager.save(b);
  console.log('SQL of stale save(b):\n  ' + log.filter((s) => !/^SELECT version\(\)|^SHOW/.test(s)).join('\n  '));
  console.log('after b:', JSON.stringify(await ds.manager.findOneByOrFail(VDoc, { id: created.id })), '; b in memory:', JSON.stringify(b));
  // a third save of a fresh copy
  const c = await ds.manager.findOneByOrFail(VDoc, { id: created.id });
  c.title = 'from-c'; await ds.manager.save(c);
  console.log('after fresh c:', JSON.stringify(await ds.manager.findOneByOrFail(VDoc, { id: created.id })));
  await ds.destroy();
}
main().catch((e) => { console.error(e); process.exit(1); });
