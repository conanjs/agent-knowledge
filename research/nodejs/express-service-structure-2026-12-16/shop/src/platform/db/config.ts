import { env, section } from '../config/env.ts';

/** DATABASE_* */
export const databaseSection = section('DATABASE_', {
  URL: env.secret(),
  POOL_MAX: env.int({ default: 10, min: 1 }),
});
