import { cents, parseSku } from '../../../../kernel';
import { type NewOrder, Order } from '../../domain/order';
import type { OrderRow } from './order.row';

/** Row to domain object. The kernel's parsers run again: a row is data from outside. */
export function toOrder(row: OrderRow): Order {
  return new Order(row.id, parseSku(row.sku), row.qty, cents(row.totalCents), row.paymentToken);
}

/** A new order to the columns of its row; the database adds the id. */
export function toNewRow(order: NewOrder): Omit<OrderRow, 'id'> {
  return { sku: order.sku, qty: order.qty, totalCents: order.total, paymentToken: null };
}
