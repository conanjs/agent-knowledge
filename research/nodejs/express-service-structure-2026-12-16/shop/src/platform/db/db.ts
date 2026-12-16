import pg from 'pg';

type Result = { rows: any[]; rowCount: number | null };

/** Anything that can run one statement: the pool or a transaction. */
export type Db = { query(text: string, values?: unknown[]): Promise<Result> };

declare const insideTransaction: unique symbol;
/** A connection between BEGIN and COMMIT. Only inTx makes one, so a Pool is not assignable to it. */
export type Tx = Db & { readonly [insideTransaction]: true };

export type Pool = Db & {
  inTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  end(): Promise<void>;
  /** Statements sent since the pool was opened, BEGIN and COMMIT included. */
  readonly stats: { statements: number; waitingMs: number };
};

export type PoolOptions = { max?: number; schema?: string };

export function openPool(url: string, options: PoolOptions = {}): Pool {
  const pool = new pg.Pool({
    connectionString: url,
    max: options.max ?? 10,
    // a schema per test file: every connection of this pool sees only that schema
    options: options.schema ? `-c search_path=${options.schema}` : undefined,
  });
  const stats = { statements: 0, waitingMs: 0 };
  return {
    stats,
    query(text, values) {
      stats.statements++;
      return pool.query(text, values as any[]);
    },
    async inTx(fn) {
      const waitFrom = performance.now();
      const client = await pool.connect();
      stats.waitingMs += performance.now() - waitFrom;
      const tx = {
        query(text: string, values?: unknown[]) {
          stats.statements++;
          return client.query(text, values as any[]);
        },
      } as unknown as Tx;
      try {
        await tx.query('BEGIN');
        const result = await fn(tx);
        await tx.query('COMMIT');
        return result;
      } catch (err) {
        await tx.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    end: () => pool.end(),
  };
}
