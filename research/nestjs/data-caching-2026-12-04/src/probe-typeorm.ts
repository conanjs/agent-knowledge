import 'reflect-metadata';
import { Injectable, Logger, LoggerService, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getDataSourceToken, InjectDataSource, InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Column, DataSource, Entity, ManyToOne, OneToMany, PrimaryGeneratedColumn, Repository } from 'typeorm';
import { caseRun, PG, show, versions } from './common.js';

@Entity('t_users') class User {
  @PrimaryGeneratedColumn() id: number;
  @Column() name: string;
  @OneToMany(() => Photo, (p) => p.user) photos: Photo[];
}
@Entity('t_photos') class Photo {
  @PrimaryGeneratedColumn() id: number;
  @Column() url: string;
  @ManyToOne(() => User, (u) => u.photos) user: User;
}
@Entity('t_events') class Event {
  @PrimaryGeneratedColumn() id: number;
  @Column() kind: string;
}

const base = { type: 'postgres' as const, url: PG('lab'), synchronize: true, autoLoadEntities: true };

/** A logger that prints only what Nest logs, one line each, so the output shows the retry messages. */
class LineLogger implements LoggerService {
  log() {}
  warn() {}
  error(message: any, ...rest: any[]) { console.log(`LOG error [${rest.at(-1)}] ${String(message).split('\n')[0]}`); }
}

async function main() {
  versions('@nestjs/core', '@nestjs/typeorm', 'typeorm', 'pg');

  await caseRun('1. autoLoadEntities, forFeature([User]) only: Photo is reachable only through a relation', async () => {
    @Module({ imports: [TypeOrmModule.forRoot(base), TypeOrmModule.forFeature([User])] }) class M {}
    const app = await NestFactory.createApplicationContext(M, { logger: false, abortOnError: false });
    show('started', true);
    await app.close();
  });

  await caseRun('2. Two data sources (default + named "analytics"), repositories, transactions', async () => {
    @Injectable() class UsersService {
      constructor(
        @InjectRepository(User) readonly users: Repository<User>,
        @InjectRepository(Event, 'analytics') readonly events: Repository<Event>,
        readonly dataSource: DataSource,
        @InjectDataSource('analytics') readonly analytics: DataSource,
      ) {}
    }
    @Module({
      imports: [
        TypeOrmModule.forRoot(base),
        TypeOrmModule.forRootAsync({ name: 'analytics', useFactory: () => ({ ...base, url: PG('lab_analytics') }) }),
        TypeOrmModule.forFeature([User, Photo]),
        TypeOrmModule.forFeature([Event], 'analytics'),
      ],
      providers: [UsersService],
    }) class M {}
    const app = await NestFactory.createApplicationContext(M, { logger: false });
    const s = app.get(UsersService);
    show('default data source: name, database, entities', [(s.dataSource.options as any).name ?? '(no name: default)', (s.dataSource.options as any).url.split('/').pop(), s.dataSource.entityMetadatas.map((m) => m.name)]);
    show('analytics data source: name, database, entities', [(s.analytics.options as any).name, (s.analytics.options as any).url.split('/').pop(), s.analytics.entityMetadatas.map((m) => m.name)]);
    show('repository of Event uses analytics data source', s.events.manager.connection === s.analytics);
    await s.users.query('delete from t_users');
    await s.users.save(s.users.create({ name: 'ann' }));
    show('users after one save', await s.users.count());
    try {
      await s.dataSource.transaction(async (m) => {
        await m.save(User, { name: 'inside-tx' });
        show('count inside tx through manager', await m.count(User));
        show('count inside tx through injected repository (other connection)', await s.users.count());
        throw new Error('fail after save');
      });
    } catch (e: any) { show('transaction() rejected with', e.message); }
    show('users after rolled-back dataSource.transaction()', await s.users.count());
    const qr = s.dataSource.createQueryRunner();
    await qr.connect(); await qr.startTransaction();
    try { await qr.manager.save(User, { name: 'qr' }); await qr.rollbackTransaction(); } finally { await qr.release(); }
    show('users after QueryRunner rollback', await s.users.count());
    await app.close();
    show('isInitialized after app.close()', [s.dataSource.isInitialized, s.analytics.isInitialized]);
  });

  await caseRun('3. synchronize: false and no migrations on an empty database', async () => {
    @Injectable() class S { constructor(@InjectRepository(Event) readonly events: Repository<Event>) {} }
    @Module({ imports: [TypeOrmModule.forRoot({ ...base, url: PG('lab_empty'), synchronize: false }), TypeOrmModule.forFeature([Event])], providers: [S] }) class M {}
    const app = await NestFactory.createApplicationContext(M, { logger: false });
    show('started', true);
    try { await app.get(S).events.save({ kind: 'x' }); } finally { await app.close(); }
  });

  await caseRun('4. Unreachable database, retryAttempts: 2, retryDelay: 300', async () => {
    @Module({ imports: [TypeOrmModule.forRoot({ ...base, url: PG('lab').replace(':5432/', ':5999/'), retryAttempts: 2, retryDelay: 300 })] }) class M {}
    await NestFactory.createApplicationContext(M, { logger: new LineLogger(), abortOnError: false });
  });

  await caseRun('5. forRootAsync() with name only inside the factory result (lab_analytics), next to an unnamed forRoot() (lab)', async () => {
    @Module({ imports: [TypeOrmModule.forRoot(base), TypeOrmModule.forRootAsync({ useFactory: () => ({ ...base, name: 'inner', url: PG('lab_analytics') }) })] }) class M {}
    const app = await NestFactory.createApplicationContext(M, { logger: false });
    const ds = app.get(DataSource);
    show('injected DataSource: options.name, database', [(ds.options as any).name ?? '(none)', (ds.options as any).url.split('/').pop()]);
    try { app.get(getDataSourceToken('inner')); show('getDataSourceToken("inner") resolved', true); } catch (e: any) { show('getDataSourceToken("inner") threw', e.constructor.name); }
    await app.close();
  });
}
main();
