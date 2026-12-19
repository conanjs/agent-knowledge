// next 16.5.2: proxy.js with matcher '/about/:path*' redirecting to /home, tested against five requests.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', `module.exports = {
  turbopack: { root: '/' }, outputFileTracingRoot: '/',
  async headers() { return [{ source: '/about/:path*', headers: [{ key: 'x-cfg-header', value: 'from-config' }] }]; },
}\n`);
write('proxy.js', `import { NextResponse } from 'next/server'
export function proxy(request) {
  console.log('PROXY_HIT ' + request.method + ' ' + request.nextUrl.pathname)
  return NextResponse.redirect(new URL('/home', request.url))
}
export const config = { matcher: '/about/:path*' }\n`);
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
write('app/home/page.js', 'export default function Page() { return <p>home</p> }\n');
write('app/blog/about/page.js', 'export default function Page() { return <p>blog about</p> }\n');
write('app/actions.js', `'use server'
export async function aboutAction() { console.log('ACTION_ABOUT_RAN'); return 'about-ok' }
export async function dashAction() { console.log('ACTION_DASH_RAN'); return 'dash-ok' }\n`);
write('app/about/a/page.js', `import { aboutAction } from '../../actions'
export default function Page() { return <form action={aboutAction}><button>go</button></form> }\n`);
write('app/dashboard/page.js', `import { dashAction } from '../actions'
export default function Page() { return <form action={dashAction}><button>go</button></form> }\n`);

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const b = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
console.log(`build exit: ${b.status}`);
if (b.status !== 0) { console.log((b.stdout + b.stderr).slice(-2000)); process.exit(1); }

const manifest = JSON.parse(fs.readFileSync(path.join(app, '.next/server/server-reference-manifest.json'), 'utf8'));
const findId = (name) => {
  const hit = Object.entries(manifest.node || {}).find(([, v]) => v.exportedName === name);
  if (!hit) throw new Error(`missing action ${name}`);
  return hit[0];
};
const aboutId = findId('aboutAction');
const dashId = findId('dashAction');
const chunkDir = path.join(app, '.next/static/chunks');
const staticJs = fs.readdirSync(chunkDir).find((f) => f.endsWith('.js'));
if (!staticJs) throw new Error('no static js chunk found');

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3123'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const base = 'http://127.0.0.1:3123';
    const r1 = await fetch(`${base}/about/a/b/c`, { redirect: 'manual' });
    const r2 = await fetch(`${base}/blog/about`, { redirect: 'manual' });
    const r3 = await fetch(`${base}/_next/static/chunks/${staticJs}`, { redirect: 'manual' });
    const r4 = await fetch(`${base}/about/a`, {
      method: 'POST', redirect: 'manual',
      headers: { 'Next-Action': aboutId, Origin: base, 'Content-Type': 'text/plain;charset=UTF-8' }, body: '[]',
    });
    const r5 = await fetch(`${base}/dashboard`, {
      method: 'POST', redirect: 'manual',
      headers: { 'Next-Action': dashId, Origin: base, 'Content-Type': 'text/plain;charset=UTF-8' }, body: '[]',
    });
    await new Promise((r) => setTimeout(r, 300));
    const loc = (r) => r.headers.get('location') ? `->${new URL(r.headers.get('location'), base).pathname}` : '';
    const line1 = `/about/a/b/c ${r1.status}${loc(r1)} cfg=${r1.headers.get('x-cfg-header')} proxy=${log.includes('PROXY_HIT GET /about/a/b/c')}`;
    const line2 = `/blog/about ${r2.status} proxy=${log.includes('PROXY_HIT GET /blog/about')}`;
    const line3 = `/_next/static ${r3.status} proxy=${log.includes('PROXY_HIT GET /_next/static')}`;
    const line4 = `POST /about/a ${r4.status}${loc(r4)} proxy=${log.includes('PROXY_HIT POST /about/a')} action=${log.includes('ACTION_ABOUT_RAN')}`;
    const line5 = `POST /dashboard ${r5.status} proxy=${log.includes('PROXY_HIT POST /dashboard')} action=${log.includes('ACTION_DASH_RAN')}`;
    console.log(`static chunk: /_next/static/chunks/${staticJs}`);
    console.log(`result: ${[line1, line2, line3, line4, line5].join('; ')}`);
  } finally { srv.kill(); }
})();
