// next 16.5.2, react 19.3.1: root layout sets title and openGraph; /about sets title only plus opengraph-image.js;
// /blog sets openGraph.title only; app/icon.js generates a 32x32 PNG. Uses the image's Geist-Regular.ttf offline.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };

fs.mkdirSync(path.join(app, 'assets'), { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
fs.copyFileSync('/opt/kb/node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf', path.join(app, 'assets/Geist-Regular.ttf'));

write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', `export const metadata = {
  metadataBase: new URL('http://127.0.0.1:3128'),
  title: 'Acme',
  openGraph: { title: 'Acme', description: 'Acme is a...' },
}
export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n`);
write('app/about/page.js', "export const metadata = { title: 'About' }; export default function Page() { return <p>About</p> }\n");
write('app/blog/page.js', "export const metadata = { title: 'Blog', openGraph: { title: 'Blog' } }; export default function Page() { return <p>Blog</p> }\n");
write('app/about/opengraph-image.js', `import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
export const alt = 'About Acme'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export default async function Image() {
  const font = await readFile(join(process.cwd(), 'assets/Geist-Regular.ttf'))
  return new ImageResponse(<div style={{ display: 'flex', fontSize: 128, background: '#fff', width: '100%', height: '100%' }}>About Acme</div>,
    { ...size, fonts: [{ name: 'Geist', data: font, style: 'normal', weight: 400 }] })
}\n`);
write('app/icon.js', `import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
export const size = { width: 32, height: 32 }
export const contentType = 'image/png'
export default async function Icon() {
  const font = await readFile(join(process.cwd(), 'assets/Geist-Regular.ttf'))
  return new ImageResponse(<div style={{ display: 'flex', width: '100%', height: '100%', background: '#000', color: '#fff', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>A</div>,
    { ...size, fonts: [{ name: 'Geist', data: font, style: 'normal', weight: 400 }] })
}\n`);

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const b = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
console.log(`build exit: ${b.status}`);
if (b.status !== 0) { console.log((b.stdout + b.stderr).slice(-2000)); process.exit(1); }

const meta = (html, prop) => (html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`)) || [, 'missing'])[1];
const title = (html) => (html.match(/<title>([^<]*)<\/title>/) || [, 'missing'])[1];
const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`)) || [, 'missing'])[1];
const pngInfo = (buf) => buf.readUInt32BE(0) === 0x89504e47 ? `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}` : 'not-png';
// A generated metadata URL ends in ?<hexadecimal hash>; the result line shows the hash as <hash> once it is checked.
const hashed = (u) => u.replace(/\?[0-9a-f]{8,}$/, '?<hash>');

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3128'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const base = 'http://127.0.0.1:3128';
    const aboutHtml = await (await fetch(`${base}/about`)).text();
    const blogHtml = await (await fetch(`${base}/blog`)).text();
    const ogImgUrl = meta(aboutHtml, 'og:image');
    const iconTag = (aboutHtml.match(/<link rel="icon"[^>]*>/) || [''])[0];
    const iconHref = attr(iconTag, 'href');
    const rOg = await fetch(new URL(ogImgUrl, base));
    const ogBuf = Buffer.from(await rOg.arrayBuffer());
    const rIcon = await fetch(new URL(iconHref, base));
    const iconBuf = Buffer.from(await rIcon.arrayBuffer());
    console.log(`about og:image=${ogImgUrl} type=${meta(aboutHtml, 'og:image:type')} size=${meta(aboutHtml, 'og:image:width')}x${meta(aboutHtml, 'og:image:height')}`);
    console.log(`about icon link=${iconTag || 'missing'}`);
    console.log(`result: about title=${title(aboutHtml)} ogTitle=${meta(aboutHtml, 'og:title')} ogDesc=${meta(aboutHtml, 'og:description')} ogImage=${hashed(ogImgUrl)} ogAlt=${meta(aboutHtml, 'og:image:alt')} ogImgType=${meta(aboutHtml, 'og:image:type')} ogImgWidth=${meta(aboutHtml, 'og:image:width')} ogImgHeight=${meta(aboutHtml, 'og:image:height')} ogImg=${rOg.status}:${pngInfo(ogBuf)} iconHref=${hashed(iconHref)} iconType=${attr(iconTag, 'type')} iconSizes=${attr(iconTag, 'sizes')} icon=${rIcon.status}:${pngInfo(iconBuf)}; blog title=${title(blogHtml)} ogTitle=${meta(blogHtml, 'og:title')} ogDesc=${blogHtml.includes('og:description')}`);
  } finally { srv.kill(); }
})();
