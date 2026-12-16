// S1: the three layouts, and what each boundary mechanism refuses and when.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { BIN, LAB, report, spawnSync } from './lib.mjs';

const r = report('s1-layout', 'S1 Layout: layer folders, area folders by convention, area folders a tool checks');
const tsc = (label, args, opts) => r.run(`tsc ${label}`, [...BIN.tsc, ...args], opts);
const eslint = (label, args) => r.run(`eslint ${label}`, [...BIN.eslint, ...args]);
const depcruise = (label, args) => r.run(`depcruise ${label}`, [...BIN.depcruise, ...args, '--config', '.dependency-cruiser.cjs']);
const firstError = (text) => text.split('\n').filter((l) => /^\w*Error|code: '/.test(l.trim())).slice(0, 2).join('\n');
const walk = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));

r.h('S1.1 (a) folders by technical layer: alt/layers');
const layerFiles = walk(join(LAB, 'alt/layers/src'));
const mentions = (word) => layerFiles.filter((f) => new RegExp(word, 'i').test(readFileSync(f, 'utf8'))).map((f) => f.slice(LAB.length + 1).replaceAll('\\', '/'));
r.log(`files that mention stock or inventory: ${mentions('stock|inventory').length} of ${layerFiles.length}`);
r.log(mentions('stock|inventory').map((f) => `  ${f}`).join('\n'));
tsc('-p alt/layers', ['-p', 'alt/layers']);
r.run('node alt/layers/src/main.ts', ['alt/layers/src/main.ts']);

r.h('S1.2 (b) one folder per business area, boundaries by convention: alt/convention');
tsc('-p alt/convention   # a deep import, a test reaching into internal/, two import cycles', ['-p', 'alt/convention']);
r.run('node alt/convention/src/main.ts   # orders <-> inventory cycle, each name used only inside a function', ['alt/convention/src/main.ts']);
r.run('node alt/convention/src/main-eager-cycle.ts   # pricing <-> promotions cycle, names used while the modules load', ['alt/convention/src/main-eager-cycle.ts'], { max: 6 });

r.h('S1.3 (c) the same tree under ESLint no-restricted-imports (eslint.config.mjs)');
eslint('alt/convention', ['alt/convention']);

r.h('S1.4 (c) the same tree under dependency-cruiser (.dependency-cruiser.cjs)');
depcruise('alt/convention/src alt/convention/tests', ['alt/convention/src', 'alt/convention/tests']);

r.h('S1.5 (c) TypeScript project references: alt/references');
tsc('-b alt/references   # kernel <- inventory, kernel <- orders, all <- app', ['-b', 'alt/references', '--force']);
tsc('-b alt/references/orders/tsconfig.unreferenced.json   # orders imports inventory without listing it under "references"', ['-b', 'alt/references/orders/tsconfig.unreferenced.json', '--force']);
tsc('-b alt/references/orders/tsconfig.deep.json   # inventory listed; orders imports inventory/src/internal/stock-repo.ts', ['-b', 'alt/references/orders/tsconfig.deep.json', '--force']);
tsc('-b alt/references/cycle-a   # cycle-a references cycle-b and cycle-b references cycle-a', ['-b', 'alt/references/cycle-a', '--force']);

r.h('S1.6 (c) workspace packages with an exports map: alt/packages');
for (const p of ['kernel', 'inventory', 'orders', 'app']) tsc(`-p alt/packages/${p}`, ['-p', `alt/packages/${p}`]);
r.run('node alt/packages/app/src/main.ts', ['alt/packages/app/src/main.ts']);
r.log('\n-- a subpath the exports map of @alt/inventory does not list (app/src/deep.bad.ts)');
tsc('-p alt/packages/app/tsconfig.bad.json', ['-p', 'alt/packages/app/tsconfig.bad.json']);
r.run('node alt/packages/app/src/deep.bad.ts', ['alt/packages/app/src/deep.bad.ts'], { filter: firstError });
r.log('\n-- a package that is not in dependencies (orders/src/undeclared.bad.ts), and a relative path that leaves the package (orders/src/relative.bad.ts)');
tsc('-p alt/packages/orders/tsconfig.bad.json   # both files are in this project', ['-p', 'alt/packages/orders/tsconfig.bad.json']);
r.run('node alt/packages/orders/src/undeclared.bad.ts', ['alt/packages/orders/src/undeclared.bad.ts'], { filter: firstError });
r.run('node alt/packages/orders/src/relative.bad.ts', ['alt/packages/orders/src/relative.bad.ts']);
r.log('\n-- two workspace packages that depend on each other (alt/packages-cycle, a workspace of its own)');
for (const d of ['', 'a/', 'b/']) rmSync(join(LAB, `alt/packages-cycle/${d}node_modules`), { recursive: true, force: true }); // a real install, not the up-to-date shortcut
r.sh('pnpm install --offline', { cwd: join(LAB, 'alt/packages-cycle'), label: 'pnpm install --offline   # in alt/packages-cycle', filter: (t) => t.split('\n').filter((l) => /cyclic|WARN|ERR|Done/i.test(l)).join('\n') });
r.run('node alt/packages-cycle/a/a.ts', ['alt/packages-cycle/a/a.ts'], { max: 4 });

