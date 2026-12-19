# Harness probes for Next.js worked examples (2026-12-19)

Probes run on runtime `next16` (`kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, sharp 0.35.6, no network) to replace source walkthroughs in `## Worked example` sections under `knowledge/nextjs/`. One harness run: `node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/worked-nextjs-antigravity 1`.

Every probe sets `turbopack: { root: '/' }` and `outputFileTracingRoot: '/'` because `/tmp/app/node_modules` symlinks to `/opt/kb/node_modules`.

## probe-11: `proxy.js` matcher and Server Function POST order (`build-and-deployment/proxy.md`)

```js verify id=probe-11 runtime=next16 expect="stdout:result: /about/a/b/c 307->/home cfg=from-config proxy=true; /blog/about 200 proxy=false; /_next/static 200 proxy=false; POST /about/a 307->/home proxy=true action=false; POST /dashboard 200 proxy=false action=true"
// next 16.5.2: proxy.js with matcher '/about/:path*' redirecting to /home, tested against five requests.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', `module.exports = {
  turbopack: { root: '/' }, outputFileTracingRoot: '/',
  async headers() { return [{ source: '/about/:path*', headers: [{ key: 'x-cfg-header', value: 'from-config' }] }]; },
}\n`);
write('proxy.js', `import { NextResponse } from 'next/server'
export function proxy(request) {
  console.log('PROXY_HIT ' + request.method + ' ' + request.nextUrl.pathname)
  return NextResponse.redirect(new URL('/home', request.url))
}
export const config = { matcher: '/about/:path*' }\n`);
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
write('app/home/page.js', 'export default function Page() { return <p>home</p> }\n');
write('app/blog/about/page.js', 'export default function Page() { return <p>blog about</p> }\n');
write('app/actions.js', `'use server'
export async function aboutAction() { console.log('ACTION_ABOUT_RAN'); return 'about-ok' }
export async function dashAction() { console.log('ACTION_DASH_RAN'); return 'dash-ok' }\n`);
write('app/about/a/page.js', `import { aboutAction } from '../../actions'
export default function Page() { return <form action={aboutAction}><button>go</button></form> }\n`);
write('app/dashboard/page.js', `import { dashAction } from '../actions'
export default function Page() { return <form action={dashAction}><button>go</button></form> }\n`);

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const b = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
console.log(`build exit: ${b.status}`);
if (b.status !== 0) { console.log((b.stdout + b.stderr).slice(-2000)); process.exit(1); }

const manifest = JSON.parse(fs.readFileSync(path.join(app, '.next/server/server-reference-manifest.json'), 'utf8'));
const findId = (name) => {
  const hit = Object.entries(manifest.node || {}).find(([, v]) => v.exportedName === name);
  if (!hit) throw new Error(`missing action ${name}`);
  return hit[0];
};
const aboutId = findId('aboutAction');
const dashId = findId('dashAction');
const chunkDir = path.join(app, '.next/static/chunks');
const staticJs = fs.readdirSync(chunkDir).find((f) => f.endsWith('.js'));
if (!staticJs) throw new Error('no static js chunk found');

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3123'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const base = 'http://127.0.0.1:3123';
    const r1 = await fetch(`${base}/about/a/b/c`, { redirect: 'manual' });
    const r2 = await fetch(`${base}/blog/about`, { redirect: 'manual' });
    const r3 = await fetch(`${base}/_next/static/chunks/${staticJs}`, { redirect: 'manual' });
    const r4 = await fetch(`${base}/about/a`, {
      method: 'POST', redirect: 'manual',
      headers: { 'Next-Action': aboutId, Origin: base, 'Content-Type': 'text/plain;charset=UTF-8' }, body: '[]',
    });
    const r5 = await fetch(`${base}/dashboard`, {
      method: 'POST', redirect: 'manual',
      headers: { 'Next-Action': dashId, Origin: base, 'Content-Type': 'text/plain;charset=UTF-8' }, body: '[]',
    });
    await new Promise((r) => setTimeout(r, 300));
    const loc = (r) => r.headers.get('location') ? `->${new URL(r.headers.get('location'), base).pathname}` : '';
    const line1 = `/about/a/b/c ${r1.status}${loc(r1)} cfg=${r1.headers.get('x-cfg-header')} proxy=${log.includes('PROXY_HIT GET /about/a/b/c')}`;
    const line2 = `/blog/about ${r2.status} proxy=${log.includes('PROXY_HIT GET /blog/about')}`;
    const line3 = `/_next/static ${r3.status} proxy=${log.includes('PROXY_HIT GET /_next/static')}`;
    const line4 = `POST /about/a ${r4.status}${loc(r4)} proxy=${log.includes('PROXY_HIT POST /about/a')} action=${log.includes('ACTION_ABOUT_RAN')}`;
    const line5 = `POST /dashboard ${r5.status} proxy=${log.includes('PROXY_HIT POST /dashboard')} action=${log.includes('ACTION_DASH_RAN')}`;
    console.log(`static chunk: /_next/static/chunks/${staticJs}`);
    console.log(`result: ${[line1, line2, line3, line4, line5].join('; ')}`);
  } finally { srv.kill(); }
})();
```

## probe-12: `preload()` overlap and `fetch` memoization (`data-and-caching/fetching-data-in-server-components.md`)

```js verify id=probe-12 runtime=next16 expect="stdout:result: preload hits=1 startedBeforeCheckDone=true; waterfall hits=1 startedAfterCheckDone=true"
// next 16.5.2, react 19.3.1: preload('42') starts GET /items/preload/42 before a 400ms /check/preload call,
// then <Item> awaits the same fetch URL. Compared with /item-no-preload/42 which calls getItem only after /check/waterfall.
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
const runBuild = () => new Promise((resolve) => {
  let out = '';
  const p = spawn(process.execPath, [next, 'build'], { cwd: app });
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (status) => resolve({ status, out }));
});

const itemStarts = { preload: [], waterfall: [] };
const checkStarts = {};
const checkEnds = {};
const api = http.createServer((req, res) => {
  const now = Date.now();
  const mode = req.url.includes('/preload') ? 'preload' : 'waterfall';
  if (req.url.startsWith('/check/')) {
    checkStarts[mode] = now;
    setTimeout(() => {
      checkEnds[mode] = Date.now();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ available: true }));
    }, 400);
    return;
  }
  itemStarts[mode].push(now);
  setTimeout(() => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: '42', name: `Widget 42 (${mode})` }));
  }, 400);
});

(async () => {
  await new Promise((r) => api.listen(0, '127.0.0.1', r));
  const apiPort = api.address().port;
  fs.mkdirSync(app, { recursive: true });
  fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
  write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
  write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
  write('app/item/item.js', `async function getItem(mode, id) {
  const res = await fetch('http://127.0.0.1:${apiPort}/items/' + mode + '/' + id)
  return res.json()
}
export const preload = (mode, id) => { void getItem(mode, id) }
export default async function Item({ mode, id }) {
  const item = await getItem(mode, id)
  return <div>{item.name}</div>
}\n`);
  write('app/item/[id]/page.js', `import Item, { preload } from '../item'
async function checkIsAvailable() {
  const res = await fetch('http://127.0.0.1:${apiPort}/check/preload')
  return (await res.json()).available
}
export default async function Page({ params }) {
  const { id } = await params
  preload('preload', id)
  const ok = await checkIsAvailable(id)
  return ok ? <Item mode="preload" id={id} /> : null
}\n`);
  write('app/item-no-preload/[id]/page.js', `import Item from '../../item/item'
async function checkIsAvailable() {
  const res = await fetch('http://127.0.0.1:${apiPort}/check/waterfall')
  return (await res.json()).available
}
export default async function Page({ params }) {
  const { id } = await params
  const ok = await checkIsAvailable(id)
  return ok ? <Item mode="waterfall" id={id} /> : null
}\n`);

  const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
  console.log(`versions: ${versions}, node ${process.version}`);
  const b = await runBuild();
  console.log(`build exit: ${b.status}`);
  if (b.status !== 0) { console.log(b.out.slice(-2000)); api.close(); process.exit(1); }

  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3124'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const t0p = Date.now();
    const r1 = await fetch('http://127.0.0.1:3124/item/42');
    const t1 = Date.now() - t0p;
    const h1 = await r1.text();
    const t0w = Date.now();
    const r2 = await fetch('http://127.0.0.1:3124/item-no-preload/42');
    const t2 = Date.now() - t0w;
    const h2 = await r2.text();
    const pDelta = itemStarts.preload[0] - checkStarts.preload;
    const wDelta = itemStarts.waterfall[0] - checkStarts.waterfall;
    const pBefore = itemStarts.preload[0] < checkEnds.preload;
    const wAfter = itemStarts.waterfall[0] >= checkEnds.waterfall;
    console.log(`preload: status=${r1.status} hits=${itemStarts.preload.length} itemMinusCheckStartMs=${pDelta} checkDurMs=${checkEnds.preload - checkStarts.preload} totalReqMs=${t1} bodyHasWidget=${h1.includes('Widget 42 (preload)')}`);
    console.log(`waterfall: status=${r2.status} hits=${itemStarts.waterfall.length} itemMinusCheckStartMs=${wDelta} checkDurMs=${checkEnds.waterfall - checkStarts.waterfall} totalReqMs=${t2} bodyHasWidget=${h2.includes('Widget 42 (waterfall)')}`);
    const ok = itemStarts.preload.length === 1 && itemStarts.waterfall.length === 1 && h1.includes('Widget 42 (preload)') && h2.includes('Widget 42 (waterfall)');
    console.log(`result: preload hits=${itemStarts.preload.length} startedBeforeCheckDone=${ok && pBefore}; waterfall hits=${itemStarts.waterfall.length} startedAfterCheckDone=${ok && wAfter}`);
  } finally { srv.kill(); api.closeAllConnections?.(); api.close(); }
})();
```

## probe-13: `updateTag` vs `revalidateTag('products', 'max')` vs `revalidateTag('products', { expire: 0 })` (`data-and-caching/revalidation.md`)

```js verify id=probe-13 runtime=next16 expect="stdout:result: initial=v1 cached=v1; updateTag actionBody=v2 nextGet=v2; swr webhookHitsDelta=0 firstGet=v2 laterGet=v3; expire0 webhookHitsDelta=0 firstGet=v4"
// next 16.5.2, react 19.3.1, cacheComponents: true, partialPrefetching: true:
// getProducts() with 'use cache', cacheLife('hours'), cacheTag('products').
// Tests A (Server Action updateTag), B (Route Handler revalidateTag 'max'), C (Route Handler revalidateTag { expire: 0 }).
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
const runBuild = () => new Promise((resolve) => {
  let out = '';
  const p = spawn(process.execPath, [next, 'build'], { cwd: app });
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (status) => resolve({ status, out }));
});

let version = 1;
let apiHits = 0;
const api = http.createServer((req, res) => {
  if (req.url === '/bump' && req.method === 'POST') {
    version++;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ version }));
    return;
  }
  apiHits++;
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ label: `catalog-v${version}`, hit: apiHits }));
});

(async () => {
  await new Promise((r) => api.listen(0, '127.0.0.1', r));
  const apiPort = api.address().port;
  fs.mkdirSync(app, { recursive: true });
  fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
  write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/', cacheComponents: true, partialPrefetching: true }\n");
  write('lib/data.js', `import { cacheLife, cacheTag } from 'next/cache'
export async function getProducts() {
  'use cache'
  cacheLife('hours')
  cacheTag('products')
  const res = await fetch('http://127.0.0.1:${apiPort}/products')
  return res.json()
}\n`);
  write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
  write('app/products/actions.js', `'use server'
import { updateTag } from 'next/cache'
export async function updateProduct() {
  await fetch('http://127.0.0.1:${apiPort}/bump', { method: 'POST' })
  updateTag('products')
  return 'updated'
}\n`);
  write('app/products/page.js', `import { getProducts } from '../../lib/data'
import { updateProduct } from './actions'
export default async function Page() {
  const data = await getProducts()
  return <div><p>ITEM:{data.label}</p><form action={updateProduct}><button>Save</button></form></div>
}\n`);
  write('app/api/webhook/swr/route.js', `import { revalidateTag } from 'next/cache'
export async function POST() {
  revalidateTag('products', 'max')
  return Response.json({ ok: true })
}\n`);
  write('app/api/webhook/expire/route.js', `import { revalidateTag } from 'next/cache'
export async function POST() {
  revalidateTag('products', { expire: 0 })
  return Response.json({ ok: true })
}\n`);

  const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
  console.log(`versions: ${versions}, node ${process.version}`);
  const b = await runBuild();
  console.log(`build exit: ${b.status}, buildApiHits: ${apiHits}`);
  if (b.status !== 0) { console.log(b.out.slice(-2000)); api.close(); process.exit(1); }

  const manifest = JSON.parse(fs.readFileSync(path.join(app, '.next/server/server-reference-manifest.json'), 'utf8'));
  const hit = Object.entries(manifest.node || {}).find(([, v]) => v.exportedName === 'updateProduct');
  if (!hit) throw new Error('missing updateProduct action');
  const actionId = hit[0];

  const extractV = (t) => (t.match(/catalog-(v\d+)/) || [, 'none'])[1];
  const bump = () => fetch(`http://127.0.0.1:${apiPort}/bump`, { method: 'POST' });

  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3125'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const base = 'http://127.0.0.1:3125';
    const g1 = await (await fetch(`${base}/products`)).text();
    const g2 = await (await fetch(`${base}/products`)).text();
    console.log(`before: g1=${extractV(g1)} g2=${extractV(g2)} apiHits=${apiHits}`);

    const actRes = await fetch(`${base}/products`, {
      method: 'POST',
      headers: { 'Next-Action': actionId, Origin: base, Accept: 'text/x-component', 'Content-Type': 'text/plain;charset=UTF-8' },
      body: '[]',
    });
    const actBody = await actRes.text();
    const g3 = await (await fetch(`${base}/products`)).text();
    console.log(`updateTag: status=${actRes.status} revalidatedHdr=${actRes.headers.get('x-action-revalidated')} bodyV=${extractV(actBody)} nextGet=${extractV(g3)} apiHits=${apiHits}`);

    await bump();
    const hBeforeSwr = apiHits;
    const w1 = await (await fetch(`${base}/api/webhook/swr`, { method: 'POST' })).text();
    const swrDelta = apiHits - hBeforeSwr;
    const g4 = await (await fetch(`${base}/products`)).text();
    await new Promise((r) => setTimeout(r, 500));
    const g5 = await (await fetch(`${base}/products`)).text();
    console.log(`swr: webhook=${w1} hitsDelta=${swrDelta} firstGet=${extractV(g4)} apiHitsAfterWait=${apiHits} laterGet=${extractV(g5)}`);

    await bump();
    const hBeforeExp = apiHits;
    const w2 = await (await fetch(`${base}/api/webhook/expire`, { method: 'POST' })).text();
    const expDelta = apiHits - hBeforeExp;
    const g6 = await (await fetch(`${base}/products`)).text();
    console.log(`expire0: webhook=${w2} hitsDelta=${expDelta} firstGet=${extractV(g6)} apiHits=${apiHits}`);

    console.log(`result: initial=${extractV(g1)} cached=${extractV(g2)}; updateTag actionBody=${extractV(actBody)} nextGet=${extractV(g3)}; swr webhookHitsDelta=${swrDelta} firstGet=${extractV(g4)} laterGet=${extractV(g5)}; expire0 webhookHitsDelta=${expDelta} firstGet=${extractV(g6)}`);
  } finally { srv.kill(); api.closeAllConnections?.(); api.close(); }
})();
```

## probe-14: Forged POST against `completeItemUnsafe` vs `completeItem` (`data-and-caching/server-functions.md`)

```js verify id=probe-14 runtime=next16 expect="stdout:result: evilOrigin status=500 i7=false; unsafeSameHost status=200 i7=true; safeForeign status=200 i8=false; safeOwner status=200 i1=true"
// next 16.5.2, react 19.3.1: direct POST with Next-Action against completeItemUnsafe(item) vs completeItem(itemId).
// User u1 (Cookie: session=u1) owns i1; u2 owns i7 and i8.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const dbPath = '/tmp/items-db.json';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };

