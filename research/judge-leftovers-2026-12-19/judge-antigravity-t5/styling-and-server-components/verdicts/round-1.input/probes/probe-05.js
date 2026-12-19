// next 16.5.2 with @mui/material 9.6.0 (AppRouterCacheProvider from @mui/material-nextjs 9.6.0, Emotion 11.14) and
// @mantine/core 9.9.1 (MantineProvider): each library's <Button component={Link} href=...> in a page file without
// 'use client'. Build 1: Material UI with Link from next/link. Build 2: Mantine, the same. Build 3: both with Link from a
// 'use client' module that re-exports it (Material UI's fix). Then next start and one request per page.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const app = '/tmp/app';
const next = '/opt/kb/node_modules/next/dist/bin/next';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), s); };
fs.mkdirSync(app, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(app, 'node_modules'));
write('next.config.js', "module.exports = { turbopack: { root: '/' }, outputFileTracingRoot: '/' }\n");
write('app/(mui)/layout.js', `import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AppRouterCacheProvider>{children}</AppRouterCacheProvider>
      </body>
    </html>
  );
}
`);
write('app/(mantine)/layout.js', `import '@mantine/core/styles.css';
import { ColorSchemeScript, MantineProvider, mantineHtmlProps } from '@mantine/core';

export default function RootLayout({ children }) {
  return (
    <html lang="en" {...mantineHtmlProps}>
      <head>
        <ColorSchemeScript />
      </head>
      <body>
        <MantineProvider>{children}</MantineProvider>
      </body>
    </html>
  );
}
`);
write('app/(mui)/mui-target/page.js', "export default function Page() {\n  return <h1 id=\"target\">MUI target</h1>;\n}\n");
write('app/(mantine)/mantine-target/page.js', "export default function Page() {\n  return <h1 id=\"target\">Mantine target</h1>;\n}\n");
write('components/client-link.js', "'use client';\nimport Link from 'next/link';\n\nexport default Link;\n");
const page = (lib, from) => `// Server Component file (no 'use client')
import Link from '${from}';
${lib === 'mui' ? "import Button from '@mui/material/Button';" : "import { Button } from '@mantine/core';"}

export default function Page() {
  return (
    <Button id="nav" component={Link} href="/${lib}-target"${lib === 'mui' ? ' variant="contained"' : ''}>
      Go to target
    </Button>
  );
}
`;
const pages = {
  'mui-direct': page('mui', 'next/link'), 'mantine-direct': page('mantine', 'next/link'),
  'mui-wrapped': page('mui', '../../../components/client-link'), 'mantine-wrapped': page('mantine', '../../../components/client-link'),
};
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
console.log(`versions: next ${v('next')}, react ${v('react')}, @mui/material ${v('@mui/material')}, @mui/material-nextjs ${v('@mui/material-nextjs')}, @emotion/react ${v('@emotion/react')}, @emotion/cache ${v('@emotion/cache')}, @mantine/core ${v('@mantine/core')}, node ${process.version}`);
console.log('--- app/(mui)/mui-direct/page.js\n' + pages['mui-direct'] + '--- components/client-link.js\n' + fs.readFileSync(path.join(app, 'components/client-link.js'), 'utf8'));
const build = (label, names) => {
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  for (const n of Object.keys(pages)) fs.rmSync(path.join(app, `app/(${n.split('-')[0]})/${n}`), { recursive: true, force: true });
  for (const n of names) write(`app/(${n.split('-')[0]})/${n}/page.js`, pages[n]);
  const r = spawnSync(process.execPath, [next, 'build'], { cwd: app, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  console.log(`--- ${label} (${names.join(', ')}): exit ${r.status}`);
  for (const l of out.split('\n')) if (/prerendering page|Functions cannot|component: function|^[┌├└] |Compiled|^Error/.test(l)) console.log(l.trim().slice(0, 300));
  return { exit: r.status, out, page: (out.match(/prerendering page "([^"]+)"/) || [, 'none'])[1], fn: /Functions cannot be passed directly to Client Components/.test(out) };
};
const b1 = build('build 1', ['mui-direct']);
const b2 = build('build 2', ['mantine-direct']);
const b3 = build('build 3', ['mui-wrapped', 'mantine-wrapped']);
(async () => {
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3126'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  const got = {};
  for (const p of ['mui-wrapped', 'mantine-wrapped']) {
    const res = await fetch(`http://127.0.0.1:3126/${p}`);
    const html = await res.text();
    const a = (html.match(/<a [^>]*id="nav"[^>]*>/) || ['(no <a id="nav">)'])[0];
    const head = html.slice(0, html.indexOf('</head>'));
    const emotion = (s) => (s.match(/<style data-emotion=/g) || []).length;
    got[p] = { status: res.status, href: (a.match(/href="([^"]+)"/) || [, 'none'])[1], headStyles: emotion(head), bodyStyles: emotion(html) - emotion(head) };
    console.log(`--- GET /${p}: ${res.status}\n    ${a.slice(0, 260)}`);
    if (p === 'mui-wrapped') console.log(`    <style data-emotion> tags: ${got[p].headStyles} in <head>, ${got[p].bodyStyles} in <body>`);
  }
  srv.kill();
  const f = (b) => `exit ${b.exit}${b.fn ? ` (Functions cannot be passed directly to Client Components, on ${b.page})` : ''}`;
  console.log(`result: build 1 ${f(b1)}; build 2 ${f(b2)}; build 3 ${f(b3)}; GET /mui-wrapped ${got['mui-wrapped'].status} <a href=${got['mui-wrapped'].href}>, Emotion styles in <head> ${got['mui-wrapped'].headStyles}, in <body> ${got['mui-wrapped'].bodyStyles}; GET /mantine-wrapped ${got['mantine-wrapped'].status} <a href=${got['mantine-wrapped'].href}>`);
})();
