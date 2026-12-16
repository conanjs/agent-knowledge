import { Injectable, Logger } from '@nestjs/common';
import type { OrderView } from '../../application/order-view';
import type { OrderNotifier } from '../../application/ports';

/**
 * In-process notice that an order was committed: the use case calls
 * committed() through its OrderNotifier port, the WebSocket gateway
 * subscribes. The order is already committed, so a listener that throws is
 * logged and never fails the use case.
 */
@Injectable()
export class OrdersFeed implements OrderNotifier {
  private readonly logger = new Logger(OrdersFeed.name);
  private readonly listeners = new Set<(order: OrderView) => void>();

  subscribe(listener: (order: OrderView) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  committed(order: OrderView): void {
    for (const listener of this.listeners) {
      try {
        listener(order);
      } catch (error) {
        this.logger.error(`a listener failed for order ${order.id}: ${String(error)}`);
      }
    }
  }
}
