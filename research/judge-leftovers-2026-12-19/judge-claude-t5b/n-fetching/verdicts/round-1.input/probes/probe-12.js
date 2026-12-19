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
