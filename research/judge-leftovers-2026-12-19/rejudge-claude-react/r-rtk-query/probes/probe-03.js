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
