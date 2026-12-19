# Fix-round probes for five React worked examples (2026-12-19)

Follow-up run for `research/judge-leftovers-2026-12-19/judge-antigravity-t5/README.md` and the new `expect=` rule in `frameworks/knowledge/agents/knowledge-judge/body.md` (every value a doc reports from a probe must be checked by the probe's `expect=`). `run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-react-antigravity 1` extracts the tagged blocks below into `probes/` and writes `verdicts/round-1.harness.json`.

Included probes: `probe-01`, `probe-03`, `probe-04`, `probe-05` (`reactlibs1`, image `kb-probe-reactlibs1:1.0.0`) and `probe-23` (`reactbrowser1`, image `kb-probe-reactbrowser1:1.0.0`). Not changed or rerun: `probe-02` (superseded by `probe-23` as the Worked example; only its References description is corrected), `probe-24` and `probe-25` (no finding from `judge-antigravity-t5` applied to them).

## probe-01: React Compiler (`react-compiler.md`)

Strengthens `result:` and `expect=` to check all printed versions, the exact first import line, line-for-line equality of compiled `MyApp` against react.dev's Check Build Output example, character-for-character equality of `Counter` (with no `_c`), ESLint exit 1, problem count `2 problems (2 errors, 0 warnings)`, and two `react-hooks/refs` errors titled `Cannot access refs during render` on line 10 (`10:3` and `10:21`).

```js verify id=probe-01 runtime=reactlibs1 expect="stdout:result: versions @babel/core 8.1.8, babel-plugin-react-compiler 1.0.0, @babel/plugin-syntax-jsx 8.1.5, eslint 10.17.0, eslint-plugin-react-hooks 7.1.1, react 19.3.1, node v24.22.1; first line exact yes; MyApp exact yes; Counter unchanged yes, no _c yes; eslint exit 1, 2 problems (2 errors, 0 warnings), 2 react-hooks/refs errors 'Cannot access refs during render' on line 10 (10:3, 10:21)"
// babel-plugin-react-compiler 1.0.0 run by @babel/core 8.1.8 from a babel.config.js that lists it first, as the
// react.dev installation page shows, then eslint 10.17.0 with eslint-plugin-react-hooks 7.1.1's recommended-latest
// preset on the same file. MyApp is react.dev's build-output example; Counter writes ref.current during render.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const proj = '/tmp/proj';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(proj, f)), { recursive: true }); fs.writeFileSync(path.join(proj, f), s); };
fs.mkdirSync(proj, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(proj, 'node_modules'));
write('babel.config.js', `module.exports = {
  plugins: [
    'babel-plugin-react-compiler', // must run first!
    '@babel/plugin-syntax-jsx', // another plugin: lets Babel parse JSX
  ],
};
`);
write('eslint.config.mjs', `import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  { files: ['src/**/*.jsx'], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } },
  reactHooks.configs.flat['recommended-latest'],
]);
`);
const counterSrc = `export function Counter() {
  const [n, setN] = useState(0);
  const renders = useRef(0);
  renders.current = renders.current + 1;
  return <button onClick={() => setN(n + 1)}>{n}</button>;
}`;
write('src/App.jsx', `import { useRef, useState } from 'react';

export default function MyApp() {
  return <div>Hello World</div>;
}

