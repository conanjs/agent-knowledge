import type { DataSource, EntityManager } from 'typeorm';

declare const inTransactionBrand: unique symbol;

/**
 * The entity manager of an open transaction. The pool's own manager
 * (dataSource.manager) has the same members, so without the brand TypeScript,
 * whose types are structural, would accept either one.
 */
export type Tx = EntityManager & { readonly [inTransactionBrand]: true };

/** Opens a transaction, hands its manager to the work, commits when it resolves and rolls back when it throws. */
export function inTransaction<T>(dataSource: DataSource, work: (tx: Tx) => Promise<T>): Promise<T> {
  return dataSource.transaction((manager) => work(manager as Tx));
}
