// next 16.5.2 with @base-ui/react 1.9.0 and react-aria-components 1.23.0: five builds of app/settings/page.js (no 'use client').
// A: Base UI Dialog + React Aria Button directly. A2: React Aria Button alone (isolates Button from Dialog).
// B: Base UI Accordion with render function from server code. C: Dialog, Accordion with render={<h2 />}, Button via 'use client' re-export.
// D: Dialog, Accordion render function inside a 'use client' component (header-accordion.js), Button via 'use client' re-export.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/layout.js', "export default function RootLayout({ children }) {\n  return (<html><body>{children}</body></html>)\n}\n");
write('app/settings/save-button.js', "'use client'\nexport { Button } from 'react-aria-components'\n");
const page = (imports, body) => `// app/settings/page.js: no 'use client' here, so this module is server code\n${imports}\n\nexport default function Page() {\n  return (\n    <main>\n${body}\n    </main>\n  )\n}\n`;
const dialog = "      <Dialog.Root>\n        <Dialog.Trigger>Open settings</Dialog.Trigger>\n      </Dialog.Root>";
const accordion = (render) => `      <Accordion.Root>\n        <Accordion.Item>\n          <Accordion.Header render={${render}}>\n            <Accordion.Trigger>Notifications</Accordion.Trigger>\n          </Accordion.Header>\n          <Accordion.Panel>Email and push settings</Accordion.Panel>\n        </Accordion.Item>\n      </Accordion.Root>`;
write('app/settings/header-accordion.js', `'use client'\nimport { Accordion } from '@base-ui/react/accordion'\nexport function HeaderAccordion() {\n  return (\n    <>\n${accordion('(props) => <h2 {...props} />')}\n    </>\n  )\n}\n`);
const pages = {
  A: page("import { Dialog } from '@base-ui/react/dialog';\nimport { Button } from 'react-aria-components';", `${dialog}\n      <Button>Save</Button>`),
  A2: page("import { Button } from 'react-aria-components';", "      <Button>Save</Button>"),
  B: page("import { Accordion } from '@base-ui/react/accordion';", accordion('(props) => <h2 {...props} />')),
  C: page("import { Dialog } from '@base-ui/react/dialog';\nimport { Accordion } from '@base-ui/react/accordion';\nimport { Button } from './save-button';", `${dialog}\n${accordion('<h2 />')}\n      <Button>Save</Button>`),
  D: page("import { Dialog } from '@base-ui/react/dialog';\nimport { HeaderAccordion } from './header-accordion';\nimport { Button } from './save-button';", `${dialog}\n      <HeaderAccordion />\n      <Button>Save</Button>`),
};
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const vers = `next ${v('next')}, react ${v('react')}, @base-ui/react ${v('@base-ui/react')}, react-aria-components ${v('react-aria-components')}, node ${process.version}`;
console.log(`versions: ${vers}`);
const build = (label) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  fs.writeFileSync(path.join(app, 'app/settings/page.js'), pages[label]);
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- build ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/Failed to collect|createContext|client-only|Functions cannot|prerendering page|render: function|^[┌├└] |Compiled|^Error|TypeError/.test(l)) console.log(l.trim().slice(0, 220));
  return { exit: r.status, out, staticMark: /^[┌├└] ○ \/settings\s*$/m.test(out) };
};
console.log('--- page B\n' + pages.B.trimEnd());
const a = build('A');
const a2 = build('A2');
const b = build('B');
const c = build('C');
const serveAndGet = async (label, port) => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  const res = await fetch(`http://127.0.0.1:${port}/settings`);
  const html = await res.text();
  srv.kill();
  const tag = (re) => (html.match(re) || ['(not found)'])[0].slice(0, 180);
  const dt = tag(/<button[^>]*aria-haspopup="dialog"[^>]*>/);
  const h2 = tag(/<h2[^>]*>/);
  const rb = tag(/<button[^>]*react-aria-Button[^>]*>/);
  console.log(`--- GET /settings (${label}): ${res.status}\n    dt: ${dt}\n    h2: ${h2}\n    rb: ${rb}`);
  const dtOk = /^<button type="button"[^>]*aria-haspopup="dialog" aria-expanded="false">/.test(dt);
  const h2Ok = /^<h2 data-orientation="vertical"/.test(h2);
  const rbOk = /^<button class="react-aria-Button"[^>]*type="button"/.test(rb);
  return `GET /settings ${res.status} (dialog trigger ${dtOk ? 'yes' : 'no'}, h2 header ${h2Ok ? 'yes' : 'no'}, React Aria button ${rbOk ? 'yes' : 'no'})`;
};
(async () => {
  const getC = await serveAndGet('C', 3125);
  const d = build('D');
  const getD = await serveAndGet('D', 3128);
  const failA = (x) => `exit ${x.exit} (${/Failed to collect configuration for \/settings/.test(x.out) ? 'collect config /settings' : 'other'}, ${/createContext is not a function/.test(x.out) ? 'createContext is not a function' : 'other'}, client-only ${/client-only/i.test(x.out) ? 'yes' : 'no'})`;
  const bMsg = 'Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server".';
  const failB = `exit ${b.exit} (${/prerendering page "\/settings"/.test(b.out) ? 'prerendering /settings' : 'other'}, exact use-server error ${b.out.includes(bMsg) ? 'yes' : 'no'}, render obj ${b.out.includes('{render: function render, children: </>}') ? 'yes' : 'no'})`;
  console.log(`result: versions ${vers}; build A ${failA(a)}; build A2 ${failA(a2)}; build B ${failB}; build C exit ${c.exit} (route /settings ${c.staticMark ? 'static-mark' : 'other'}), ${getC}; build D exit ${d.exit} (route /settings ${d.staticMark ? 'static-mark' : 'other'}), ${getD}`);
})();