${counterSrc}
`);
const expectedMyApp = [
  'export default function MyApp() {',
  'const $ = _c(1);',
  'let t0;',
  'if ($[0] === Symbol.for("react.memo_cache_sentinel")) {',
  't0 = <div>Hello World</div>;',
  '$[0] = t0;',
  '} else {',
  't0 = $[0];',
  '}',
  'return t0;',
  '}',
].join('\n');
const normLines = (s) => s.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const vers = `@babel/core ${v('@babel/core')}, babel-plugin-react-compiler ${v('babel-plugin-react-compiler')}, @babel/plugin-syntax-jsx ${v('@babel/plugin-syntax-jsx')}, eslint ${v('eslint')}, eslint-plugin-react-hooks ${v('eslint-plugin-react-hooks')}, react ${v('react')}, node ${process.version}`;
console.log(`versions: ${vers}`);
(async () => {
  const babel = await import('@babel/core');
  const out = await babel.transformFileAsync(path.join(proj, 'src/App.jsx'), { cwd: proj, root: proj });
  console.log('--- babel output of src/App.jsx\n' + out.code + '\n--- end');
  const code = out.code.replace(/\r\n/g, '\n');
  const firstExact = code.split('\n')[0] === 'import { c as _c } from "react/compiler-runtime";';
  const myApp = code.slice(code.indexOf('export default function MyApp'), code.indexOf('export function Counter')).trim();
  const counter = code.slice(code.indexOf('export function Counter')).trim();
  const myAppExact = normLines(myApp) === expectedMyApp;
  const counterUnchanged = counter === counterSrc.replace(/\r\n/g, '\n').trim();
  const counterNoCache = !/_c\(/.test(counter);
  const lint = spawnSync(process.execPath, ['/opt/kb/node_modules/eslint/bin/eslint.js', 'src/App.jsx'], { cwd: proj, encoding: 'utf8' });
  console.log(`--- eslint src/App.jsx: exit ${lint.status}\n${(lint.stdout + lint.stderr).trim()}`);
  const summary = (lint.stdout.match(/✖ \d+ problems \(\d+ errors, \d+ warnings\)/) || ['no summary'])[0].replace('✖ ', '');
  const refErrs = [...lint.stdout.matchAll(/^\s+(\d+:\d+)\s+error\s+Error: Cannot access refs during render/gm)].map((m) => m[1]);
  const ruleCount = (lint.stdout.match(/react-hooks\/refs/g) || []).length;
  const line10Only = refErrs.length === 2 && refErrs.every((x) => x.startsWith('10:'));
  console.log(`result: versions ${vers}; first line exact ${firstExact ? 'yes' : 'no'}; MyApp exact ${myAppExact ? 'yes' : 'no'}; Counter unchanged ${counterUnchanged ? 'yes' : 'no'}, no _c ${counterNoCache ? 'yes' : 'no'}; eslint exit ${lint.status}, ${summary}, ${ruleCount} react-hooks/refs errors 'Cannot access refs during render' on line ${line10Only ? '10' : 'other'} (${refErrs.join(', ')})`);
})();
```

## probe-23: TanStack Query next to a Server Component, in a browser (`client-cache-with-nextjs-app-router.md`)

Same app and browser steps as `../browser-round-claude/` `probe-23`, with `result:` and `expect=` strengthened to check all reported versions, route status `○ /posts`, build GET count, browser GET deltas in every step, refocus `visibilitychange` count before dispatch, and server GET count plus API post count in step 5.

