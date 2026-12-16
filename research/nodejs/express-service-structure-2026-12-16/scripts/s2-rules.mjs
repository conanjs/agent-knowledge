// S2: the six rules of the modular monolith, each with the alternative that breaks.
// Rule 1 (public surface) is in out/s1-layout.txt (S1.2 to S1.4, S1.7).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BIN, SHOP, report } from './lib.mjs';

const r = report('s2-rules', 'S2 The rules between business areas: what the compiler refuses, what only a run shows');

r.h('S2.0 what TypeScript refuses (shop/lab/variants: three files that must not compile)');
r.run('tsc -p shop/lab/variants', [...BIN.tsc, '-p', 'shop/lab/variants']);

r.h('S2.0b rule 3: the shared kernel');
const kernel = readFileSync(join(SHOP, 'src/kernel/kernel.ts'), 'utf8');
r.log(`shop/src/kernel/kernel.ts: ${kernel.trimEnd().split('\n').length} lines, ${(kernel.match(/^import /gm) ?? []).length} imports, exports: ${[...kernel.matchAll(/^export (?:type|const|function) (\w+)/gm)].map((m) => m[1]).join(', ')}`);

r.h('the run (shop/lab/s2-rules.ts; PostgreSQL 17 on 127.0.0.1:56500)');
r.run('node shop/lab/s2-rules.ts', ['lab/s2-rules.ts'], { cwd: SHOP });
r.done();
