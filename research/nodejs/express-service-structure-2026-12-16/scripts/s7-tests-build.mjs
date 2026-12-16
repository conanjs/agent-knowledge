// S7: tests, build output and package settings.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BIN, LAB, PG_URL, PORT, SHOP, http, report, start } from './lib.mjs';

const r = report('s7-tests-build', 'S7 Tests, the build output, module settings, aliases, engines, the lockfile, and the test runner');
const tsc = (label, args, opts) => r.run(`tsc ${label}`, [...BIN.tsc, ...args], opts);
const tests = (t) => t.split('\n').filter((l) => /^[✔✖] |^ℹ (tests|pass|fail) /.test(l.trim())).filter((l, i, a) => a.indexOf(l) === i).join('\n');
const files = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1).replaceAll('\\', '/')) : []);
const firstError = (t) => t.split('\n').filter((l) => /Error/.test(l)).slice(0, 1).join('\n');
const timed = (label, argv, opts) => {
  const t0 = performance.now();
  const res = r.run(label, argv, opts);
  r.log(`wall time ${Math.round(performance.now() - t0)} ms (one run on one machine)`);
  return res;
};

r.h('S7.1 unit tests beside the code they test, run from source by node --test');
r.log(`test files under shop/src: ${files(join(SHOP, 'src')).filter((f) => f.endsWith('.test.ts')).join(', ')}`);
r.run('node --test "src/**/*.test.ts"   # in shop/', ['--test', 'src/**/*.test.ts'], { cwd: SHOP, filter: tests });

r.h('S7.2 the build: tsconfig.build.json excludes the tests; the same build without the exclude');
for (const d of ['dist', 'dist-all']) rmSync(join(SHOP, d), { recursive: true, force: true });
tsc('-p shop/tsconfig.build.json', ['-p', 'shop/tsconfig.build.json']);
tsc('-p shop/lab/tsconfig.build-all.json   # "exclude": []', ['-p', 'shop/lab/tsconfig.build-all.json']);
for (const d of ['dist', 'dist-all']) {
  const all = files(join(SHOP, d));
  r.log(`shop/${d}: ${all.length} files, test files: ${all.filter((f) => f.includes('.test.')).length}${all.some((f) => f.includes('.test.')) ? ` (${all.filter((f) => f.includes('.test.')).join(', ')})` : ''}`);
}
r.log(`shop/dist top level: ${readdirSync(join(SHOP, 'dist')).join(' ')}`);
r.log(`an import in shop/src/programs/api/main.ts : ${readFileSync(join(SHOP, 'src/programs/api/main.ts'), 'utf8').split('\n').find((l) => l.includes("'./app."))}`);
r.log(`the same line in shop/dist/programs/api/main.js: ${readFileSync(join(SHOP, 'dist/programs/api/main.js'), 'utf8').split('\n').find((l) => l.includes("'./app."))}`);
const api = start(join(SHOP, 'dist/programs/api/main.js'), { DATABASE_URL: PG_URL, HTTP_PORT: String(PORT.api), PAYMENTS_PROVIDER_URL: 'http://127.0.0.1:56511', PAYMENTS_API_KEY: 'sk_test_lab' });
await api.waitFor('api listening');
const health = await http('GET', `http://127.0.0.1:${PORT.api}/healthz`);
r.log(`$ node dist/programs/api/main.js   # the built program\nGET /healthz -> ${health.status} ${health.text}; stopped with exit code ${await api.stop()}`);
rmSync(join(SHOP, 'dist-all'), { recursive: true, force: true });

r.h('S7.3 tests that need the database: one schema per test file (shop/tests/integration, shop/tests/support/test-db.ts)');
r.run('node --test "tests/integration/*.test.ts"   # two files, in parallel', ['--test', 'tests/integration/*.test.ts'], { cwd: SHOP, filter: tests });
r.log('\n-- the alternative: two test files on the same tables (shop/lab/shared-db)');
r.run('node --test lab/shared-db/a.test.ts lab/shared-db/b.test.ts   # in parallel, the default', ['--test', 'lab/shared-db/a.test.ts', 'lab/shared-db/b.test.ts'], { cwd: SHOP, filter: (t) => `${tests(t)}\n${t.split('\n').filter((l) => /^\s*\d+ !== \d+/.test(l)).slice(0, 1).join('')}` });
r.run('node --test --test-concurrency=1 lab/shared-db/a.test.ts lab/shared-db/b.test.ts   # one file at a time', ['--test', '--test-concurrency=1', 'lab/shared-db/a.test.ts', 'lab/shared-db/b.test.ts'], { cwd: SHOP, filter: tests });
r.log('\n-- a private function is tested by a test file beside it: shop/src/inventory/internal/stock-rules.test.ts (lint result in out/s1-layout.txt, S1.7);');
r.log('   a test outside the area that imports internal/ is refused by both checks (out/s1-layout.txt, S1.3 and S1.4, alt/convention/tests/deep.test.ts).');

