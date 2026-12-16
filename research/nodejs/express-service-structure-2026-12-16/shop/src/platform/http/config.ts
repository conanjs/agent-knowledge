import { z } from 'zod';
import { env, section } from '../config/env.ts';

/** HTTP_* */
export const httpSection = section('HTTP_', {
  HOST: z.string().default('127.0.0.1'),
  PORT: env.int({ min: 1, max: 65535 }),
  MAX_BODY_BYTES: env.int({ default: 100_000, min: 1 }),
  SHUTDOWN_TIMEOUT_MS: env.int({ default: 10_000, min: 1 }),
});
