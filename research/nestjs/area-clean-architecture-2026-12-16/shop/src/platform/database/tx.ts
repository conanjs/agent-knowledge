import type { DataSource, EntityManager } from 'typeorm';
import type { TransactionHandle } from '../../kernel';

/**
 * The entity manager of an open transaction. The pool's own manager
 * (dataSource.manager) has the same members, so without the brand TypeScript,
 * whose types are structural, would accept either one. The brand is the
 * kernel's TransactionHandle: every Tx is one, so code that may not name
 * TypeORM (a use case) can hold a transaction and pass it on.
 */
export type Tx = EntityManager & TransactionHandle;

/** Opens a transaction, hands its manager to the work, commits when it resolves and rolls back when it throws. */
export function inTransaction<T>(dataSource: DataSource, work: (tx: Tx) => Promise<T>): Promise<T> {
  return dataSource.transaction((manager) => work(manager as Tx));
}

/** The one place where a handle becomes a Tx again. Only inTransaction() makes handles, so the cast is safe. */
export function asTx(handle: TransactionHandle): Tx {
  return handle as Tx;
}