```js verify id=probe-23 runtime=reactbrowser1 expect="stdout:result: versions next 16.5.2, react 19.3.1, @tanstack/react-query 5.108.9, @tanstack/query-core 5.108.9, playwright 1.66.1, chromium 161.0.8219.4, node v24.22.1; build exit 0, route /posts static-mark; first load server 10, client 10, build GETs 1, browser GETs 0; refocus 90 s later (visibilitychange before dispatch: none, dispatched yes): client 11, server 10, browser GETs +1; useMutation + invalidateQueries: client 12, server 10, browser GETs +1; Server Function with revalidatePath: server 13, client 13, server GETs +1, browser GETs +0, api 13"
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
  const postsStatic = /^[┌├└] ○ \/posts\s*$/m.test(b.out);
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3123'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
  const browser = await chromium.launch();
  const vers = `next ${v('next')}, react ${v('react')}, @tanstack/react-query ${v('@tanstack/react-query')}, @tanstack/query-core ${v('@tanstack/query-core')}, playwright ${v('playwright')}, chromium ${browser.version()}, node ${process.version}`;
  console.log(`versions: ${vers}`);
  const context = await browser.newContext();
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

  await page.goto('http://127.0.0.1:3123/posts');
  await page.waitForLoadState('networkidle');
  await sleep(500);
  const s1 = await seen();
  const g1 = gets.browser;
  console.log(`--- first load: ${fmt(s1)}; API GETs: ${atBuild} at build, ${g1} from the browser`);

  posts.push({ id: 11, title: 'post 11' });
  await page.evaluate(() => { window.__shift = 90 * 1000; });
  const other = await context.newPage();
  await other.bringToFront();
  await sleep(300);
  await page.bringToFront();
  await sleep(300);
  const visibility = await page.evaluate(() => window.__visibility.join(' -> ') || 'none');
  let dispatched = false;
  let refocus = `bringToFront of another tab and back: visibilitychange events ${visibility}`;
  if (!(await waitItems(11, 3000))) {
    dispatched = true;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    refocus += '; then the probe dispatched a visibilitychange event on document, bubbling as the browser\'s own does';
    await waitItems(11);
  }
  await sleep(300);
  await page.evaluate(() => { window.__shift = 0; });
  const s3 = await seen();
  const g3 = gets.browser - g1;
  console.log(`--- refocus 90 s later (${refocus}): ${fmt(s3)}; browser GETs +${g3}`);

  const g4b = gets.browser;
  await page.click('#client-add');
  await waitItems(12);
  await sleep(300);
  const s4 = await seen();
  const g4 = gets.browser - g4b;
  console.log(`--- useMutation + invalidateQueries: ${fmt(s4)}; browser GETs +${g4}`);

  const g5b = gets.browser; const g5s = gets.server;
  await page.click('#server-add');
  await page.waitForFunction(() => document.querySelector('#count')?.textContent !== 'Nr of posts: 10').catch(() => {});
  await sleep(1000);
  const s5 = await seen();
  const g5sd = gets.server - g5s;
  const g5bd = gets.browser - g5b;
  console.log(`--- Server Function addPost with revalidatePath: ${fmt(s5)}; API GETs +${g5sd} from the server, +${g5bd} from the browser; API has ${posts.length} posts`);
  await browser.close();
  srv.kill(); api.close();
  const n = (s) => s.count.replace('Nr of posts: ', '');
  console.log(`result: versions ${vers}; build exit ${b.status}, route /posts ${postsStatic ? 'static-mark' : 'other'}; first load server ${n(s1)}, client ${s1.items}, build GETs ${atBuild}, browser GETs ${g1}; refocus 90 s later (visibilitychange before dispatch: ${visibility}, dispatched ${dispatched ? 'yes' : 'no'}): client ${s3.items}, server ${n(s3)}, browser GETs +${g3}; useMutation + invalidateQueries: client ${s4.items}, server ${n(s4)}, browser GETs +${g4}; Server Function with revalidatePath: server ${n(s5)}, client ${s5.items}, server GETs +${g5sd}, browser GETs +${g5bd}, api ${posts.length}`);
  process.exit(0);
})();
```

## probe-03: RTK Query next to next 16.5.2 (`rtk-query-with-nextjs-app-router.md`)

Strengthens `result:` and `expect=` to check all reported versions, static route `/posts`, `getPosts` GET count and IDs, provided tags before and after `editPost`, and Server Function `location: /posts`.

