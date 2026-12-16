import convict from 'convict';
import { brokenEnv } from './broken-env.mjs';

const isUrl = (v) => {
  if (!URL.canParse(String(v))) throw new Error('must be a URL');
};
const config = convict(
  {
    httpPort: { format: 'port', default: null, env: 'HTTP_PORT' },
    databaseUrl: { format: isUrl, default: null, env: 'DATABASE_URL' },
    poolMax: { format: 'nat', default: 10, env: 'DATABASE_POOL_MAX' },
    providerUrl: { format: isUrl, default: null, env: 'PAYMENTS_PROVIDER_URL' },
  },
  { env: brokenEnv, args: [] },
);
try {
  config.validate({ allowed: 'strict' });
} catch (err) {
  console.error(err.message);
  console.error(`problems reported: ${err.message.split('\n').length}`);
  process.exit(1);
}
