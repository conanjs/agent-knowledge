---
schema: knowledge-doc/v1
type: concept
topic: react/core
status: verified
applies-to: ["react 19.0 to 19.3 (the compiler also supports React 17 and 18)", "babel-plugin-react-compiler (react.dev installation page, read 2026-12-16)", "eslint-plugin-react-hooks, preset recommended-latest", "@vitejs/plugin-react 6.0.0 or later for the Vite preset"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, react-compiler, memoization, useMemo, useCallback, memo, babel, eslint-plugin-react-hooks, use-memo, use-no-memo]
derived-from: [react/core/react-core-deep-dive.md]
ranked-sources: true
---

# React Compiler: automatic memoization at build time

## Summary
**TL;DR:** The React Compiler is a build-time tool that memoizes components and values automatically (memoization = keeping a result and reusing it while its inputs are unchanged). It ships as a Babel plugin that must run first in the plugin pipeline, works without configuration by default, and skips any component or Hook whose code its lint rule reports, while still compiling the rest. Whether it removes the need for manual `useMemo`, `useCallback` and `memo` is stated differently by two official pages, which this doc records as an open conflict.
**Use this when:** you set up the compiler in a build, roll it out to part of a codebase, find a component that is not optimized or that misbehaves after compilation, or decide whether new code still needs hand-written memoization.
**Not this doc:** why components re-render at all → `react/core/render-commit-and-state.md`; the Rules of React the compiler depends on, with their wording → `react/core/react-19-apis-and-rules.md`; the review rules on memoization (`JB-F5`, `JB-F6`) → `javascript/best-practices/browser-component-frameworks.md`; compiler options in a Next.js build → `nextjs/build-and-deployment/`.

## Problem
React by default renders every component nested inside an updated component, which is not optimal for performance if that component is very high in the tree ✅[^render-commit]. The manual answer is to wrap calculations in `useMemo`, and react.dev's guidance for that is to measure first: memoizing a calculation might make sense when its logged time adds up to a significant amount, say 1 ms or more ✅[^no-effect]. Done by hand across a codebase, this is easy to get wrong and easy to overdo. The compiler does the wrapping at build time, but only for code that follows the Rules of React, so a team needs to know how to turn it on, how to see what it skipped, and how to limit it to part of the code.

## Mental model
**Analogy:** a prep cook who works ahead of the kitchen. For every dish component, the prep cook labels a shelf slot, stores the prepared part there, and on the next order reuses what is on the shelf instead of preparing it again. If a recipe breaks the kitchen's rules, the prep cook leaves that one recipe alone and it is cooked the ordinary way.

**Artifact:** react.dev shows what the build output of a small component looks like after compilation; the import from `react/compiler-runtime` and the cache array `$` are what the compiler added ✅[^compiler-install]:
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

## How it works
Four actors take part:
- **Your source code** — its job: follow the Rules of React, so that reusing a stored result is safe.
- **The compiler** (`babel-plugin-react-compiler`) — its job: rewrite components and Hooks to cache what they compute, via the Babel plugin pipeline of your build tool.
- **The lint rule** (in `eslint-plugin-react-hooks`) — its job: show which code the compiler cannot optimize.
- **React at run time** — its job: provide the cache each compiled component uses, via `react/compiler-runtime`.

1. **What it is.** The React Compiler is a build-time optimization tool that automatically memoizes React components and values ✅[^ref-index].
2. **Where it runs.** It includes a Babel plugin that integrates with the build pipeline, and it must run first in the Babel plugin pipeline, because it needs the original source information and has to process the code before other transformations ✅[^compiler-install].
3. **What it requires.** The compiler is designed to work best with React 19 and also supports React 17 and 18; it is designed to work by default without any configuration, and options are for special circumstances such as targeting React versions below 19 ✅[^compiler-install]. The rules page ties automatic optimization to the Rules of React: in its words, purity in components and Hooks is what allows React to automatically optimize your code ✅[^rules].
4. **What happens to code that breaks the rules.** The compiler includes an ESLint rule that helps identify code that cannot be optimized. When the rule reports an error, the compiler skips optimizing that specific component or Hook; this is safe, and the compiler continues optimizing other parts of the codebase, so violations do not all have to be fixed immediately ✅[^compiler-install]. The compiler rules are available in the `recommended-latest` preset of `eslint-plugin-react-hooks` ✅[^compiler-install].
5. **What it emits.** The compiled code includes memoization logic that the compiler adds, as in the Artifact above, and components optimized by the compiler show a "Memo ✨" badge in React DevTools ✅[^compiler-install].
6. **How to hold it back.** A component that causes issues after compilation can be opted out temporarily with the `"use no memo"` directive, which tells the compiler to skip that component; the underlying issue should be fixed and the directive removed ✅[^compiler-install]. For a gradual rollout there are three main approaches: Babel overrides (apply the compiler to specific directories), opt-in with `"use memo"` (only compile components that explicitly opt in), and runtime gating (control compilation with feature flags) ✅[^compiler-incr].

