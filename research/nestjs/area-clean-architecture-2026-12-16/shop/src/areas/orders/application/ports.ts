import type { TransactionHandle } from '../../../kernel';
import type { NewOrder, Order } from '../domain/order';
import type { OrderView } from './order-view';

// What the use cases need from outside the area's rules and never from another
// area. Interfaces are enough: orders.module.ts builds each use case in a
// factory and names the adapter classes there, so no token is needed for these.

/** Runs work in one transaction: commits when it resolves, rolls back when it throws. */
export interface UnitOfWork {
  run<T>(work: (tx: TransactionHandle) => Promise<T>): Promise<T>;
}

/** The stored orders. */
export interface OrderRepository {
  add(tx: TransactionHandle, order: NewOrder): Promise<Order>;
  savePayment(tx: TransactionHandle, order: Order): Promise<void>;
  recent(limit: number): Promise<Order[]>;
}

/** Tells the rest of the system that an order was placed, as part of the caller's transaction. */
export interface OrderEventPublisher {
  orderPlaced(tx: TransactionHandle, order: Order): Promise<void>;
}

/** Tells this process that an order was committed. It must not throw. */
export interface OrderNotifier {
  committed(order: OrderView): void;
}
