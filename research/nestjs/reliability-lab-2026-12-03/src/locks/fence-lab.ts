import { Controller, Get, Inject, Injectable, Module, type OnModuleInit } from '@nestjs/common';
import { LocksContext, LocksEvents, OnOneInstance, WithoutOverlapping } from '@nestjs/locks';
import { Cron } from '@nestjs/schedule';
import type Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { INSTANCE, REDIS, sleep } from '../common';

/** How long the first run of a scenario holds the count it read before it writes it. */
const HOLD_MS = Number(process.env.HOLD_MS ?? 15000);

const describe = (reason: unknown) =>
  reason instanceof Error ? `${reason.name}${'detectedBy' in reason ? ` (detectedBy ${String((reason as { detectedBy: unknown }).detectedBy)})` : ''}: ${reason.message}` : String(reason);

/**
 * The docs' stock reconciliation ("Fence the writes"), every second, with @OnOneInstance() and
 * @WithoutOverlapping(): each run reads the warehouse count (Redis key lab:warehouse) and writes
 * it to the one row of lab_stock with the run's LocksContext.fencingToken. Idle until the
 * driver sets lab:fence:mode:
 * - `unfenced`: UPDATE … WHERE id = 1
 * - `fenced`: UPDATE … WHERE id = 1 AND fencing_token <= <the run's token> (the docs' repository)
 * - `signal`: checks LocksContext.signal before the fenced write (signal.throwIfAborted())
 * The first run after the driver arms a scenario holds the count it read for HOLD_MS before it
 * writes (lab:fence:holding says which instance and token): the driver pauses that container
 * (`docker pause`) meanwhile, so its locks expire and the other instance takes the job over.
 * In `unfenced` and `fenced` the job ignores the signal on purpose: it writes what it read.
 * Every write, or the stop in `signal`, is a row in lab_writes.
 */
@Injectable()
export class StockJob {
  constructor(
    private readonly dataSource: DataSource,
    private readonly locksContext: LocksContext,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Cron('* * * * * *', { name: 'reconcile' })
  @OnOneInstance({ key: 'lab:stock' })
  @WithoutOverlapping()
  async reconcile() {
    const mode = await this.redis.get('lab:fence:mode');
    if (!mode) {
      return;
    }
    const { fencingToken, signal } = this.locksContext;
    const read = Number(await this.redis.get('lab:warehouse'));
    let held = false;
    if ((await this.redis.set('lab:fence:slow', `${INSTANCE}:${fencingToken}`, 'NX')) === 'OK') {
      held = true;
      await this.redis.set('lab:fence:holding', `${INSTANCE}:${fencingToken}:${read}`);
      await sleep(HOLD_MS); // the driver pauses this container here
    }
    const signalAborted = signal?.aborted ?? false;
    const signalReason = signalAborted ? describe(signal!.reason) : null;
    const record = (outcome: string, affected: number | null, after: { in_stock: number; fencing_token: string } | undefined, run = this.dataSource.manager) =>
      run.query(
        `INSERT INTO lab_writes (mode, instance, fencing_token, held, read, outcome, affected, in_stock_after, token_after, signal_aborted, signal_reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [mode, INSTANCE, fencingToken, held, read, outcome, affected, after?.in_stock ?? null, after?.fencing_token ?? null, signalAborted, signalReason],
      );
    if (mode === 'signal') {
      try {
        signal!.throwIfAborted();
      } catch (error) {
        await record('stopped by signal.throwIfAborted()', null, undefined);
        throw error;
      }
    }
    const fence = mode === 'unfenced' ? '' : ' AND fencing_token <= $2';
    await this.dataSource.transaction(async (manager) => {
      const [{ affected }] = await manager.query(
        `WITH u AS (UPDATE lab_stock SET in_stock = $1, fencing_token = $2, writer = $3 WHERE id = 1${fence} RETURNING 1) SELECT count(*)::int AS affected FROM u`,
        [read, fencingToken, INSTANCE],
      );
      const [after] = await manager.query('SELECT in_stock, fencing_token FROM lab_stock WHERE id = 1');
      await record(affected === 1 ? 'written' : 'refused', affected, after, manager);
    });
  }
}

/** Counts what LocksEvents reports on this instance. */
@Injectable()
export class FenceCounters implements OnModuleInit {
  readonly skips: Record<string, number> = {};
  readonly events: Record<string, number> = {};
  constructor(private readonly locksEvents: LocksEvents) {}

  onModuleInit() {
    this.locksEvents.jobSkips$.subscribe(({ reason }) => {
      this.skips[reason] = (this.skips[reason] ?? 0) + 1;
    });
    this.locksEvents.events$.subscribe((event) => {
      const name = event.type === 'lock-lost' ? `lock-lost:${event.key}:${event.detectedBy}` : `${event.type}:${event.key}`;
      this.events[name] = (this.events[name] ?? 0) + 1;
    });
  }
}

@Controller('fence')
export class FenceController {
  constructor(private readonly counters: FenceCounters) {}

  @Get('stats')
  stats() {
    return { instance: INSTANCE, skips: this.counters.skips, events: this.counters.events };
  }
}

@Module({ controllers: [FenceController], providers: [StockJob, FenceCounters] })
export class FenceLabModule {}
