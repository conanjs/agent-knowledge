// Runs every scenario in order. Each one writes out/<name>.txt.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
for (const name of ['versions', 's1-layout', 's2-rules', 's3-express', 's4-edges', 's5-messaging', 's6-config', 's7-tests-build']) {
  console.log(`\n######## ${name}`);
  const { status } = spawnSync(process.execPath, [join(here, `${name}.mjs`)], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`${name}: ${status === 0 ? `wrote out/${name}.txt` : `FAILED (exit ${status})`}`);
}
