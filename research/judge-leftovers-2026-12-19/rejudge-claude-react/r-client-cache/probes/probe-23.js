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
