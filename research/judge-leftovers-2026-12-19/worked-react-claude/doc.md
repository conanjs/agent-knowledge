# Worked-example probes for five React docs (2026-12-19)

The probes that turn the Worked example of five `knowledge/react/` docs into recorded runs (tracker item T-rvf4k6). `frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/worked-react-claude 1` extracts each tagged block below into `probes/` and writes `verdicts/round-1.harness.json`. Every probe runs on the `reactlibs1` runtime (`kb-probe-reactlibs1:1.0.0`, built from `frameworks/knowledge/tools/run-code-harness/images/reactlibs1.Dockerfile` on top of `next16`), with no network: next 16.5.2, react 19.3.1, react-dom 19.3.1 and the library versions each doc names, on Node.js 24.22.1. A Next.js probe writes its app under `/tmp/app`, links `node_modules` to the image's packages and sets `turbopack.root` to `/`, as in `../harness-probes/`. Each probe ends with a `result:` line built from what it saw; `expect=stdout:` names that whole line, so any other outcome fails. `README.md` maps each probe to its doc and the wording it backs.

## probe-01: React Compiler: babel-plugin-react-compiler 1.0.0 first in `babel.config.js`, and the `recommended-latest` lint preset

Backs the Worked example of `knowledge/react/core/react-compiler.md`. It writes the installation page's `babel.config.js` (the compiler first, then one other plugin), an `eslint.config.mjs` with the `recommended-latest` preset as the plugin's README shows it, and one file with react.dev's `MyApp` example and a `Counter` that writes `ref.current` during render. It prints the Babel output and the ESLint report.

```js verify id=probe-01 runtime=reactlibs1 expect="stdout:result: first line imports react/compiler-runtime; MyApp cached; Counter left as written; eslint exit 1, react-hooks/refs error on line 10"
// babel-plugin-react-compiler 1.0.0 run by @babel/core 8.1.8 from a babel.config.js that lists it first, as the
// react.dev installation page shows, then eslint 10.17.0 with eslint-plugin-react-hooks 7.1.1's recommended-latest
// preset on the same file. MyApp is react.dev's example; Counter writes ref.current during render (a Rule of React).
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
write('src/App.jsx', `import { useRef, useState } from 'react';

export default function MyApp() {
  return <div>Hello World</div>;
}