fs.writeFileSync(dbPath, JSON.stringify({
  i1: { id: 'i1', ownerId: 'u1', completed: false },
  i7: { id: 'i7', ownerId: 'u2', completed: false },
  i8: { id: 'i8', ownerId: 'u2', completed: false },
}));
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
write('app/items/actions.js', `'use server'
import fs from 'node:fs'
import { cookies } from 'next/headers'
const DB = '${dbPath}'
const readDb = () => JSON.parse(fs.readFileSync(DB, 'utf8'))
const writeDb = (d) => fs.writeFileSync(DB, JSON.stringify(d))
async function auth() {
  const id = (await cookies()).get('session')?.value
  return id ? { user: { id } } : null
}
export async function completeItemUnsafe(item) {
  const db = readDb()
  db[item.id].completed = true
  writeDb(db)
  return { ok: true, id: item.id }
}
export async function completeItem(itemId) {
  const session = await auth()
  if (!session?.user) return { ok: false, reason: 'unauth' }
  const db = readDb()
  const item = db[itemId]
  if (!item || item.ownerId !== session.user.id) return { ok: false, reason: 'forbidden' }
  item.completed = true
  writeDb(db)
  return { ok: true, id: itemId }
}\n`);
write('app/items/buttons.js', `'use client'
import { completeItemUnsafe, completeItem } from './actions'
export default function Buttons() {
  return <div>
    <button onClick={() => completeItemUnsafe({ id: 'i1' })}>Unsafe</button>
    <button onClick={() => completeItem('i1')}>Safe</button>
  </div>
}\n`);
write('app/items/page.js', "import Buttons from './buttons'; export default function Page() { return <Buttons /> }\n");

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const b = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
console.log(`build exit: ${b.status}`);
if (b.status !== 0) { console.log((b.stdout + b.stderr).slice(-2000)); process.exit(1); }

