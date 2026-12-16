import { z } from 'zod';
import { defineSection } from '../config';

export class RedisConfig {
  readonly url: string;
  readonly stream: string;
}

export const redisSection = defineSection(
  RedisConfig,
  z.object({
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    REDIS_STREAM: z.string().min(1).default('shop.events'),
  }),
  (e) => ({ url: e.REDIS_URL, stream: e.REDIS_STREAM }),
);
