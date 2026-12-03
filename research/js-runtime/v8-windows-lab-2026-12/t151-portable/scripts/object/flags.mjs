// Which flags does this build have, and with which defaults? Reads `node --v8-options`.
import { execFileSync } from 'node:child_process';
const text = execFileSync(process.execPath, ['--v8-options'], { encoding: 'utf8' });
for (const flag of ['trace-generalization', 'trace-normalization', 'trace-elements-transitions', 'trace-maps', 'fast-properties-soft-limit', 'max-fast-properties', 'unbox-double-arrays', 'string-slices', 'expose-gc']) {
  const m = text.match(new RegExp(`^  --${flag} \\(.*\\)\\r?\\n\\s+type: \\S+  default: (.*)$`, 'm'));
  console.log(`--${flag}`.padEnd(30), m ? `present, default ${m[1]}` : 'absent');
}
