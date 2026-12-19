# probe-15 rerun: `next/image` config, preload, `Accept` negotiation, and `next/font/local` (2026-12-19)

Backs the Worked example in `knowledge/nextjs/metadata-and-assets/images-and-fonts.md`. The block of `../../worked-nextjs-antigravity/doc.md` (`probe-15`), changed so that `expect=` checks every value the doc reports: the font preload link is now in the result line, and the `sizes` and `srcset` checks read the hero's and the card's own `<img>` tags instead of searching the whole page. `../README.md` says what changed and why. Run: `node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15 1`.

```js verify id=probe-15 runtime=next16 expect="stdout:result: preloadLink=true preloadFont=true heroImgSizes=true heroImgSrcset=true cardImgSizes=true cardImgSrcset=true avif=200:image/avif webp=200:image/webp badQ=400 badHost=400 fontVars=true"
// next 16.5.2, react 19.3.1, sharp 0.35.6: next/image with qualities [75,80,85], formats [avif,webp], local PNGs;
// next/font/local with the image's own geist-latin.woff2 and geist-mono-latin.woff2 as CSS variables.
const { spawn, spawnSync } = require('node:child_process');
const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };

const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const t = Buffer.from(type); const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
};
const makePng = (w, h, r, g, b) => {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b; }
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};

fs.mkdirSync(path.join(app, 'public'), { recursive: true });
fs.mkdirSync(path.join(app, 'app/fonts'), { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
fs.writeFileSync(path.join(app, 'public/hero.png'), makePng(1200, 600, 40, 120, 200));
fs.writeFileSync(path.join(app, 'public/card.png'), makePng(800, 600, 200, 100, 60));
fs.copyFileSync('/opt/kb/node_modules/next/dist/next-devtools/server/font/geist-latin.woff2', path.join(app, 'app/fonts/geist-latin.woff2'));
fs.copyFileSync('/opt/kb/node_modules/next/dist/next-devtools/server/font/geist-mono-latin.woff2', path.join(app, 'app/fonts/geist-mono-latin.woff2'));

write('next.config.js', `module.exports = {
  turbopack: { root: '/' }, outputFileTracingRoot: '/',
  images: { qualities: [75, 80, 85], formats: ['image/avif', 'image/webp'], remotePatterns: [{ protocol: 'https', hostname: 'images.example.com' }] },
}\n`);
write('app/globals.css', 'html { font-family: var(--font-geist); } h1 { font-family: var(--font-geist-mono); }\n');
write('app/layout.js', `import localFont from 'next/font/local'
import './globals.css'
const geist = localFont({ src: './fonts/geist-latin.woff2', variable: '--font-geist' })
const geistMono = localFont({ src: './fonts/geist-mono-latin.woff2', variable: '--font-geist-mono' })
export default function RootLayout({ children }) {
  return <html className={geist.variable + ' ' + geistMono.variable}><body>{children}</body></html>
}\n`);
write('app/page.js', `import Image from 'next/image'
export default function Page() {
  return <main>
    <h1>Gallery</h1>
    <div style={{ position: 'relative', aspectRatio: '16/9' }}>
      <Image src="/hero.png" alt="Hero" fill preload quality={85} sizes="(max-width: 896px) 100vw, 896px" />
    </div>
    <div style={{ position: 'relative', width: 400, height: 300 }}>
      <Image src="/card.png" alt="Card" fill quality={80} sizes="(max-width: 768px) 50vw, 400px" />
    </div>
  </main>
}\n`);

const versions = ['next', 'react', 'sharp'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const b = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
console.log(`build exit: ${b.status}`);
if (b.status !== 0) { console.log((b.stdout + b.stderr).slice(-2000)); process.exit(1); }

const cssFiles = fs.readdirSync(path.join(app, '.next/static/chunks')).filter((f) => f.endsWith('.css'));
const css = cssFiles.map((f) => fs.readFileSync(path.join(app, '.next/static/chunks', f), 'utf8')).join('\n');
const hasFontVars = css.includes('--font-geist') && css.includes('--font-geist-mono') && css.includes('@font-face') && css.includes('.woff2');

// An attribute of one tag, whatever its case in the HTML (React writes srcSet, imageSrcSet).
const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i')) || [, null])[1];
// The <img> tag with this alt text, and no other tag.
const imgTag = (html, alt) => (html.match(/<img\b[^>]*>/g) || []).find((t) => attr(t, 'alt') === alt) || '';

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3127'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const base = 'http://127.0.0.1:3127';
    const html = await (await fetch(`${base}/`)).text();
    const links = html.match(/<link\b[^>]*>/g) || [];
    const preloadLink = links.some((t) => attr(t, 'rel') === 'preload' && attr(t, 'as') === 'image' && t.includes('hero.png') && t.includes('q=85'));
    const fontLinks = links.filter((t) => attr(t, 'rel') === 'preload' && attr(t, 'as') === 'font');
    const preloadFont = fontLinks.length > 0;
    const hero = imgTag(html, 'Hero');
    const card = imgTag(html, 'Card');
    const heroImgSizes = attr(hero, 'sizes') === '(max-width: 896px) 100vw, 896px';
    const heroImgSrcset = (attr(hero, 'srcset') || '').includes('hero.png&amp;w=828&amp;q=85');
    const cardImgSizes = attr(card, 'sizes') === '(max-width: 768px) 50vw, 400px';
    const cardImgSrcset = (attr(card, 'srcset') || '').includes('card.png&amp;w=640&amp;q=80');
    const rAvif = await fetch(`${base}/_next/image?url=%2Fhero.png&w=640&q=85`, { headers: { Accept: 'image/avif,image/webp,*/*' } });
    const rWebp = await fetch(`${base}/_next/image?url=%2Fhero.png&w=640&q=85`, { headers: { Accept: 'image/webp,*/*' } });
    const rBadQ = await fetch(`${base}/_next/image?url=%2Fhero.png&w=640&q=90`, { headers: { Accept: 'image/webp,*/*' } });
    const rBadHost = await fetch(`${base}/_next/image?url=https%3A%2F%2Fevil.example%2Fa.jpg&w=640&q=75`);
    console.log(`html class sample: ${(html.match(/<html[^>]*>/) || [''])[0]}`);
    console.log(`font preload links: ${fontLinks.join(' ')}`);
    console.log(`hero <img>: ${hero}`);
    console.log(`avif len=${(await rAvif.arrayBuffer()).byteLength}, webp len=${(await rWebp.arrayBuffer()).byteLength}`);
    console.log(`result: preloadLink=${preloadLink} preloadFont=${preloadFont} heroImgSizes=${heroImgSizes} heroImgSrcset=${heroImgSrcset} cardImgSizes=${cardImgSizes} cardImgSrcset=${cardImgSrcset} avif=${rAvif.status}:${rAvif.headers.get('content-type')} webp=${rWebp.status}:${rWebp.headers.get('content-type')} badQ=${rBadQ.status} badHost=${rBadHost.status} fontVars=${hasFontVars}`);
  } finally { srv.kill(); }
})();
```
