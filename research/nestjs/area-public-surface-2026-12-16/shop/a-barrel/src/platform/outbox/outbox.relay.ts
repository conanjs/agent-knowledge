import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { inTransaction } from '../database';
import { OutboxEntity } from './outbox.entity';

/** What the relay needs from a broker. The program's root binds it to a real publisher. */
export abstract class EventPublisher {
  abstract publish(event: { eventId: string; type: string; data: unknown }): Promise<void>;
}

/** Reads unsent rows, publishes each one and marks it as sent. */
@Injectable()
export class OutboxRelay {
  /** Lab hook: called after a publish and before the row is marked. */
  afterPublish: () => void = () => {};

  constructor(
    private readonly dataSource: DataSource,
    private readonly publisher: EventPublisher,
  ) {}

  async relayOnce(batch = 10): Promise<number> {
    return inTransaction(this.dataSource, async (tx) => {
      const rows = await tx
        .getRepository(OutboxEntity)
        .createQueryBuilder('o')
        .where('o.sent_at IS NULL')
        .orderBy('o.id')
        .limit(batch)
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .getMany();
      for (const row of rows) {
        await this.publisher.publish({ eventId: row.eventId, type: row.type, data: row.data });
        this.afterPublish();
        await tx.getRepository(OutboxEntity).update({ id: row.id }, { sentAt: new Date() });
      }
      return rows.length;
    });
  }
}

/** Runs the relay on a timer for as long as the program runs. Only the worker registers it. */
@Injectable()
export class OutboxRelayLoop implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxRelayLoop.name);
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<unknown> = Promise.resolve();
  private stopped = false;
  intervalMs = 100;

  constructor(private readonly relay: OutboxRelay) {}

  onApplicationBootstrap(): void {
    const tick = (): void => {
      if (this.stopped) return;
      this.running = this.relay
        .relayOnce()
        .then((n) => {
          if (n > 0) this.logger.log(`relayed ${n} event(s)`);
        })
        .catch((error: unknown) => this.logger.error(`relay failed: ${String(error)}`))
        .finally(() => {
          if (!this.stopped) this.timer = setTimeout(tick, this.intervalMs);
        });
    };
    tick();
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
    this.logger.log('relay loop stopped');
  }
}
