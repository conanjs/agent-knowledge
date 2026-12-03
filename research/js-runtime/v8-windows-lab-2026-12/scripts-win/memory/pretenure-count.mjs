// Runs pretenure.mjs in 10 fresh processes per setting and counts where its last object was allocated.
import { execFileSync } from 'node:child_process';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
for (const flags of [[], ['--no-allocation-site-pretenuring']]) {
  let old = 0;
  for (let i = 0; i < 10; i++) {
    const out = execFileSync(process.execPath, ['--allow-natives-syntax', ...flags, 'pretenure.mjs'], { encoding: 'utf8' });
    if (out.includes('young=false')) old++;
  }
  console.log(`${(flags.join(' ') || 'default (pretenuring on)').padEnd(34)} last object already in the old generation in ${old} of 10 runs`);
}
