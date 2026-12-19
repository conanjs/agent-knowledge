# Judge input: Re-judge of commit 37d3e97f (Antigravity), react-compiler.md: every claim the commit added or changed in the Worked example, plus the claims that cite the rerun probe-01 (HEAD 37d3e97f)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] React Compiler: automatic memoization at build time
Doc D1: `knowledge/react/core/react-compiler.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3 (the compiler also supports React 17 and 18)", "babel-plugin-react-compiler (react.dev installation page, read 2026-12-16)", "eslint-plugin-react-hooks, preset recommended-latest", "@vitejs/plugin-react 6.0.0 or later for the Vite preset", "harness probe 2026-12-19: babel-plugin-react-compiler 1.0.0 with @babel/core 8.1.8, eslint-plugin-react-hooks 7.1.1 with eslint 10.17.0, react 19.3.1 (image kb-probe-reactlibs1:1.0.0)"]

## [D1] Worked example
Run date 2026-12-19; `run-code-harness.mjs` ran `probe-01` in a container with `--network none` (recorded in the harness JSON `runtimes.reactlibs1.sandbox`, kernel `6.18.58.1-microsoft-standard-WSL2`; see References `[^probe-01]`). This is one recorded run of the installation page's Babel setup ✅[^D1-compiler-install], using `babel-plugin-react-compiler` 1.0.0 run by `@babel/core` 8.1.8 (with `@babel/plugin-syntax-jsx` 8.1.5), `eslint` 10.17.0 with `eslint-plugin-react-hooks` 7.1.1, `react` 19.3.1, and Node.js v24.22.1 ✅[^probe-01]. The page installs both plugins with `npm install -D babel-plugin-react-compiler@latest` and `npm install -D eslint-plugin-react-hooks@latest` ✅[^D1-compiler-install]; the probe's image has the pinned versions above installed at image build time, because probes run without network.

Input, three files in one project:
- `babel.config.js`, as the page writes it, with one other plugin after the compiler:
  ```js
  module.exports = {
    plugins: [
      'babel-plugin-react-compiler', // must run first!
      '@babel/plugin-syntax-jsx', // another plugin: lets Babel parse JSX
    ],
  };
  ```
- `eslint.config.mjs`: configures the `recommended-latest` preset named by the installation page ✅[^D1-compiler-install] as `reactHooks.configs.flat['recommended-latest']`, plus JSX parsing for `src/**/*.jsx` (as written in `probe-01`).
- `src/App.jsx` (written in `probe-01`): a `MyApp` that returns `<div>Hello World</div>` (the installation page shows only the compiled output of `MyApp`, not its uncompiled source ✅[^D1-compiler-install]), and a `Counter` that writes `renders.current = renders.current + 1` during render, as the rule-breaking parents of the lab run in Edge cases do.

Commands, run by the probe: `babel.transformFileAsync(path.join(proj, 'src/App.jsx'), { cwd: proj, root: proj })` (with `proj = '/tmp/proj'`, loading `babel.config.js` from `proj`), then `spawnSync(process.execPath, ['/opt/kb/node_modules/eslint/bin/eslint.js', 'src/App.jsx'], { cwd: proj, encoding: 'utf8' })` (with `proj/node_modules` symlinked to `/opt/kb/node_modules`). Output, trimmed:
```text
--- babel output of src/App.jsx
import { c as _c } from "react/compiler-runtime";
import { useRef, useState } from 'react';
export default function MyApp() {
  const $ = _c(1);
  let t0;
  if ($[0] === Symbol.for("react.memo_cache_sentinel")) {
    t0 = <div>Hello World</div>;
    $[0] = t0;
  } else {
    t0 = $[0];
  }
  return t0;
}
export function Counter() {
  const [n, setN] = useState(0);
  const renders = useRef(0);
  renders.current = renders.current + 1;
  return <button onClick={() => setN(n + 1)}>{n}</button>;
}
--- eslint src/App.jsx: exit 1
/tmp/proj/src/App.jsx
  10:3   error  Error: Cannot access refs during render
…
> 10 |   renders.current = renders.current + 1;
     |   ^^^^^^^^^^^^^^^ Cannot update ref during render
…
  13 |                          react-hooks/refs
  10:21  error  Error: Cannot access refs during render
…
     |                     ^^^^^^^^^^^^^^^ Cannot access ref value during render
…
  13 |  react-hooks/refs

✖ 2 problems (2 errors, 0 warnings)
```
(`…` marks lines cut: ESLint's explanation paragraph and the rest of each code frame; the leading `versions:` line, `--- end`, and trailing `result:` line are also omitted.)

What the run shows, on these versions:
- The compiled file started with `import { c as _c } from "react/compiler-runtime";`, and `MyApp` came out line for line as the page's "Check Build Output" example ✅[^D1-compiler-install][^probe-01].
- `Counter` was left as written, with no `_c` cache, and the transform did not fail ✅[^probe-01].
- The `recommended-latest` preset reported that same component: ESLint exited with code 1 and two `react-hooks/refs` errors, "Cannot access refs during render", both on line 10 ✅[^probe-01].

Not run: the page's other check, the "Memo ✨" badge that optimized components show in React DevTools, which needs a browser with the React Developer Tools extension ✅[^D1-compiler-install].

## References

### D1: `react/core/react-compiler.md`
- [`research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-01.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/probes/probe-01.js) — the `probe-01` block of `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/doc.md` (updated from `worked-react-claude` so `expect=` checks every reported value), as `run-code-harness.mjs` extracted and ran it (run date 2026-12-19, external to `harness.json`): verify, one run in the image `kb-probe-reactlibs1:1.0.0` (babel-plugin-react-compiler 1.0.0, @babel/core 8.1.8, @babel/plugin-syntax-jsx 8.1.5, eslint 10.17.0, eslint-plugin-react-hooks 7.1.1, react 19.3.1, Node.js v24.22.1; `--network none` recorded in `runtimes.reactlibs1.sandbox`). It writes `babel.config.js`, `eslint.config.mjs` and `src/App.jsx`, prints a leading `versions:` line, the Babel output and the ESLint report, then a `result:` line checking the versions, first import line, compiled `MyApp`, unchanged `Counter` without `_c`, ESLint exit code, problem count, and both `react-hooks/refs` errors on line 10 (`10:3`, `10:21`); the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-react-antigravity/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-01]
- [Installation](https://react.dev/learn/react-compiler/installation) — React team (react.dev, React Compiler section), living. Rank 1. Backs: Mental model artifact, How it works 2 to 6, Worked example (install commands, the build-output example, the DevTools badge), Edge cases. [^D1-compiler-install]
