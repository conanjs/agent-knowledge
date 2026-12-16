import { type DynamicModule, Module } from '@nestjs/common';
import type { Logger as TypeOrmLogger } from 'typeorm';
import { InventoryModule, InventoryService } from './areas/inventory';
import { OrdersModule, PaymentGateway, StockReserver, ordersSection } from './areas/orders';
import { PaymentsModule, PaymentsService, paymentsSection } from './areas/payments';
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
