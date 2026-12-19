# probe-14 rerun: forged POST against `completeItemUnsafe` vs `completeItem` (2026-12-19)

Backs the Worked example in `knowledge/nextjs/data-and-caching/server-functions.md`. The block of `../../worked-nextjs-antigravity/doc.md` (`probe-14`), changed so that `expect=` checks every value the doc reports: the result line now also says whether the refused cross-origin call's body carries an error digest (`digest`) and the refusal reason in the foreign-item call's body (`reason`). `../README.md` says what changed and why. Run: `node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14 1`.

```js verify id=probe-14 runtime=next16 expect="stdout:result: evilOrigin status=500 digest=true i7=false; unsafeSameHost status=200 i7=true; safeForeign status=200 reason=forbidden i8=false; safeOwner status=200 i1=true"
// next 16.5.2, react 19.3.1: direct POST with Next-Action against completeItemUnsafe(item) vs completeItem(itemId).
// User u1 (Cookie: session=u1) owns i1; u2 owns i7 and i8.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const dbPath = '/tmp/items-db.json';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };

fs.writeFileSync(dbPath, JSON.stringify({
  i1: { id: 'i1', ownerId: 'u1', completed: false },
  i7: { id: 'i7', ownerId: 'u2', completed: false },
  i8: { id: 'i8', ownerId: 'u2', completed: false },
}));
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');
write('app/items/actions.js', `'use server'
import fs from 'node:fs'
import { cookies } from 'next/headers'
const DB = '${dbPath}'
const readDb = () => JSON.parse(fs.readFileSync(DB, 'utf8'))
const writeDb = (d) => fs.writeFileSync(DB, JSON.stringify(d))
async function auth() {
  const id = (await cookies()).get('session')?.value
  return id ? { user: { id } } : null
}
export async function completeItemUnsafe(item) {
  const db = readDb()
  db[item.id].completed = true
  writeDb(db)
  return { ok: true, id: item.id }
}
export async function completeItem(itemId) {
  const session = await auth()
  if (!session?.user) return { ok: false, reason: 'unauth' }
  const db = readDb()
  const item = db[itemId]
  if (!item || item.ownerId !== session.user.id) return { ok: false, reason: 'forbidden' }
  item.completed = true
  writeDb(db)
  return { ok: true, id: itemId }
}\n`);
write('app/items/buttons.js', `'use client'
import { completeItemUnsafe, completeItem } from './actions'
export default function Buttons() {
  return <div>
    <button onClick={() => completeItemUnsafe({ id: 'i1' })}>Unsafe</button>
    <button onClick={() => completeItem('i1')}>Safe</button>
  </div>
}\n`);
write('app/items/page.js', "import Buttons from './buttons'; export default function Page() { return <Buttons /> }\n");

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
const unsafeId = findId('completeItemUnsafe');
const safeId = findId('completeItem');
const readDb = () => JSON.parse(fs.readFileSync(dbPath, 'utf8'));

(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3126'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 150 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
    const base = 'http://127.0.0.1:3126';
    const post = (id, origin, arg) => fetch(`${base}/items`, {
      method: 'POST',
      headers: { 'Next-Action': id, Origin: origin, Cookie: 'session=u1', Accept: 'text/x-component', 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify([arg]),
    });
    const r1 = await post(unsafeId, 'http://evil.example', { id: 'i7', ownerId: 'u2', completed: false });
    const d1 = readDb().i7.completed;
    const r2 = await post(unsafeId, base, { id: 'i7', ownerId: 'u2', completed: false });
    const d2 = readDb().i7.completed;
    const r3 = await post(safeId, base, 'i8');
    const d3 = readDb().i8.completed;
    const r4 = await post(safeId, base, 'i1');
    const d4 = readDb().i1.completed;
    const body1 = await r1.text();
    const body3 = await r3.text();
    console.log(`evilOrigin body: ${body1.slice(0, 120).replace(/\n/g, ' ')}`);
    console.log(`safeForeign body: ${body3.slice(0, 120).replace(/\n/g, ' ')}`);
    // The refused call's body: an error row with a digest. The foreign-item call's body: the action's own return value.
    const digest = /E\{"digest":"\d+"\}/.test(body1);
    const reason = (body3.match(/\{"ok":false,"reason":"(\w+)"\}/) || [, 'none'])[1];
    console.log(`result: evilOrigin status=${r1.status} digest=${digest} i7=${d1}; unsafeSameHost status=${r2.status} i7=${d2}; safeForeign status=${r3.status} reason=${reason} i8=${d3}; safeOwner status=${r4.status} i1=${d4}`);
  } finally { srv.kill(); }
})();
```
