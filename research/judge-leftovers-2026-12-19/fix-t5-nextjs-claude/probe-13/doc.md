# probe-13 rerun: `updateTag` vs `revalidateTag('products', 'max')` vs `revalidateTag('products', { expire: 0 })` (2026-12-19)

Backs the Worked example in `knowledge/nextjs/data-and-caching/revalidation.md`. The block of `../../worked-nextjs-antigravity/doc.md` (`probe-13`), changed so that `expect=` checks every value the doc reports: the build's call count, each stage's call count, the Server Action's status and `x-action-revalidated` header, and the webhooks' `{"ok":true}` bodies (`webhookOkTrue`, true when the body is exactly that text) now sit in the result line with the cached labels. `../README.md` says what changed and why. Run: `node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13 1`.

```js verify id=probe-13 runtime=next16 expect="stdout:result: build exit=0 buildApiHits=1; initial=v1 cached=v1 apiHits=1; updateTag status=200 revalidatedHdr=1 actionBody=v2 nextGet=v2 apiHits=2; swr webhookOkTrue=true webhookHitsDelta=0 firstGet=v2 apiHitsAfterWait=3 laterGet=v3; expire0 webhookOkTrue=true webhookHitsDelta=0 firstGet=v4 apiHits=4"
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
  const buildApiHits = apiHits;
  console.log(`build exit: ${b.status}, buildApiHits: ${buildApiHits}`);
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
    const hitsBefore = apiHits;
    console.log(`before: g1=${extractV(g1)} g2=${extractV(g2)} apiHits=${hitsBefore}`);

    const actRes = await fetch(`${base}/products`, {
      method: 'POST',
      headers: { 'Next-Action': actionId, Origin: base, Accept: 'text/x-component', 'Content-Type': 'text/plain;charset=UTF-8' },
      body: '[]',
    });
    const actBody = await actRes.text();
    const g3 = await (await fetch(`${base}/products`)).text();
    const hitsAfterAction = apiHits;
    const revalidatedHdr = actRes.headers.get('x-action-revalidated');
    console.log(`updateTag: status=${actRes.status} revalidatedHdr=${revalidatedHdr} bodyV=${extractV(actBody)} nextGet=${extractV(g3)} apiHits=${hitsAfterAction}`);

    await bump();
    const hBeforeSwr = apiHits;
    const w1 = await (await fetch(`${base}/api/webhook/swr`, { method: 'POST' })).text();
    const swrDelta = apiHits - hBeforeSwr;
    const g4 = await (await fetch(`${base}/products`)).text();
    await new Promise((r) => setTimeout(r, 500));
    const hitsAfterWait = apiHits;
    const g5 = await (await fetch(`${base}/products`)).text();
    console.log(`swr: webhook=${w1} hitsDelta=${swrDelta} firstGet=${extractV(g4)} apiHitsAfterWait=${hitsAfterWait} laterGet=${extractV(g5)}`);

    await bump();
    const hBeforeExp = apiHits;
    const w2 = await (await fetch(`${base}/api/webhook/expire`, { method: 'POST' })).text();
    const expDelta = apiHits - hBeforeExp;
    const g6 = await (await fetch(`${base}/products`)).text();
    const hitsAfterExpire = apiHits;
    console.log(`expire0: webhook=${w2} hitsDelta=${expDelta} firstGet=${extractV(g6)} apiHits=${hitsAfterExpire}`);

    const okTrue = (t) => t === '{"ok":true}';
    console.log(`result: build exit=${b.status} buildApiHits=${buildApiHits}; initial=${extractV(g1)} cached=${extractV(g2)} apiHits=${hitsBefore}; updateTag status=${actRes.status} revalidatedHdr=${revalidatedHdr} actionBody=${extractV(actBody)} nextGet=${extractV(g3)} apiHits=${hitsAfterAction}; swr webhookOkTrue=${okTrue(w1)} webhookHitsDelta=${swrDelta} firstGet=${extractV(g4)} apiHitsAfterWait=${hitsAfterWait} laterGet=${extractV(g5)}; expire0 webhookOkTrue=${okTrue(w2)} webhookHitsDelta=${expDelta} firstGet=${extractV(g6)} apiHits=${hitsAfterExpire}`);
  } finally { srv.kill(); api.closeAllConnections?.(); api.close(); }
})();
```
