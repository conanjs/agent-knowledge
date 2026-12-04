import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';

/** Which instance this process is: `a` or `b` (one container each). */
export const INSTANCE = process.env.INSTANCE ?? 'local';
/** Which package the app exercises. */
export const FEATURE = (process.env.FEATURE ?? 'locks') as 'locks' | 'idem' | 'outbox' | 'overlap' | 'fence' | 'outbox-local';
/** Which store the package uses: its in-memory default, PostgreSQL through TypeORM, or Redis. */
export const STORE = (process.env.STORE ?? 'memory') as 'memory' | 'pg' | 'redis';
export const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://postgres:lab@pg:5432/lab';
export const REDIS_URL = process.env.REDIS_URL ?? 'redis://redis:6379';

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const REDIS = Symbol('REDIS');

/** The app's Redis client, closed after the packages released their locks (onApplicationShutdown). */
@Global()
@Module({
  providers: [{ provide: REDIS, useFactory: () => new Redis(REDIS_URL, { maxRetriesPerRequest: 2 }) }],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown() {
    await this.redis.quit();
  }
}
