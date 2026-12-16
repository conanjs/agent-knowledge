import { z } from 'zod';
import { env, section } from '../config/env.ts';

/** REDIS_* */
export const redisSection = section('REDIS_', {
  URL: z.url({ protocol: /^rediss?$/ }),
  BLOCK_MS: env.int({ default: 1000, min: 1 }),
});
