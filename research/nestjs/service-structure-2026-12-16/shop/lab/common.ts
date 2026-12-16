import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { migrate } from '../src/migrate';
import { loadSettings } from '../src/platform/config';
import { DatabaseConfig, connectionOptions, databaseSection } from '../src/platform/database';

// Lab addresses: every listener is on 127.0.0.1, inside 56550-56599.
export const PORTS = { postgres: 56550, redis: 56551, api: 56560, provider: 56561, api2: 56562, ws: 56563 } as const;

export const labVars: Record<string, string> = {
  DB_HOST: '127.0.0.1',
  DB_PORT: String(PORTS.postgres),
  DB_NAME: 'shop',
  DB_USER: 'postgres',
  DB_PASSWORD: 'lab-only-password',
  HTTP_PORT: String(PORTS.api),
  PAYMENTS_PROVIDER_URL: `http://127.0.0.1:${PORTS.provider}`,
  PAYMENTS_API_KEY: 'sk_test_lab_only_key',
  REDIS_URL: `redis://127.0.0.1:${PORTS.redis}`,
};

export function title(id: string, text: string): void {
  console.log(`\n## ${id}: ${text}`);
}

export async function versions(): Promise<void> {
  // Read by path: typeorm's "exports" map does not let require() reach its package.json.
  const modules = join(__dirname, '..', '..', 'node_modules');
  const v = (name: string): string =>
    (JSON.parse(readFileSync(join(modules, ...name.split('/'), 'package.json'), 'utf8')) as { version: string }).version;
  const names = ['@nestjs/core', '@nestjs/typeorm', 'typeorm', 'pg', 'ioredis', 'ws', 'class-validator', 'zod', 'typescript'];
  console.log(`# node ${process.version} ${process.platform}/${process.arch}; ` + names.map((n) => `${n} ${v(n)}`).join('; '));
}

export async function openDataSource(vars: Record<string, string> = labVars): Promise<DataSource> {
  const cfg = loadSettings(vars, [databaseSection]).get(DatabaseConfig);
  return new DataSource(connectionOptions(cfg)).initialize();
}

/** Drops and recreates the schema, applies the migrations and seeds two products. */
export async function resetDatabase(vars: Record<string, string> = labVars): Promise<string[]> {
  const schema = vars.DB_SCHEMA ?? 'public';
  const admin = await openDataSource({ ...vars, DB_SCHEMA: 'public' });
  await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await admin.destroy();
  const applied = await migrate(vars);
  const ds = await openDataSource(vars);
  await ds.query(`INSERT INTO stock (sku, name, on_hand, unit_price_cents) VALUES ('pen', 'Pen', 10, 150), ('ink', 'Ink', 4, 700)`);
  await ds.destroy();
  return applied;
}

export async function state(ds: DataSource): Promise<string> {
  const [{ orders }] = await ds.query(`SELECT count(*)::int AS orders FROM orders`);
  const [{ on_hand }] = await ds.query(`SELECT on_hand FROM stock WHERE sku = 'pen'`);
  const [{ outbox }] = await ds.query(`SELECT count(*)::int AS outbox FROM outbox`);
  return `orders=${orders} pen_in_stock=${on_hand} outbox=${outbox}`;
}

export function errorLine(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message.split('\n')[0]}`;
  return String(error);
}
