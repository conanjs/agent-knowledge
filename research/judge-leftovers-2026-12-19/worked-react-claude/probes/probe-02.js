// next 16.5.2 with @tanstack/react-query 5.108.9: the TanStack Query guide's posts page, where a Server Component renders
// `Nr of posts` and a Client Component renders the same query from the hydrated cache. No browser runs: after the
// server part, this Node.js process stands in for the browser with @tanstack/query-core 5.108.9 (the core
// @tanstack/react-query depends on), set to client mode, hydrated with the state the page sent, and a QueryObserver
// subscribed as useQuery does. Date.now is moved 90 s forward to make the query stale, and focusManager reports a refocus.
const http = require('node:http');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const posts = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, title: `post ${i + 1}` }));
let gets = 0;
const api = http.createServer((req, res) => {
  if (req.method === 'GET') gets++;
  else posts.push({ id: posts.length + 1, title: `post ${posts.length + 1}` });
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
      <div>Nr of posts: {posts.length}</div>
      <Posts />
      <form action={addPost}><button>Add post</button></form>
    </HydrationBoundary>
  )
}
`);
write('app/posts/posts.js', `'use client'
import { useQuery } from '@tanstack/react-query'
import { getPosts } from '../get-posts'
export default function Posts() {
  const { data } = useQuery({ queryKey: ['posts'], queryFn: getPosts })
  return <ul>{data.map((p) => <li key={p.id}>{p.title}</li>)}</ul>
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
console.log(`versions: next ${v('next')}, react ${v('react')}, @tanstack/react-query ${v('@tanstack/react-query')}, @tanstack/query-core ${v('@tanstack/query-core')}, node ${process.version}`);
const rq = '/opt/kb/node_modules/@tanstack/react-query/build/modern/';
const line = (f, re) => fs.readFileSync(rq + f, 'utf8').split('\n').find((l) => re.test(l)).trim();
console.log(`react-query source: useQuery.js: ${line('useQuery.js', /useBaseQuery\(/)} | QueryClientProvider.js: ${line('QueryClientProvider.js', /^\s*client\.mount\(\);/)}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => new Promise((res) => { const c = spawn(process.execPath, args, { cwd: app }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (status) => res({ status, out })); });
const count = (html) => { const h = html.replace(/<!-- -->/g, ''); return `Nr of posts: ${(h.match(/Nr of posts: (\d+)/) || [, '?'])[1]}, <li> ${(h.match(/<li>/g) || []).length}`; };
// The dehydrated state the page passed to HydrationBoundary, read from the RSC payload inlined in the HTML.
const stateOf = (html) => {
  const flight = [...html.matchAll(/self\.__next_f\.push\((\[.*?\])\)<\/script>/g)].map((m) => JSON.parse(m[1])).filter((a) => a[0] === 1).map((a) => a[1]).join('');
  const i = flight.indexOf('{"mutations":');
  let depth = 0; let j = i; let inStr = false;
  for (; j < flight.length; j++) {
    const ch = flight[j];
    if (inStr) { if (ch === '\\') j++; else if (ch === '"') inStr = false; } else if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}' && --depth === 0) break;
  }
  return JSON.parse(flight.slice(i, j + 1), (k, x) => (x === '$undefined' ? undefined : x));
};
(async () => {
  await new Promise((r) => api.listen(4100, '127.0.0.1', r));
  const b = await run([next, 'build']);
  console.log(`--- next build: exit ${b.status}`);
  for (const l of b.out.split('\n')) if (/^[┌├└] |Compiled|rror/.test(l)) console.log(l.trim());
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3127'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
  const page = async () => (await fetch('http://127.0.0.1:3127/posts')).text();
  const html0 = await page();
  const state = stateOf(html0);
  const q = state.queries[0];
  console.log(`--- first load, GET /posts: ${count(html0)}; API GETs so far: ${gets}; dehydrated: ${JSON.stringify(q.queryKey)} with ${q.state.data.length} posts, status ${q.state.status}`);

  const { QueryClient, QueryObserver, MutationObserver, hydrate, focusManager, environmentManager } = require('@tanstack/query-core');
  environmentManager.setIsServer(() => false);
  const realNow = Date.now; let shift = 0; Date.now = () => realNow() + shift;
  const getPosts = async () => (await fetch('http://127.0.0.1:4100/posts')).json();
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60 * 1000 } } });
  client.mount();
  hydrate(client, state);
  const g0 = gets;
  const observer = new QueryObserver(client, { queryKey: ['posts'], queryFn: getPosts });
  observer.subscribe(() => {});
  await sleep(300);
  const r0 = observer.getCurrentResult();
  const r0g = gets - g0;
  console.log(`--- first load, client cache hydrated and observed: ${r0.data.length} posts, isStale ${r0.isStale}; API GETs +${gets - g0}`);

  posts.push({ id: 11, title: 'post 11' });
  shift = 90 * 1000;
  focusManager.setFocused(false); focusManager.setFocused(true);
  for (let i = 0; i < 100 && observer.getCurrentResult().isFetching !== false || i < 2; i++) await sleep(20);
  const r1 = observer.getCurrentResult();
  const html1 = await page();
  console.log(`--- one post added, clock moved 90 s ahead, refocus: client cache ${r1.data.length} posts; API GETs +${gets - g0}; GET /posts: ${count(html1)}`);

  const mutation = new MutationObserver(client, {
    mutationFn: () => fetch('http://127.0.0.1:4100/posts', { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['posts'] }),
  });
  await mutation.mutate();
  for (let i = 0; i < 100 && observer.getCurrentResult().isFetching; i++) await sleep(20);
  const r2 = observer.getCurrentResult();
  const html2 = await page();
  console.log(`--- mutation with invalidateQueries only: client cache ${r2.data.length} posts; GET /posts: ${count(html2)}`);

  const id = (html2.match(/name="\$ACTION_ID_([0-9a-f]+)"/) || [])[1];
  const fd = new FormData(); fd.append(`$ACTION_ID_${id}`, '');
  const res = await fetch('http://127.0.0.1:3127/posts', { method: 'POST', body: fd, redirect: 'manual' });
  const html3 = await page();
  console.log(`--- Server Function addPost with revalidatePath('/posts'): POST ${res.status}; GET /posts: ${count(html3)}; API has ${posts.length} posts`);
  srv.kill(); api.close(); client.clear(); client.unmount();
  const n = (h) => count(h).match(/Nr of posts: (\d+|\?)/)[1];
  console.log(`result: first load server ${n(html0)}, hydrated ${r0.data.length} with +${r0g} GET; refocus 90 s later: client ${r1.data.length}, server ${n(html1)}; invalidateQueries: client ${r2.data.length}, server ${n(html2)}; after revalidatePath: server ${n(html3)}`);
  process.exit(0);
})();
