// babel-plugin-react-compiler 1.0.0 run by @babel/core 8.1.8 from a babel.config.js that lists it first, as the
// react.dev installation page shows, then eslint 10.17.0 with eslint-plugin-react-hooks 7.1.1's recommended-latest
// preset on the same file. MyApp is react.dev's build-output example; Counter writes ref.current during render.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const proj = '/tmp/proj';
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(proj, f)), { recursive: true }); fs.writeFileSync(path.join(proj, f), s); };
fs.mkdirSync(proj, { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(proj, 'node_modules'));
write('babel.config.js', `module.exports = {
  plugins: [
    'babel-plugin-react-compiler', // must run first!
    '@babel/plugin-syntax-jsx', // another plugin: lets Babel parse JSX
  ],
};
`);
write('eslint.config.mjs', `import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  { files: ['src/**/*.jsx'], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } },
  reactHooks.configs.flat['recommended-latest'],
]);
`);
const counterSrc = `export function Counter() {
  const [n, setN] = useState(0);
  const renders = useRef(0);
  renders.current = renders.current + 1;
  return <button onClick={() => setN(n + 1)}>{n}</button>;
}`;
write('src/App.jsx', `import { useRef, useState } from 'react';

export default function MyApp() {
  return <div>Hello World</div>;
}

${counterSrc}
`);
const expectedMyApp = [
  'export default function MyApp() {',
  'const $ = _c(1);',
  'let t0;',
  'if ($[0] === Symbol.for("react.memo_cache_sentinel")) {',
  't0 = <div>Hello World</div>;',
  '$[0] = t0;',
  '} else {',
  't0 = $[0];',
  '}',
  'return t0;',
  '}',
].join('\n');
const normLines = (s) => s.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
const vers = `@babel/core ${v('@babel/core')}, babel-plugin-react-compiler ${v('babel-plugin-react-compiler')}, @babel/plugin-syntax-jsx ${v('@babel/plugin-syntax-jsx')}, eslint ${v('eslint')}, eslint-plugin-react-hooks ${v('eslint-plugin-react-hooks')}, react ${v('react')}, node ${process.version}`;
console.log(`versions: ${vers}`);
(async () => {
  const babel = await import('@babel/core');
  const out = await babel.transformFileAsync(path.join(proj, 'src/App.jsx'), { cwd: proj, root: proj });
  console.log('--- babel output of src/App.jsx\n' + out.code + '\n--- end');
  const code = out.code.replace(/\r\n/g, '\n');
  const firstExact = code.split('\n')[0] === 'import { c as _c } from "react/compiler-runtime";';
  const myApp = code.slice(code.indexOf('export default function MyApp'), code.indexOf('export function Counter')).trim();
  const counter = code.slice(code.indexOf('export function Counter')).trim();
  const myAppExact = normLines(myApp) === expectedMyApp;
  const counterUnchanged = counter === counterSrc.replace(/\r\n/g, '\n').trim();
  const counterNoCache = !/_c\(/.test(counter);
  const lint = spawnSync(process.execPath, ['/opt/kb/node_modules/eslint/bin/eslint.js', 'src/App.jsx'], { cwd: proj, encoding: 'utf8' });
  console.log(`--- eslint src/App.jsx: exit ${lint.status}\n${(lint.stdout + lint.stderr).trim()}`);
  const summary = (lint.stdout.match(/✖ \d+ problems \(\d+ errors, \d+ warnings\)/) || ['no summary'])[0].replace('✖ ', '');
  const refErrs = [...lint.stdout.matchAll(/^\s+(\d+:\d+)\s+error\s+Error: Cannot access refs during render/gm)].map((m) => m[1]);
  const ruleCount = (lint.stdout.match(/react-hooks\/refs/g) || []).length;
  const line10Only = refErrs.length === 2 && refErrs.every((x) => x.startsWith('10:'));
  console.log(`result: versions ${vers}; first line exact ${firstExact ? 'yes' : 'no'}; MyApp exact ${myAppExact ? 'yes' : 'no'}; Counter unchanged ${counterUnchanged ? 'yes' : 'no'}, no _c ${counterNoCache ? 'yes' : 'no'}; eslint exit ${lint.status}, ${summary}, ${ruleCount} react-hooks/refs errors 'Cannot access refs during render' on line ${line10Only ? '10' : 'other'} (${refErrs.join(', ')})`);
})();