const manifest = JSON.parse(fs.readFileSync(path.join(app, '.next/server/server-reference-manifest.json'), 'utf8'));
const findId = (name) => {
  const hit = Object.entries(manifest.node || {}).find(([, v]) => v.exportedName === name);
  if (!hit) throw new Error(`missing action ${name}`);
  return hit[0];
};
const unsafeId = findId('completeItemUnsafe');
const safeId = findId('completeItem');
const readDb = () => JSON.parse(fs.readFileSync(dbPath, 'utf8'));

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3126'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const base = 'http://127.0.0.1:3126';
    const post = (id, origin, arg) => fetch(`${base}/items`, {
      method: 'POST',
      headers: { 'Next-Action': id, Origin: origin, Cookie: 'session=u1', Accept: 'text/x-component', 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify([arg]),
    });
    const r1 = await post(unsafeId, 'http://evil.example', { id: 'i7', ownerId: 'u2', completed: false });
    const d1 = readDb().i7.completed;
    const r2 = await post(unsafeId, base, { id: 'i7', ownerId: 'u2', completed: false });
    const d2 = readDb().i7.completed;
    const r3 = await post(safeId, base, 'i8');
    const d3 = readDb().i8.completed;
    const r4 = await post(safeId, base, 'i1');
    const d4 = readDb().i1.completed;
    console.log(`evilOrigin body: ${(await r1.text()).slice(0, 120).replace(/\n/g, ' ')}`);
    console.log(`safeForeign body: ${(await r3.text()).slice(0, 120).replace(/\n/g, ' ')}`);
    console.log(`result: evilOrigin status=${r1.status} i7=${d1}; unsafeSameHost status=${r2.status} i7=${d2}; safeForeign status=${r3.status} i8=${d3}; safeOwner status=${r4.status} i1=${d4}`);
  } finally { srv.kill(); }
})();
```

## probe-15: `next/image` config, preload, `Accept` negotiation, and `next/font/local` CSS variables (`metadata-and-assets/images-and-fonts.md`)

```js verify id=probe-15 runtime=next16 expect="stdout:result: preloadLink=true heroSizes=true cardSizes=true avif=200:image/avif webp=200:image/webp badQ=400 badHost=400 fontVars=true"
// next 16.5.2, react 19.3.1, sharp 0.35.6: next/image with qualities [75,80,85], formats [avif,webp], local PNGs;
// next/font/local with the image's own geist-latin.woff2 and geist-mono-latin.woff2 as CSS variables.
const { spawn, spawnSync } = require('node:child_process');
const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };

