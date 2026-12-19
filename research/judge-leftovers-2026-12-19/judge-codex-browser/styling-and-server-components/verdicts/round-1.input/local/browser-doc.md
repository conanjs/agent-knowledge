# Browser probes for six worked examples (2026-12-19)

The probes of tracker item T-rvf4k6's browser round: the worked-example steps that earlier runs left out because they need a real browser (`../worked-nextjs-antigravity/README.md`, `../worked-react-claude/README.md`). `frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/browser-round-claude 1` extracts each tagged block below into `probes/` and writes `verdicts/round-1.harness.json`. The Next.js probes run on `browser1` (`kb-probe-browser1:1.66.1`: Playwright 1.66.1 with Chromium headless shell 161.0.8219.4, next 16.5.2, react 19.3.1, react-dom 19.3.1, on Node.js 24.22.1); the React probes on `reactbrowser1` (`kb-probe-reactbrowser1:1.0.0`, built on `browser1` from `frameworks/knowledge/tools/run-code-harness/images/reactbrowser1.Dockerfile`, with the React libraries of the examples). Every probe runs with no network: it writes a Next.js app under `/tmp/app`, links `node_modules` to the image's packages, runs `next build` and `next start` on loopback (a production build, since prefetching only runs in production), and drives the pages with Chromium. Each probe ends with a `result:` line built from what it saw; `expect=stdout:` names that whole line, so any other outcome fails. `README.md` maps each probe to its doc and the wording it backs.

## probe-21: prefetching, client navigation and parallel route slots

Backs the Worked example of `knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md`. The Linking and Navigating layout with `<Link href="/blog">` (a static page), `<Link href="/dashboard">` (a dynamic page, `await connection()` then 1.5 s, with a `loading.js`) and a plain `<a href="/contact">`, plus a Client Component counter in the layout; Partial Prefetching and Cache Components off. Chromium opens `/`, records every request with the router's `Next-Router-Prefetch` and `Next-Router-Segment-Prefetch` headers and the prefetch responses for `/dashboard`, clicks the counter twice and sets a marker on `window` (a full page load clears both), then clicks Dashboard, Blog and Contact. Then the Parallel Routes reference's slots under `/slots`: `@team` has a `settings` page, `@analytics` only `page.js` and `default.js`, and `children` a `default.js`; the browser opens `/slots`, follows a `<Link>` to `/slots/settings`, and refreshes.

```js verify id=probe-21 runtime=browser1 expect="stdout:result: prefetched on load: /blog yes, /dashboard yes, /contact no; /dashboard prefetch held the loading state yes, the page data no; Dashboard click: home -> dashboard loading -> dashboard data, count 2, marker kept; Blog click: blog page, 0 non-prefetch requests for /blog, count 2, marker kept; Contact click: contact page, 1 document request, count 0, marker gone; slots soft navigation: children 'slots home', team 'team settings', analytics 'analytics home', marker kept; refresh: children 'children default', team 'team settings', analytics 'analytics default'"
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
```

## probe-22: the Client Cache with and without `staleTimes`

Backs the Client Cache part of the Worked example of `knowledge/nextjs/rendering-and-routing/client-cache-and-request-time-data.md`. A dynamic page without Cache Components (`/dyn`: `await connection()`, then a render count kept in the server module), linked from `/` with a default `<Link>` (no `prefetch={true}`) and no `loading.js`, in two production builds: without `staleTimes`, and with `experimental.staleTimes: { dynamic: 30 }`. In each, a fresh browser context opens `/`, goes to `/dyn` and back to `/` with `<Link>`, to `/dyn` with `<Link>` again, then to `/` with `<Link>` and back to `/dyn` with the browser's back button, and counts the requests for `/dyn` at each step.

```js verify id=probe-22 runtime=browser1 expect="stdout:result: no staleTimes: first <Link> dyn render 1 (1 request for /dyn), <Link> again dyn render 2 (1 request for /dyn), back button dyn render 2 (0 requests for /dyn); staleTimes.dynamic 30: first <Link> dyn render 1 (1 request for /dyn), <Link> again dyn render 1 (0 requests for /dyn), back button dyn render 1 (0 requests for /dyn)"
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
```

## probe-23: TanStack Query next to a Server Component, in a browser