```js verify id=probe-03 runtime=reactlibs1 expect="stdout:result: versions @reduxjs/toolkit 2.16.0, next 16.5.2, react 19.3.1, node v24.22.1; build exit 0, route /posts static-mark; getPosts +1 GET, ids 1, 2, 3, tags [{type:Post,id:1},{type:Post,id:2},{type:Post,id:3},{type:Post}]; RTK Query refetched after editPost (+1 GET) and holds 'post 1 (edited)', tags [{type:Post,id:1},{type:Post,id:2},{type:Post,id:3},{type:Post}]; Next.js page after it: 3 posts, post 1 'post 1'; Server Function: 303 location /posts; Next.js page after it: 4 posts, post 1 'post 1 (edited)'; code after redirect ran: false"
// @reduxjs/toolkit 2.16.0 (RTK Query) next to next 16.5.2: RTK Query's tag invalidation refetches its own cached data,
// and the Next.js page that rendered the same posts changes only after a Server Function calls revalidatePath.
// One posts API on loopback (the RTK Query page's example: posts 1, 2 and 3) serves both.
const http = require('node:http');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const posts = [1, 2, 3].map((id) => ({ id, name: `post ${id}` }));
let gets = 0;
const api = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    const m = req.url.match(/^\/post\/(\d+)$/);
    if (req.method === 'GET' && req.url === '/posts') gets++;
    else if (req.method === 'POST' && m) Object.assign(posts.find((p) => p.id === Number(m[1])), JSON.parse(body));
    else if (req.method === 'POST' && req.url === '/post') posts.push({ id: posts.length + 1, ...JSON.parse(body) });
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(req.url === '/posts' ? posts : { ok: true }));
  });
});
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', "export default function RootLayout({ children }) {\n  return (<html><body>{children}</body></html>)\n}\n");
write('app/posts/page.js', `import { createPost } from '../actions'
export default async function Page() {
  const posts = await (await fetch('http://127.0.0.1:4100/posts')).json()
  return (
    <main>
      <p>Posts: {posts.length}</p>
      <ul>{posts.map((p) => <li key={p.id}>{p.id}: {p.name}</li>)}</ul>
      <form action={createPost}><button>New post</button></form>
    </main>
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
const vers = `@reduxjs/toolkit ${v('@reduxjs/toolkit')}, next ${v('next')}, react ${v('react')}, node ${process.version}`;
console.log(`versions: ${vers}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => new Promise((res) => { const c = spawn(process.execPath, args, { cwd: app }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (status) => res({ status, out })); });
const shown = (html) => { const h = html.replace(/<!-- -->/g, ''); return `${(h.match(/Posts: (\d+)/) || [, '?'])[1]} posts, post 1 '${(h.match(/<li>1: ([^<]+)<\/li>/) || [, '?'])[1]}'`; };
(async () => {
  await new Promise((r) => api.listen(4100, '127.0.0.1', r));
  const b = await run([next, 'build']);
  console.log(`--- next build: exit ${b.status}`);
  for (const l of b.out.split('\n')) if (/^[┌├└] |Compiled|rror/.test(l)) console.log(l.trim());
  const postsStatic = /^[┌├└] ○ \/posts\s*$/m.test(b.out);
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3124'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
  const page = async () => (await fetch('http://127.0.0.1:3124/posts')).text();
  const html0 = await page();
  console.log(`--- GET /posts (Next.js): ${shown(html0)}; API GETs so far: ${gets}`);

  const { configureStore } = require('@reduxjs/toolkit');
  const { createApi, fetchBaseQuery } = require('@reduxjs/toolkit/query');
  const rtk = createApi({
    baseQuery: fetchBaseQuery({ baseUrl: 'http://127.0.0.1:4100/' }),
    tagTypes: ['Post'],
    endpoints: (build) => ({
      getPosts: build.query({
        query: () => '/posts',
        providesTags: (result) => (result ? [...result.map(({ id }) => ({ type: 'Post', id })), 'Post'] : ['Post']),
      }),
      editPost: build.mutation({ query: (body) => ({ url: `post/${body.id}`, method: 'POST', body }), invalidatesTags: ['Post'] }),
    }),
  });
  const store = configureStore({ reducer: { [rtk.reducerPath]: rtk.reducer }, middleware: (gDM) => gDM().concat(rtk.middleware) });
  const before = gets;
  const sub = store.dispatch(rtk.endpoints.getPosts.initiate());
  const first = await sub;
  const g0d = gets - before;
  const ids = first.data.map((p) => p.id).join(', ');
  const tagsBefore = JSON.stringify(store.getState().api.provided.keys['getPosts(undefined)']);
  console.log(`--- RTK Query getPosts: ids ${ids}; API GETs +${g0d}`);
  console.log(`    tags provided by getPosts(undefined): ${tagsBefore}`);
  const g1 = gets;
  await store.dispatch(rtk.endpoints.editPost.initiate({ id: 1, name: 'post 1 (edited)' }));
  for (let i = 0; i < 50 && gets === g1; i++) await sleep(20);
  for (let i = 0; i < 50 && rtk.endpoints.getPosts.select()(store.getState()).isFetching; i++) await sleep(20);
  const after = rtk.endpoints.getPosts.select()(store.getState()).data;
  const refetched = gets - g1;
  const tagsAfter = JSON.stringify(store.getState().api.provided.keys['getPosts(undefined)']);
  console.log(`--- RTK Query editPost (invalidatesTags ['Post']) while subscribed: API GETs +${refetched}; post 1 in RTK Query's cache: ${after[0].name}`);
  console.log(`    tags provided by getPosts(undefined) after the refetch: ${tagsAfter}`);
  sub.unsubscribe();
  const html1 = await page();
  console.log(`--- GET /posts (Next.js) after the RTK Query mutation: ${shown(html1)}`);

  const id = (html1.match(/name="\$ACTION_ID_([0-9a-f]+)"/) || [])[1];
  const fd = new FormData(); fd.append(`$ACTION_ID_${id}`, '');
  const r = await fetch('http://127.0.0.1:3124/posts', { method: 'POST', body: fd, redirect: 'manual' });
  const loc = r.headers.get('location');
  console.log(`--- POST the form (Server Function createPost): status ${r.status}, location ${loc}`);
  const html2 = await page();
  console.log(`--- GET /posts (Next.js) after the Server Function: ${shown(html2)}`);
  await sleep(300);
  srv.kill(); api.close();
  const ran = log.includes('after redirect');
  console.log(`--- next start log has "after redirect": ${ran}`);
  const stripQ = (s) => s.replace(/"/g, '');
  console.log(`result: versions ${vers}; build exit ${b.status}, route /posts ${postsStatic ? 'static-mark' : 'other'}; getPosts +${g0d} GET, ids ${ids}, tags ${stripQ(tagsBefore)}; RTK Query ${refetched > 0 ? 'refetched' : 'did not refetch'} after editPost (+${refetched} GET) and holds '${after[0].name}', tags ${stripQ(tagsAfter)}; Next.js page after it: ${shown(html1)}; Server Function: ${r.status} location ${loc}; Next.js page after it: ${shown(html2)}; code after redirect ran: ${ran}`);
  process.exit(0);
})();
```

## probe-04: Base UI and React Aria Components in a Server Component page (`primitives-in-server-components.md`)

Adds build `A2` (isolated React Aria `Button`-only server page, no Base UI `Dialog`), build `D` (Accordion `render` function moved inside a `'use client'` file `app/settings/header-accordion.js`, imported by the server page), prints `page B`, drops the redundant full dumps of `page A`/`page C` to stay safely below the 4000-character stdout cap, and checks every reported value in `result:` / `expect=` (versions, exact error texts, absence of `client-only`, static route mark, rendered tag attributes for both build C and build D).

```js verify id=probe-04 runtime=reactlibs1 expect="stdout:result: versions next 16.5.2, react 19.3.1, @base-ui/react 1.9.0, react-aria-components 1.23.0, node v24.22.1; build A exit 1 (collect config /settings, createContext is not a function, client-only no); build A2 exit 1 (collect config /settings, createContext is not a function, client-only no); build B exit 1 (prerendering /settings, exact use-server error yes, render obj yes); build C exit 0 (route /settings static-mark), GET /settings 200 (dialog trigger yes, h2 header yes, React Aria button yes); build D exit 0 (route /settings static-mark), GET /settings 200 (dialog trigger yes, h2 header yes, React Aria button yes)"
// next 16.5.2 with @base-ui/react 1.9.0 and react-aria-components 1.23.0: five builds of app/settings/page.js (no 'use client').
// A: Base UI Dialog + React Aria Button directly. A2: React Aria Button alone (isolates Button from Dialog).
// B: Base UI Accordion with render function from server code. C: Dialog, Accordion with render={<h2 />}, Button via 'use client' re-export.
// D: Dialog, Accordion render function inside a 'use client' component (header-accordion.js), Button via 'use client' re-export.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', "export default function RootLayout({ children }) {\n  return (<html><body>{children}</body></html>)\n}\n");
write('app/settings/save-button.js', "'use client'\nexport { Button } from 'react-aria-components'\n");
const page = (imports, body) => `// app/settings/page.js: no 'use client' here, so this module is server code\n${imports}\n\nexport default function Page() {\n  return (\n    <main>\n${body}\n    </main>\n  )\n}\n`;
const dialog = "      <Dialog.Root>\n        <Dialog.Trigger>Open settings</Dialog.Trigger>\n      </Dialog.Root>";
const accordion = (render) => `      <Accordion.Root>\n        <Accordion.Item>\n          <Accordion.Header render={${render}}>\n            <Accordion.Trigger>Notifications</Accordion.Trigger>\n          </Accordion.Header>\n          <Accordion.Panel>Email and push settings</Accordion.Panel>\n        </Accordion.Item>\n      </Accordion.Root>`;
write('app/settings/header-accordion.js', `'use client'\nimport { Accordion } from '@base-ui/react/accordion'\nexport function HeaderAccordion() {\n  return (\n    <>\n${accordion('(props) => <h2 {...props} />')}\n    </>\n  )\n}\n`);
const pages = {
  A: page("import { Dialog } from '@base-ui/react/dialog';\nimport { Button } from 'react-aria-components';", `${dialog}\n      <Button>Save</Button>`),
  A2: page("import { Button } from 'react-aria-components';", "      <Button>Save</Button>"),
  B: page("import { Accordion } from '@base-ui/react/accordion';", accordion('(props) => <h2 {...props} />')),
  C: page("import { Dialog } from '@base-ui/react/dialog';\nimport { Accordion } from '@base-ui/react/accordion';\nimport { Button } from './save-button';", `${dialog}\n${accordion('<h2 />')}\n      <Button>Save</Button>`),
  D: page("import { Dialog } from '@base-ui/react/dialog';\nimport { HeaderAccordion } from './header-accordion';\nimport { Button } from './save-button';", `${dialog}\n      <HeaderAccordion />\n      <Button>Save</Button>`),
};
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const vers = `next ${v('next')}, react ${v('react')}, @base-ui/react ${v('@base-ui/react')}, react-aria-components ${v('react-aria-components')}, node ${process.version}`;
console.log(`versions: ${vers}`);
const build = (label) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  fs.writeFileSync(path.join(app, 'app/settings/page.js'), pages[label]);
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- build ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/Failed to collect|createContext|client-only|Functions cannot|prerendering page|render: function|^[┌├└] |Compiled|^Error|TypeError/.test(l)) console.log(l.trim().slice(0, 220));
  return { exit: r.status, out, staticMark: /^[┌├└] ○ \/settings\s*$/m.test(out) };
};
console.log('--- page B\n' + pages.B.trimEnd());
const a = build('A');
const a2 = build('A2');
const b = build('B');
const c = build('C');
const serveAndGet = async (label, port) => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  const res = await fetch(`http://127.0.0.1:${port}/settings`);
  const html = await res.text();
  srv.kill();
  const tag = (re) => (html.match(re) || ['(not found)'])[0].slice(0, 180);
  const dt = tag(/<button[^>]*aria-haspopup="dialog"[^>]*>/);
  const h2 = tag(/<h2[^>]*>/);
  const rb = tag(/<button[^>]*react-aria-Button[^>]*>/);
  console.log(`--- GET /settings (${label}): ${res.status}\n    dt: ${dt}\n    h2: ${h2}\n    rb: ${rb}`);
  const dtOk = /^<button type="button"[^>]*aria-haspopup="dialog" aria-expanded="false">/.test(dt);
  const h2Ok = /^<h2 data-orientation="vertical"/.test(h2);
  const rbOk = /^<button class="react-aria-Button"[^>]*type="button"/.test(rb);
  return `GET /settings ${res.status} (dialog trigger ${dtOk ? 'yes' : 'no'}, h2 header ${h2Ok ? 'yes' : 'no'}, React Aria button ${rbOk ? 'yes' : 'no'})`;
};
(async () => {
  const getC = await serveAndGet('C', 3125);
  const d = build('D');
  const getD = await serveAndGet('D', 3128);
  const failA = (x) => `exit ${x.exit} (${/Failed to collect configuration for \/settings/.test(x.out) ? 'collect config /settings' : 'other'}, ${/createContext is not a function/.test(x.out) ? 'createContext is not a function' : 'other'}, client-only ${/client-only/i.test(x.out) ? 'yes' : 'no'})`;
  const bMsg = 'Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server".';
  const failB = `exit ${b.exit} (${/prerendering page "\/settings"/.test(b.out) ? 'prerendering /settings' : 'other'}, exact use-server error ${b.out.includes(bMsg) ? 'yes' : 'no'}, render obj ${b.out.includes('{render: function render, children: </>}') ? 'yes' : 'no'})`;
  console.log(`result: versions ${vers}; build A ${failA(a)}; build A2 ${failA(a2)}; build B ${failB}; build C exit ${c.exit} (route /settings ${c.staticMark ? 'static-mark' : 'other'}), ${getC}; build D exit ${d.exit} (route /settings ${d.staticMark ? 'static-mark' : 'other'}), ${getD}`);
})();
```

## probe-05: Material UI and Mantine `<Button component={Link}>` (`styling-and-server-components.md`)

Same three builds and requests as `../worked-react-claude/` `probe-05`, with `result:` and `expect=` strengthened to check all reported versions, exact error sentences and object shapes for builds 1 and 2, all 5 static route marks in build 3, anchor tag structure with no trailing space in `class`, and Emotion `<style data-emotion>` tag counts in `<head>` and `<body>` on `/mui-wrapped`.

```js verify id=probe-05 runtime=reactlibs1 expect="stdout:result: versions next 16.5.2, react 19.3.1, @mui/material 9.6.0, @mui/material-nextjs 9.6.0, @emotion/react 11.14.0, @emotion/cache 11.14.0, @mantine/core 9.9.1, node v24.22.1; build 1 exit 1 (prerendering /mui-direct, exact use-server error yes, obj exact yes); build 2 exit 1 (prerendering /mantine-direct, exact use-server error yes, obj exact yes); build 3 exit 0 (5 routes static-mark); GET /mui-wrapped 200 (anchor no-trailing-space yes, href=/mui-target), Emotion styles in <head> 1, in <body> 0; GET /mantine-wrapped 200 (anchor no-trailing-space yes, href=/mantine-target)"
// next 16.5.2 with @mui/material 9.6.0 (AppRouterCacheProvider from @mui/material-nextjs 9.6.0, Emotion 11.14.0) and
// @mantine/core 9.9.1 (MantineProvider): each library's <Button component={Link} href=...> in a page file without
// 'use client'. Build 1: Material UI with Link from next/link. Build 2: Mantine, the same. Build 3: both with Link from a
// 'use client' module that re-exports it (Material UI's fix). Then next start and one request per wrapped page.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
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
const page = (lib, from) => `// Server Component file (no 'use client')
import Link from '${from}';
${lib === 'mui' ? "import Button from '@mui/material/Button';" : "import { Button } from '@mantine/core';"}

export default function Page() {
  return (
    <Button id="nav" component={Link} href="/${lib}-target"${lib === 'mui' ? ' variant="contained"' : ''}>
      Go to target
    </Button>
  );
}
`;
const pages = {
  'mui-direct': page('mui', 'next/link'), 'mantine-direct': page('mantine', 'next/link'),
  'mui-wrapped': page('mui', '../../../components/client-link'), 'mantine-wrapped': page('mantine', '../../../components/client-link'),
};
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const vers = `next ${v('next')}, react ${v('react')}, @mui/material ${v('@mui/material')}, @mui/material-nextjs ${v('@mui/material-nextjs')}, @emotion/react ${v('@emotion/react')}, @emotion/cache ${v('@emotion/cache')}, @mantine/core ${v('@mantine/core')}, node ${process.version}`;
console.log(`versions: ${vers}`);
console.log('--- app/(mui)/mui-direct/page.js\n' + pages['mui-direct'] + '--- components/client-link.js\n' + fs.readFileSync(path.join(app, 'components/client-link.js'), 'utf8'));
const build = (label, names) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  for (const n of Object.keys(pages)) fs.rmSync(path.join(app, `app/(${n.split('-')[0]})/${n}`), { recursive: true, force: true });
  for (const n of names) write(`app/(${n.split('-')[0]})/${n}/page.js`, pages[n]);
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- ${label} (${names.join(', ')}): exit ${r.status}`);
  for (const l of out.split('\n')) if (/prerendering page|Functions cannot|component: function|^[┌├└] |Compiled|^Error/.test(l)) console.log(l.trim().slice(0, 300));
  const staticCount = out.split('\n').filter((l) => /^[┌├└] ○ \//.test(l.trim())).length;
  return { exit: r.status, out, page: (out.match(/prerendering page "([^"]+)"/) || [, 'none'])[1], staticCount };
};
const b1 = build('build 1', ['mui-direct']);
const b2 = build('build 2', ['mantine-direct']);
const b3 = build('build 3', ['mui-wrapped', 'mantine-wrapped']);
const errMsg = 'Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server". Or maybe you meant to call this function rather than return it.';
(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3126'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  const got = {};
  for (const p of ['mui-wrapped', 'mantine-wrapped']) {
    const res = await fetch(`http://127.0.0.1:3126/${p}`);
    const html = await res.text();
    const a = (html.match(/<a [^>]*id="nav"[^>]*>/) || ['(no <a id="nav">)'])[0];
    const head = html.slice(0, html.indexOf('</head>'));
    const emotion = (s) => (s.match(/<style data-emotion=/g) || []).length;
    const cls = (a.match(/class="([^"]*)"/) || [, ''])[1];
    const noSpace = cls.length > 0 && !cls.endsWith(' ');
    const structOk = p === 'mui-wrapped'
      ? /^<a class="MuiButtonBase-root MuiButton-root [^"]*" tabindex="0" id="nav" href="\/mui-target">$/.test(a) && noSpace
      : /^<a style="--button-color:var\(--mantine-color-white\)" class="[^"]*mantine-Button-root[^"]*" id="nav" href="\/mantine-target">$/.test(a) && noSpace;
    got[p] = { status: res.status, href: (a.match(/href="([^"]+)"/) || [, 'none'])[1], structOk, headStyles: emotion(head), bodyStyles: emotion(html) - emotion(head) };
    console.log(`--- GET /${p}: ${res.status}\n    ${a.slice(0, 260)}`);
    if (p === 'mui-wrapped') console.log(`    <style data-emotion> tags: ${got[p].headStyles} in <head>, ${got[p].bodyStyles} in <body>`);
  }
  srv.kill();
  const f1 = `exit ${b1.exit} (prerendering ${b1.page}, exact use-server error ${b1.out.includes(errMsg) ? 'yes' : 'no'}, obj exact ${b1.out.includes('{id: "nav", component: function i, href: ..., variant: ..., children: ...}') ? 'yes' : 'no'})`;
  const f2 = `exit ${b2.exit} (prerendering ${b2.page}, exact use-server error ${b2.out.includes(errMsg) ? 'yes' : 'no'}, obj exact ${b2.out.includes('{id: "nav", component: function i, href: ..., children: ...}') ? 'yes' : 'no'})`;
  console.log(`result: versions ${vers}; build 1 ${f1}; build 2 ${f2}; build 3 exit ${b3.exit} (${b3.staticCount} routes static-mark); GET /mui-wrapped ${got['mui-wrapped'].status} (anchor no-trailing-space ${got['mui-wrapped'].structOk ? 'yes' : 'no'}, href=${got['mui-wrapped'].href}), Emotion styles in <head> ${got['mui-wrapped'].headStyles}, in <body> ${got['mui-wrapped'].bodyStyles}; GET /mantine-wrapped ${got['mantine-wrapped'].status} (anchor no-trailing-space ${got['mantine-wrapped'].structOk ? 'yes' : 'no'}, href=${got['mantine-wrapped'].href})`);
})();
```