const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const t = Buffer.from(type); const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
};
const makePng = (w, h, r, g, b) => {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b; }
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};

fs.mkdirSync(path.join(app, 'public'), { recursive: true });
fs.mkdirSync(path.join(app, 'app/fonts'), { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
fs.writeFileSync(path.join(app, 'public/hero.png'), makePng(1200, 600, 40, 120, 200));
fs.writeFileSync(path.join(app, 'public/card.png'), makePng(800, 600, 200, 100, 60));
fs.copyFileSync('/opt/kb/node_modules/next/dist/next-devtools/server/font/geist-latin.woff2', path.join(app, 'app/fonts/geist-latin.woff2'));
fs.copyFileSync('/opt/kb/node_modules/next/dist/next-devtools/server/font/geist-mono-latin.woff2', path.join(app, 'app/fonts/geist-mono-latin.woff2'));

write('next.config.js', `module.exports = {
  turbopack: { root: '/' }, outputFileTracingRoot: '/',
  images: { qualities: [75, 80, 85], formats: ['image/avif', 'image/webp'], remotePatterns: [{ protocol: 'https', hostname: 'images.example.com' }] },
}\n`);
write('app/globals.css', 'html { font-family: var(--font-geist); } h1 { font-family: var(--font-geist-mono); }\n');
write('app/layout.js', `import localFont from 'next/font/local'
import './globals.css'
const geist = localFont({ src: './fonts/geist-latin.woff2', variable: '--font-geist' })
const geistMono = localFont({ src: './fonts/geist-mono-latin.woff2', variable: '--font-geist-mono' })
export default function RootLayout({ children }) {
  return <html className={geist.variable + ' ' + geistMono.variable}><body>{children}</body></html>
}\n`);
write('app/page.js', `import Image from 'next/image'
export default function Page() {
  return <main>
    <h1>Gallery</h1>
    <div style={{ position: 'relative', aspectRatio: '16/9' }}>
      <Image src="/hero.png" alt="Hero" fill preload quality={85} sizes="(max-width: 896px) 100vw, 896px" />
    </div>
    <div style={{ position: 'relative', width: 400, height: 300 }}>
      <Image src="/card.png" alt="Card" fill quality={80} sizes="(max-width: 768px) 50vw, 400px" />
    </div>
  </main>
}\n`);

const versions = ['next', 'react', 'sharp'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const b = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
console.log(`build exit: ${b.status}`);
if (b.status !== 0) { console.log((b.stdout + b.stderr).slice(-2000)); process.exit(1); }

const cssFiles = fs.readdirSync(path.join(app, '.next/static/chunks')).filter((f) => f.endsWith('.css'));
const css = cssFiles.map((f) => fs.readFileSync(path.join(app, '.next/static/chunks', f), 'utf8')).join('\n');
const hasFontVars = css.includes('--font-geist') && css.includes('--font-geist-mono') && css.includes('@font-face') && css.includes('.woff2');

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3127'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const base = 'http://127.0.0.1:3127';
    const html = await (await fetch(`${base}/`)).text();
    const preloadLink = (html.match(/<link[^>]+>/g) || []).some((t) => t.includes('rel="preload"') && t.includes('as="image"') && t.includes('q=85'));
    const heroSizes = html.includes('sizes="(max-width: 896px) 100vw, 896px"') && html.includes('hero.png&amp;w=828&amp;q=85');
    const cardSizes = html.includes('sizes="(max-width: 768px) 50vw, 400px"') && html.includes('card.png&amp;w=640&amp;q=80');
    const rAvif = await fetch(`${base}/_next/image?url=%2Fhero.png&w=640&q=85`, { headers: { Accept: 'image/avif,image/webp,*/*' } });
    const rWebp = await fetch(`${base}/_next/image?url=%2Fhero.png&w=640&q=85`, { headers: { Accept: 'image/webp,*/*' } });
    const rBadQ = await fetch(`${base}/_next/image?url=%2Fhero.png&w=640&q=90`, { headers: { Accept: 'image/webp,*/*' } });
    const rBadHost = await fetch(`${base}/_next/image?url=https%3A%2F%2Fevil.example%2Fa.jpg&w=640&q=75`);
    const preloadFont = /<link[^>]+rel="preload"[^>]+as="font"/.test(html);
    console.log(`preloadFont: ${preloadFont}, html class sample: ${(html.match(/<html[^>]*>/) || [''])[0]}`);
    console.log(`avif len=${(await rAvif.arrayBuffer()).byteLength}, webp len=${(await rWebp.arrayBuffer()).byteLength}`);
    console.log(`result: preloadLink=${preloadLink} heroSizes=${heroSizes} cardSizes=${cardSizes} avif=${rAvif.status}:${rAvif.headers.get('content-type')} webp=${rWebp.status}:${rWebp.headers.get('content-type')} badQ=${rBadQ.status} badHost=${rBadHost.status} fontVars=${hasFontVars}`);
  } finally { srv.kill(); }
})();
```

## probe-16: Metadata inheritance, shallow `openGraph` overwrite, `opengraph-image.js`, and `icon.js` (`metadata-and-assets/metadata-api-and-files.md`)

```js verify id=probe-16 runtime=next16 expect="stdout:result: aboutTitle=About ogTitle=Acme ogDesc=Acme is a... ogAlt=About Acme ogImg=200:1200x630 icon=200:32x32 blogOgDesc=false"
// next 16.5.2, react 19.3.1: root layout sets title and openGraph; /about sets title only plus opengraph-image.js;
// /blog sets openGraph.title only; app/icon.js generates a 32x32 PNG. Uses the image's Geist-Regular.ttf offline.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };

fs.mkdirSync(path.join(app, 'assets'), { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
fs.copyFileSync('/opt/kb/node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf', path.join(app, 'assets/Geist-Regular.ttf'));

write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', `export const metadata = {
  metadataBase: new URL('http://127.0.0.1:3128'),
  title: 'Acme',
  openGraph: { title: 'Acme', description: 'Acme is a...' },
}
export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n`);
write('app/about/page.js', "export const metadata = { title: 'About' }; export default function Page() { return <p>About</p> }\n");
write('app/blog/page.js', "export const metadata = { title: 'Blog', openGraph: { title: 'Blog' } }; export default function Page() { return <p>Blog</p> }\n");
write('app/about/opengraph-image.js', `import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
export const alt = 'About Acme'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export default async function Image() {
  const font = await readFile(join(process.cwd(), 'assets/Geist-Regular.ttf'))
  return new ImageResponse(<div style={{ display: 'flex', fontSize: 128, background: '#fff', width: '100%', height: '100%' }}>About Acme</div>,
    { ...size, fonts: [{ name: 'Geist', data: font, style: 'normal', weight: 400 }] })
}\n`);
write('app/icon.js', `import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
export const size = { width: 32, height: 32 }
export const contentType = 'image/png'
export default async function Icon() {
  const font = await readFile(join(process.cwd(), 'assets/Geist-Regular.ttf'))
  return new ImageResponse(<div style={{ display: 'flex', width: '100%', height: '100%', background: '#000', color: '#fff', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>A</div>,
    { ...size, fonts: [{ name: 'Geist', data: font, style: 'normal', weight: 400 }] })
}\n`);

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const b = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
console.log(`build exit: ${b.status}`);
if (b.status !== 0) { console.log((b.stdout + b.stderr).slice(-2000)); process.exit(1); }

const meta = (html, prop) => (html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`)) || [, 'missing'])[1];
const pngInfo = (buf) => buf.readUInt32BE(0) === 0x89504e47 ? `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}` : 'not-png';

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3128'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const base = 'http://127.0.0.1:3128';
    const aboutHtml = await (await fetch(`${base}/about`)).text();
    const blogHtml = await (await fetch(`${base}/blog`)).text();
    const aboutTitle = (aboutHtml.match(/<title>([^<]*)<\/title>/) || [, 'missing'])[1];
    const ogImgUrl = meta(aboutHtml, 'og:image');
    const iconHref = (aboutHtml.match(/<link rel="icon" href="([^"]*)"/) || [, ''])[1];
    const rOg = await fetch(new URL(ogImgUrl, base));
    const ogBuf = Buffer.from(await rOg.arrayBuffer());
    const rIcon = await fetch(new URL(iconHref, base));
    const iconBuf = Buffer.from(await rIcon.arrayBuffer());
    console.log(`about og:image=${ogImgUrl} type=${meta(aboutHtml, 'og:image:type')} size=${meta(aboutHtml, 'og:image:width')}x${meta(aboutHtml, 'og:image:height')}`);
    console.log(`about icon link=${(aboutHtml.match(/<link rel="icon"[^>]*>/) || ['missing'])[0]}`);
    console.log(`blog title=${(blogHtml.match(/<title>([^<]*)<\/title>/) || [, ''])[1]} og:title=${meta(blogHtml, 'og:title')}`);
    console.log(`result: aboutTitle=${aboutTitle} ogTitle=${meta(aboutHtml, 'og:title')} ogDesc=${meta(aboutHtml, 'og:description')} ogAlt=${meta(aboutHtml, 'og:image:alt')} ogImg=${rOg.status}:${pngInfo(ogBuf)} icon=${rIcon.status}:${pngInfo(iconBuf)} blogOgDesc=${blogHtml.includes('og:description')}`);
  } finally { srv.kill(); }
})();
```

## probe-17: `connection()` with and without `<Suspense>`, and `unstable_noStore()`, under `cacheComponents: true` (`rendering-and-routing/client-cache-and-request-time-data.md`)

```js verify id=probe-17 runtime=next16 expect="stdout:result: buildA exit=0 shellHasFallback=true shellHasNumber=false reqsDiffer=true; buildB exit=1; buildC exit="
// next 16.5.2, react 19.3.1, cacheComponents: true, partialPrefetching: true.
// Build A: await connection() inside <Suspense fallback={<p>Drawing…</p>}>.
// Build B: <Suspense> removed.
// Build C: unstable_noStore() instead of connection() inside <Suspense>.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/', cacheComponents: true, partialPrefetching: true }\n");
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
const pageA = `import { Suspense } from 'react'
import { connection } from 'next/server'
async function LuckyNumber() { await connection(); return <p>Your number: {Math.random()}</p> }
export default function Page() {
  return <main><h1>Today</h1><Suspense fallback={<p>Drawing…</p>}><LuckyNumber /></Suspense></main>
}\n`;
const pageB = `import { connection } from 'next/server'
async function LuckyNumber() { await connection(); return <p>Your number: {Math.random()}</p> }
export default function Page() {
  return <main><h1>Today</h1><LuckyNumber /></main>
}\n`;
const pageC = `import { Suspense } from 'react'
import { unstable_noStore as noStore } from 'next/cache'
async function LuckyNumber() { noStore(); return <p>Your number: {Math.random()}</p> }
export default function Page() {
  return <main><h1>Today</h1><Suspense fallback={<p>Drawing…</p>}><LuckyNumber /></Suspense></main>
}\n`;

