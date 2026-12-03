import { Controller, Get, Inject, Injectable, Module, type OnModuleInit, Post, Query } from '@nestjs/common';
import {
  NonRetryableMessageError,
  OnOutboxMessage,
  Outbox,
  OutboxDeadLetters,
  OutboxEvents,
  type OutboxHandlerContext,
  OutboxRelay,
} from '@nestjs/outbox';
import type Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { INSTANCE, REDIS } from '../common';

type Ctx = OutboxHandlerContext<EntityManager>;

/**
 * `@OnOutboxMessage()` handlers, run by the outbox's built-in `local` transport on the instance
 * whose relay claimed the message. Every call is a row in lab_handler_calls (autocommit, so it
 * survives a kill); every effect is a row in lab_handler_effects (for `lab-in-tx`, written in
 * the handler's transaction through ctx.processInTransaction()).
 *
 * - `local.order`, `local.kill`: three consumers of one topic, one per inbox mode (the default
 *   inbox, processInTransaction(), `inbox: false`). On `local.kill`, the first instance to run a
 *   handler hangs after the effect (inside the transaction for `lab-in-tx`) and says so in
 *   lab:hung:<id>, so the run script can kill it (SIGKILL).
 * - `local.flaky`: fails on attempts 1 and 2, succeeds on 3.
 * - `local.always`: fails until lab:fixed:<id> is set.
 * - `local.reject`: throws NonRetryableMessageError.
 * - `local.retryif`: throws an Error whose message starts with `permanent:` (retry.retryIf says false).
 * - `local.mixed`: two consumers; one succeeds, one fails on attempt 1 only.
 * - `local.partial-permanent`: two consumers; one throws NonRetryableMessageError until
 *   lab:fixed:<id> is set, one fails on attempt 1 only.
 * - `local.nohandler`: no handler.
 */
@Injectable()
export class LocalHandlers {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @OnOutboxMessage(['local.order', 'local.kill'], { consumer: 'lab-default' })
  async byDefault(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    await this.effect(this.dataSource.manager, ctx);
    await this.hangOnKill(ctx);
  }

  @OnOutboxMessage(['local.order', 'local.kill'], { consumer: 'lab-in-tx' })
  async inTransaction(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    await this.dataSource.transaction(async (manager) => {
      await ctx.processInTransaction(manager, async () => {
        await this.effect(manager, ctx);
        await this.hangOnKill(ctx); // the transaction stays open while it hangs
      });
    });
  }

  @OnOutboxMessage(['local.order', 'local.kill'], { consumer: 'lab-no-inbox', inbox: false })
  async noInbox(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    await this.effect(this.dataSource.manager, ctx);
    await this.hangOnKill(ctx);
  }

  @OnOutboxMessage('local.flaky', { consumer: 'lab-flaky' })
  async flaky(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    if (ctx.attempt < 3) {
      throw new Error(`transient: local.flaky fails on attempt ${ctx.attempt}`);
    }
    await this.effect(this.dataSource.manager, ctx);
  }

  @OnOutboxMessage('local.always', { consumer: 'lab-always' })
  async always(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    if (!(await this.fixed(ctx))) {
      throw new Error('transient: local.always fails until it is fixed');
    }
    await this.effect(this.dataSource.manager, ctx);
  }

  @OnOutboxMessage('local.reject', { consumer: 'lab-reject' })
  async reject(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    throw new NonRetryableMessageError('local.reject: retrying cannot help');
  }

  @OnOutboxMessage('local.retryif', { consumer: 'lab-retryif' })
  async retryIf(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    throw new Error('permanent: retry.retryIf returns false for this error');
  }

  @OnOutboxMessage('local.mixed', { consumer: 'lab-mixed-ok' })
  async mixedOk(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    await this.effect(this.dataSource.manager, ctx);
  }

  @OnOutboxMessage('local.mixed', { consumer: 'lab-mixed-flaky' })
  async mixedFlaky(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    if (ctx.attempt === 1) {
      throw new Error('transient: lab-mixed-flaky fails on attempt 1');
    }
    await this.effect(this.dataSource.manager, ctx);
  }

