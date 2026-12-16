import { z } from 'zod';
import { Secret, defineSection } from '../config';

export class DatabaseConfig {
  readonly host: string;
  readonly port: number;
  readonly name: string;
  readonly user: string;
  readonly password: Secret;
  readonly schema: string;
  readonly poolSize: number;
}

export const databaseSection = defineSection(
  DatabaseConfig,
  z.object({
    DB_HOST: z.string().min(1),
    DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
    DB_NAME: z.string().min(1),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().min(1),
    DB_SCHEMA: z.string().regex(/^[a-z_][a-z0-9_]*$/).default('public'),
    DB_POOL_SIZE: z.coerce.number().int().min(1).max(50).default(5),
  }),
  (e) => ({
    host: e.DB_HOST,
    port: e.DB_PORT,
    name: e.DB_NAME,
    user: e.DB_USER,
    password: new Secret(e.DB_PASSWORD),
    schema: e.DB_SCHEMA,
    poolSize: e.DB_POOL_SIZE,
  }),
);
