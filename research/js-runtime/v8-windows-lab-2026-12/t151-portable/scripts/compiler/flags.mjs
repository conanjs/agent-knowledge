// Run: node flags.mjs   (prints the defaults of the tiering flags in this build, from `node --v8-options`)
import { spawnSync } from 'node:child_process';
const text = spawnSync(process.execPath, ['--v8-options'], { encoding: 'utf8' }).stdout;
const names = ['sparkplug', 'maglev', 'turbofan', 'turboshaft', 'concurrent-recompilation', 'concurrent-sparkplug',
  'baseline-batch-compilation', 'lazy-feedback-allocation', 'invocation-count-for-feedback-allocation',
  'invocation-count-for-maglev', 'invocation-count-for-turbofan', 'minimum-invocations-after-ic-update',
  'max-optimized-bytecode-size', 'use-osr', 'maglev-osr', 'osr-from-maglev', 'invocation-count-for-osr',
  'invocation-count-for-maglev-osr', 'max-valid-polymorphic-map-count', 'turbo-inlining', 'maglev-inlining',
  'polymorphic-inlining', 'max-inlined-bytecode-size', 'max-inlined-bytecode-size-small',
  'max-inlined-bytecode-size-cumulative', 'max-maglev-inlined-bytecode-size', 'turbo-inline-array-builtins',
  'turbo-escape', 'maglev-escape-analysis'];
for (const n of names) {
  const m = text.match(new RegExp(`\\n  --${n} \\(.*\\)\\r?\\n\\s+type: \\w+  default: (\\S+)`));
  console.log(m ? m[1] : `--${n}: not found`);
}
for (const n of ['max-deopt-count', 'trace-ic', 'log-ic', 'trace-deopt', 'trace-opt', 'trace-osr', 'trace-turbo-inlining'])
  console.log(`--${n} exists: ${text.includes(`\n  --${n} (`)}`);
