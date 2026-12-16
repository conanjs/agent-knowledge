import { Injectable, Logger } from '@nestjs/common';
import type { OrderEntity } from './order.entity';

/**
 * In-process notice that an order was committed. The WebSocket gateway
 * listens to it. The order is already committed when publish() runs, so a
 * listener that throws is logged and never fails the use case.
 */
@Injectable()
export class OrdersFeed {
  private readonly logger = new Logger(OrdersFeed.name);
  private readonly listeners = new Set<(order: OrderEntity) => void>();

  subscribe(listener: (order: OrderEntity) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(order: OrderEntity): void {
    for (const listener of this.listeners) {
      try {
        listener(order);
      } catch (error) {
        this.logger.error(`a listener failed for order ${order.id}: ${String(error)}`);
      }
    }
  }
}
