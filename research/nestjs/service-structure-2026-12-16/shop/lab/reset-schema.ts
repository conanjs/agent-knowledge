// Drops, migrates and seeds one schema: `node dist-lab/lab/reset-schema.js <schema>`. Used for the shared-schema test run.
import { labVars, resetDatabase } from './common';

resetDatabase({ ...labVars, DB_SCHEMA: process.argv[2] ?? 'public' }).then(
  (applied) => console.log(`schema ${process.argv[2] ?? 'public'}: ${applied.length} migrations applied, 2 products inserted`),
  (e) => { console.error(e); process.exit(1); },
);