Backs the Worked example of `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md`. The app of `../worked-react-claude/` `probe-02` (the guide's posts page, `getQueryClient()` with `staleTime: 60 * 1000`, a Server Function with `revalidatePath('/posts')`), now in Chromium: the Client Component also has a `useMutation` whose `onSuccess` only calls `invalidateQueries`, and the posts API sends CORS headers so the page can fetch it. For the refocus, `Date.now` in the page is moved 90 s ahead (an init script; set back to real time right after), another tab is brought to the front and the page back, and, if that fires no `visibilitychange`, the probe dispatches one on `document` with `bubbles: true`, as the browser's own event has.

```js verify id=probe-23 runtime=reactbrowser1 expect="stdout:result: first load server 10, client 10 with +0 browser GET; refocus 90 s later: client 11, server 10; useMutation + invalidateQueries: client 12, server 10; Server Function with revalidatePath: server 13, client 13"
// next 16.5.2 with @tanstack/react-query 5.108.9, in Playwright 1.66.1's Chromium: the TanStack Query guide's posts page,
// where a Server Component renders `Nr of posts` and a Client Component renders the same query from the hydrated cache
// with useQuery, plus a useMutation whose onSuccess only calls invalidateQueries, and a form whose Server Function calls
// revalidatePath('/posts'). A production build (next build, next start); a posts API on loopback (10 posts) that sends
// CORS headers, so the page can fetch it. To make the query stale without waiting 60 s, Date.now in the page is moved
// 90 s ahead for the refocus step only.
const http = require('node:http');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const posts = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, title: `post ${i + 1}` }));
const gets = { server: 0, browser: 0 };
const api = http.createServer((req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'GET') gets[req.headers.origin ? 'browser' : 'server']++;
  else if (req.method === 'POST') posts.push({ id: posts.length + 1, title: `post ${posts.length + 1}` });
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(req.method === 'GET' ? posts : { ok: true }));
});
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', "import Providers from './providers'\nexport default function RootLayout({ children }) {\n  return (<html><body><Providers>{children}</Providers></body></html>)\n}\n");
write('app/providers.js', `'use client'
import { environmentManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { staleTime: 60 * 1000 } } })
}
let browserQueryClient = undefined
function getQueryClient() {
  if (environmentManager.isServer()) return makeQueryClient()
  if (!browserQueryClient) browserQueryClient = makeQueryClient()
  return browserQueryClient
}
export default function Providers({ children }) {
  const queryClient = getQueryClient()
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
`);
write('app/get-posts.js', "export async function getPosts() {\n  return (await fetch('http://127.0.0.1:4100/posts')).json()\n}\n");
write('app/posts/page.js', `import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import { getPosts } from '../get-posts'
import { addPost } from './actions'
import Posts from './posts'
export default async function PostsPage() {
  const queryClient = new QueryClient()
  const posts = await queryClient.query({ queryKey: ['posts'], queryFn: getPosts })
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div id="count">Nr of posts: {posts.length}</div>
      <Posts />
      <form action={addPost}><button id="server-add">Add post (Server Function)</button></form>
    </HydrationBoundary>
  )
}
`);
write('app/posts/posts.js', `'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getPosts } from '../get-posts'
export default function Posts() {
  const queryClient = useQueryClient()
  const { data } = useQuery({ queryKey: ['posts'], queryFn: getPosts })
  const mutation = useMutation({
    mutationFn: () => fetch('http://127.0.0.1:4100/posts', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['posts'] }),
  })
  return (
    <>
      <ul id="list">{data.map((p) => <li key={p.id}>{p.title}</li>)}</ul>
      <button id="client-add" onClick={() => mutation.mutate()}>Add post (useMutation)</button>
    </>
  )
}
`);
write('app/posts/actions.js', `'use server'
import { revalidatePath } from 'next/cache'
export async function addPost() {
  await fetch('http://127.0.0.1:4100/posts', { method: 'POST' })
  revalidatePath('/posts')
}
`);
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => new Promise((res) => { const c = spawn(process.execPath, args, { cwd: app }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (status) => res({ status, out })); });
(async () => {
  await new Promise((r) => api.listen(4100, '127.0.0.1', r));
  const b = await run([next, 'build']);
  console.log(`--- next build: exit ${b.status}`);
  for (const l of b.out.split('\n')) if (/^[┌├└] |Compiled|rror/.test(l)) console.log(l.trimEnd());
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3123'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
  const browser = await chromium.launch();
  console.log(`versions: next ${v('next')}, react ${v('react')}, @tanstack/react-query ${v('@tanstack/react-query')}, @tanstack/query-core ${v('@tanstack/query-core')}, playwright ${v('playwright')}, chromium ${browser.version()}, node ${process.version}`);
  const context = await browser.newContext();
  // Date.now in the page reads a shift the probe can set; visibilitychange events the page receives are recorded.
  await context.addInitScript(() => {
    const real = Date.now.bind(Date);
    window.__shift = 0;
    Date.now = () => real() + window.__shift;
    window.__visibility = [];
    document.addEventListener('visibilitychange', () => window.__visibility.push(document.visibilityState));
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const seen = () => page.evaluate(() => ({ count: document.querySelector('#count')?.textContent, items: document.querySelectorAll('#list li').length }));
  const waitItems = (n, timeout = 20000) => page.waitForFunction((k) => document.querySelectorAll('#list li').length === k, n, { timeout }).then(() => true, () => false);
  const fmt = (s) => `server '${s.count}', client list ${s.items} <li>`;
  const atBuild = gets.server;

  // Step 1-2: first load.
  await page.goto('http://127.0.0.1:3123/posts');
  await page.waitForLoadState('networkidle');
  await sleep(500);
  const s1 = await seen();
  const g1 = gets.browser;
  console.log(`--- first load: ${fmt(s1)}; API GETs: ${atBuild} at build, ${g1} from the browser`);

  // Step 3: a post is added to the API, Date.now moves 90 s ahead, and the window is refocused.
  posts.push({ id: 11, title: 'post 11' });
  await page.evaluate(() => { window.__shift = 90 * 1000; });
  const other = await context.newPage();
  await other.bringToFront();
  await sleep(300);
  await page.bringToFront();
  await sleep(300);
  const visibility = await page.evaluate(() => window.__visibility.join(' -> ') || 'none');
  let refocus = `bringToFront of another tab and back: visibilitychange events ${visibility}`;
  if (!(await waitItems(11, 3000))) {
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    refocus += '; then the probe dispatched a visibilitychange event on document, bubbling as the browser\'s own does';
    await waitItems(11);
  }
  await sleep(300);
  await page.evaluate(() => { window.__shift = 0; });
  const s3 = await seen();
  const g3 = gets.browser - g1;
  console.log(`--- refocus 90 s later (${refocus}): ${fmt(s3)}; browser GETs +${g3}`);

  // Step 4: useMutation, whose onSuccess only calls invalidateQueries.
  const g4b = gets.browser;
  await page.click('#client-add');
  await waitItems(12);
  await sleep(300);
  const s4 = await seen();
  console.log(`--- useMutation + invalidateQueries: ${fmt(s4)}; browser GETs +${gets.browser - g4b}`);

  // Step 5: the form's Server Function, which calls revalidatePath('/posts').
  const g5b = gets.browser; const g5s = gets.server;
  await page.click('#server-add');
  await page.waitForFunction(() => document.querySelector('#count')?.textContent !== 'Nr of posts: 10').catch(() => {});
  await sleep(1000);
  const s5 = await seen();
  console.log(`--- Server Function addPost with revalidatePath: ${fmt(s5)}; API GETs +${gets.server - g5s} from the server, +${gets.browser - g5b} from the browser; API has ${posts.length} posts`);
  await browser.close();
  srv.kill(); api.close();
  const n = (s) => s.count.replace('Nr of posts: ', '');
  console.log(`result: first load server ${n(s1)}, client ${s1.items} with +${g1} browser GET; refocus 90 s later: client ${s3.items}, server ${n(s3)}; useMutation + invalidateQueries: client ${s4.items}, server ${n(s4)}; Server Function with revalidatePath: server ${n(s5)}, client ${s5.items}`);
  process.exit(0);
})();
```

