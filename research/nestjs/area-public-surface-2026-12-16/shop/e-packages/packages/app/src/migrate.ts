import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { migrations } from './migrations';
import { ConfigError, type Vars, loadSettings } from '@shop/platform/config';
import { DatabaseConfig, connectionOptions, databaseSection } from '@shop/platform/database';

/** Applies the pending migrations of the one history and returns their names. */
export async function migrate(vars: Vars): Promise<string[]> {
  const config = loadSettings(vars, [databaseSection]).get(DatabaseConfig);
  const dataSource = new DataSource({ ...connectionOptions(config), migrations });
  await dataSource.initialize();
  try {
    return (await dataSource.runMigrations()).map((m) => m.name);
  } finally {
    await dataSource.destroy();
  }
}

/** Entry point of the admin command: `node dist/migrate.js`. */
if (require.main === module) {
  migrate(process.env).then(
    (names) => console.log(names.length ? `applied: ${names.join(', ')}` : 'nothing to apply'),
    (error: unknown) => {
      console.error(error instanceof ConfigError ? error.message : error);
      process.exit(1);
    },
  );
}
