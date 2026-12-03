// What t.mock.module does on each Node.js version. Run with and without
// --experimental-test-module-mocks. Observations go to LAB_LOG.
import { test } from 'node:test';
import { appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as staticDep from './dep.mjs';

const require = createRequire(import.meta.url);
const rec = (key, value) => appendFileSync(process.env.LAB_LOG, `${key}: ${JSON.stringify(value)}\n`);
const errText = (e) => `${e.code ?? e.name}: ${String(e.message).split(/\r?\n/)[0]}`;

test('mock.module exists', (t) => {
  rec('typeof t.mock.module', typeof t.mock.module);
});

test('ESM dependency, relative specifier, namedExports + defaultExport', async (t) => {
  const ctx = t.mock.module('./dep.mjs', { namedExports: { value: () => 'mocked esm' }, defaultExport: 'mocked default' });
  const dep = await import('./dep.mjs');
  rec('esm dynamic import after mock', [dep.value(), dep.default]);
  rec('esm static import taken before the mock', staticDep.value());
  ctx.restore();
  const again = await import('./dep.mjs');
  rec('esm after restore()', again.value());
});

test('CommonJS dependency through require()', (t) => {
  t.mock.module('./dep.cjs', { namedExports: { value: () => 'mocked cjs' } });
  rec('cjs require after mock', require('./dep.cjs').value());
});

test('builtin module node:os, import and require', async (t) => {
  t.mock.module('node:os', { namedExports: { hostname: () => 'mocked-host' } });
  const esm = await import('node:os');
  rec('builtin via import', [esm.hostname(), typeof esm.cpus]);
  rec('builtin via require', [require('node:os').hostname(), typeof require('node:os').cpus]);
});

test('JSON module', async (t) => {
  t.mock.module('./data.json', { defaultExport: { source: 'mocked json' } });
  const j = await import('./data.json', { with: { type: 'json' } });
  rec('json import after mock', j.default.source);
});

test('options.exports (the newer option name)', async (t) => {
  try {
    t.mock.module('./dep.mjs', { exports: { value: () => 'mocked via exports', default: 'exports default' } });
    const dep = await import('./dep.mjs');
    rec('exports option', [dep.value(), dep.default]);
  } catch (e) { rec('exports option', errText(e)); }
});

test('specifier as file URL', async (t) => {
  const url = new URL('./dep.mjs', import.meta.url).href;
  t.mock.module(url, { namedExports: { value: () => 'mocked by URL' } });
  rec('file URL specifier', (await import('./dep.mjs')).value());
});

test('specifier as absolute file path', async (t) => {
  const abs = fileURLToPath(new URL('./dep.mjs', import.meta.url));
  try {
    t.mock.module(abs, { namedExports: { value: () => 'mocked by path' } });
    rec('absolute path specifier', (await import(pathToFileURL(abs).href)).value());
  } catch (e) { rec('absolute path specifier', errText(e)); }
});

test('mocks are undone after each test', async () => {
  rec('next test sees real esm', (await import('./dep.mjs')).value());
});
