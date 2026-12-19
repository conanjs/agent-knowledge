// next 16.5.2 and react 19.3.1, driven by Playwright 1.66.1's Chromium: the Worked example of navigation-and-prefetching.
// A production build (next build, next start) of the Linking and Navigating layout: <Link href="/blog"> (a static page),
// <Link href="/dashboard"> (a dynamic page with loading.js), a plain <a href="/contact">, and a Client Component counter
// in the layout. Partial Prefetching and Cache Components are off. Then the Parallel Routes reference's slots, under
// /slots: @team has a settings page, @analytics has none, and both have a default.js only where the docs put one.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', `import Link from 'next/link'
import Counter from './counter'
export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <nav>
          <Link href="/blog">Blog</Link>
          <Link href="/dashboard">Dashboard</Link>
          <a href="/contact">Contact</a>
          <Counter />
        </nav>
        <main>{children}</main>
      </body>
    </html>
  )
}
`);
write('app/counter.js', `'use client'
import { useState } from 'react'
export default function Counter() {
  const [n, setN] = useState(0)
  return <button id="count" onClick={() => setN(n + 1)}>count {n}</button>
}
`);
write('app/page.js', 'export default function Page() { return <p id="page">home</p> }\n');
write('app/blog/page.js', 'export default function Page() { return <p id="page">blog page</p> }\n');
write('app/contact/page.js', 'export default function Page() { return <p id="page">contact page</p> }\n');
write('app/dashboard/loading.js', 'export default function Loading() { return <p id="page">dashboard loading</p> }\n');
write('app/dashboard/page.js', `import { connection } from 'next/server'
export default async function Page() {
  await connection()
  await new Promise((r) => setTimeout(r, 1500))
  return <p id="page">dashboard data</p>
}
`);
write('app/slots/layout.js', `export default function Layout({ children, team, analytics }) {
  return <section><div id="children">{children}</div><div id="team">{team}</div><div id="analytics">{analytics}</div></section>
}
`);
write('app/slots/page.js', "import Link from 'next/link'\nexport default function Page() { return <Link id=\"to-settings\" href=\"/slots/settings\">slots home</Link> }\n");
write('app/slots/default.js', 'export default function Default() { return <span>children default</span> }\n');
write('app/slots/@team/page.js', 'export default function Page() { return <span>team home</span> }\n');
write('app/slots/@team/settings/page.js', 'export default function Page() { return <span>team settings</span> }\n');
write('app/slots/@analytics/page.js', 'export default function Page() { return <span>analytics home</span> }\n');
write('app/slots/@analytics/default.js', 'export default function Default() { return <span>analytics default</span> }\n');

const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => new Promise((res) => { const c = spawn(process.execPath, args, { cwd: app }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (status) => res({ status, out })); });
(async () => {
  const b = await run([next, 'build']);
  console.log(`--- next build: exit ${b.status}`);
  for (const l of b.out.split('\n')) if (/^[┌├└│] |Compiled|rror/.test(l)) console.log(l.trimEnd());
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3121'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
  const base = 'http://127.0.0.1:3121';
  const browser = await chromium.launch();
  console.log(`versions: next ${v('next')}, react ${v('react')}, react-dom ${v('react-dom')}, playwright ${v('playwright')}, chromium ${browser.version()}, node ${process.version}`);
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  // Every request the page makes, with the router's headers, tagged with the step it happened in.
  let step = 'load';
  const reqs = [];
  const bodies = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/_next/static')) return;
    const h = r.headers();
    reqs.push({ step, path: u.pathname, prefetch: h['next-router-prefetch'] === '1', segment: h['next-router-segment-prefetch'] ?? '', rsc: h.rsc === '1', type: r.resourceType() });
  });
  page.on('response', (res) => {
    const h = res.request().headers();
    if (h['next-router-prefetch'] === '1') bodies.push(res.text().then((t) => ({ path: new URL(res.url()).pathname, segment: h['next-router-segment-prefetch'] ?? '', t })).catch(() => ({ path: '', t: '' })));
  });
  const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? '(none)', sel);
  const marker = () => page.evaluate(() => window.__marker ?? 'gone');
  const show = (r) => `${r.type} ${r.path}${r.rsc ? ' RSC' : ''}${r.prefetch ? ' prefetch' : ''}${r.segment ? ` segment=${r.segment}` : ''}`;

  // Step 1-2: open /, let the links in the viewport prefetch.
  const first = await page.goto(base + '/');
  await page.waitForLoadState('networkidle');
  await sleep(1000);
  console.log(`--- step 1, open / (HTTP ${first.status()}); requests:`);
  for (const r of reqs.filter((x) => x.step === 'load')) console.log(`    ${show(r)}`);
  const fetched = (p) => (reqs.some((r) => r.step === 'load' && r.prefetch && r.path.startsWith(p)) ? 'yes' : 'no');
  const pre = await Promise.all(bodies);
  const dash = pre.filter((x) => x.path.startsWith('/dashboard')).map((x) => x.t).join('\n');
  const dashLoading = dash.includes('dashboard loading') ? 'yes' : 'no';
  const dashData = dash.includes('dashboard data') ? 'yes' : 'no';
  console.log(`--- step 2, prefetched: /blog ${fetched('/blog')}, /dashboard ${fetched('/dashboard')}, /contact ${fetched('/contact')}; /dashboard prefetch responses hold "dashboard loading": ${dashLoading}, "dashboard data": ${dashData}`);

  // The layout's counter is clicked twice, and a marker is set on window (a full page load would lose both).
  await page.click('#count'); await page.click('#count');
  await page.evaluate(() => { window.__marker = 'kept'; });

  // Step 3-4: click Dashboard and record every text #page shows, from before the click until the data arrives.
  step = 'dashboard';
  await page.evaluate(() => {
    window.__seen = [document.querySelector('#page')?.textContent];
    new MutationObserver(() => {
      const t = document.querySelector('#page')?.textContent;
      if (window.__seen.at(-1) !== t) window.__seen.push(t);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await page.click('text=Dashboard');
  await page.waitForFunction(() => document.querySelector('#page')?.textContent === 'dashboard data');
  const seen = await page.evaluate(() => window.__seen);
  const dashStep = `${seen.join(' -> ')}, ${await text('#count')}, marker ${await marker()}`;
  console.log(`--- steps 3-4, click Dashboard: #page showed ${seen.join(' -> ')}; layout ${await text('#count')}; window marker ${await marker()}; URL ${new URL(page.url()).pathname}; requests:`);
  for (const r of reqs.filter((x) => x.step === 'dashboard')) console.log(`    ${show(r)}`);

  // Step 5: click Blog.
  step = 'blog';
  await page.click('text=Blog');
  await page.waitForFunction(() => document.querySelector('#page')?.textContent === 'blog page');
  await sleep(500);
  const blogReqs = reqs.filter((x) => x.step === 'blog' && x.path.startsWith('/blog') && !x.prefetch);
  const blogStep = `${await text('#page')}, ${blogReqs.length} non-prefetch requests for /blog, ${await text('#count')}, marker ${await marker()}`;
  console.log(`--- step 5, click Blog: #page ${await text('#page')}; layout ${await text('#count')}; window marker ${await marker()}; requests:`);
  for (const r of reqs.filter((x) => x.step === 'blog')) console.log(`    ${show(r)}`);

  // Step 6: click the plain <a href="/contact">.
  step = 'contact';
  await Promise.all([page.waitForURL('**/contact'), page.click('text=Contact')]);
  await page.waitForLoadState('load');
  const contactStep = `${await text('#page')}, ${reqs.filter((x) => x.step === 'contact' && x.type === 'document').length} document request, ${await text('#count')}, marker ${await marker()}`;
  console.log(`--- step 6, click Contact: #page ${await text('#page')}; layout ${await text('#count')}; window marker ${await marker()}; requests:`);
  for (const r of reqs.filter((x) => x.step === 'contact')) console.log(`    ${show(r)}`);

  // Slots: open /slots, soft-navigate to /slots/settings with <Link>, then refresh.
  step = 'slots';
  await page.goto(base + '/slots');
  await page.evaluate(() => { window.__marker = 'kept'; });
  const slots = async () => `children '${await text('#children')}', team '${await text('#team')}', analytics '${await text('#analytics')}'`;
  const s0 = await slots();
  await page.click('#to-settings');
  await page.waitForFunction(() => document.querySelector('#team')?.textContent === 'team settings');
  const s1 = `${await slots()}, marker ${await marker()}`;
  const r2 = await page.reload();
  const s2 = await slots();
  console.log(`--- slots: open /slots: ${s0}\n    <Link> to /slots/settings: ${s1}\n    refresh (HTTP ${r2.status()}): ${s2}`);
  await browser.close();
  srv.kill();
  console.log(`result: prefetched on load: /blog ${fetched('/blog')}, /dashboard ${fetched('/dashboard')}, /contact ${fetched('/contact')}; /dashboard prefetch held the loading state ${dashLoading}, the page data ${dashData}; Dashboard click: ${dashStep}; Blog click: ${blogStep}; Contact click: ${contactStep}; slots soft navigation: ${s1}; refresh: ${s2}`);
  process.exit(0);
})();
