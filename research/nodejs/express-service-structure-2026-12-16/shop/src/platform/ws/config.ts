import { env, section } from '../config/env.ts';

/** WS_* */
export const wsSection = section('WS_', {
  MAX_BUFFERED_BYTES: env.int({ default: 1_048_576, min: 1 }),
});
