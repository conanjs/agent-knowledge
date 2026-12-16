import { type DynamicModule, Module, type Type } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { bindPort } from '../di';
import { Outbox } from './outbox';
import { OutboxEntity } from './outbox.entity';
import { EventPublisher, OutboxRelay, OutboxRelayLoop } from './outbox.relay';

@Module({
  imports: [TypeOrmModule.forFeature([OutboxEntity])],
  providers: [Outbox],
  exports: [Outbox],
})
export class OutboxModule {
  /** For the program that sends: the relay and its loop, with the publisher the root chose. */
  static forRelay(options: { imports: DynamicModule['imports']; publisher: Type<EventPublisher>; loop?: boolean }): DynamicModule {
    return {
      module: OutboxModule,
      imports: options.imports,
      providers: [
        bindPort(EventPublisher, options.publisher),
        OutboxRelay,
        ...(options.loop === false ? [] : [OutboxRelayLoop]),
      ],
      exports: [OutboxRelay],
    };
  }
}