r.h('S1.7 the service: shop/ (one package, area folders, internal/ private by the two checks)');
tsc('-p shop/tsconfig.json', ['-p', 'shop/tsconfig.json']);
eslint('shop/src shop/tests shop/lab', ['shop/src', 'shop/tests', 'shop/lab']);
depcruise('shop/src shop/tests', ['shop/src', 'shop/tests']);

r.h('S1.8 who imports whom in shop/src (from the dependency-cruiser graph; folders, not files; test files left out)');
const graph = JSON.parse(spawnSync(process.execPath, [...BIN.depcruise, 'shop/src', '--config', '.dependency-cruiser.cjs', '--output-type', 'json'], { cwd: LAB, encoding: 'utf8', maxBuffer: 1 << 26 }).stdout);
const unit = (p) => {
  const m = /^shop\/src\/(programs\/[^/]+|platform\/[^/]+|[^/]+)\//.exec(p);
  return m ? m[1] : /node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/.exec(p)?.[1] && `npm:${/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/.exec(p)[1]}`;
};
const edges = new Map();
for (const mod of graph.modules) {
  if (/\.test\.ts$/.test(mod.source)) continue;
  const from = unit(mod.source);
  if (!from || from.startsWith('npm:')) continue;
  for (const dep of mod.dependencies) {
    const to = dep.coreModule ? undefined : unit(dep.resolved);
    if (to && to !== from) (edges.get(from) ?? edges.set(from, new Set()).get(from)).add(to);
  }
}
for (const [from, to] of [...edges].sort()) r.log(`${from.padEnd(18)} -> ${[...to].sort().join(' ')}`);

r.h('S1.9 what each program reaches (transitively), from the same graph');
const byName = new Map(graph.modules.map((m) => [m.source, m]));
for (const entry of ['shop/src/programs/api/main.ts', 'shop/src/programs/worker/main.ts']) {
  const seen = new Set();
  const stack = [entry];
  while (stack.length) {
    const cur = stack.pop();
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const dep of byName.get(cur)?.dependencies ?? []) stack.push(dep.resolved);
  }
  const local = [...seen].filter((s) => s.startsWith('shop/src/'));
  const npm = [...new Set([...seen].map(unit).filter((u) => u?.startsWith('npm:')).map((u) => u.slice(4)))].filter((n) => !n.startsWith('@types/')).sort();
  r.log(`${entry}: ${local.length} local modules; npm packages: ${npm.join(', ')}`);
  r.log(`  reaches express: ${npm.includes('express')}   ws: ${npm.includes('ws')}   redis: ${npm.includes('redis')}`);
}
r.log('\n-- control: the same "reaches no HTTP library" rule with the api program as the entry file (alt/reachable-check.cjs)');
r.run('depcruise shop/src --config alt/reachable-check.cjs', [...BIN.depcruise, 'shop/src', '--config', 'alt/reachable-check.cjs'], { max: 8 });

r.h('S1.10 the lint tooling and TypeScript 7: ESLint + typescript-eslint in a package whose only TypeScript is 7.0.2 (alt/lint-ts7)');
r.run('eslint src   # in alt/lint-ts7', [join(LAB, 'alt/lint-ts7/node_modules/eslint/bin/eslint.js'), 'src'], { cwd: join(LAB, 'alt/lint-ts7'), max: 9 });
r.done();
