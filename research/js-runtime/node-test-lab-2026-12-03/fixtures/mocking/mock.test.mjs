// Records what mock.fn, mock.method, mock.property and mock.timers do. Each
// observation is one "key: value" line in the file named by LAB_LOG.
import { test, mock } from 'node:test';
import { appendFileSync } from 'node:fs';
import * as timersNs from 'node:timers';
import timersDefault from 'node:timers';
import { createRequire } from 'node:module';
import * as timersPromises from 'node:timers/promises';
import { setTimeout as destructuredSetTimeout, clearTimeout as destructuredClearTimeout } from 'node:timers';

const rec = (key, value) => appendFileSync(process.env.LAB_LOG, `${key}: ${JSON.stringify(value)}\n`);
const REAL_EPOCH_FLOOR = Date.UTC(2020, 0, 1);

test('mock.fn: times, mockImplementationOnce, calls', (t) => {
  let n = 0;
  const addOne = () => ++n;
  const addTwo = () => (n += 2);
  const fn = t.mock.fn(addOne, addTwo, { times: 2 });
  rec('fn times=2 results', [fn(), fn(), fn(), fn()]);
  fn.mock.mockImplementationOnce(() => 'once');
  rec('fn after mockImplementationOnce', [fn(), fn()]);
  const thrower = t.mock.fn(() => { throw new Error('nope'); });
  try { thrower(1, 2); } catch {}
  const c = thrower.mock.calls[0];
  rec('fn call record', { arguments: c.arguments, error: c.error?.message, result: c.result, hasStack: c.stack instanceof Error });
  rec('fn callCount', thrower.mock.callCount());
});

const shared = { value: 5, add(a) { return this.value + a; } };

test('t.mock.method: spy keeps original behaviour', (t) => {
  t.mock.method(shared, 'add');
  rec('method spy result', shared.add(3));
  rec('method spy this is object', shared.add.mock.calls[0].this === shared);
});

test('t.mock.method: restored after the previous test', () => {
  rec('method after test end has .mock', shared.add.mock !== undefined);
});

test('global mock.method: not restored at test end', () => {
  mock.method(shared, 'add', () => 'global mock');
});

test('global mock.method: still active in the next test', () => {
  rec('global mock still active', shared.add(1));
  mock.reset();
  rec('after mock.reset()', shared.add(1));
});

test('t.mock.getter and t.mock.property', (t) => {
  const obj = { get now() { return 'real'; }, plain: 42 };
  t.mock.getter(obj, 'now', () => 'mocked getter');
  rec('getter', obj.now);
  if (typeof t.mock.property !== 'function') { rec('mock.property', 'not a function'); return; }
  const p = t.mock.property(obj, 'plain', 100);
  const read = obj.plain;
  obj.plain = 200;
  rec('property read, then accesses', { read, accesses: p.mock.accesses.map((a) => `${a.type}:${a.value}`) });
});

test('timers: only setTimeout mocked, Date stays real', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fn = t.mock.fn();
  setTimeout(fn, 9999);
  t.mock.timers.tick(9999);
  rec('setTimeout-only: callback count after tick(9999)', fn.mock.callCount());
  rec('setTimeout-only: Date.now() is real time', Date.now() > REAL_EPOCH_FLOOR);
});

test('timers: setTimeout and Date mocked together', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const fn = t.mock.fn();
  setTimeout(fn, 9999);
  const before = Date.now();
  t.mock.timers.tick(9999);
  rec('setTimeout+Date: Date.now() before/after tick(9999)', [before, Date.now(), new Date().getTime()]);
  rec('setTimeout+Date: callback count', fn.mock.callCount());
});

test('timers: enable() with no options', (t) => {
  t.mock.timers.enable();
  rec('enable(): Date.now()', Date.now());
  const fn = t.mock.fn();
  setImmediate(fn);
  t.mock.timers.tick(1);
  rec('enable(): setImmediate fired after tick(1)', fn.mock.callCount());
});

test('timers: now option, setTime, tick', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 100 });
  const fn = t.mock.fn();
  setTimeout(fn, 1000);
  t.mock.timers.setTime(1200);
  rec('setTime(1200): timer due at 1100 fired?', fn.mock.callCount());
  t.mock.timers.tick(0);
  rec('then tick(0): fired?', fn.mock.callCount());
  rec('then Date.now()', Date.now());
});

test('timers: runAll advances Date to the last timer', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const fn = t.mock.fn();
  setTimeout(fn, 1000); setTimeout(fn, 2000); setTimeout(fn, 3000);
  t.mock.timers.runAll();
  rec('runAll: calls, Date.now()', [fn.mock.callCount(), Date.now()]);
});

test('timers: node:timers namespace, timers/promises, destructured import', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const viaNs = t.mock.fn();
  timersNs.setTimeout(viaNs, 500);
  const viaDestructured = t.mock.fn();
  const handle = destructuredSetTimeout(viaDestructured, 500);
  const viaDefault = t.mock.fn();
  timersDefault.setTimeout(viaDefault, 500);
  const viaRequire = t.mock.fn();
  createRequire(import.meta.url)('node:timers').setTimeout(viaRequire, 500);
  const promised = timersPromises.setTimeout(500, 'resolved value');
  t.mock.timers.tick(500);
  rec('import * as ns from node:timers; ns.setTimeout fired', viaNs.mock.callCount());
  rec('import timers (default) from node:timers; timers.setTimeout fired', viaDefault.mock.callCount());
  rec('require(node:timers).setTimeout fired', viaRequire.mock.callCount());
  rec('import { setTimeout } from node:timers (destructured) fired', viaDestructured.mock.callCount());
  rec('timers/promises setTimeout', await promised);
  destructuredClearTimeout(handle);
});

test('timers: real again in the next test', () => {
  rec('next test: Date.now() is real time', Date.now() > REAL_EPOCH_FLOOR);
});

test('timers: tick with a negative number', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try { t.mock.timers.tick(-1); rec('tick(-1)', 'accepted'); } catch (e) { rec('tick(-1)', e.code ?? e.message); }
});
