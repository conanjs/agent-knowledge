// Independent re-check of NB-20 (unique constraint: 1 of 20 concurrent inserts) and NB-22 (@VersionColumn + save() is not a check).
import 'reflect-metadata';
import { Column, DataSource, Entity, PrimaryGeneratedColumn, VersionColumn } from 'typeorm';

@Entity('nb20_order') class Order {
  @PrimaryGeneratedColumn() id: number;
  @Column({ unique: true }) ref: string;
}
@Entity('nb22_doc') class Doc {
  @PrimaryGeneratedColumn() id: number;
  @Column() title: string;
  @VersionColumn() version: number;
}

async function main() {
  const ds = new DataSource({
    type: 'postgres', host: process.env.PGHOST, username: 'postgres', password: 'lab', database: 'lab_concurrency',
    entities: [Order, Doc], synchronize: true, dropSchema: true, poolSize: 25, logging: false,
  });
  await ds.initialize();
  console.log((await ds.query('select version()'))[0].version.split(' on ')[0]);

  // NB-20
  const repo = ds.getRepository(Order);
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => repo.insert({ ref: 'R-1' })));
  const ok = results.filter((r) => r.status === 'fulfilled').length;
  const codes = new Set(results.filter((r) => r.status === 'rejected').map((r: any) => `${r.reason?.constructor?.name} ${r.reason?.driverError?.code}`));
  console.log(`NB-20: ${ok} of 20 inserts succeeded; failures: ${[...codes].join(', ')}`);

  // NB-22
  const docs = ds.getRepository(Doc);
  const { id } = await docs.save(docs.create({ title: 'v0' }));
  const w1 = await docs.findOneByOrFail({ id });
  const w2 = await docs.findOneByOrFail({ id });
  console.log(`NB-22: both writers read version ${w1.version} and ${w2.version}`);
  w2.title = 'from writer 2'; await docs.save(w2);
  console.log(`NB-22: after writer 2 save: ${JSON.stringify(await docs.findOneByOrFail({ id }))}`);
  w1.title = 'from writer 1 (stale)';
  try { await docs.save(w1); console.log('NB-22: stale writer 1 save succeeded (no error)'); }
  catch (e: any) { console.log('NB-22: stale save threw', e.constructor.name, e.message); }
  console.log(`NB-22: final row: ${JSON.stringify(await docs.findOneByOrFail({ id }))}`);
  await ds.destroy();
}
main().catch((e) => { console.error('FAILED', e); process.exit(1); });
