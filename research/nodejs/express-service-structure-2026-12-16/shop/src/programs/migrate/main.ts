import { fileURLToPath } from 'node:url';
import { migrate } from '../../platform/db/migrate.ts';

// Admin command: applies migrations/ to the database named by DATABASE_URL.
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('migrate: DATABASE_URL: required, but not set');
  process.exit(1);
}
const dir = process.env.MIGRATIONS_DIR ?? fileURLToPath(new URL('../../../migrations', import.meta.url));
const applied = await migrate(url, dir, process.env.MIGRATIONS_SCHEMA ?? 'public');
console.log(`applied: [${applied.join(', ')}]`);
