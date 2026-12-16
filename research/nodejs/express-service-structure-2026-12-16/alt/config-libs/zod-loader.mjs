import { z } from 'zod';
import { env, loadConfig, section } from '../../shop/src/platform/config/env.ts';
import { brokenEnv } from './broken-env.mjs';

try {
  loadConfig(brokenEnv, {
    http: section('HTTP_', { PORT: env.int({ min: 1, max: 65535 }) }),
    database: section('DATABASE_', { URL: z.string().min(1), POOL_MAX: env.int({ default: 10, min: 1 }) }),
    payments: section('PAYMENTS_', { PROVIDER_URL: env.url() }),
  });
} catch (err) {
  console.error(err.message);
  console.error(`problems reported: ${err.problems.length}`);
  process.exit(1);
}
