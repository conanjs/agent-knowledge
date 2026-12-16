import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openPool } from '../../src/platform/db/db.ts';
import type { Pool } from '../../src/platform/db/db.ts';
import { migrate } from '../../src/platform/db/migrate.ts';

export const MIGRATIONS = fileURLToPath(new URL('../../migrations', import.meta.url));
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:lab@127.0.0.1:56500/shop';

/**
 * A schema of its own for one test file: the migrations run into it, and every connection of
 * the returned pool has it as search_path. Test files can then run in parallel on one database.
 */
export async function freshSchema(): Promise<{ pool: Pool; schema: string; drop(): Promise<void> }> {
  const schema = `t_${randomBytes(6).toString('hex')}`;
  await migrate(TEST_DATABASE_URL, MIGRATIONS, schema);
  const pool = openPool(TEST_DATABASE_URL, { schema, max: 4 });
  return {
    pool,
    schema,
    async drop() {
      await pool.query(`DROP SCHEMA ${schema} CASCADE`);
      await pool.end();
    },
  };
}

export async function seed(pool: Pool): Promise<void> {
  await pool.query('TRUNCATE orders, outbox, sales, processed_events, products RESTART IDENTITY CASCADE');
  await pool.query("INSERT INTO products (sku, name, in_stock) VALUES ('pen', 'Pen', 10), ('cup', 'Cup', 5)");
}