## probe-24: RTK Query, a Server Function and the Redux guide's "Mutations" check

Backs step 6 of the Worked example of `knowledge/react/data-fetching/rtk-query-with-nextjs-app-router.md`. `/posts` shows a Server Component list and, below the root layout's `'use client'` `StoreProvider` (`useState(makeStore)`, react-redux's `Provider`), a Client Component list from `useGetPostsQuery()` with the RTK Query page's `getPosts` / `editPost` slice, a button that runs `editPost`, and the form of `probe-03` whose Server Function calls `revalidatePath('/posts')`, then `redirect('/posts')`. `/about` is the route to navigate away to. Chromium performs each mutation, then navigates away and back with `<Link>`.

```js verify id=probe-24 runtime=reactbrowser1 expect="stdout:result: first load: Server Component: 3 posts, post 1 'post 1'; RTK Query: 3 posts, post 1 'post 1'; editPost: Server Component: 3 posts, post 1 'post 1'; RTK Query: 3 posts, post 1 'post 1 (edited)'; away and back: Server Component: 3 posts, post 1 'post 1'; RTK Query: 3 posts, post 1 'post 1 (edited)'; Server Function createPost: Server Component: 4 posts, post 1 'post 1 (edited)'; RTK Query: 3 posts, post 1 'post 1 (edited)', URL /posts; away and back: Server Component: 4 posts, post 1 'post 1 (edited)'; RTK Query: 3 posts, post 1 'post 1 (edited)'"
// @reduxjs/toolkit 2.16.0 (RTK Query) with react-redux 9.3.1 and next 16.5.2, in Playwright 1.66.1's Chromium: the Redux
// guide's "Mutations" check, perform a mutation, navigate away from the route and back. /posts holds a Server Component
// list and a Client Component list from useGetPostsQuery() (the RTK Query page's getPosts / editPost slice, in a store
// made by makeStore in a 'use client' StoreProvider in the root layout), a button that runs editPost, and a form whose
// Server Function calls revalidatePath('/posts') and then redirect('/posts'). /about is the other route. A production
// build (next build, next start); a posts API on loopback (posts 1, 2 and 3) that sends CORS headers.
const http = require('node:http');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const posts = [1, 2, 3].map((id) => ({ id, name: `post ${id}` }));
const gets = { server: 0, browser: 0 };
const api = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', 'content-type');
    res.setHeader('access-control-allow-methods', 'GET, POST');
    const m = req.url.match(/^\/post\/(\d+)$/);
    if (req.method === 'GET' && req.url === '/posts') gets[req.headers.origin ? 'browser' : 'server']++;
    else if (req.method === 'POST' && m) Object.assign(posts.find((p) => p.id === Number(m[1])), JSON.parse(body));
    else if (req.method === 'POST' && req.url === '/post') posts.push({ id: posts.length + 1, ...JSON.parse(body) });
    res.setHeader('content-type', 'application/json');
    res.end(req.method === 'OPTIONS' ? '' : JSON.stringify(req.url === '/posts' ? posts : { ok: true }));
  });
});
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('lib/api.js', `import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
export const api = createApi({
  baseQuery: fetchBaseQuery({ baseUrl: 'http://127.0.0.1:4100/' }),
  tagTypes: ['Post'],
  endpoints: (build) => ({
    getPosts: build.query({
      query: () => '/posts',
      providesTags: (result) => (result ? [...result.map(({ id }) => ({ type: 'Post', id })), 'Post'] : ['Post']),
    }),
    editPost: build.mutation({ query: (body) => ({ url: \`post/\${body.id}\`, method: 'POST', body }), invalidatesTags: ['Post'] }),
  }),
})
export const { useGetPostsQuery, useEditPostMutation } = api
`);
write('lib/store.js', `import { configureStore } from '@reduxjs/toolkit'
import { api } from './api'
export const makeStore = () => configureStore({ reducer: { [api.reducerPath]: api.reducer }, middleware: (gDM) => gDM().concat(api.middleware) })
`);
write('app/StoreProvider.js', `'use client'
import { useState } from 'react'
import { Provider } from 'react-redux'
import { makeStore } from '../lib/store'
export default function StoreProvider({ children }) {
  const [store] = useState(makeStore)
  return <Provider store={store}>{children}</Provider>
}
`);
write('app/layout.js', `import Link from 'next/link'
import StoreProvider from './StoreProvider'
export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <nav><Link id="to-posts" href="/posts">Posts</Link> <Link id="to-about" href="/about">About</Link></nav>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  )
}
`);
write('app/about/page.js', 'export default function Page() { return <p id="about">about page</p> }\n');
write('app/posts/page.js', `import { createPost } from '../actions'
import ClientPosts from './client-posts'
export default async function Page() {
  const posts = await (await fetch('http://127.0.0.1:4100/posts')).json()
  return (
    <main>
      <p id="server">{\`Server Component: \${posts.length} posts, post 1 '\${posts[0].name}'\`}</p>
      <ClientPosts />
      <form action={createPost}><button id="new-post">New post</button></form>
    </main>
  )
}
`);
write('app/posts/client-posts.js', `'use client'
import { useEditPostMutation, useGetPostsQuery } from '../../lib/api'
export default function ClientPosts() {
  const { data } = useGetPostsQuery()
  const [editPost] = useEditPostMutation()
  return (
    <>
      <p id="client">{data ? \`RTK Query: \${data.length} posts, post 1 '\${data[0].name}'\` : 'RTK Query: no data yet'}</p>
      <button id="edit" onClick={() => editPost({ id: 1, name: 'post 1 (edited)' })}>Edit post 1</button>
    </>
  )
}
`);
write('app/actions.js', `'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
export async function createPost() {
  await fetch('http://127.0.0.1:4100/post', { method: 'POST', body: JSON.stringify({ name: 'new post' }) })
  revalidatePath('/posts')
  redirect('/posts')
  console.log('after redirect')
}
`);
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => new Promise((res) => { const c = spawn(process.execPath, args, { cwd: app }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (status) => res({ status, out })); });
(async () => {
  await new Promise((r) => api.listen(4100, '127.0.0.1', r));
  const b = await run([next, 'build']);
  console.log(`--- next build: exit ${b.status}`);
  for (const l of b.out.split('\n')) if (/^[┌├└] |Compiled|rror/.test(l)) console.log(l.trimEnd());
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3124'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
  const browser = await chromium.launch();
  console.log(`versions: @reduxjs/toolkit ${v('@reduxjs/toolkit')}, react-redux ${v('react-redux')}, next ${v('next')}, react ${v('react')}, playwright ${v('playwright')}, chromium ${browser.version()}, node ${process.version}`);
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  const both = () => page.evaluate(() => `${document.querySelector('#server')?.textContent}; ${document.querySelector('#client')?.textContent}`);
  const waitText = (sel, part) => page.waitForFunction(([s, p]) => (document.querySelector(s)?.textContent ?? '').includes(p), [sel, part]);
  const awayAndBack = async () => {
    const g = gets.browser;
    await page.click('#to-about'); await waitText('#about', 'about page');
    await page.click('#to-posts'); await waitText('#client', 'RTK Query:'); await page.waitForSelector('#server');
    await sleep(1000);
    return `${await both()} (browser GETs +${gets.browser - g})`;
  };
  const steps = [];
  await page.goto('http://127.0.0.1:3124/posts');
  await waitText('#client', 'RTK Query: 3');
  steps.push(`first load: ${await both()} (browser GETs ${gets.browser})`);
  let g = gets.browser;
  await page.click('#edit');
  await waitText('#client', 'post 1 (edited)');
  await sleep(500);
  steps.push(`editPost: ${await both()} (browser GETs +${gets.browser - g})`);
  steps.push(`away and back: ${await awayAndBack()}`);
  g = gets.browser;
  await page.click('#new-post');
  await waitText('#server', '4 posts');
  await sleep(1000);
  steps.push(`Server Function createPost: ${await both()}, URL ${new URL(page.url()).pathname} (browser GETs +${gets.browser - g})`);
  steps.push(`away and back: ${await awayAndBack()}`);
  for (const s of steps) console.log(`--- ${s}`);
  console.log(`--- next start log has "after redirect": ${log.includes('after redirect')}`);
  await browser.close();
  srv.kill(); api.close();
  console.log(`result: ${steps.map((s) => s.replace(/ \(browser GETs [^)]*\)/, '')).join('; ')}`);
  process.exit(0);
})();
```

## probe-25: the click on a Material UI and a Mantine button rendered as a link

Backs the click in the Worked example of `knowledge/react/ui-libraries/styling-and-server-components.md`. Build 3 of `../worked-react-claude/` `probe-05` (both libraries' `<Button component={Link}>` in a page file without `'use client'`, with `Link` from a `'use client'` re-export), then a click in Chromium on each page, as the lab's `scripts/nav-click.mjs` did in headless Edge: a marker set on `window` before the click, the URL and target text after it, and the requests made after it.

```js verify id=probe-25 runtime=reactbrowser1 expect="stdout:result: build exit 0; /mui-wrapped click: /mui-target 'MUI target', marker kept, 0 requests; /mantine-wrapped click: /mantine-target 'Mantine target', marker kept, 0 requests"
// next 16.5.2 with @mui/material 9.6.0 (AppRouterCacheProvider from @mui/material-nextjs 9.6.0, Emotion 11.14) and
// @mantine/core 9.9.1, in Playwright 1.66.1's Chromium: the click of the styling Worked example. Build 3 of probe-05
// (research/judge-leftovers-2026-12-19/worked-react-claude): each library's <Button component={Link} href=...> in a page
// file without 'use client', with Link from a 'use client' module that re-exports next/link. A production build (next
// build, next start); for each page the browser sets a marker on window, clicks the button, and reports where it went,
// whether the marker survived (a full page load would clear it) and the requests made after the click.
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
write('app/(mui)/layout.js', `import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AppRouterCacheProvider>{children}</AppRouterCacheProvider>
      </body>
    </html>
  );
}
`);
write('app/(mantine)/layout.js', `import '@mantine/core/styles.css';
import { ColorSchemeScript, MantineProvider, mantineHtmlProps } from '@mantine/core';

export default function RootLayout({ children }) {
  return (
    <html lang="en" {...mantineHtmlProps}>
      <head>
        <ColorSchemeScript />
      </head>
      <body>
        <MantineProvider>{children}</MantineProvider>
      </body>
    </html>
  );
}
`);
write('app/(mui)/mui-target/page.js', "export default function Page() {\n  return <h1 id=\"target\">MUI target</h1>;\n}\n");
write('app/(mantine)/mantine-target/page.js', "export default function Page() {\n  return <h1 id=\"target\">Mantine target</h1>;\n}\n");
write('components/client-link.js', "'use client';\nimport Link from 'next/link';\n\nexport default Link;\n");
const page = (lib) => `// Server Component file (no 'use client')
import Link from '../../../components/client-link';
${lib === 'mui' ? "import Button from '@mui/material/Button';" : "import { Button } from '@mantine/core';"}

export default function Page() {
  return (
    <Button id="nav" component={Link} href="/${lib}-target"${lib === 'mui' ? ' variant="contained"' : ''}>
      Go to target
    </Button>
  );
}
`;
write('app/(mui)/mui-wrapped/page.js', page('mui'));
write('app/(mantine)/mantine-wrapped/page.js', page('mantine'));
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => new Promise((res) => { const c = spawn(process.execPath, args, { cwd: app }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (status) => res({ status, out })); });
(async () => {
  const b = await run([next, 'build']);
  console.log(`--- next build: exit ${b.status}`);
  for (const l of b.out.split('\n')) if (/^[┌├└] |Compiled|rror/.test(l)) console.log(l.trimEnd());
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3125'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
  const browser = await chromium.launch();
  console.log(`versions: next ${v('next')}, react ${v('react')}, @mui/material ${v('@mui/material')}, @mui/material-nextjs ${v('@mui/material-nextjs')}, @emotion/react ${v('@emotion/react')}, @emotion/cache ${v('@emotion/cache')}, @mantine/core ${v('@mantine/core')}, playwright ${v('playwright')}, chromium ${browser.version()}, node ${process.version}`);
  const results = [];
  for (const [p, target] of [['mui-wrapped', '/mui-target'], ['mantine-wrapped', '/mantine-target']]) {
    const tab = await browser.newPage();
    tab.setDefaultTimeout(20000);
    const res = await tab.goto(`http://127.0.0.1:3125/${p}`);
    await tab.waitForLoadState('networkidle');
    const clicked = await tab.evaluate(() => document.querySelector('#nav').outerHTML.slice(0, 200));
    await tab.evaluate(() => { window.__marker = 'set before click'; });
    const after = [];
    tab.on('request', (r) => after.push(`${r.resourceType()} ${new URL(r.url()).pathname}`));
    await tab.click('#nav');
    await tab.waitForURL(`**${target}`);
    await tab.waitForSelector('#target');
    await sleep(500);
    const got = await tab.evaluate(() => ({ text: document.querySelector('#target').textContent, marker: window.__marker ?? 'gone' }));
    console.log(`--- /${p} (HTTP ${res.status()}), clicked: ${clicked}\n    after the click: URL ${new URL(tab.url()).pathname}, #target '${got.text}', window marker ${got.marker}, requests: ${after.length ? after.join(', ') : 'none'}`);
    results.push(`/${p} click: ${new URL(tab.url()).pathname} '${got.text}', marker ${got.marker === 'set before click' ? 'kept' : 'gone'}, ${after.length} request${after.length === 1 ? '' : 's'}`);
    await tab.close();
  }
  await browser.close();
  srv.kill();
  console.log(`result: build exit ${b.status}; ${results.join('; ')}`);
  process.exit(0);
})();
```