const build = (label) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/Route \(|^[┌├└] |uncached|runtime data|unstable_noStore|blocking|Export encountered|Error:/.test(l)) console.log(l.trim().slice(0, 160));
  return r;
};

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
write('app/page.js', pageA);
const a = build('build A (connection + Suspense)');
const shellPath = path.join(app, '.next/server/app/index.html');
const shell = fs.existsSync(shellPath) ? fs.readFileSync(shellPath, 'utf8') : '';
const shellHasFallback = shell.includes('<h1>Today</h1>') && shell.includes('Drawing…');
const shellHasNumber = shell.includes('Your number:');

(async () => {
  let reqsDiffer = false;
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3129'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const num = (t) => (t.replace(/<!-- -->/g, '').match(/Your number: ([0-9.]+)/) || [, 'none'])[1];
    const r1 = await (await fetch('http://127.0.0.1:3129/')).text();
    const r2 = await (await fetch('http://127.0.0.1:3129/')).text();
    const n1 = num(r1); const n2 = num(r2);
    console.log(`req1=${n1} req2=${n2}`);
    reqsDiffer = n1 !== 'none' && n2 !== 'none' && n1 !== n2;
  } finally { srv.kill(); }
  write('app/page.js', pageB);
  const b = build('build B (connection without Suspense)');
  write('app/page.js', pageC);
  const c = build('build C (unstable_noStore with cacheComponents)');
  console.log(`result: buildA exit=${a.status} shellHasFallback=${shellHasFallback} shellHasNumber=${shellHasNumber} reqsDiffer=${reqsDiffer}; buildB exit=${b.status}; buildC exit=${c.status}`);
})();
```

## probe-18: Partial prerendering of `/blog` (`use cache` + `cookies()` in `<Suspense>`) and `/shop/[slug]/layout.js` (`rendering-and-routing/rendering-modes-and-streaming.md`)

```js verify id=probe-18 runtime=next16 expect="stdout:result: blogShell=ok blogNoCookie=light blogDarkCookie=dark shopTopAwaitExit=1 shopSuspenseExit=0 shopShell=ok shopStream=boots"
// next 16.5.2, react 19.3.1, cacheComponents: true, partialPrefetching: true.
// Tests /blog (static header + 'use cache' posts + cookies() in <Suspense>) and /shop/[slug]/layout.js
// (Build A: top-level await params fails; Build B: params awaited inside <Suspense> builds and streams).
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/', cacheComponents: true, partialPrefetching: true }\n");
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
write('app/blog/page.js', `import { Suspense } from 'react'
import { cookies } from 'next/headers'
async function BlogPosts() { 'use cache'; return <ul><li>Cached Post 1</li></ul> }
async function UserPreferences() {
  const c = await cookies()
  await new Promise((r) => setTimeout(r, 300))
  return <p>Your theme: {c.get('theme')?.value || 'light'}</p>
}
export default function BlogPage() {
  return <><header><h1>Our Blog</h1></header><BlogPosts />
    <Suspense fallback={<p>Loading your preferences...</p>}><UserPreferences /></Suspense></>
}\n`);
const shopBad = `export default async function ShopLayout({ children, params }) {
  const { slug } = await params
  return <div><aside>Sidebar</aside><h1>{slug}</h1>{children}</div>
}\n`;
const shopGood = `import { Suspense } from 'react'
async function SlugTitle({ params }) { const { slug } = await params; return <h1>{slug}</h1> }
export default function ShopLayout({ children, params }) {
  return <div><aside>Sidebar</aside><Suspense fallback={<p>Loading title...</p>}><SlugTitle params={params} /></Suspense>{children}</div>
}\n`;
write('app/shop/[slug]/page.js', 'export default function Page() { return <p>Product details</p> }\n');

