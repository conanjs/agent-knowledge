import { z } from 'zod';
import { defineSection } from '../config';

export class HttpConfig {
  readonly host: string;
  readonly port: number;
  readonly bodyLimitBytes: number;
}

export const httpSection = defineSection(
  HttpConfig,
  z.object({
    HTTP_HOST: z.string().min(1).default('127.0.0.1'),
    HTTP_PORT: z.coerce.number().int().min(1).max(65535),
    HTTP_BODY_LIMIT_BYTES: z.coerce.number().int().min(64).max(10_485_760).default(16_384),
  }),
  (e) => ({ host: e.HTTP_HOST, port: e.HTTP_PORT, bodyLimitBytes: e.HTTP_BODY_LIMIT_BYTES }),
);
