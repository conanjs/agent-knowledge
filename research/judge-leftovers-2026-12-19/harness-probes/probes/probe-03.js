// next 16.5.2, react 19.3.1: a Server Component calls a plain function exported from a 'use client' module.
// Build A: a prerendered page (/static) and a per-request page (/dynamic, awaits searchParams) both call it.
// Build B: /static removed; /fixed imports the same function from a module without the directive. Then next start.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
const fn = "export function parseTab(value) {\n  return value === 'b' ? 'b' : 'a'\n}\n";
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('lib/tabs.js', "'use client'\n" + fn);
write('lib/tabs-shared.js', fn);
write('app/layout.js', "export default function RootLayout({ children }) {\n  return (<html><body>{children}</body></html>)\n}\n");
write('app/static/page.js', "import { parseTab } from '../../lib/tabs'\nexport default function Page() {\n  return <p>tab: {parseTab('b')}</p>\n}\n");
write('app/dynamic/page.js', "import { parseTab } from '../../lib/tabs'\nexport default async function Page({ searchParams }) {\n  const { tab } = await searchParams\n  return <p>tab: {parseTab(tab)}</p>\n}\n");
write('app/fixed/page.js', "import { parseTab } from '../../lib/tabs-shared'\nexport default async function Page({ searchParams }) {\n  const { tab } = await searchParams\n  return <p>tab: {parseTab(tab)}</p>\n}\n");
const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const MSG = 'Attempted to call parseTab() from the server but parseTab is on the client';
const build = (label) => {
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/prerendering page|Attempted to call|at <unknown>|Export encountered|^[┌├└] |Compiled/.test(l)) console.log(l.trim());
  return { exit: r.status, out };
};
const a = build('build A (/static and /dynamic)');
fs.rmSync(path.join(app, 'app/static'), { recursive: true });
fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
const b = build('build B (/dynamic and /fixed)');
(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3123'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  const res = {};
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  for (const p of ['/dynamic?tab=b', '/fixed?tab=b']) {
    const r = await fetch(`http://127.0.0.1:3123${p}`);
    const body = (await r.text()).replace(/<!-- -->/g, '');
    res[p] = `${r.status}${body.includes('<p>tab: b</p>') ? ' tab: b' : ''}`;
    console.log(`--- GET ${p}: ${res[p]}`);
  }
  await new Promise((r) => setTimeout(r, 300));
  srv.kill();
  const logged = log.includes(MSG);
  console.log(`--- next start log has the error: ${logged}`);
  console.log(`result: build A exit ${a.exit}, error ${a.out.includes(MSG) ? 'on' : 'not on'} ${(a.out.match(/prerendering page "([^"]+)"/) || [, 'no page'])[1]}; build B exit ${b.exit}; GET /dynamic ${res['/dynamic?tab=b']}${logged ? ' with the error logged' : ''}; GET /fixed ${res['/fixed?tab=b']}`);
})();
