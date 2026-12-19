// next 16.5.2 with @mui/material 9.6.0 (AppRouterCacheProvider from @mui/material-nextjs 9.6.0, Emotion 11.14) and
// @mantine/core 9.9.1, in Playwright 1.66.1's Chromium: the click of the styling Worked example. Build 3 of probe-05
// (research/judge-leftovers-2026-12-19/worked-react-claude): each library's <Button component={Link} href=...> in a page
// file without 'use client', with Link from a 'use client' module that re-exports next/link. A production build (next
// build, next start); for each page the browser sets a marker on window, clicks the button, and reports where it went,
// whether the marker survived (a full page load would clear it) and the requests made after the click.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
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
const page = (lib) => `// Server Component file (no 'use client')
import Link from '../../../components/client-link';
${lib === 'mui' ? "import Button from '@mui/material/Button';" : "import { Button } from '@mantine/core';"}

export default function Page() {
  return (
    <Button id="nav" component={Link} href="/${lib}-target"${lib === 'mui' ? ' variant="contained"' : ''}>
      Go to target
    </Button>
  );
}
`;
write('app/(mui)/mui-wrapped/page.js', page('mui'));
write('app/(mantine)/mantine-wrapped/page.js', page('mantine'));
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => new Promise((res) => { const c = spawn(process.execPath, args, { cwd: app }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (status) => res({ status, out })); });
(async () => {
  const b = await run([next, 'build']);
  console.log(`--- next build: exit ${b.status}`);
  for (const l of b.out.split('\n')) if (/^[┌├└] |Compiled|rror/.test(l)) console.log(l.trimEnd());
  let log = '';
  const srv = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3125'], { cwd: app });
  srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100 && !/Ready/.test(log); i++) await sleep(100);
  const browser = await chromium.launch();
  console.log(`versions: next ${v('next')}, react ${v('react')}, @mui/material ${v('@mui/material')}, @mui/material-nextjs ${v('@mui/material-nextjs')}, @emotion/react ${v('@emotion/react')}, @emotion/cache ${v('@emotion/cache')}, @mantine/core ${v('@mantine/core')}, playwright ${v('playwright')}, chromium ${browser.version()}, node ${process.version}`);
  const results = [];
  for (const [p, target] of [['mui-wrapped', '/mui-target'], ['mantine-wrapped', '/mantine-target']]) {
    const tab = await browser.newPage();
    tab.setDefaultTimeout(20000);
    const res = await tab.goto(`http://127.0.0.1:3125/${p}`);
    await tab.waitForLoadState('networkidle');
    const clicked = await tab.evaluate(() => document.querySelector('#nav').outerHTML.slice(0, 200));
    await tab.evaluate(() => { window.__marker = 'set before click'; });
    const after = [];
    tab.on('request', (r) => after.push(`${r.resourceType()} ${new URL(r.url()).pathname}`));
    await tab.click('#nav');
    await tab.waitForURL(`**${target}`);
    await tab.waitForSelector('#target');
    await sleep(500);
    const got = await tab.evaluate(() => ({ text: document.querySelector('#target').textContent, marker: window.__marker ?? 'gone' }));
    console.log(`--- /${p} (HTTP ${res.status()}), clicked: ${clicked}\n    after the click: URL ${new URL(tab.url()).pathname}, #target '${got.text}', window marker ${got.marker}, requests: ${after.length ? after.join(', ') : 'none'}`);
    results.push(`/${p} click: ${new URL(tab.url()).pathname} '${got.text}', marker ${got.marker === 'set before click' ? 'kept' : 'gone'}, ${after.length} request${after.length === 1 ? '' : 's'}`);
    await tab.close();
  }
  await browser.close();
  srv.kill();
  console.log(`result: build exit ${b.status}; ${results.join('; ')}`);
  process.exit(0);
})();
