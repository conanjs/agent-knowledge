// The orders area's public surface. Everything else in this folder is private to it.
export { OrdersModule } from './orders.module';
export { OrdersService, type PlaceOrder } from './orders.service';
export { PaymentGateway, StockReserver } from './orders.ports';
export { OrdersConfig, ordersSection } from './orders.config';
