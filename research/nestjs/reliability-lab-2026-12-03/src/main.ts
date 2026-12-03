import 'reflect-metadata';
import { type DynamicModule, type LogLevel, Module, type Provider } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IdempotencyModule } from '@nestjs/idempotency';
import { LocksModule } from '@nestjs/locks';
import { OutboxModule, OutboxStorage } from '@nestjs/outbox';
import { fromTypeOrm, PostgresOutboxStore } from '@nestjs/outbox/postgres';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DATABASE_URL, FEATURE, INSTANCE, RedisModule, STORE } from './common';
import { IdemLabModule } from './idem/idem-lab';
import { IdempotencyKeyEntity, RedisIdempotencyStore, TypeOrmIdempotencyStore } from './idem/stores';
import { FenceLabModule } from './locks/fence-lab';
import { LocksLabModule } from './locks/locks-lab';
import { OverlapLabModule } from './locks/overlap-lab';
import { LockEntity, RedisLockStore, TypeOrmLockStore } from './locks/stores';
import { OutboxLocalLabModule } from './outbox/local-lab';
import { OutboxLabModule, RedisStreamTransport } from './outbox/outbox-lab';

@Module({})
class AppModule {
  static register(): DynamicModule {
    const imports: DynamicModule['imports'] = [
      TypeOrmModule.forRoot({ type: 'postgres', url: DATABASE_URL, entities: [LockEntity, IdempotencyKeyEntity], poolSize: 20 }),
      RedisModule,
    ];
    const providers: Provider[] = [];
    if (FEATURE === 'locks') {
      imports.push(ScheduleModule.forRoot(), LocksModule.forRoot({ ttl: (process.env.LOCK_TTL ?? '30s') as never }), LocksLabModule);
      if (STORE === 'pg') providers.push(TypeOrmLockStore);
      if (STORE === 'redis') providers.push(RedisLockStore);
    }
    if (FEATURE === 'overlap' || FEATURE === 'fence') {
      imports.push(
        ScheduleModule.forRoot(),
        LocksModule.forRoot({ ttl: (process.env.LOCK_TTL ?? '30s') as never }),
        FEATURE === 'overlap' ? OverlapLabModule : FenceLabModule,
      );
      if (STORE === 'pg') providers.push(TypeOrmLockStore);
      if (STORE === 'redis') providers.push(RedisLockStore);
    }
    if (FEATURE === 'idem') {
      imports.push(IdempotencyModule.forRoot({ scope: false }), IdemLabModule);
      if (STORE === 'pg') providers.push(TypeOrmIdempotencyStore);
      if (STORE === 'redis') providers.push(RedisIdempotencyStore);
    }
    if (FEATURE === 'outbox') {
      imports.push(
        OutboxModule.forRootAsync({
          imports: [RedisModule],
          transports: { redis: RedisStreamTransport },
          useFactory: () => ({
            route: () => 'redis',
            relay: { pollInterval: '500ms', lease: '6s', publishTimeout: '4s' },
            retry: { attempts: 5, backoff: { delay: '500ms', maxDelay: '2s' } },
          }),
        }),
        OutboxLabModule,
      );
      if (STORE === 'pg') {
        providers.push({
          provide: PostgresOutboxStore,
          inject: [DataSource, OutboxStorage],
          useFactory: (dataSource: DataSource, outboxStorage: OutboxStorage) =>
            new PostgresOutboxStore({ executor: fromTypeOrm(dataSource) }, outboxStorage),
        });
      }
    }
    if (FEATURE === 'outbox-local') {
      imports.push(
        OutboxModule.forRootAsync({
          // No transports: every message goes to the built-in `local` transport, the @OnOutboxMessage() handlers.
          useFactory: () => ({
            relay: { pollInterval: '500ms', lease: '6s', publishTimeout: '4s' },
            retry: {
              attempts: 5,
              backoff: { delay: '500ms', maxDelay: '2s' },
              retryIf: (error: unknown) => !(error instanceof Error && error.message.startsWith('permanent:')),
            },
          }),
        }),
        OutboxLocalLabModule,
      );
      if (STORE === 'pg') {
        providers.push({
          provide: PostgresOutboxStore,
          inject: [DataSource, OutboxStorage],
          useFactory: (dataSource: DataSource, outboxStorage: OutboxStorage) =>
            new PostgresOutboxStore({ executor: fromTypeOrm(dataSource) }, outboxStorage),
        });
      }
    }
    return { module: AppModule, imports, providers };
  }
}

async function bootstrap() {
  const levels = (process.env.LOG_LEVELS ?? 'log,warn,error').split(',') as LogLevel[];
  const app = await NestFactory.create(AppModule.register(), { logger: levels });
  app.enableShutdownHooks();
  await app.listen(3000, '0.0.0.0');
  console.log(`instance=${INSTANCE} feature=${FEATURE} store=${STORE} listening`);
}
void bootstrap();
