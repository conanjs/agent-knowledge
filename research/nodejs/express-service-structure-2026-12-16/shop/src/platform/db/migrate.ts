import { runner } from 'node-pg-migrate';

/**
 * Applies the one migration history of the one database. `schema` is for tests that isolate themselves.
 * `lock`: node-pg-migrate takes one advisory lock per database; 'wait' queues a second migrator, 'fail' (the
 * library's default) makes it throw.
 */
export async function migrate(databaseUrl: string, dir: string, schema = 'public', lock: 'wait' | 'fail' = 'wait'): Promise<string[]> {
  const applied = await runner({
    databaseUrl,
    dir,
    direction: 'up',
    migrationsTable: 'schema_migrations',
    schema,
    createSchema: schema !== 'public',
    advisoryLockMode: lock,
    log: () => {},
  });
  return applied.map((m) => m.name);
}
