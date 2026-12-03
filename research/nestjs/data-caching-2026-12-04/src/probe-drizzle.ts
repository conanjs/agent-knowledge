import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DrizzleModule, getDrizzleToken, InjectDrizzle } from '@nestjs/drizzle';
import { count, eq, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { boolean, integer, pgTable, text } from 'drizzle-orm/pg-core';
import { caseRun, PG, show, versions } from './common.js';

const users = pgTable('d_users', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  firstName: text('first_name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
});
type NewUser = typeof users.$inferInsert;

@Injectable() class UsersService {
  constructor(
    @InjectDrizzle() readonly db: NodePgDatabase,
    @InjectDrizzle('analytics') readonly analytics: NodePgDatabase,
  ) {}
  total() { return this.db.select({ n: count() }).from(users).then((r) => r[0].n); }
}

@Module({
  imports: [
    DrizzleModule.forRoot({ drizzle, connection: PG('lab') }),
    DrizzleModule.forRoot({ name: 'analytics', drizzle, connection: PG('lab_analytics') }),
  ],
  providers: [UsersService],
})
class AppModule {}

async function main() {
  versions('@nestjs/core', '@nestjs/drizzle', 'drizzle-orm', 'pg');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const s = app.get(UsersService);
  await caseRun('1. Inject, create table, insert, select', async () => {
    await s.db.execute(sql`drop table if exists d_users; create table d_users (id integer generated always as identity primary key, first_name text not null, is_active boolean not null default true)`);
    const row: NewUser = { firstName: 'ann' };
    const inserted = await s.db.insert(users).values(row).returning();
    show('insert returning', inserted);
    show('select where id', await s.db.select().from(users).where(eq(users.id, inserted[0].id)));
    show('default and analytics databases', [((await s.db.execute(sql`select current_database() as db`)) as any).rows[0], ((await s.analytics.execute(sql`select current_database() as db`)) as any).rows[0]]);
    show('getDrizzleToken("analytics") resolves to the same instance', app.get(getDrizzleToken('analytics')) === s.analytics);
  });
  await caseRun('2. Transactions: throw, tx.rollback(), and a query through the injected db inside tx', async () => {
    try {
      await s.db.transaction(async (tx) => {
        await tx.insert(users).values({ firstName: 'inside' });
        show('count inside tx through tx', (await tx.select({ n: count() }).from(users))[0].n);
        show('count inside tx through injected db', await s.total());
        throw new Error('fail after insert');
      });
    } catch (e: any) { show('transaction() rejected with', e.message); }
    show('count after throw', await s.total());
    try {
      await s.db.transaction(async (tx) => { await tx.insert(users).values({ firstName: 'rb' }); tx.rollback(); });
    } catch (e: any) { show('tx.rollback() made transaction() reject with', `${e.constructor.name}: ${e.message}`); }
    show('count after tx.rollback()', await s.total());
    show('commit resolves with callback value', await s.db.transaction(async (tx) => { await tx.insert(users).values({ firstName: 'ok' }); return 'committed'; }));
    show('count after commit', await s.total());
  });
  await caseRun('3. Pools per application and closing', async () => {
    const app2 = await NestFactory.createApplicationContext(AppModule, { logger: false });
    const pool1 = (s.db as any).$client, pool2 = (app2.get(UsersService).db as any).$client;
    show('second application gets its own pool', pool1 !== pool2);
    await app2.close();
    show('after app2.close(): pool2.ended, pool1.ended', [pool2.ended, pool1.ended]);
    await app.close();
    show('after app.close(): pool1.ended, analytics pool ended', [pool1.ended, (s.analytics as any).$client.ended]);
  });
}
main();
