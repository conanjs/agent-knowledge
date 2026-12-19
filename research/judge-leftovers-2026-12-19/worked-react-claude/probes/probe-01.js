// babel-plugin-react-compiler 1.0.0 run by @babel/core 8.1.8 from a babel.config.js that lists it first, as the
// react.dev installation page shows, then eslint 10.17.0 with eslint-plugin-react-hooks 7.1.1's recommended-latest
// preset on the same file. MyApp is react.dev's example; Counter writes ref.current during render (a Rule of React).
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
write('src/App.jsx', `import { useRef, useState } from 'react';

export default function MyApp() {
  return <div>Hello World</div>;
}

export function Counter() {
  const [n, setN] = useState(0);
  const renders = useRef(0);
  renders.current = renders.current + 1;
  return <button onClick={() => setN(n + 1)}>{n}</button>;
}
`);
const v = (p) => require(`/opt/kb/node_modules/${p}/package.json`).version;
console.log(`versions: @babel/core ${v('@babel/core')}, babel-plugin-react-compiler ${v('babel-plugin-react-compiler')}, @babel/plugin-syntax-jsx ${v('@babel/plugin-syntax-jsx')}, eslint ${v('eslint')}, eslint-plugin-react-hooks ${v('eslint-plugin-react-hooks')}, react ${v('react')}, node ${process.version}`);
(async () => {
  const babel = await import('@babel/core');
  const out = await babel.transformFileAsync(path.join(proj, 'src/App.jsx'), { cwd: proj, root: proj });
  console.log('--- babel output of src/App.jsx\n' + out.code + '\n--- end');
  const code = out.code;
  const myApp = code.slice(code.indexOf('function MyApp'), code.indexOf('function Counter'));
  const counter = code.slice(code.indexOf('function Counter'));
  const lint = spawnSync(process.execPath, ['/opt/kb/node_modules/eslint/bin/eslint.js', 'src/App.jsx'], { cwd: proj, encoding: 'utf8' });
  console.log(`--- eslint src/App.jsx: exit ${lint.status}\n${(lint.stdout + lint.stderr).trim()}`);
  const lintLine = (lint.stdout.match(/^\s+(\d+):\d+\s+error/m) || [])[1];
  const lintRule = (lint.stdout.match(/react-hooks\/[\w-]+/) || ['no rule'])[0];
  console.log(`result: first line ${code.split('\n')[0].includes('from "react/compiler-runtime"') ? 'imports react/compiler-runtime' : 'has no react/compiler-runtime import'}; MyApp ${/_c\(\d+\)/.test(myApp) ? 'cached' : 'not cached'}; Counter ${/_c\(/.test(counter) ? 'cached' : 'left as written'}; eslint exit ${lint.status}, ${lintRule} error on line ${lintLine ?? 'none'}`);
})();
