declare const transactionBrand: unique symbol;

/**
 * An open transaction, as code that knows no database sees it: a value with no
 * members, which can only be passed on. platform/database gives it its real type.
 */
export interface TransactionHandle {
  readonly [transactionBrand]: true;
}