r.h('S7.4 ES modules or CommonJS: the same two files under module nodenext, with and without "type": "module" (alt/module-kinds)');
const show = (file) => r.log(`${file}:\n${readFileSync(join(LAB, file), 'utf8').trimEnd().split('\n').map((l) => `    ${l}`).join('\n')}`);
tsc('-p alt/module-kinds/esm   # package.json has "type": "module"', ['-p', 'alt/module-kinds/esm']);
show('alt/module-kinds/esm/dist/main.js');
r.run('node alt/module-kinds/esm/dist/main.js', ['alt/module-kinds/esm/dist/main.js']);
tsc('-p alt/module-kinds/cjs   # package.json has no "type"; verbatimModuleSyntax on', ['-p', 'alt/module-kinds/cjs']);
tsc('-p alt/module-kinds/cjs/tsconfig.loose.json   # verbatimModuleSyntax off', ['-p', 'alt/module-kinds/cjs/tsconfig.loose.json']);
show('alt/module-kinds/cjs/dist/main.js');
r.run('node alt/module-kinds/cjs/dist/main.js', ['alt/module-kinds/cjs/dist/main.js']);
r.log("\n-- a relative import without an extension (alt/module-kinds/esm/src/extensionless.bad.ts: import { greet } from './greet')");
tsc('-p alt/module-kinds/esm/tsconfig.bad.json', ['-p', 'alt/module-kinds/esm/tsconfig.bad.json']);
r.run('node alt/module-kinds/esm/src/extensionless.bad.ts', ['alt/module-kinds/esm/src/extensionless.bad.ts'], { filter: firstError });

r.h('S7.5 aliases: tsconfig "paths" against package.json "imports" (alt/aliases)');
tsc('-p alt/aliases   # both main-paths.ts and main-hash.ts', ['-p', 'alt/aliases']);
r.log(`emitted import in dist/main-paths.js: ${readFileSync(join(LAB, 'alt/aliases/dist/main-paths.js'), 'utf8').split('\n')[0]}`);
r.run('node alt/aliases/dist/main-paths.js', ['alt/aliases/dist/main-paths.js'], { filter: firstError });
r.run('node alt/aliases/src/main-paths.ts   # from source, type stripping', ['alt/aliases/src/main-paths.ts'], { filter: firstError });
r.run('node alt/aliases/dist/main-hash.js', ['alt/aliases/dist/main-hash.js']);
r.run('node --conditions=source alt/aliases/src/main-hash.ts   # from source', ['--conditions=source', 'alt/aliases/src/main-hash.ts']);

r.h('S7.6 "engines": { "node": ">=26" } on Node.js 24: pnpm with its default settings (alt/engines) and with engineStrict: true (alt/engines-strict)');
const quiet = (t) => t.split('\n').filter((l) => l.trim() && !/Progress/.test(l)).join('\n');
r.sh('pnpm install --offline', { cwd: join(LAB, 'alt/engines'), label: 'pnpm install --offline   # in alt/engines', filter: quiet });
r.sh('pnpm install --offline', { cwd: join(LAB, 'alt/engines-strict'), label: 'pnpm install --offline   # in alt/engines-strict', filter: quiet });
r.run('node alt/engines/main.js   # Node.js itself', ['alt/engines/main.js']);

r.h('S7.7 a lockfile that no longer matches package.json (a copy of alt/lockfile-drift in work/, zod changed from 4.6.7 to 4.6.6)');
const work = join(LAB, 'work/lockfile-drift');
rmSync(work, { recursive: true, force: true });
cpSync(join(LAB, 'alt/lockfile-drift'), work, { recursive: true, filter: (src) => !src.includes('node_modules') });
writeFileSync(join(work, 'package.json'), readFileSync(join(work, 'package.json'), 'utf8').replace('4.6.7', '4.6.6'));
r.sh('pnpm install --frozen-lockfile --offline', { cwd: work, filter: (t) => t.split('\n').filter((l) => l.trim() && !/Progress/.test(l)).slice(0, 8).join('\n') });
rmSync(join(LAB, 'work'), { recursive: true, force: true });

r.h('S7.8 the test runner: node:test (built in, the test beside stock-rules.ts) and Vitest 5.1.2 (alt/vitest, two tests of a simplified copy); not a benchmark');
const count = (filter) => r.sh(`pnpm --filter ${filter} list --depth=Infinity --parseable`, { filter: (t) => `${new Set(t.split('\n').filter((l) => l.includes('.pnpm')).map((l) => l.replace(/.*\.pnpm[\\/]/, '').split(/[\\/]/)[0])).size} packages installed for it (direct and transitive)` });
r.log('packages a test run needs beyond Node.js itself: node:test 0');
count('alt-vitest');
timed('node --test src/inventory/internal/stock-rules.test.ts   # in shop/', ['--test', 'src/inventory/internal/stock-rules.test.ts'], { cwd: SHOP, filter: tests });
timed('node node_modules/vitest/vitest.mjs run   # in alt/vitest', ['node_modules/vitest/vitest.mjs', 'run'], { cwd: join(LAB, 'alt/vitest'), filter: (t) => t.split('\n').filter((l) => /RUN|Test Files|Tests |Duration/.test(l)).join('\n') });
r.done();
