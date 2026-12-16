import { type DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OutboxModule } from '../../platform/outbox';
import { OrdersController } from './adapters/http/orders.controller';
import { OutboxOrderEvents } from './adapters/outbox/outbox-order-events';
import { OrderRow } from './adapters/persistence/order.row';
import { TypeOrmOrderRepository } from './adapters/persistence/typeorm-order.repository';
import { TypeOrmUnitOfWork } from './adapters/persistence/typeorm-unit-of-work';
import { OrdersFeed } from './adapters/ws/orders.feed';
import { OrdersGateway } from './adapters/ws/orders.gateway';
import { ListRecentOrders } from './application/list-recent-orders';
import { PlaceOrder } from './application/place-order';
import { OrdersConfig } from './orders.config';
import { PaymentGateway, StockReserver } from './orders.ports';

/**
 * The outer ring of the orders area: the one file that names Nest, the
 * adapters and the use cases together. The use cases carry no decorator, so
 * each is built here by a factory that receives the adapters behind its ports.
 */
@Module({})
export class OrdersModule {
  /**
   * The program's root passes one module that provides and exports the two
   * ports to other areas (StockReserver, PaymentGateway). This file imports no other area.
   */
  static register(options: { adapters: NonNullable<DynamicModule['imports']>[number] }): DynamicModule {
    return {
      module: OrdersModule,
      imports: [TypeOrmModule.forFeature([OrderRow]), OutboxModule, options.adapters],
      controllers: [OrdersController],
      providers: [
        TypeOrmUnitOfWork,
        TypeOrmOrderRepository,
        OutboxOrderEvents,
        OrdersFeed,
        OrdersGateway,
        {
          provide: PlaceOrder,
          inject: [OrdersConfig, TypeOrmUnitOfWork, TypeOrmOrderRepository, StockReserver, PaymentGateway, OutboxOrderEvents, OrdersFeed],
          useFactory: (
            config: OrdersConfig,
            unitOfWork: TypeOrmUnitOfWork,
            orders: TypeOrmOrderRepository,
            stock: StockReserver,
            payments: PaymentGateway,
            events: OutboxOrderEvents,
            feed: OrdersFeed,
          ) => new PlaceOrder({ maxQty: config.maxQty }, unitOfWork, orders, stock, payments, events, feed),
        },
        {
          provide: ListRecentOrders,
          inject: [TypeOrmOrderRepository],
          useFactory: (orders: TypeOrmOrderRepository) => new ListRecentOrders(orders),
        },
      ],
    };
  }
}
