# Judge input: T-rvf4k6 judge: knowledge/react/core/react-compiler.md (commit aa5a49e0)

This file holds an excerpt of 1 doc(s) of the knowledge base, showing all lines added or changed by commit `aa5a49e0` (plus surrounding context lines where needed to interpret a changed block), under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] React Compiler: automatic memoization at build time
Doc D1: `knowledge/react/core/react-compiler.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3 (the compiler also supports React 17 and 18)", "babel-plugin-react-compiler (react.dev installation page, read 2026-12-16)", "eslint-plugin-react-hooks, preset recommended-latest", "@vitejs/plugin-react 6.0.0 or later for the Vite preset", "harness probe 2026-12-19: babel-plugin-react-compiler 1.0.0 with @babel/core 8.1.8, eslint-plugin-react-hooks 7.1.1 with eslint 10.17.0, react 19.3.1 (image kb-probe-reactlibs1:1.0.0)"] · last-verified: 2026-12-16 · last-updated: 2026-12-19

## [D1] Mental model
…
**Artifact:** react.dev shows what the build output of a small component looks like after compilation; the import from `react/compiler-runtime` and the cache array `$` are what the compiler added ✅[^D1-compiler-install]:
```js
import { c as _c } from "react/compiler-runtime";
export default function MyApp() {
  const $ = _c(1);                                          // a cache with one slot
  let t0;
  if ($[0] === Symbol.for("react.memo_cache_sentinel")) {   // slot still empty: first render
    t0 = <div>Hello World</div>;
    $[0] = t0;                                              // store the element
  } else {
    t0 = $[0];                                              // later renders reuse it
  }
  return t0;
}
```

## [D1] How it works
…
2. **Where it runs.** It includes a Babel plugin that integrates with the build pipeline, and it must run first in the Babel plugin pipeline, because it needs the original source information and has to process the code before other transformations ✅[^D1-compiler-install]. With Vite and version 6.0.0 or later of `@vitejs/plugin-react`, you can use its `reactCompilerPreset`, passed as a Babel preset through `@rolldown/plugin-babel`; `@vitejs/plugin-react` 6.0.0 removed the inline Babel option, which older versions can still use. For Next.js, the installation page refers to the Next.js docs ✅[^D1-compiler-install].

## [D1] Worked example
One recorded run of the installation page's Babel setup, in the harness probe `probe-01` on 2026-12-19: babel-plugin-react-compiler 1.0.0 run by @babel/core 8.1.8, eslint 10.17.0 with eslint-plugin-react-hooks 7.1.1, react 19.3.1, Node.js 24.22.1 on Linux, no network ✅[^probe-01]. The page installs both plugins with `npm install -D babel-plugin-react-compiler@latest` and `npm install -D eslint-plugin-react-hooks@latest` ✅[^D1-compiler-install]; the probe's image has the pinned versions above installed at image build time, because probes run without network.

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
- `eslint.config.mjs`: the plugin README's flat-config form of the `recommended-latest` preset, `reactHooks.configs.flat['recommended-latest']`, plus JSX parsing for `src/**/*.jsx`.
- `src/App.jsx`: a `MyApp` that returns `<div>Hello World</div>`, the component of the page's build-output example, and a `Counter` that writes `renders.current = renders.current + 1` during render, as the rule-breaking parents of the lab run in Edge cases do.

Commands, run by the probe: `transformFileAsync('src/App.jsx')` from @babel/core, which loads `babel.config.js` from the project root, then `node node_modules/eslint/bin/eslint.js src/App.jsx`. Output, trimmed:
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
(`…` marks lines cut: ESLint's explanation paragraph and the rest of each code frame.)

What the run shows, on these versions:
- The compiled file started with `import { c as _c } from "react/compiler-runtime";`, and `MyApp` came out line for line as the page's "Check Build Output" example ✅[^D1-compiler-install][^probe-01].
- `Counter` was left as written, with no `_c` cache, and the transform did not fail ✅[^probe-01].
- The `recommended-latest` preset reported that same component: ESLint exited with code 1 and two `react-hooks/refs` errors, "Cannot access refs during render", both on line 10 ✅[^probe-01].

Not run: the page's other check, the "Memo ✨" badge that optimized components show in React DevTools ✅[^D1-compiler-install], which needs a browser with the extension.

## References

### D1: `react/core/react-compiler.md`
- [`research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-01.js`](../../../research/judge-leftovers-2026-12-19/worked-react-claude/probes/probe-01.js) — the `probe-01` block of `research/judge-leftovers-2026-12-19/worked-react-claude/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-reactlibs1:1.0.0` (babel-plugin-react-compiler 1.0.0, @babel/core 8.1.8, @babel/plugin-syntax-jsx 8.1.5, eslint 10.17.0, eslint-plugin-react-hooks 7.1.1, react 19.3.1, Node.js 24.22.1, no network). It writes `babel.config.js`, `eslint.config.mjs` and `src/App.jsx`, prints the Babel output and the ESLint report, then a `result:` line; the harness result is in `research/judge-leftovers-2026-12-19/worked-react-claude/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-01]
- [Installation](https://react.dev/learn/react-compiler/installation) — React team (react.dev, React Compiler section), living. Rank 1. Backs: Mental model artifact, How it works 2 to 6, Worked example (install commands, the build-output example, the DevTools badge), Edge cases. [^D1-compiler-install]
