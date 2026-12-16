import { Injectable } from '@nestjs/common';
import { Order } from '../entities/order.entity';

@Injectable()
export class OrdersRepository {
  private readonly rows: Order[] = [];
  insert(order: Omit<Order, 'id'>): Order {
    const row = { id: this.rows.length + 1, ...order };
    this.rows.push(row);
    return row;
  }
}
