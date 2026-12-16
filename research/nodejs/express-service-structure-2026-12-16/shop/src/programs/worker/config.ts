import { z } from 'zod';
import { env, loadConfig, section } from '../../platform/config/env.ts';
import { databaseSection } from '../../platform/db/config.ts';
import { redisSection } from '../../platform/redis/config.ts';

const ROLES = ['relay', 'consumer', 'jobs'] as const;

/** WORKER_* : owned by the worker program itself. */
const workerSection = section('WORKER_', {
  NAME: z.string().default('worker-1'),
  ROLES: z
    .string()
    .default(ROLES.join(','))
    .transform((s) => s.split(','))
    .pipe(z.array(z.enum(ROLES, { error: (i) => `unknown role "${String(i.input)}" (want ${ROLES.join(', ')})` }))),
  RELAY_INTERVAL_MS: env.int({ default: 200, min: 1 }),
  JOB_INTERVAL_MS: env.int({ default: 60_000, min: 1 }),
  LOW_STOCK: env.int({ default: 5 }),
});

/** The worker asks for no HTTP_, WS_, ORDERS_ or PAYMENTS_ variable: it composes none of those. */
export const loadWorkerConfig = (vars: Record<string, string | undefined>) =>
  loadConfig(vars, { worker: workerSection, database: databaseSection, redis: redisSection });