  @OnOutboxMessage('local.partial-permanent', { consumer: 'lab-pp-permanent' })
  async partialPermanent(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    if (!(await this.fixed(ctx))) {
      throw new NonRetryableMessageError('lab-pp-permanent: retrying cannot help');
    }
    await this.effect(this.dataSource.manager, ctx);
  }

  @OnOutboxMessage('local.partial-permanent', { consumer: 'lab-pp-transient' })
  async partialTransient(_payload: unknown, ctx: Ctx) {
    await this.call(ctx);
    if (ctx.attempt === 1) {
      throw new Error('transient: lab-pp-transient fails on attempt 1');
    }
    await this.effect(this.dataSource.manager, ctx);
  }

  private async call(ctx: Ctx) {
    await this.dataSource.query(
      'INSERT INTO lab_handler_calls (consumer, message_id, topic, instance, attempt) VALUES ($1, $2, $3, $4, $5)',
      [ctx.consumer, ctx.message.id, ctx.message.topic, INSTANCE, ctx.attempt],
    );
  }

  private async effect(manager: EntityManager, ctx: Ctx) {
    await manager.query(
      'INSERT INTO lab_handler_effects (consumer, message_id, topic, instance, attempt) VALUES ($1, $2, $3, $4, $5)',
      [ctx.consumer, ctx.message.id, ctx.message.topic, INSTANCE, ctx.attempt],
    );
  }

  private async fixed(ctx: Ctx) {
    return (await this.redis.exists(`lab:fixed:${ctx.message.id}`)) === 1;
  }

  private async hangOnKill(ctx: Ctx) {
    if (ctx.message.topic !== 'local.kill') {
      return;
    }
    if ((await this.redis.set(`lab:hang:${ctx.consumer}:${ctx.message.id}`, INSTANCE, 'NX')) !== 'OK') {
      return;
    }
    await this.redis.set(`lab:hung:${ctx.message.id}`, INSTANCE);
    await this.redis.incr(`lab:hung-count:${ctx.message.id}`);
    await new Promise(() => {}); // never resolves: the instance is killed here
  }
}

/** Counts what OutboxEvents reports on this instance, by type and topic. */
@Injectable()
export class LocalCounters implements OnModuleInit {
  readonly events: Record<string, number> = {};
  constructor(private readonly outboxEvents: OutboxEvents) {}

  onModuleInit() {
    this.outboxEvents.events$.subscribe(({ type, message }) => {
      const name = `${type}:${message.topic}`;
      this.events[name] = (this.events[name] ?? 0) + 1;
    });
  }
}

@Controller('outbox-local')
export class LocalController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly outbox: Outbox<EntityManager>,
    private readonly deadLetters: OutboxDeadLetters,
    private readonly relay: OutboxRelay,
    private readonly counters: LocalCounters,
  ) {}

  /** Saves an order row and its message (topic `topic`) in one transaction. */
  @Post('messages')
  async add(@Query('topic') topic = 'local.order') {
    const id = randomUUID();
    let messageId: string | undefined;
    await this.dataSource.transaction(async (manager) => {
      await manager.query('INSERT INTO lab_orders (id, instance, topic) VALUES ($1, $2, $3)', [id, INSTANCE, topic]);
      const message = await this.outbox.add(manager, { topic, payload: { orderId: id, instance: INSTANCE } });
      messageId = message.id;
    });
    this.outbox.notify();
    return { instance: INSTANCE, orderId: id, messageId, committed: true };
  }

  /** OutboxDeadLetters.requeue(id): back to the outbox with a fresh retry budget and the same id. */
  @Post('requeue')
  async requeue(@Query('id') id: string) {
    return { instance: INSTANCE, id, requeued: await this.deadLetters.requeue(id) };
  }

  @Get('stats')
  async stats() {
    return { instance: INSTANCE, relay: await this.relay.stats(), events: this.counters.events };
  }
}

@Module({ controllers: [LocalController], providers: [LocalHandlers, LocalCounters] })
export class OutboxLocalLabModule {}
