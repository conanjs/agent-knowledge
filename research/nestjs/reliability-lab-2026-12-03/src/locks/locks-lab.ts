import { ConflictException, Controller, Get, Inject, Injectable, Module, type OnModuleInit, Post, Query } from '@nestjs/common';
import { Lock, LockNotAcquiredError, Locks, LocksContext, LocksEvents, OnOneInstance } from '@nestjs/locks';
import { Cron } from '@nestjs/schedule';
import type Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { INSTANCE, REDIS, sleep } from '../common';

/** Two jobs every second: one plain, one with @OnOneInstance(). Each run is a row in lab_job_runs. */
@Injectable()
export class LabJobs {
  constructor(
    private readonly dataSource: DataSource,
    private readonly locksContext: LocksContext,
  ) {}

  @Cron('* * * * * *', { name: 'plain' })
  async plain() {
    await this.record('plain', null);
  }

  @Cron('* * * * * *', { name: 'one' })
  @OnOneInstance({ key: 'lab:one' })
  async one() {
    await this.record('one', this.locksContext.fencingToken ?? null);
  }

  private async record(job: string, fencingToken: number | null) {
    const tick = Math.floor(Date.now() / 1000); // the second of the cron tick this run belongs to
    await this.dataSource.query(
      'INSERT INTO lab_job_runs (instance, job, tick, fencing_token) VALUES ($1, $2, $3, $4)',
      [INSTANCE, job, tick, fencingToken],
    );
  }
}

/** Counts what LocksEvents reports on this instance. */
@Injectable()
export class LocksCounters implements OnModuleInit {
  readonly skips: Record<string, number> = {};
  readonly events: Record<string, number> = {};
  constructor(private readonly locksEvents: LocksEvents) {}

  onModuleInit() {
    this.locksEvents.jobSkips$.subscribe(({ reason }) => {
      this.skips[reason] = (this.skips[reason] ?? 0) + 1;
    });
    this.locksEvents.events$.subscribe(({ type }) => {
      this.events[type] = (this.events[type] ?? 0) + 1;
    });
  }
}

@Controller('locks')
export class LocksController {
  constructor(
    private readonly locks: Locks,
    private readonly counters: LocksCounters,
    private readonly dataSource: DataSource,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /**
   * Runs a critical section under the lock `lab:critical`: withLock() (wait = the `wait` query
   * parameter, default: try once) or acquire(). Inside, a Redis counter counts the holders.
   */
  @Post('critical')
  async critical(@Query('mode') mode = 'withLock', @Query('wait') wait?: string, @Query('hold') hold = '300') {
    const work = async (lock: Lock) => {
      const holders = await this.redis.incr('lab:holders');
      try {
        await this.dataSource.query(
          'INSERT INTO lab_sections (instance, fencing_token, holders) VALUES ($1, $2, $3)',
          [INSTANCE, lock.fencingToken, holders],
        );
        await sleep(Number(hold));
      } finally {
        await this.redis.decr('lab:holders');
      }
      return { instance: INSTANCE, ran: true, fencingToken: lock.fencingToken, holders };
    };
    if (mode === 'acquire') {
      const lock = await this.locks.acquire('lab:critical');
      if (!lock) {
        return { instance: INSTANCE, ran: false, acquire: null };
      }
      try {
        return await work(lock);
      } finally {
        await lock.release();
      }
    }
    try {
      return await this.locks.withLock('lab:critical', work, wait ? { wait: /^\d+$/.test(wait) ? Number(wait) : (wait as never) } : undefined);
    } catch (error) {
      if (error instanceof LockNotAcquiredError) {
        throw new ConflictException({ instance: INSTANCE, error: error.name, message: error.message });
      }
      throw error;
    }
  }

  @Get('stats')
  stats() {
    return { instance: INSTANCE, skips: this.counters.skips, events: this.counters.events };
  }
}

@Module({ controllers: [LocksController], providers: [LabJobs, LocksCounters] })
export class LocksLabModule {}
