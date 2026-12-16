import { type DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OutboxModule } from '../../platform/outbox';
import { OrderEntity } from './order.entity';
import { OrdersController } from './orders.controller';
import { OrdersFeed } from './orders.feed';
import { OrdersGateway } from './orders.gateway';
import { OrdersService } from './orders.service';
import { OrdersStore } from './orders.store';

@Module({})
export class OrdersModule {
  /**
   * The program's root passes one module that provides and exports the two
   * ports (StockReserver, PaymentGateway). This file imports no other area.
   */
  static register(options: { adapters: NonNullable<DynamicModule['imports']>[number] }): DynamicModule {
    return {
      module: OrdersModule,
      imports: [TypeOrmModule.forFeature([OrderEntity]), OutboxModule, options.adapters],
      controllers: [OrdersController],
      providers: [OrdersService, OrdersStore, OrdersFeed, OrdersGateway],
      exports: [OrdersService],
    };
  }
}
