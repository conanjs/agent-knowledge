// next 16.5.2 and react 19.3.1, driven by Playwright 1.66.1's Chromium: the Client Cache part of the Worked example of
// client-cache-and-request-time-data. A dynamic page without Cache Components (/dyn: await connection(), then a render
// count), linked from / with a default <Link> (no prefetch={true}) and no loading.js, in two production builds:
// A without staleTimes, B with experimental.staleTimes: { dynamic: 30 }. In each, the browser opens /, goes to /dyn and
// back to / with <Link>, goes to /dyn with <Link> again, then to / with <Link> and back to /dyn with the back button.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('app/layout.js', `import Link from 'next/link'
export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <nav><Link id="home" href="/">Home</Link> <Link id="dyn" href="/dyn">Dyn</Link></nav>
        <main>{children}</main>
      </body>
    </html>
  )
}
`);
write('app/page.js', 'export default function Page() { return <p id="page">home</p> }\n');
write('app/dyn/page.js', `import { connection } from 'next/server'
let renders = 0
export default async function Page() {
  await connection()
  renders++
  return <p id="page">dyn render {renders}</p>
}
`);
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => new Promise((res) => { const c = spawn(process.execPath, args, { cwd: app }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (status) => res({ status, out })); });
(async () => {
  const browser = await chromium.launch();
  console.log(`versions: next ${v('next')}, react ${v('react')}, react-dom ${v('react-dom')}, playwright ${v('playwright')}, chromium ${browser.version()}, node ${process.version}`);
  const results = [];
  for (const [label, config] of [
    ['no staleTimes', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n"],
    ['staleTimes.dynamic 30', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/', experimental: { staleTimes: { dynamic: 30 } } }\n"],
  ]) {
    write('next.config.js', config);
    fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
    const b = await run([next, 'build']);
    console.log(`--- build (${label}): exit ${b.status}`);
    for (const l of b.out.split('\n')) if (/^[┌├└] |Compiled|rror|staleTimes/.test(l)) console.log(l.trimEnd());
    let log = '';
    const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3122'], { cwd: app });
    srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
    for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
    const page = await (await browser.newContext()).newPage();
    page.setDefaultTimeout(20000);
    const dynReqs = [];
    page.on('request', (r) => { if (new URL(r.url()).pathname === '/dyn') { const h = r.headers(); dynReqs.push(h['next-router-prefetch'] === '1' ? `prefetch${h['next-router-segment-prefetch'] ? ` (segment ${h['next-router-segment-prefetch']})` : ''}` : r.resourceType()); } });
    const shown = () => page.evaluate(() => document.querySelector('#page')?.textContent);
    const go = async (sel, want) => { await page.click(sel); await page.waitForFunction((w) => document.querySelector('#page')?.textContent.startsWith(w), want); await sleep(300); };
    const since = (n) => `${dynReqs.length - n} request${dynReqs.length - n === 1 ? '' : 's'} for /dyn`;
    await page.goto('http://127.0.0.1:3122/');
    await page.waitForLoadState('networkidle');
    const onLoad = `${dynReqs.length} prefetch request${dynReqs.length === 1 ? '' : 's'} for /dyn`;
    let n = dynReqs.length;
    await go('#dyn', 'dyn render');
    const first = `${await shown()} (${since(n)})`;
    await go('#home', 'home');
    n = dynReqs.length;
    await go('#dyn', 'dyn render');
    const link = `${await shown()} (${since(n)})`;
    await go('#home', 'home');
    n = dynReqs.length;
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('#page')?.textContent.startsWith('dyn render'));
    await sleep(300);
    const back = `${await shown()} (${since(n)})`;
    console.log(`--- ${label}: on load ${onLoad}; <Link> to /dyn: ${first}; <Link> to / and <Link> to /dyn again: ${link}; <Link> to /, then the back button: ${back}; request kinds for /dyn: ${dynReqs.join(', ')}`);
    results.push(`${label}: first <Link> ${first}, <Link> again ${link}, back button ${back}`);
    await page.context().close();
    srv.kill();
    await sleep(500);
  }
  await browser.close();
  console.log(`result: ${results.join('; ')}`);
  process.exit(0);
})();
