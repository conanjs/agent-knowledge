// next 16.5.2 with @base-ui/react 1.9.0 and react-aria-components 1.23.0: the worked example's server page, built three
// ways. A: Base UI Dialog parts and React Aria's Button imported straight into the page. B: a Base UI render function
// passed from the page. C: Button through a 'use client' re-export and render given an element. Then next start.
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
const pages = {
  A: page("import { Dialog } from '@base-ui/react/dialog';\nimport { Button } from 'react-aria-components';", `${dialog}\n      <Button>Save</Button>`),
  B: page("import { Accordion } from '@base-ui/react/accordion';", accordion('(props) => <h2 {...props} />')),
  C: page("import { Dialog } from '@base-ui/react/dialog';\nimport { Accordion } from '@base-ui/react/accordion';\nimport { Button } from './save-button';", `${dialog}\n${accordion('<h2 />')}\n      <Button>Save</Button>`),
};
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
console.log(`versions: next ${v('next')}, react ${v('react')}, @base-ui/react ${v('@base-ui/react')}, react-aria-components ${v('react-aria-components')}, node ${process.version}`);
const build = (label) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  fs.writeFileSync(path.join(app, 'app/settings/page.js'), pages[label]);
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- build ${label}: exit ${r.status}`);
  for (const l of out.split('\n')) if (/Failed to collect|createContext|client-only|Functions cannot|prerendering page|render: function|^[┌├└] |Compiled|^Error|TypeError/.test(l)) console.log(l.trim().slice(0, 300));
  return { exit: r.status, out };
};
console.log('--- page A\n' + pages.A + '--- page C\n' + pages.C);
const a = build('A');
const b = build('B');
const c = build('C');
(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3125'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  const res = await fetch('http://127.0.0.1:3125/settings');
  const html = await res.text();
  srv.kill();
  const tag = (re) => (html.match(re) || ['(not found)'])[0].slice(0, 200);
  console.log(`--- GET /settings: ${res.status}`);
  console.log(`    dialog trigger: ${tag(/<button[^>]*aria-haspopup="dialog"[^>]*>/)}`);
  console.log(`    accordion header: ${tag(/<h2[^>]*>/)}`);
  console.log(`    React Aria button: ${tag(/<button[^>]*react-aria-Button[^>]*>/)}`);
  const why = (x) => (/createContext is not a function/.test(x.out) ? 'createContext is not a function' : /Functions cannot be passed directly to Client Components/.test(x.out) ? 'Functions cannot be passed directly to Client Components' : 'other');
  console.log(`result: build A exit ${a.exit} (${why(a)}); build B exit ${b.exit} (${why(b)}); build C exit ${c.exit}; GET /settings ${res.status}, dialog trigger ${/aria-haspopup="dialog"/.test(html) ? 'yes' : 'no'}, h2 header ${/<h2[^>]*>/.test(html) ? 'yes' : 'no'}, React Aria button ${/react-aria-Button/.test(html) ? 'yes' : 'no'}`);
})();
