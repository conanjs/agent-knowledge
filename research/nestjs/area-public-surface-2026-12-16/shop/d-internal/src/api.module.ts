import { type DynamicModule, Module } from '@nestjs/common';
import type { Logger as TypeOrmLogger } from 'typeorm';
import { InventoryModule } from './areas/inventory/inventory.module';
import { InventoryService } from './areas/inventory/inventory.service';
import { ordersSection } from './areas/orders/orders.config';
import { OrdersModule } from './areas/orders/orders.module';
import { PaymentGateway, StockReserver } from './areas/orders/orders.ports';
import { paymentsSection } from './areas/payments/payments.config';
import { PaymentsModule } from './areas/payments/payments.module';
import { PaymentsService } from './areas/payments/payments.service';
import { SettingsModule, type Vars, loadSettings } from './platform/config';
import { DatabaseModule, databaseSection } from './platform/database';
import { bindPort } from './platform/di';
import { HttpEdgeModule, httpSection } from './platform/http';
import { OrderSummariesModule } from './queries/order-summaries';

/** Every variable the API program reads, by owner. */
export const apiSections = [httpSection, databaseSection, ordersSection, paymentsSection];

/**
 * The wiring of the orders area's ports. This is the only place where the
 * names of two areas meet: `useExisting` hands orders the same instances the
 * inventory and payments modules export.
 */
@Module({
  imports: [InventoryModule, PaymentsModule],
  providers: [
    bindPort(StockReserver, InventoryService),
    bindPort(PaymentGateway, PaymentsService),
  ],
  exports: [StockReserver, PaymentGateway],
})
class OrdersAdaptersModule {}

/** Composition root of the API program. */
@Module({})
export class ApiModule {
  static forRoot(vars: Vars, options: { databaseLogger?: TypeOrmLogger } = {}): DynamicModule {
    return {
      module: ApiModule,
      imports: [
        SettingsModule.forRoot(loadSettings(vars, apiSections)),
        DatabaseModule.forRoot({ logger: options.databaseLogger }),
        HttpEdgeModule,
        OrdersModule.register({ adapters: OrdersAdaptersModule }),
        OrderSummariesModule,
      ],
    };
  }
}
