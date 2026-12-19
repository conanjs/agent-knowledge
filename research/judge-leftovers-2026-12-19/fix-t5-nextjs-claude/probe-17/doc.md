# probe-17 rerun: `connection()` with and without `<Suspense>`, and `unstable_noStore()`, under `cacheComponents: true` (2026-12-19)

Backs the first part of the Worked example in `knowledge/nextjs/rendering-and-routing/client-cache-and-request-time-data.md`. The block of `../../worked-nextjs-antigravity/doc.md` (`probe-17`), changed so that `expect=` checks every value the doc reports: the route marker of Build A, the exit code and message of Build B and of Build C. `../README.md` says what changed and why. Run: `node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-17 1`.

```js verify id=probe-17 runtime=next16 expect="stdout:result: buildA exit=0 routePartial=true shellHasFallback=true shellHasNumber=false reqsDiffer=true; buildB exit=1 blockingDynamic=true cacheFixNotForConnection=true; buildC exit=1 blockingRandom=true mathRandom=true"
// next 16.5.2, react 19.3.1, cacheComponents: true, partialPrefetching: true.
// Build A: await connection() inside <Suspense fallback={<p>Drawing…</p>}>.
// Build B: <Suspense> removed.
// Build C: unstable_noStore() instead of connection() inside <Suspense>.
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
const pageA = `import { Suspense } from 'react'
import { connection } from 'next/server'
async function LuckyNumber() { await connection(); return <p>Your number: {Math.random()}</p> }
export default function Page() {
  return <main><h1>Today</h1><Suspense fallback={<p>Drawing…</p>}><LuckyNumber /></Suspense></main>
}\n`;
const pageB = `import { connection } from 'next/server'
async function LuckyNumber() { await connection(); return <p>Your number: {Math.random()}</p> }
export default function Page() {
  return <main><h1>Today</h1><LuckyNumber /></main>
}\n`;
const pageC = `import { Suspense } from 'react'
import { unstable_noStore as noStore } from 'next/cache'
async function LuckyNumber() { noStore(); return <p>Your number: {Math.random()}</p> }
export default function Page() {
  return <main><h1>Today</h1><Suspense fallback={<p>Drawing…</p>}><LuckyNumber /></Suspense></main>
}\n`;

const build = (label) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/Route \(|^[┌├└] |uncached|runtime data|unstable_noStore|blocking|Export encountered|Error:/.test(l)) console.log(l.trim().slice(0, 160));
  return { status: r.status, out };
};

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
write('app/page.js', pageA);
const a = build('build A (connection + Suspense)');
// The build's route table marks / as Partial Prerender (◐).
const routePartial = a.out.split('\n').some((l) => /^[┌├└] ◐ \/$/.test(l.trim()));
const shellPath = path.join(app, '.next/server/app/index.html');
const shell = fs.existsSync(shellPath) ? fs.readFileSync(shellPath, 'utf8') : '';
const shellHasFallback = shell.includes('<h1>Today</h1>') && shell.includes('Drawing…');
const shellHasNumber = shell.includes('Your number:');

(async () => {
  let reqsDiffer = false;
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3129'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const num = (t) => (t.replace(/<!-- -->/g, '').match(/Your number: ([0-9.]+)/) || [, 'none'])[1];
    const r1 = await (await fetch('http://127.0.0.1:3129/')).text();
    const r2 = await (await fetch('http://127.0.0.1:3129/')).text();
    const n1 = num(r1); const n2 = num(r2);
    console.log(`req1=${n1} req2=${n2}`);
    reqsDiffer = n1 !== 'none' && n2 !== 'none' && n1 !== n2;
  } finally { srv.kill(); }
  write('app/page.js', pageB);
  const b = build('build B (connection without Suspense)');
  // The message names blocking-prerender-dynamic, and its [cache] fix says it does not apply to connection().
  const blockingDynamic = b.out.includes('https://nextjs.org/docs/messages/blocking-prerender-dynamic');
  const cacheFixNotForConnection = b.out.split('\n').some((l) => l.includes('[cache]') && l.includes('(does not apply to `connection()`)'));
  write('app/page.js', pageC);
  const c = build('build C (unstable_noStore with cacheComponents)');
  // The message names blocking-prerender-random and the unstable value Math.random().
  const blockingRandom = c.out.includes('https://nextjs.org/docs/messages/blocking-prerender-random');
  const mathRandom = c.out.includes('encountered the unstable value `Math.random()` while prerendering');
  console.log(`result: buildA exit=${a.status} routePartial=${routePartial} shellHasFallback=${shellHasFallback} shellHasNumber=${shellHasNumber} reqsDiffer=${reqsDiffer}; buildB exit=${b.status} blockingDynamic=${blockingDynamic} cacheFixNotForConnection=${cacheFixNotForConnection}; buildC exit=${c.status} blockingRandom=${blockingRandom} mathRandom=${mathRandom}`);
})();
```
