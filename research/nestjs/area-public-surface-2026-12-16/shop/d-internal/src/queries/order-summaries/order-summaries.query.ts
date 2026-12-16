import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface OrderSummary {
  readonly orderId: number;
  readonly sku: string;
  readonly name: string;
  readonly qty: number;
  readonly inStock: number;
}

/** Read model for the "recent orders" screen: one read-only statement over two areas' tables. It imports no area. */
@Injectable()
export class OrderSummariesQuery {
  constructor(private readonly dataSource: DataSource) {}

  recent(limit: number): Promise<OrderSummary[]> {
    return this.dataSource.query<OrderSummary[]>(
      `SELECT o.id AS "orderId", o.sku, s.name, o.qty, s.on_hand AS "inStock"
         FROM orders o JOIN stock s ON s.sku = o.sku
        ORDER BY o.id
        LIMIT $1`,
      [limit],
    );
  }
}