## Worked example
Adding the compiler to a Babel-based build, with the values the installation page gives ✅[^compiler-install]:

1. Install the plugin: `npm install -D babel-plugin-react-compiler@latest`.
2. Put it first in `babel.config.js`:
   ```js
   module.exports = {
     plugins: [
       'babel-plugin-react-compiler', // must run first!
       // ... other plugins
     ],
   };
   ```
3. Install the lint plugin: `npm install -D eslint-plugin-react-hooks@latest`, and enable its `recommended-latest` preset.
4. Run the app and open React DevTools: an optimized component has the "Memo ✨" badge next to its name.
5. Open the build output of one component: it starts with `import { c as _c } from "react/compiler-runtime";`.

With Vite and version 6.0.0 or later of `@vitejs/plugin-react`, step 2 uses `reactCompilerPreset` instead; `@vitejs/plugin-react` 6.0.0 removed the inline Babel option, which older versions can still use. For Next.js, the installation page refers to the Next.js docs ✅[^compiler-install].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Does the compiler remove manual memoization? Partly settled by the lab run (last column): it shows one component where manual memoization still mattered; ⚖️ open conflict for "always" against "in many cases", which no single run can settle | The compiler's overview page says it handles memoization for you, eliminating the need for manual `useMemo`, `useCallback` and `React.memo` ✅[^compiler] (Rank 1). "You Might Not Need an Effect" says the compiler can memoize expensive calculations for you, eliminating the need for manual `useMemo` in many cases ✅[^no-effect] (Rank 1) | Both pages are Rank 1 and the saved sources contain no third Rank 1 statement that settles "always" against "in many cases"; this doc takes no side on how many components that covers. A related review rule is `JB-F6` in `javascript/best-practices/browser-component-frameworks.md`. In the lab run (babel-plugin-react-compiler 1.0.0 with default options, react 19.3.1 development build, headless Edge 159), three parents each re-rendered 3 times while passing a constant prop to a child; none used `useMemo`, `useCallback` or `memo`. The compiler compiled the parent that follows the Rules of React (logger: `CompileSuccess`) and cached its `<Child />` element, so the child rendered once ✅[^lab]. It skipped the two parents that write `ref.current` during render (logger: `CompileError`, "Cannot access refs during render"), left their code unchanged, and did not fail the build ✅[^lab]. Under the skipped parent the child rendered 4 times; under the same skipped parent with the child wrapped in `memo` by hand, once ✅[^lab] |
| One practitioner's test on a real app | Of 9 noticeable re-render cases, the compiler fixed 2 completely, none in 2 others, and part of the rest ✅[^devto-compiler] (Rank 6) | In the cases with no fix the compiler had bailed out of the component because of one call into an external fuzzy-search library; the same author still expects that for most people turning the compiler on and forgetting about memoization will be enough ✅[^devto-compiler] |
| The lint rule reports an error in a component | That component or Hook is not optimized; the compiler continues optimizing other parts of the codebase ✅[^compiler-install] | Skipping is the compiler's safe default (How it works 4) |
| `compilationMode: 'annotation'` | Only components and Hooks that start with the `"use memo"` directive are compiled: you must add it to every component you want optimized and to every custom Hook, and remember it for new components ✅[^compiler-incr] | Opt-in mode trades coverage for control |
| A Babel `overrides` entry with `test: './src/modern/**/*.{js,jsx,ts,tsx}'` | The compiler applies only to that directory; compiler options can also be set per override ✅[^compiler-incr] | `overrides` lets Babel apply different plugins to different parts of a codebase ✅[^compiler-incr] |
| The `gating` option | The compiler wraps optimized code in a runtime check: if the gate returns true the optimized version runs, otherwise the original code runs ✅[^compiler-incr] | Meant for A/B tests (comparing two variants on real users) and rollouts by user segment ✅[^compiler-incr] |
| A build that targets React 17 or 18 | Supported; the installation page sends you to the compiler options reference ✅[^compiler-install] | Options exist for special circumstances such as targeting React versions below 19 ✅[^compiler-install] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Enable for the whole codebase | Nothing to annotate; the compiler is designed to optimize an entire codebase automatically ✅[^compiler-incr] | Addressing Rules of React violations the compiler might find across the entire codebase at once, rather than systematically as coverage expands ✅[^compiler-incr] |
| Babel overrides per directory | Violations are fixed directory by directory, which keeps the migration manageable ✅[^compiler-incr] | Coverage depends on folder layout |
| `"use memo"` annotation mode | Maximum control over single components and Hooks ✅[^compiler-incr] | A directive in every component you want optimized and every custom Hook; remember to add it to new components ✅[^compiler-incr] |
| Runtime gating | Controls compilation with feature flags so you can run A/B tests to measure real-world impact ✅[^compiler-incr] | The optimized code sits behind a runtime check, and you write and maintain the gating function ✅[^compiler-incr] |

