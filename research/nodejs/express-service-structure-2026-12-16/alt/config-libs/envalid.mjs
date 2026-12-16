import { cleanEnv, num, port, url } from 'envalid';
import { brokenEnv } from './broken-env.mjs';

// The default reporter: prints and exits.
cleanEnv(brokenEnv, { HTTP_PORT: port(), DATABASE_URL: url(), DATABASE_POOL_MAX: num({ default: 10 }), PAYMENTS_PROVIDER_URL: url() });
console.log('not reached');