const build = (label) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/^[┌├└] |Export encountered|runtime data|uncached/.test(l)) console.log(l.trim().slice(0, 150));
  return r;
};

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
write('app/shop/[slug]/layout.js', shopBad);
const bA = build('build A (shop top-level await params)');
write('app/shop/[slug]/layout.js', shopGood);
const bB = build('build B (blog + shop params in Suspense)');
if (bB.status !== 0) process.exit(1);

const blogShellTxt = fs.readFileSync(path.join(app, '.next/server/app/blog.html'), 'utf8');
const blogShellOk = blogShellTxt.includes('Our Blog') && blogShellTxt.includes('Cached Post 1') && blogShellTxt.includes('Loading your preferences...') && !blogShellTxt.includes('Your theme:');
const shopShellPath = path.join(app, '.next/server/app/shop/[slug].html');
const shopShellTxt = fs.existsSync(shopShellPath) ? fs.readFileSync(shopShellPath, 'utf8') : '';
const shopShellOk = shopShellTxt.includes('Sidebar') && shopShellTxt.includes('Loading title...') && !shopShellTxt.includes('boots');

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3130'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const readStream = async (url, headers = {}) => {
      const t0 = Date.now(); const r = await fetch(url, { headers }); const reader = r.body.getReader();
      const dec = new TextDecoder(); let all = ''; let firstFallback = -1; let themeAt = -1;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        all += dec.decode(value, { stream: true });
        if (firstFallback < 0 && all.includes('Loading your preferences...')) firstFallback = Date.now() - t0;
        if (themeAt < 0 && all.includes('Your theme:')) themeAt = Date.now() - t0;
      }
      return { all: all.replace(/<!-- -->/g, ''), firstFallback, themeAt };
    };
    const s1 = await readStream('http://127.0.0.1:3130/blog');
    const s2 = await readStream('http://127.0.0.1:3130/blog', { Cookie: 'theme=dark' });
    const s3 = await (await fetch('http://127.0.0.1:3130/shop/boots')).text();
    const t1 = (s1.all.match(/Your theme: (\w+)/) || [, 'none'])[1];
    const t2 = (s2.all.match(/Your theme: (\w+)/) || [, 'none'])[1];
    const shopFiles = fs.existsSync(path.join(app, '.next/server/app/shop')) ? fs.readdirSync(path.join(app, '.next/server/app/shop')) : [];
    console.log(`stream timings (no cookie): fallbackMs=${s1.firstFallback} themeMs=${s1.themeAt}; shop files=${shopFiles.join(',')}`);
    console.log(`result: blogShell=${blogShellOk ? 'ok' : 'bad'} blogNoCookie=${t1} blogDarkCookie=${t2} shopTopAwaitExit=${bA.status} shopSuspenseExit=${bB.status} shopShell=${shopShellOk ? 'ok' : 'bad'} shopStream=${s3.includes('<h1>boots</h1>') ? 'boots' : 'missing'}`);
  } finally { srv.kill(); }
})();
```

## probe-19: Composition of `<Cart />` inside `<Modal>` (`rendering-and-routing/server-and-client-components.md`)

```js verify id=probe-19 runtime=next16 expect="stdout:result: buildA exit=0 clientHasModal=true clientHasCart=false ssrHasCart=true rscHasCart=true; buildB exit=1 serverOnlyError=true"
// next 16.5.2, react 19.3.1: Build A passes Server Component <Cart /> (with import 'server-only') as children to 'use client' Modal.
// Checks client JS chunks for CLIENT_MODAL_MARKER vs SERVER_CART_MARKER, plus SSR HTML and RSC payload.
// Build B: Modal imports Cart directly -> build fails with the server-only error.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
write('app/ui/cart.js', `import 'server-only'
const secret = 'SERVER_CART_MARKER'
export default function Cart() { return <p data-secret-len={secret.length}>Cart: 2 items</p> }\n`);
write('app/ui/modal.js', `'use client'
export default function Modal({ children }) { return <div data-modal="CLIENT_MODAL_MARKER">{children}</div> }\n`);
write('app/page.js', `import Modal from './ui/modal'
import Cart from './ui/cart'
export default function Page() { return <Modal><Cart /></Modal> }\n`);

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const bA = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
console.log(`build A exit: ${bA.status}`);
if (bA.status !== 0) { console.log((bA.stdout + bA.stderr).slice(-2000)); process.exit(1); }

