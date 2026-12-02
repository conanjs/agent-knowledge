import 'reflect-metadata';
import { Column, DataSource, Entity, EntityManager, PrimaryColumn, PrimaryGeneratedColumn, QueryFailedError, VersionColumn } from 'typeorm';

@Entity('g_counter') class Counter { @PrimaryColumn() id: number; @Column() n: number; }
@Entity('g_doc') class Doc { @PrimaryColumn() id: number; @Column() status: string; }
@Entity('g_member') class Member { @PrimaryGeneratedColumn() id: number; @Column({ unique: true }) email: string; }
@Entity('g_profile') class Profile { @PrimaryColumn() id: number; @Column() name: string; @VersionColumn() version: number; }
@Entity('g_submitted') class Submitted { @PrimaryGeneratedColumn() id: number; @Column() docNumber: string; @Column() submission: string; }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const ds = new DataSource({ type: 'postgres', host: process.env.PGHOST ?? '127.0.0.1', username: 'postgres', password: 'lab', database: 'lab',
  entities: [Counter, Doc, Member, Profile, Submitted], synchronize: true, dropSchema: true, extra: { max: 30 } });

async function main() {
  await ds.initialize();
  const counters = ds.getRepository(Counter);

  // 1. atomic increment
  await counters.save({ id: 1, n: 0 });
  await Promise.all(Array.from({ length: 20 }, async () => { for (let i = 0; i < 10; i++) await counters.increment({ id: 1 }, 'n', 1); }));
  console.log('atomic increment 20x10:', (await counters.findOneByOrFail({ id: 1 })).n);

  // 2. conditional update
  await ds.getRepository(Doc).save({ id: 1, status: 'pending' });
  const results = await Promise.all(Array.from({ length: 20 }, () => ds.getRepository(Doc).update({ id: 1, status: 'pending' }, { status: 'approved' })));
  console.log('conditional update, affected per caller:', results.map((r) => r.affected).join(''), 'sum', results.reduce((a, r) => a + (r.affected ?? 0), 0));

  // 3. unique constraint
  const ins = await Promise.allSettled(Array.from({ length: 20 }, () => ds.getRepository(Member).insert({ email: 'a@example.test' })));
  const rej = ins.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
  const e0 = rej[0]?.reason;
  console.log('unique: fulfilled', ins.length - rej.length, 'rejected', rej.length, 'class', e0?.constructor?.name, 'instanceof QueryFailedError', e0 instanceof QueryFailedError,
    'driverError.code', e0?.driverError?.code, 'constraint', e0?.driverError?.constraint);

  // 4. pessimistic_write
  await counters.save({ id: 2, n: 0 });
  await Promise.all(Array.from({ length: 20 }, async () => {
    for (let i = 0; i < 10; i++) await ds.transaction(async (m) => {
      const c = await m.findOne(Counter, { where: { id: 2 }, lock: { mode: 'pessimistic_write' } });
      await m.update(Counter, { id: 2 }, { n: c!.n + 1 });
    });
  }));
  console.log('pessimistic_write 20x10:', (await counters.findOneByOrFail({ id: 2 })).n);

  // 5. version in WHERE
  const profiles = ds.getRepository(Profile);
  await profiles.save({ id: 1, name: 'v0' });
  const w1 = await profiles.findOneByOrFail({ id: 1 });
  const w2 = await profiles.findOneByOrFail({ id: 1 });
  console.log('loaded versions', w1.version, w2.version);
  const upd = (v: number, name: string) => ds.createQueryBuilder().update(Profile).set({ name, version: () => 'version + 1' }).where('id = :id AND version = :v', { id: 1, v }).execute();
  const r1 = await upd(w1.version, 'writer1'); const r2 = await upd(w2.version, 'writer2');
  console.log('version-in-WHERE: writer1 affected', r1.affected, 'writer2 affected', r2.affected, 'row now', JSON.stringify(await profiles.findOneByOrFail({ id: 1 })));

  // 6. @VersionColumn with save()
  await profiles.save({ id: 2, name: 'v0' });
  const s1 = await profiles.findOneByOrFail({ id: 2 });
  const s2 = await profiles.findOneByOrFail({ id: 2 });
  s1.name = 'writer1'; await profiles.save(s1);
  console.log('after writer1 save:', JSON.stringify(await profiles.findOneByOrFail({ id: 2 })));
  s2.name = 'writer2';
  try { await profiles.save(s2); console.log('writer2 save: no error'); } catch (e: any) { console.log('writer2 save error', e.constructor.name, e.message); }
  console.log('after writer2 save:', JSON.stringify(await profiles.findOneByOrFail({ id: 2 })));

  // 7. optimistic lock on findOne
  try {
    await profiles.findOne({ where: { id: 1 }, lock: { mode: 'optimistic', version: 1 } });
    console.log('optimistic findOne: no error');
  } catch (e: any) { console.log('optimistic findOne error:', `${e.constructor.name}: ${e.message}`); }

  // 8. hashtext
  console.log('hashtext K2:', (await ds.query(`SELECT hashtext('K2') AS h, pg_typeof(hashtext('K2')) AS t`))[0]);

  // 9. advisory lock designs
  const subs: Record<string, string[]> = { S1: ['K1', 'K2'], S2: ['K3', 'K2'] };
  const check = async (m: EntityManager, keys: string[]) => (await m.query('SELECT "docNumber" FROM g_submitted WHERE "docNumber" = ANY($1)', [keys])).map((r: any) => r.docNumber);
  const write = async (m: EntityManager, sub: string, keys: string[]) => { for (const k of keys) await m.insert(Submitted, { docNumber: k, submission: sub }); };
  const sortedHashes = async (m: EntityManager | DataSource, keys: string[]) => (await m.query('SELECT DISTINCT hashtext(k) AS h FROM unnest($1::text[]) k ORDER BY h', [keys])).map((r: any) => r.h);
  const designs: Record<string, (sub: string) => Promise<string>> = {
    nolock: (sub) => ds.transaction(async (m) => { const used = await check(m, subs[sub]); await sleep(50); if (used.length) return `rejected ${used}`; await write(m, sub, subs[sub]); return 'inserted'; }),
    autocommitlock: async (sub) => {
      for (const h of await sortedHashes(ds, subs[sub])) await ds.query('SELECT pg_advisory_xact_lock(1, $1)', [h]);
      return ds.transaction(async (m) => { const used = await check(m, subs[sub]); await sleep(50); if (used.length) return `rejected ${used}`; await write(m, sub, subs[sub]); return 'inserted'; });
    },
    lockthencheck: (sub) => ds.transaction(async (m) => {
      await m.query(`SET LOCAL lock_timeout = '5s'`);
      for (const h of await sortedHashes(m, subs[sub])) await m.query('SELECT pg_advisory_xact_lock(1, $1)', [h]);
      const used = await check(m, subs[sub]); await sleep(50); if (used.length) return `rejected ${used}`; await write(m, sub, subs[sub]); return 'inserted';
    }),
    lockthencheck_RR: (sub) => ds.transaction('REPEATABLE READ', async (m) => {
      await m.query(`SET LOCAL lock_timeout = '5s'`);
      for (const h of await sortedHashes(m, subs[sub])) await m.query('SELECT pg_advisory_xact_lock(1, $1)', [h]);
      const used = await check(m, subs[sub]); await sleep(50); if (used.length) return `rejected ${used}`; await write(m, sub, subs[sub]); return 'inserted';
    }),
  };
  for (const [name, run] of Object.entries(designs)) {
    let dup = 0; let round1 = '';
    for (let round = 1; round <= 20; round++) {
      await ds.query('TRUNCATE g_submitted');
      const [a, b] = await Promise.allSettled([run('S1'), run('S2')]);
      const k2 = Number((await ds.query(`SELECT count(*) AS c FROM g_submitted WHERE "docNumber" = 'K2'`))[0].c);
      if (k2 > 1) dup++;
      if (round === 1) round1 = `S1 ${a.status === 'fulfilled' ? a.value : 'error ' + a.reason?.message}; S2 ${b.status === 'fulfilled' ? b.value : 'error ' + b.reason?.message}`;
    }
    console.log(`advisory design ${name}: rounds with K2 twice ${dup} of 20; round 1: ${round1}`);
  }

  // 10. lock_timeout
  const holder = ds.transaction(async (m) => { await m.query(`SELECT pg_advisory_xact_lock(1, hashtext('K9'))`); await sleep(1000); });
  await sleep(100);
  const t0 = performance.now();
  try {
    await ds.transaction(async (m) => { await m.query(`SET LOCAL lock_timeout = '200ms'`); await m.query(`SELECT pg_advisory_xact_lock(1, hashtext('K9'))`); });
    console.log('lock_timeout: no error');
  } catch (e: any) { console.log(`lock_timeout: after ${(performance.now() - t0).toFixed(0)} ms ${e.constructor.name} code ${e.driverError?.code ?? e.code} message "${e.message}"`); }
  await holder;

  // 11. try lock and ON CONFLICT
  const holder2 = ds.transaction(async (m) => { await m.query(`SELECT pg_advisory_xact_lock(2, 7)`); await sleep(500); });
  await sleep(100);
  const t1 = performance.now();
  const tr = await ds.transaction(async (m) => m.query(`SELECT pg_try_advisory_xact_lock(2, 7) AS got`));
  console.log('pg_try_advisory_xact_lock while held:', tr[0].got, `after ${(performance.now() - t1).toFixed(0)} ms`);
  await holder2;
  await ds.query('CREATE TABLE IF NOT EXISTS g_ticks (tick text PRIMARY KEY)');
  const qr = ds.createQueryRunner();
  const first = await qr.query(`INSERT INTO g_ticks VALUES ('t1') ON CONFLICT DO NOTHING`, [], true);
  const second = await qr.query(`INSERT INTO g_ticks VALUES ('t1') ON CONFLICT DO NOTHING`, [], true);
  console.log('ON CONFLICT DO NOTHING affected: first', first.affected, 'second', second.affected);
  await qr.release();
  await ds.destroy();
}
main().catch((e) => { console.error(e); process.exit(1); });
