import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { RedisConfig } from './redis.config';

/** Publishes events to one Redis Stream. Structurally it is an outbox EventPublisher; it does not import the outbox. */
@Injectable()
export class RedisStreamPublisher implements OnApplicationShutdown {
  private readonly redis: Redis;

  constructor(private readonly config: RedisConfig) {
    this.redis = new Redis(config.url, { lazyConnect: false, maxRetriesPerRequest: 1 });
  }

  async publish(event: { eventId: string; type: string; data: unknown }): Promise<void> {
    await this.redis.xadd(this.config.stream, '*', 'eventId', event.eventId, 'type', event.type, 'data', JSON.stringify(event.data));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit();
  }
}

export interface StreamMessage {
  readonly entryId: string;
  readonly redelivered: boolean;
  readonly value: { eventId: string; type: string; data: unknown };
}

/**
 * Reads one Redis Stream as a member of a consumer group. An entry is
 * acknowledged only after the handler has resolved; entries that were
 * delivered but never acknowledged are read again first after a restart.
 */
@Injectable()
export class RedisStreamConsumer implements OnApplicationShutdown {
  private readonly logger = new Logger(RedisStreamConsumer.name);
  private readonly redis: Redis;
  private stopped = false;
  private loop: Promise<void> = Promise.resolve();
  /** Lab hook: called after the handler resolved and before XACK. */
  beforeAck: () => void = () => {};

  constructor(private readonly config: RedisConfig) {
    this.redis = new Redis(config.url, { maxRetriesPerRequest: null });
  }

  start(group: string, consumer: string, handler: (message: StreamMessage) => Promise<void>): void {
    this.loop = this.run(group, consumer, handler).catch((error: unknown) => {
      if (!this.stopped) this.logger.error(`consumer stopped: ${String(error)}`);
    });
  }

  private async run(group: string, consumer: string, handler: (message: StreamMessage) => Promise<void>): Promise<void> {
    const stream = this.config.stream;
    try {
      await this.redis.xgroup('CREATE', stream, group, '0', 'MKSTREAM');
    } catch (error) {
      if (!String(error).includes('BUSYGROUP')) throw error;
    }
    let cursor = '0'; // first this consumer's own pending entries, then new ones
    while (!this.stopped) {
      const reply = (await this.redis.xreadgroup('GROUP', group, consumer, 'COUNT', 10, 'BLOCK', 200, 'STREAMS', stream, cursor)) as
        | [string, [string, string[]][]][]
        | null;
      const entries = reply?.[0]?.[1] ?? [];
      if (entries.length === 0) {
        cursor = '>';
        continue;
      }
      for (const [entryId, fields] of entries) {
        const map = new Map<string, string>();
        for (let i = 0; i < fields.length; i += 2) map.set(fields[i], fields[i + 1]);
        await handler({
          entryId,
          redelivered: cursor !== '>',
          value: { eventId: map.get('eventId') ?? '', type: map.get('type') ?? '', data: JSON.parse(map.get('data') ?? 'null') },
        });
        this.beforeAck();
        await this.redis.xack(stream, group, entryId);
      }
    }
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    await this.loop;
    await this.redis.quit();
  }
}
