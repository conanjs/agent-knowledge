import type { Sku } from '../../../kernel';
import { type OrderLimits, assertQuantity, priceOrder } from '../domain/order';
import type { PaymentGateway, StockReserver } from '../orders.ports';
import { type OrderView, toOrderView } from './order-view';
import type { OrderEventPublisher, OrderNotifier, OrderRepository, UnitOfWork } from './ports';

export interface PlaceOrderInput {
  readonly sku: Sku;
  readonly qty: number;
}

/**
 * Use case: place an order. A plain class: no decorator, no import of a
 * package. Everything outside the rules reaches it through a port.
 */
export class PlaceOrder {
  constructor(
    private readonly limits: OrderLimits,
    private readonly unitOfWork: UnitOfWork,
    private readonly orders: OrderRepository,
    private readonly stock: StockReserver,
    private readonly payments: PaymentGateway,
    private readonly events: OrderEventPublisher,
    private readonly notifier: OrderNotifier,
  ) {}

  /**
   * Stock, the order row, the payment token and the event are written in one
   * transaction, which this method opens through its port and passes on.
   */
  async execute(input: PlaceOrderInput): Promise<OrderView> {
    assertQuantity(input.qty, this.limits);
    const placed = await this.unitOfWork.run(async (tx) => {
      const { unitPriceCents } = await this.stock.take(tx, input.sku, input.qty);
      const order = await this.orders.add(tx, priceOrder(input.sku, input.qty, unitPriceCents));
      const { token } = await this.payments.authorize(order.total, order.paymentKey);
      order.recordPayment(token);
      await this.orders.savePayment(tx, order);
      await this.events.orderPlaced(tx, order);
      return toOrderView(order);
    });
    this.notifier.committed(placed); // after the commit
    return placed;
  }
}