export function Counter() {
  const [n, setN] = useState(0);
  const renders = useRef(0);
  renders.current = renders.current + 1;
  return <button onClick={() => setN(n + 1)}>{n}</button>;
}
`);
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
console.log(`versions: @babel/core ${v('@babel/core')}, babel-plugin-react-compiler ${v('babel-plugin-react-compiler')}, @babel/plugin-syntax-jsx ${v('@babel/plugin-syntax-jsx')}, eslint ${v('eslint')}, eslint-plugin-react-hooks ${v('eslint-plugin-react-hooks')}, react ${v('react')}, node ${process.version}`);
(async () => {
  const babel = await import('@babel/core');
  const out = await babel.transformFileAsync(path.join(proj, 'src/App.jsx'), { cwd: proj, root: proj });
  console.log('--- babel output of src/App.jsx\n' + out.code + '\n--- end');
  const code = out.code;
  const myApp = code.slice(code.indexOf('function MyApp'), code.indexOf('function Counter'));
  const counter = code.slice(code.indexOf('function Counter'));
  const lint = spawnSync(process.execPath, ['/opt/kb/node_modules/eslint/bin/eslint.js', 'src/App.jsx'], { cwd: proj, encoding: 'utf8' });
  console.log(`--- eslint src/App.jsx: exit ${lint.status}\n${(lint.stdout + lint.stderr).trim()}`);
  const lintLine = (lint.stdout.match(/^\s+(\d+):\d+\s+error/m) || [])[1];
  const lintRule = (lint.stdout.match(/react-hooks\/[\w-]+/) || ['no rule'])[0];
  console.log(`result: first line ${code.split('\n')[0].includes('from "react/compiler-runtime"') ? 'imports react/compiler-runtime' : 'has no react/compiler-runtime import'}; MyApp ${/_c\(\d+\)/.test(myApp) ? 'cached' : 'not cached'}; Counter ${/_c\(/.test(counter) ? 'cached' : 'left as written'}; eslint exit ${lint.status}, ${lintRule} error on line ${lintLine ?? 'none'}`);
})();
```

## probe-02: TanStack Query 5.108.9 next to next 16.5.2: one query rendered by a Server Component and by the client cache

Backs the Worked example of `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md`. The posts page is the TanStack Query guide's example (`queryClient.query`, `dehydrate`, `HydrationBoundary`, `Nr of posts`), with the guide's `getQueryClient` provider (`staleTime: 60 * 1000`). No browser runs: after `next build` and `next start`, the probe's own Node.js process stands in for the browser with `@tanstack/query-core` in client mode, hydrated with the state read from the page's RSC payload.

```js verify id=probe-02 runtime=reactlibs1 expect="stdout:result: first load server 10, hydrated 10 with +0 GET; refocus 90 s later: client 11, server 10; invalidateQueries: client 12, server 10; after revalidatePath: server 13"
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
```

## probe-03: RTK Query 2.16.0 next to next 16.5.2: tag invalidation and a Server Function with `revalidatePath` and `redirect`

Backs the Worked example of `knowledge/react/data-fetching/rtk-query-with-nextjs-app-router.md`. The API slice is the RTK Query "Automated Re-fetching" page's `getPosts` / `editPost` example; a statically rendered Next.js page shows the same posts, and a form calls a Server Function that calls `revalidatePath('/posts')` and then `redirect('/posts')`. No React render subscribes in Node.js, so the probe subscribes with `initiate()`.

```js verify id=probe-03 runtime=reactlibs1 expect="stdout:result: RTK Query refetched after editPost (+1 GET) and holds 'post 1 (edited)'; Next.js page after it: 3 posts, post 1 'post 1'; Server Function: 303; Next.js page after it: 4 posts, post 1 'post 1 (edited)'; code after redirect ran: false"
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
console.log(`versions: @reduxjs/toolkit ${v('@reduxjs/toolkit')}, next ${v('next')}, react ${v('react')}, node ${process.version}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// next build runs as a child process while this process keeps serving the posts API that the build fetches from.
const run = (args) => new Promise((res) => { const c = spawn(process.execPath, args, { cwd: app }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (status) => res({ status, out })); });
const shown = (html) => { const h = html.replace(/<!-- -->/g, ''); return `${(h.match(/Posts: (\d+)/) || [, '?'])[1]} posts, post 1 '${(h.match(/<li>1: ([^<]+)<\/li>/) || [, '?'])[1]}'`; };
(async () => {
  await new Promise((r) => api.listen(4100, '127.0.0.1', r));
  const b = await run([next, 'build']);
  console.log(`--- next build: exit ${b.status}`);
  for (const l of b.out.split('\n')) if (/^[┌├└] |Compiled|rror/.test(l)) console.log(l.trim());
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3124'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
  const page = async () => (await fetch('http://127.0.0.1:3124/posts')).text();
  const html0 = await page();
  console.log(`--- GET /posts (Next.js): ${shown(html0)}; API GETs so far: ${gets}`);

  // RTK Query: the RTK Query page's getPosts / editPost example, subscribed with initiate() (what the hook dispatches).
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
  console.log(`--- RTK Query getPosts: ids ${first.data.map((p) => p.id).join(', ')}; API GETs +${gets - before}`);
  console.log(`    tags provided by getPosts(undefined): ${JSON.stringify(store.getState().api.provided.keys['getPosts(undefined)'])}`);
  const g1 = gets;
  await store.dispatch(rtk.endpoints.editPost.initiate({ id: 1, name: 'post 1 (edited)' }));
  for (let i = 0; i < 50 && gets === g1; i++) await sleep(20);
  for (let i = 0; i < 50 && rtk.endpoints.getPosts.select()(store.getState()).isFetching; i++) await sleep(20);
  const after = rtk.endpoints.getPosts.select()(store.getState()).data;
  const refetched = gets - g1;
  console.log(`--- RTK Query editPost (invalidatesTags ['Post']) while subscribed: API GETs +${refetched}; post 1 in RTK Query's cache: ${after[0].name}`);
  console.log(`    tags provided by getPosts(undefined) after the refetch: ${JSON.stringify(store.getState().api.provided.keys['getPosts(undefined)'])}`);
  sub.unsubscribe();
  const html1 = await page();
  console.log(`--- GET /posts (Next.js) after the RTK Query mutation: ${shown(html1)}`);

  // The Server Function, posted as the form does without JavaScript.
  const id = (html1.match(/name="\$ACTION_ID_([0-9a-f]+)"/) || [])[1];
  const fd = new FormData(); fd.append(`$ACTION_ID_${id}`, '');
  const r = await fetch('http://127.0.0.1:3124/posts', { method: 'POST', body: fd, redirect: 'manual' });
  console.log(`--- POST the form (Server Function createPost): status ${r.status}, location ${r.headers.get('location')}`);
  const html2 = await page();
  console.log(`--- GET /posts (Next.js) after the Server Function: ${shown(html2)}`);
  await sleep(300);
  srv.kill(); api.close();
  const ran = log.includes('after redirect');
  console.log(`--- next start log has "after redirect": ${ran}`);
  console.log(`result: RTK Query ${refetched > 0 ? 'refetched' : 'did not refetch'} after editPost (+${refetched} GET) and holds '${after[0].name}'; Next.js page after it: ${shown(html1)}; Server Function: ${r.status}; Next.js page after it: ${shown(html2)}; code after redirect ran: ${ran}`);
  process.exit(0);
})();
```

## probe-04: Base UI 1.9.0 and React Aria Components 1.23.0 imported into a Server Component page (next 16.5.2)

Backs the Worked example of `knowledge/react/ui-libraries/primitives-in-server-components.md`. Page A is the example's page (`Dialog` from `@base-ui/react/dialog`, `Button` from `react-aria-components`); page B passes a `render` function from the page; page C imports `Button` through a `'use client'` re-export and passes `render={<h2 />}`.

```js verify id=probe-04 runtime=reactlibs1 expect="stdout:result: build A exit 1 (createContext is not a function); build B exit 1 (Functions cannot be passed directly to Client Components); build C exit 0; GET /settings 200, dialog trigger yes, h2 header yes, React Aria button yes"
// next 16.5.2 with @base-ui/react 1.9.0 and react-aria-components 1.23.0: the worked example's server page, built three
// ways. A: Base UI Dialog parts and React Aria's Button imported straight into the page. B: a Base UI render function
// passed from the page. C: Button through a 'use client' re-export and render given an element. Then next start.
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
const pages = {
  A: page("import { Dialog } from '@base-ui/react/dialog';\nimport { Button } from 'react-aria-components';", `${dialog}\n      <Button>Save</Button>`),
  B: page("import { Accordion } from '@base-ui/react/accordion';", accordion('(props) => <h2 {...props} />')),
  C: page("import { Dialog } from '@base-ui/react/dialog';\nimport { Accordion } from '@base-ui/react/accordion';\nimport { Button } from './save-button';", `${dialog}\n${accordion('<h2 />')}\n      <Button>Save</Button>`),
};
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
console.log(`versions: next ${v('next')}, react ${v('react')}, @base-ui/react ${v('@base-ui/react')}, react-aria-components ${v('react-aria-components')}, node ${process.version}`);
const build = (label) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  fs.writeFileSync(path.join(app, 'app/settings/page.js'), pages[label]);
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- build ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/Failed to collect|createContext|client-only|Functions cannot|prerendering page|render: function|^[┌├└] |Compiled|^Error|TypeError/.test(l)) console.log(l.trim().slice(0, 300));
  return { exit: r.status, out };
};
console.log('--- page A\n' + pages.A + '--- page C\n' + pages.C);
const a = build('A');
const b = build('B');
const c = build('C');
(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3125'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  const res = await fetch('http://127.0.0.1:3125/settings');
  const html = await res.text();
  srv.kill();
  const tag = (re) => (html.match(re) || ['(not found)'])[0].slice(0, 200);
  console.log(`--- GET /settings: ${res.status}`);
  console.log(`    dialog trigger: ${tag(/<button[^>]*aria-haspopup="dialog"[^>]*>/)}`);
  console.log(`    accordion header: ${tag(/<h2[^>]*>/)}`);
  console.log(`    React Aria button: ${tag(/<button[^>]*react-aria-Button[^>]*>/)}`);
  const why = (x) => (/createContext is not a function/.test(x.out) ? 'createContext is not a function' : /Functions cannot be passed directly to Client Components/.test(x.out) ? 'Functions cannot be passed directly to Client Components' : 'other');
  console.log(`result: build A exit ${a.exit} (${why(a)}); build B exit ${b.exit} (${why(b)}); build C exit ${c.exit}; GET /settings ${res.status}, dialog trigger ${/aria-haspopup="dialog"/.test(html) ? 'yes' : 'no'}, h2 header ${/<h2[^>]*>/.test(html) ? 'yes' : 'no'}, React Aria button ${/react-aria-Button/.test(html) ? 'yes' : 'no'}`);
})();
```

## probe-05: Material UI 9.6.0 and Mantine 9.9.1: `<Button component={Link}>` in a Server Component page (next 16.5.2)

Backs the Worked example of `knowledge/react/ui-libraries/styling-and-server-components.md`. It repeats run 3 of `research/nextjs/lab-conflicts-2026-12-16/` (the same layouts and pages, as `.js` files): each library's page with `Link` from `next/link`, then both with `Link` from a `'use client'` re-export, and adds a count of Emotion's `<style>` tags in `<head>` and `<body>`.

```js verify id=probe-05 runtime=reactlibs1 expect="stdout:result: build 1 exit 1 (Functions cannot be passed directly to Client Components, on /mui-direct); build 2 exit 1 (Functions cannot be passed directly to Client Components, on /mantine-direct); build 3 exit 0; GET /mui-wrapped 200 <a href=/mui-target>, Emotion styles in <head> 1, in <body> 0; GET /mantine-wrapped 200 <a href=/mantine-target>"
// next 16.5.2 with @mui/material 9.6.0 (AppRouterCacheProvider from @mui/material-nextjs 9.6.0, Emotion 11.14) and
// @mantine/core 9.9.1 (MantineProvider): each library's <Button component={Link} href=...> in a page file without
// 'use client'. Build 1: Material UI with Link from next/link. Build 2: Mantine, the same. Build 3: both with Link from a
// 'use client' module that re-exports it (Material UI's fix). Then next start and one request per page.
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
console.log(`versions: next ${v('next')}, react ${v('react')}, @mui/material ${v('@mui/material')}, @mui/material-nextjs ${v('@mui/material-nextjs')}, @emotion/react ${v('@emotion/react')}, @emotion/cache ${v('@emotion/cache')}, @mantine/core ${v('@mantine/core')}, node ${process.version}`);
console.log('--- app/(mui)/mui-direct/page.js\n' + pages['mui-direct'] + '--- components/client-link.js\n' + fs.readFileSync(path.join(app, 'components/client-link.js'), 'utf8'));
const build = (label, names) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  for (const n of Object.keys(pages)) fs.rmSync(path.join(app, `app/(${n.split('-')[0]})/${n}`), { recursive: true, force: true });
  for (const n of names) write(`app/(${n.split('-')[0]})/${n}/page.js`, pages[n]);
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- ${label} (${names.join(', ')}): exit ${r.status}`);
  for (const l of out.split('\n')) if (/prerendering page|Functions cannot|component: function|^[┌├└] |Compiled|^Error/.test(l)) console.log(l.trim().slice(0, 300));
  return { exit: r.status, out, page: (out.match(/prerendering page "([^"]+)"/) || [, 'none'])[1], fn: /Functions cannot be passed directly to Client Components/.test(out) };
};
const b1 = build('build 1', ['mui-direct']);
const b2 = build('build 2', ['mantine-direct']);
const b3 = build('build 3', ['mui-wrapped', 'mantine-wrapped']);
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
    got[p] = { status: res.status, href: (a.match(/href="([^"]+)"/) || [, 'none'])[1], headStyles: emotion(head), bodyStyles: emotion(html) - emotion(head) };
    console.log(`--- GET /${p}: ${res.status}\n    ${a.slice(0, 260)}`);
    if (p === 'mui-wrapped') console.log(`    <style data-emotion> tags: ${got[p].headStyles} in <head>, ${got[p].bodyStyles} in <body>`);
  }
  srv.kill();
  const f = (b) => `exit ${b.exit}${b.fn ? ` (Functions cannot be passed directly to Client Components, on ${b.page})` : ''}`;
  console.log(`result: build 1 ${f(b1)}; build 2 ${f(b2)}; build 3 ${f(b3)}; GET /mui-wrapped ${got['mui-wrapped'].status} <a href=${got['mui-wrapped'].href}>, Emotion styles in <head> ${got['mui-wrapped'].headStyles}, in <body> ${got['mui-wrapped'].bodyStyles}; GET /mantine-wrapped ${got['mantine-wrapped'].status} <a href=${got['mantine-wrapped'].href}>`);
})();
```
