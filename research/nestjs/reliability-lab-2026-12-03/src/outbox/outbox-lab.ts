import { Controller, Get, Inject, Injectable, Module, type OnModuleInit, Post, Query } from '@nestjs/common';
import { Outbox, OutboxEvents, OutboxInbox, OutboxRelay, OutboxTransport, type OutboxMessage } from '@nestjs/outbox';
import type Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { INSTANCE, REDIS } from '../common';

/** The Redis stream every publish is appended to: one entry per publish, so duplicates show. */
export const STREAM = 'lab:outbox';

/**
 * An OutboxTransport that appends each message to a Redis stream (XADD), with the publishing
 * instance. Topics `kill.before` and `kill.after` make the first instance that publishes the
 * message hang, before or after its XADD, and say so in `lab:hung:<id>`, so the run script can
 * kill that instance (SIGKILL) while the relay holds the message's lease.
 */
@Injectable()
export class RedisStreamTransport extends OutboxTransport {
  constructor(@Inject(REDIS) private readonly redis: Redis) {
    super();
  }

  async publish(message: OutboxMessage): Promise<void> {
    const mode = message.topic === 'kill.before' || message.topic === 'kill.after' ? message.topic.slice(5) : null;
    const first = mode ? (await this.redis.set(`lab:hang:${message.id}`, INSTANCE, 'NX')) === 'OK' : false;
    if (first && mode === 'before') {
      await this.redis.set(`lab:hung:${message.id}`, `${INSTANCE}:before`);
      await new Promise(() => {}); // never resolves: the instance is killed here
    }
    await this.redis.xadd(STREAM, '*', 'id', message.id, 'topic', message.topic, 'instance', INSTANCE, 'attempt', String(message.attempts));
    if (first && mode === 'after') {
      await this.redis.set(`lab:hung:${message.id}`, `${INSTANCE}:after`);
      await new Promise(() => {}); // published, but the relay never records it: the instance is killed here
    }
  }
}

/** Counts what OutboxEvents reports on this instance. */
@Injectable()
export class OutboxCounters implements OnModuleInit {
  readonly events: Record<string, number> = {};
  constructor(private readonly outboxEvents: OutboxEvents) {}

  onModuleInit() {
    this.outboxEvents.events$.subscribe(({ type }) => {
      this.events[type] = (this.events[type] ?? 0) + 1;
    });
  }
}

@Controller('outbox')
export class OrdersController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly outbox: Outbox<EntityManager>,
    private readonly inbox: OutboxInbox,
    private readonly relay: OutboxRelay,
    private readonly counters: OutboxCounters,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** Saves an order row and its message in one transaction; `fail=1` throws after add(), so both roll back. */
  @Post('orders')
  async place(@Query('topic') topic = 'order.placed', @Query('fail') fail?: string) {
    const id = randomUUID();
    let messageId: string | undefined;
    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.query('INSERT INTO lab_orders (id, instance, topic) VALUES ($1, $2, $3)', [id, INSTANCE, topic]);
        const message = await this.outbox.add(manager, { topic, payload: { orderId: id, instance: INSTANCE } });
        messageId = message.id;
        if (fail === '1') {
          throw new Error('fail after add()');
        }
      });
    } catch (error) {
      return { instance: INSTANCE, orderId: id, messageId, committed: false, error: (error as Error).message };
    }
    this.outbox.notify();
    return { instance: INSTANCE, orderId: id, messageId, committed: true };
  }

  /**
   * A consumer with an inbox: every stream entry is processed through
   * inbox.processInTransaction(), which records the message id with the effect row, so a
   * message published twice has one effect.
   */
  @Post('consume')
  async consume() {
    const entries = await this.redis.xrange(STREAM, '-', '+');
    let processed = 0;
    let duplicates = 0;
    for (const [entryId, fields] of entries) {
      const messageId = fields[fields.indexOf('id') + 1]!;
      const outcome = await this.dataSource.transaction(async (manager) =>
        this.inbox.processInTransaction(manager, 'lab-consumer', messageId, async () => {
          await manager.query('INSERT INTO lab_effects (message_id, entry_id, instance) VALUES ($1, $2, $3)', [messageId, entryId, INSTANCE]);
        }),
      );
      if (outcome.duplicate) duplicates++;
      else processed++;
    }
    return { instance: INSTANCE, entries: entries.length, processed, duplicates };
  }

  @Get('stats')
  async stats() {
    return { instance: INSTANCE, relay: await this.relay.stats(), events: this.counters.events };
  }
}

@Module({ controllers: [OrdersController], providers: [OutboxCounters] })
export class OutboxLabModule {}