## Takeaways
- Put `babel-plugin-react-compiler` first in the Babel plugin list. [rule-candidate]
- Turn on the `recommended-latest` preset of `eslint-plugin-react-hooks` together with the compiler: its errors are the list of components the compiler skips. [rule-candidate]
- Use `"use no memo"` only as a temporary opt-out, and remove it once the underlying issue is fixed.
- Check the "Memo ✨" badge in React DevTools before assuming a component is optimized.
- Do not treat "the compiler is on" as proof that manual memoization is never needed: the official pages differ, one field test found components the compiler skipped, and in a lab run a hand-written `memo` was what kept a child of a skipped component from re-rendering.

## Verification status
- Verified: 36 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§2, §3.9, §5.5, §6.1, §6.4, §6.5).
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 2; raw output, with the compiler's logger events and the compiled code, in `out/2-compiler.txt`): babel-plugin-react-compiler 1.0.0 (the `latest` tag on npm that day) run by @babel/core 8.1.8 with default options plus a `logger`, react and react-dom 19.3.1 development build bundled with esbuild 0.28.2, headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11, no StrictMode. It counted a child's renders under a compiled parent, a skipped parent, and a skipped parent with `memo` written by hand. `panicThreshold`, the lint rule, React DevTools and a production build were not run. Backs: Edge cases (manual memoization). [^lab]
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: How it works 1. [^ref-index]
- [Render and Commit](https://react.dev/learn/render-and-commit) — React team (react.dev), living. Rank 1. Backs: Problem (nested components render by default). [^render-commit]
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: How it works 3 (purity allows automatic optimization). [^rules]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: Problem (the 1 ms guidance), Edge cases (one side of the open conflict). [^no-effect]
- [React Compiler](https://react.dev/learn/react-compiler) — React team (react.dev), living. Rank 1. Backs: Edge cases (one side of the open conflict). [^compiler]
- [Installation](https://react.dev/learn/react-compiler/installation) — React team (react.dev, React Compiler section), living. Rank 1. Backs: Mental model artifact, How it works 2 to 6, Worked example, Edge cases. [^compiler-install]
- [Incremental Adoption](https://react.dev/learn/react-compiler/incremental-adoption) — React team (react.dev, React Compiler section), living. Rank 1. Backs: How it works 6, Edge cases, Trade-offs. [^compiler-incr]
- [How React Compiler Performs on Real Code](https://dev.to/adevnadia/how-react-compiler-performs-on-real-code-5gkf) — Nadia Makarevich (DEV Community), 2024. Rank 6. Backs: Edge cases (one field test). [^devto-compiler]

## Related
- `react/core/react-19-apis-and-rules.md` — the Rules of React the compiler relies on.
- `react/core/render-commit-and-state.md` — what a re-render is, and why purity matters.
- `javascript/best-practices/browser-component-frameworks.md` — rules `JB-F5` (when `useMemo` pays off) and `JB-F6` (manual memoization with the compiler enabled).
- `nextjs/build-and-deployment/` — build configuration in Next.js.