const chunkDir = path.join(app, '.next/static/chunks');
const jsChunks = fs.readdirSync(chunkDir).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(chunkDir, f), 'utf8')).join('\n');
const clientHasModal = jsChunks.includes('CLIENT_MODAL_MARKER');
const clientHasCart = jsChunks.includes('SERVER_CART_MARKER');

(async () => {
  let ssrHasCart = false; let rscHasCart = false;
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3131'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const html = await (await fetch('http://127.0.0.1:3131/')).text();
    const flight = (html.match(/self\.__next_f\.push\([\s\S]*?<\/script>/g) || []).join('\n');
    ssrHasCart = html.includes('data-modal="CLIENT_MODAL_MARKER"') && html.includes('Cart: 2 items');
    rscHasCart = flight.includes('Cart: 2 items');
  } finally { srv.kill(); }

  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  write('app/ui/modal.js', `'use client'
import Cart from './cart'
export default function Modal() { return <div data-modal="CLIENT_MODAL_MARKER"><Cart /></div> }\n`);
  write('app/page.js', "import Modal from './ui/modal'; export default function Page() { return <Modal /> }\n");
  const bB = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const errTxt = bB.stdout + bB.stderr;
  const serverOnlyError = /server-only/i.test(errTxt);
  console.log(`build B exit: ${bB.status}`);
  for (const l of errTxt.split('\n')) if (/server-only|Client Component|Error:/i.test(l)) console.log(l.trim().slice(0, 150));
  console.log(`result: buildA exit=${bA.status} clientHasModal=${clientHasModal} clientHasCart=${clientHasCart} ssrHasCart=${ssrHasCart} rscHasCart=${rscHasCart}; buildB exit=${bB.status} serverOnlyError=${serverOnlyError}`);
})();
```
