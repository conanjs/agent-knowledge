# probe-18 rerun: Partial Prerendering of `/blog` and `/shop/[slug]/layout.js` (2026-12-19)

Backs the Worked example in `knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md`. The block of `../../worked-nextjs-antigravity/doc.md` (`probe-18`), changed so that `expect=` checks every value the doc reports: that the `/blog` fallback arrived in an earlier chunk of the response than the theme (`blogFallbackFirst`), and that Build A failed with the runtime-data message for `/shop/[slug]` (`shopTopAwaitRuntimeData`). The times are still printed, as recorded detail. `../README.md` says what changed and why. Run: `node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-18 1`.

```js verify id=probe-18 runtime=next16 expect="stdout:result: blogShell=ok blogNoCookie=light blogFallbackFirst=true blogDarkCookie=dark shopTopAwaitExit=1 shopTopAwaitRuntimeData=true shopSuspenseExit=0 shopShell=ok shopStream=boots"
// next 16.5.2, react 19.3.1, cacheComponents: true, partialPrefetching: true.
// Tests /blog (static header + 'use cache' posts + cookies() in <Suspense>) and /shop/[slug]/layout.js
// (Build A: top-level await params fails; Build B: params awaited inside <Suspense> builds and streams).
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/', cacheComponents: true, partialPrefetching: true }\n");
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
write('app/blog/page.js', `import { Suspense } from 'react'
import { cookies } from 'next/headers'
async function BlogPosts() { 'use cache'; return <ul><li>Cached Post 1</li></ul> }
async function UserPreferences() {
  const c = await cookies()
  await new Promise((r) => setTimeout(r, 300))
  return <p>Your theme: {c.get('theme')?.value || 'light'}</p>
}
export default function BlogPage() {
  return <><header><h1>Our Blog</h1></header><BlogPosts />
    <Suspense fallback={<p>Loading your preferences...</p>}><UserPreferences /></Suspense></>
}\n`);
const shopBad = `export default async function ShopLayout({ children, params }) {
  const { slug } = await params
  return <div><aside>Sidebar</aside><h1>{slug}</h1>{children}</div>
}\n`;
const shopGood = `import { Suspense } from 'react'
async function SlugTitle({ params }) { const { slug } = await params; return <h1>{slug}</h1> }
export default function ShopLayout({ children, params }) {
  return <div><aside>Sidebar</aside><Suspense fallback={<p>Loading title...</p>}><SlugTitle params={params} /></Suspense>{children}</div>
}\n`;
write('app/shop/[slug]/page.js', 'export default function Page() { return <p>Product details</p> }\n');

const build = (label) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/^[┌├└] |Export encountered|runtime data|uncached/.test(l)) console.log(l.trim().slice(0, 150));
  return { status: r.status, out };
};

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
write('app/shop/[slug]/layout.js', shopBad);
const bA = build('build A (shop top-level await params)');
const shopTopAwaitRuntimeData = bA.out.includes('Route "/shop/[slug]": Next.js encountered uncached or runtime data during prerendering');
write('app/shop/[slug]/layout.js', shopGood);
const bB = build('build B (blog + shop params in Suspense)');
if (bB.status !== 0) process.exit(1);

const blogShellTxt = fs.readFileSync(path.join(app, '.next/server/app/blog.html'), 'utf8');
const blogShellOk = blogShellTxt.includes('Our Blog') && blogShellTxt.includes('Cached Post 1') && blogShellTxt.includes('Loading your preferences...') && !blogShellTxt.includes('Your theme:');
const shopShellPath = path.join(app, '.next/server/app/shop/[slug].html');
const shopShellTxt = fs.existsSync(shopShellPath) ? fs.readFileSync(shopShellPath, 'utf8') : '';
const shopShellOk = shopShellTxt.includes('Sidebar') && shopShellTxt.includes('Loading title...') && !shopShellTxt.includes('boots');

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3130'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    // Reads the response chunk by chunk and notes the chunk (and the time) in which each text first appears.
    const readStream = async (url, headers = {}) => {
      const t0 = Date.now(); const r = await fetch(url, { headers }); const reader = r.body.getReader();
      const dec = new TextDecoder(); let all = ''; let n = 0;
      let fallbackChunk = -1; let themeChunk = -1; let fallbackMs = -1; let themeMs = -1;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        n++; all += dec.decode(value, { stream: true });
        if (fallbackChunk < 0 && all.includes('Loading your preferences...')) { fallbackChunk = n; fallbackMs = Date.now() - t0; }
        if (themeChunk < 0 && all.includes('Your theme:')) { themeChunk = n; themeMs = Date.now() - t0; }
      }
      return { all: all.replace(/<!-- -->/g, ''), fallbackChunk, themeChunk, fallbackMs, themeMs };
    };
    const s1 = await readStream('http://127.0.0.1:3130/blog');
    const s2 = await readStream('http://127.0.0.1:3130/blog', { Cookie: 'theme=dark' });
    const s3 = await (await fetch('http://127.0.0.1:3130/shop/boots')).text();
    const t1 = (s1.all.match(/Your theme: (\w+)/) || [, 'none'])[1];
    const t2 = (s2.all.match(/Your theme: (\w+)/) || [, 'none'])[1];
    const fallbackFirst = s1.fallbackChunk > 0 && s1.themeChunk > s1.fallbackChunk;
    const shopFiles = fs.existsSync(path.join(app, '.next/server/app/shop')) ? fs.readdirSync(path.join(app, '.next/server/app/shop')) : [];
    console.log(`stream (no cookie): fallback in chunk ${s1.fallbackChunk} at ${s1.fallbackMs} ms, theme in chunk ${s1.themeChunk} at ${s1.themeMs} ms; shop files=${shopFiles.join(',')}`);
    console.log(`result: blogShell=${blogShellOk ? 'ok' : 'bad'} blogNoCookie=${t1} blogFallbackFirst=${fallbackFirst} blogDarkCookie=${t2} shopTopAwaitExit=${bA.status} shopTopAwaitRuntimeData=${shopTopAwaitRuntimeData} shopSuspenseExit=${bB.status} shopShell=${shopShellOk ? 'ok' : 'bad'} shopStream=${s3.includes('<h1>boots</h1>') ? 'boots' : 'missing'}`);
  } finally { srv.kill(); }
})();
```
