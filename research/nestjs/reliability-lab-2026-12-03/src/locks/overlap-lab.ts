import { Controller, Get, Inject, Injectable, Module, type OnModuleInit, Query } from '@nestjs/common';
import { LocksContext, LocksEvents, OnOneInstance, WithoutOverlapping } from '@nestjs/locks';
import { Cron } from '@nestjs/schedule';
import type Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { INSTANCE, REDIS, sleep } from '../common';

/** How long each run lasts: longer than the one-second interval, so runs would overlap. */
const SLOW_MS = Number(process.env.SLOW_MS ?? 2500);

/**
 * Three jobs every second whose runs last SLOW_MS: a plain one, one with @WithoutOverlapping()
 * alone ("any instance, one run at a time"), and one with @OnOneInstance() and
 * @WithoutOverlapping() (the docs' combination). Each run is a row in lab_job_runs with the
 * number of runs of that job in progress at its start, on both instances (a Redis counter),
 * and LocksContext.fencingToken.
 */
@Injectable()
export class OverlapJobs {
  constructor(
    private readonly dataSource: DataSource,
    private readonly locksContext: LocksContext,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Cron('* * * * * *', { name: 'slowPlain' })
  async slowPlain() {
    await this.run('slowPlain');
  }

  @Cron('* * * * * *', { name: 'slowNoOverlap' })
  @WithoutOverlapping({ key: 'lab:no-overlap' })
  async slowNoOverlap() {
    await this.run('slowNoOverlap');
  }

  @Cron('* * * * * *', { name: 'slowOneNoOverlap' })
  @OnOneInstance({ key: 'lab:one-no-overlap' })
  @WithoutOverlapping()
  async slowOneNoOverlap() {
    await this.run('slowOneNoOverlap');
  }

  private async run(job: string) {
    const tick = Math.floor(Date.now() / 1000); // the second of the cron tick this run belongs to
    const running = await this.redis.incr(`lab:running:${job}`);
    try {
      await this.dataSource.query(
        'INSERT INTO lab_job_runs (instance, job, tick, fencing_token, holders) VALUES ($1, $2, $3, $4, $5)',
        [INSTANCE, job, tick, this.locksContext.fencingToken ?? null, running],
      );
      await sleep(SLOW_MS);
    } finally {
      await this.redis.decr(`lab:running:${job}`);
    }
  }
}

/**
 * Counts what LocksEvents reports on this instance: skips by job and reason (also by the second
 * they were reported, for a window), other events by type and key.
 */
@Injectable()
export class OverlapCounters implements OnModuleInit {
  readonly skips: Record<string, number> = {};
  readonly events: Record<string, number> = {};
  readonly skipLog: [second: number, name: string][] = [];
  constructor(private readonly locksEvents: LocksEvents) {}

  onModuleInit() {
    this.locksEvents.jobSkips$.subscribe(({ job, reason }) => {
      const name = `${job}:${reason}`;
      this.skips[name] = (this.skips[name] ?? 0) + 1;
      this.skipLog.push([Math.floor(Date.now() / 1000), name]);
    });
    this.locksEvents.events$.subscribe((event) => {
      const name = event.type === 'lock-lost' ? `lock-lost:${event.key}:${event.detectedBy}` : `${event.type}:${event.key}`;
      this.events[name] = (this.events[name] ?? 0) + 1;
    });
  }
}

@Controller('overlap')
export class OverlapController {
  constructor(private readonly counters: OverlapCounters) {}

  /** With `from` and `to` (seconds), also the skips reported in that window. */
  @Get('stats')
  stats(@Query('from') from?: string, @Query('to') to?: string) {
    const skipsInWindow: Record<string, number> = {};
    if (from && to) {
      for (const [second, name] of this.counters.skipLog) {
        if (second >= Number(from) && second <= Number(to)) skipsInWindow[name] = (skipsInWindow[name] ?? 0) + 1;
      }
    }
    return { instance: INSTANCE, skips: this.counters.skips, events: this.counters.events, skipsInWindow };
  }
}

@Module({ controllers: [OverlapController], providers: [OverlapJobs, OverlapCounters] })
export class OverlapLabModule {}
