import { type DynamicModule, Module } from '@nestjs/common';
import type { Logger as TypeOrmLogger } from 'typeorm';
import { InventoryModule } from '@shop/inventory/inventory.module';
import { InventoryService } from '@shop/inventory/inventory.service';
import { ordersSection } from '@shop/orders/orders.config';
import { OrdersModule } from '@shop/orders/orders.module';
import { PaymentGateway, StockReserver } from '@shop/orders/orders.ports';
import { paymentsSection } from '@shop/payments/payments.config';
import { PaymentsModule } from '@shop/payments/payments.module';
import { PaymentsService } from '@shop/payments/payments.service';
import { SettingsModule, type Vars, loadSettings } from '@shop/platform/config';
import { DatabaseModule, databaseSection } from '@shop/platform/database';
import { bindPort } from '@shop/platform/di';
import { HttpEdgeModule, httpSection } from '@shop/platform/http';
import { OrderSummariesModule } from '@shop/queries/order-summaries';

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
