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
