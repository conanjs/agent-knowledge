// next 16.5.2, react 19.3.1: Build A passes Server Component <Cart /> (with import 'server-only') as children to 'use client' Modal.
// Checks client JS chunks for CLIENT_MODAL_MARKER vs SERVER_CART_MARKER, plus SSR HTML and RSC payload.
// Build B: Modal imports Cart directly -> build fails with the server-only error.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
write('app/ui/cart.js', `import 'server-only'
const secret = 'SERVER_CART_MARKER'
export default function Cart() { return <p data-secret-len={secret.length}>Cart: 2 items</p> }\n`);
write('app/ui/modal.js', `'use client'
export default function Modal({ children }) { return <div data-modal="CLIENT_MODAL_MARKER">{children}</div> }\n`);
write('app/page.js', `import Modal from './ui/modal'
import Cart from './ui/cart'
export default function Page() { return <Modal><Cart /></Modal> }\n`);

const versions = ['next', 'react', 'react-dom'].map((p) => `${p} ${require(`/opt/kb/node_modules/${p}/package.json`).version}`).join(', ');
console.log(`versions: ${versions}, node ${process.version}`);
const bA = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
console.log(`build A exit: ${bA.status}`);
if (bA.status !== 0) { console.log((bA.stdout + bA.stderr).slice(-2000)); process.exit(1); }

const chunkDir = path.join(app, '.next/static/chunks');
const jsChunks = fs.readdirSync(chunkDir).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(chunkDir, f), 'utf8')).join('\n');
const clientHasModal = jsChunks.includes('CLIENT_MODAL_MARKER');
const clientHasCart = jsChunks.includes('SERVER_CART_MARKER');

(async () => {
  let ssrHasCart = false; let rscHasCart = false;
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3131'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const html = await (await fetch('http://127.0.0.1:3131/')).text();
    const flight = (html.match(/self\.__next_f\.push\([\s\S]*?<\/script>/g) || []).join('\n');
    ssrHasCart = html.includes('data-modal="CLIENT_MODAL_MARKER"') && html.includes('Cart: 2 items');
    rscHasCart = flight.includes('Cart: 2 items');
  } finally { srv.kill(); }

  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  write('app/ui/modal.js', `'use client'
import Cart from './cart'
export default function Modal() { return <div data-modal="CLIENT_MODAL_MARKER"><Cart /></div> }\n`);
  write('app/page.js', "import Modal from './ui/modal'; export default function Page() { return <Modal /> }\n");
  const bB = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const errTxt = bB.stdout + bB.stderr;
  const serverOnlyError = /server-only/i.test(errTxt);
  console.log(`build B exit: ${bB.status}`);
  for (const l of errTxt.split('\n')) if (/server-only|Client Component|Error:/i.test(l)) console.log(l.trim().slice(0, 150));
  console.log(`result: buildA exit=${bA.status} clientHasModal=${clientHasModal} clientHasCart=${clientHasCart} ssrHasCart=${ssrHasCart} rscHasCart=${rscHasCart}; buildB exit=${bB.status} serverOnlyError=${serverOnlyError}`);
})();
