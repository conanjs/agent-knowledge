import { type DynamicModule, Injectable, Logger, Module, type OnApplicationBootstrap } from '@nestjs/common';
import { z } from 'zod';
import { InventoryModule } from '@shop/inventory/inventory.module';
import { OrderPlacedHandler } from '@shop/inventory/sales.handler';
import { SettingsModule, type Vars, defineSection, loadSettings } from '@shop/platform/config';
import { DatabaseModule, databaseSection } from '@shop/platform/database';
import { OutboxModule } from '@shop/platform/outbox';
import { RedisModule, RedisStreamConsumer, RedisStreamPublisher, redisSection } from '@shop/platform/redis';

export class WorkerConfig {
  readonly consumerName: string;
}
const workerSection = defineSection(
  WorkerConfig,
  z.object({ WORKER_CONSUMER_NAME: z.string().min(1).default('worker-1') }),
  (e) => ({ consumerName: e.WORKER_CONSUMER_NAME }),
);

/** Every variable the worker program reads, by owner. No HTTP_, ORDERS_ or PAYMENTS_ variable is among them. */
export const workerSections = [workerSection, databaseSection, redisSection];

/** Connects the stream consumer (platform) to the inventory area's handler. */
@Injectable()
export class InventoryConsumer implements OnApplicationBootstrap {
  private readonly logger = new Logger(InventoryConsumer.name);

  constructor(
    private readonly config: WorkerConfig,
    private readonly consumer: RedisStreamConsumer,
    private readonly handler: OrderPlacedHandler,
  ) {}

  onApplicationBootstrap(): void {
    this.consumer.start('inventory', this.config.consumerName, async (message) => {
      const { applied } = await this.handler.handle(message.value);
      this.logger.log(`entry ${message.entryId} event ${message.value.eventId} redelivered=${message.redelivered} applied=${applied}`);
    });
  }
}

/** Composition root of the worker program: the outbox relay and the inventory consumer, and nothing of HTTP. */
@Module({})
export class WorkerModule {
  static forRoot(vars: Vars, options: { relayLoop?: boolean; consumer?: boolean } = {}): DynamicModule {
    return {
      module: WorkerModule,
      imports: [
        SettingsModule.forRoot(loadSettings(vars, workerSections)),
        DatabaseModule.forRoot(),
        RedisModule,
        OutboxModule.forRelay({ imports: [RedisModule], publisher: RedisStreamPublisher, loop: options.relayLoop }),
        InventoryModule,
      ],
      providers: options.consumer === false ? [] : [InventoryConsumer],
    };
  }
}
