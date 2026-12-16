import { type OnModuleDestroy } from '@nestjs/common';
import { type OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import type { WebSocketServer as WsServer } from 'ws';
import { boundedBroadcast } from '../../../../platform/ws';
import { OrdersConfig } from '../../orders.config';
import { OrdersFeed } from './orders.feed';

/** WebSocket adapter of the orders area: tells connected clients about each committed order. */
@WebSocketGateway({ path: '/ws/orders' })
export class OrdersGateway implements OnGatewayInit<WsServer>, OnModuleDestroy {
  private unsubscribe: () => void = () => {};
  dropped = 0;

  constructor(
    private readonly config: OrdersConfig,
    private readonly feed: OrdersFeed,
  ) {}

  /**
   * Nest calls this once the WebSocket server exists. A program that starts
   * this area without a WebSocket adapter never gets here, and then nothing
   * listens to the feed.
   */
  afterInit(server: WsServer): void {
    this.unsubscribe = this.feed.subscribe((order) => {
      // The WebSocket message is a DTO of its own: three fields, no token, no total.
      const text = JSON.stringify({ event: 'order.placed', data: { id: order.id, sku: order.sku, qty: order.qty } });
      this.dropped += boundedBroadcast(server.clients, text, this.config.wsMaxBufferedBytes).dropped;
    });
  }

  onModuleDestroy(): void {
    this.unsubscribe();
  }
}
