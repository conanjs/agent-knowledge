# Joined judge input: 2 typed docs of knowledge/react/ (round 3)

This file joins 2 `knowledge-doc/v1` docs so that one judge can check the added claims left unsampled by rounds 1 and 2 (round 3); each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. `claims.json` lists the claims to ground, each with its doc.


## [D1] React Compiler: automatic memoization at build time
Doc D1: `knowledge/react/core/react-compiler.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3 (the compiler also supports React 17 and 18)", "babel-plugin-react-compiler (react.dev installation page, read 2026-12-16)", "eslint-plugin-react-hooks, preset recommended-latest", "@vitejs/plugin-react 6.0.0 or later for the Vite preset"]

## [D1] Summary
**TL;DR:** The React Compiler is a build-time tool that memoizes components and values automatically (memoization = keeping a result and reusing it while its inputs are unchanged). It ships as a Babel plugin that must run first in the plugin pipeline, works without configuration by default, and skips any component or Hook whose code its lint rule reports, while still compiling the rest. Whether it removes the need for manual `useMemo`, `useCallback` and `memo` is stated differently by two official pages, which this doc records as an open conflict.
**Use this when:** you set up the compiler in a build, roll it out to part of a codebase, find a component that is not optimized or that misbehaves after compilation, or decide whether new code still needs hand-written memoization.
**Not this doc:** why components re-render at all → `react/core/render-commit-and-state.md`; the Rules of React the compiler depends on, with their wording → `react/core/react-19-apis-and-rules.md`; the review rules on memoization (`JB-F5`, `JB-F6`) → `javascript/best-practices/browser-component-frameworks.md`; compiler options in a Next.js build → `nextjs/build-and-deployment/`.

## [D1] Problem
React by default renders every component nested inside an updated component, which is not optimal for performance if that component is very high in the tree ✅[^D1-render-commit]. The manual answer is to wrap calculations in `useMemo`, and react.dev's guidance for that is to measure first: memoizing a calculation might make sense when its logged time adds up to a significant amount, say 1 ms or more ✅[^D1-no-effect]. Done by hand across a codebase, this is easy to get wrong and easy to overdo. The compiler does the wrapping at build time, but only for code that follows the Rules of React, so a team needs to know how to turn it on, how to see what it skipped, and how to limit it to part of the code.

## [D1] Mental model
**Analogy:** a prep cook who works ahead of the kitchen. For every dish component, the prep cook labels a shelf slot, stores the prepared part there, and on the next order reuses what is on the shelf instead of preparing it again. If a recipe breaks the kitchen's rules, the prep cook leaves that one recipe alone and it is cooked the ordinary way.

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
Four actors take part:
- **Your source code** — its job: follow the Rules of React, so that reusing a stored result is safe.
- **The compiler** (`babel-plugin-react-compiler`) — its job: rewrite components and Hooks to cache what they compute, via the Babel plugin pipeline of your build tool.
- **The lint rule** (in `eslint-plugin-react-hooks`) — its job: show which code the compiler cannot optimize.
- **React at run time** — its job: provide the cache each compiled component uses, via `react/compiler-runtime`.

1. **What it is.** The React Compiler is a build-time optimization tool that automatically memoizes React components and values ✅[^D1-ref-index].
2. **Where it runs.** It includes a Babel plugin that integrates with the build pipeline, and it must run first in the Babel plugin pipeline, because it needs the original source information and has to process the code before other transformations ✅[^D1-compiler-install].
3. **What it requires.** The compiler is designed to work best with React 19 and also supports React 17 and 18; it is designed to work by default without any configuration, and options are for special circumstances such as targeting React versions below 19 ✅[^D1-compiler-install]. The rules page ties automatic optimization to the Rules of React: in its words, purity in components and Hooks is what allows React to automatically optimize your code ✅[^D1-rules].
4. **What happens to code that breaks the rules.** The compiler includes an ESLint rule that helps identify code that cannot be optimized. When the rule reports an error, the compiler skips optimizing that specific component or Hook; this is safe, and the compiler continues optimizing other parts of the codebase, so violations do not all have to be fixed immediately ✅[^D1-compiler-install]. The compiler rules are available in the `recommended-latest` preset of `eslint-plugin-react-hooks` ✅[^D1-compiler-install].
5. **What it emits.** The compiled code includes memoization logic that the compiler adds, as in the Artifact above, and components optimized by the compiler show a "Memo ✨" badge in React DevTools ✅[^D1-compiler-install].
6. **How to hold it back.** A component that causes issues after compilation can be opted out temporarily with the `"use no memo"` directive, which tells the compiler to skip that component; the underlying issue should be fixed and the directive removed ✅[^D1-compiler-install]. For a gradual rollout there are three main approaches: Babel overrides (apply the compiler to specific directories), opt-in with `"use memo"` (only compile components that explicitly opt in), and runtime gating (control compilation with feature flags) ✅[^D1-compiler-incr].

## [D1] Worked example
Adding the compiler to a Babel-based build, with the values the installation page gives ✅[^D1-compiler-install]:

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

With Vite and version 6.0.0 or later of `@vitejs/plugin-react`, step 2 uses `reactCompilerPreset` instead; `@vitejs/plugin-react` 6.0.0 removed the inline Babel option, which older versions can still use. For Next.js, the installation page refers to the Next.js docs ✅[^D1-compiler-install].

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
| Does the compiler remove manual memoization? Partly settled by the lab run (last column): it shows one component where manual memoization still mattered; ⚖️ open conflict for "always" against "in many cases", which no single run can settle | The compiler's overview page says it handles memoization for you, eliminating the need for manual `useMemo`, `useCallback` and `React.memo` ✅[^D1-compiler] (Rank 1). "You Might Not Need an Effect" says the compiler can memoize expensive calculations for you, eliminating the need for manual `useMemo` in many cases ✅[^D1-no-effect] (Rank 1) | Both pages are Rank 1 and the saved sources contain no third Rank 1 statement that settles "always" against "in many cases"; this doc takes no side on how many components that covers. A related review rule is `JB-F6` in `javascript/best-practices/browser-component-frameworks.md`. In the lab run (babel-plugin-react-compiler 1.0.0 with default options, react 19.3.1 development build, headless Edge 159), three parents each re-rendered 3 times while passing a constant prop to a child; none used `useMemo`, `useCallback` or `memo`. The compiler compiled the parent that follows the Rules of React (logger: `CompileSuccess`) and cached its `<Child />` element, so the child rendered once ✅[^D1-lab]. It skipped the two parents that write `ref.current` during render (logger: `CompileError`, "Cannot access refs during render"), left their code unchanged, and did not fail the build ✅[^D1-lab]. Under the skipped parent the child rendered 4 times; under the same skipped parent with the child wrapped in `memo` by hand, once ✅[^D1-lab] |
| One practitioner's test on a real app | Of 9 noticeable re-render cases, the compiler fixed 2 completely, none in 2 others, and part of the rest ✅[^D1-devto-compiler] (Rank 6) | In the cases with no fix the compiler had bailed out of the component because of one call into an external fuzzy-search library; the same author still expects that for most people turning the compiler on and forgetting about memoization will be enough ✅[^D1-devto-compiler] |
| The lint rule reports an error in a component | That component or Hook is not optimized; everything else still is ✅[^D1-compiler-install] | Skipping is the compiler's safe default (How it works 4) |
| `compilationMode: 'annotation'` | Only components and Hooks that start with the `"use memo"` directive are compiled: you must add it to every component you want optimized and to every custom Hook, and remember it for new components ✅[^D1-compiler-incr] | Opt-in mode trades coverage for control |
| A Babel `overrides` entry with `test: './src/modern/**/*.{js,jsx,ts,tsx}'` | The compiler applies only to that directory; compiler options can also be set per override ✅[^D1-compiler-incr] | `overrides` lets Babel apply different plugins to different parts of a codebase ✅[^D1-compiler-incr] |
| The `gating` option | The compiler wraps optimized code in a runtime check: if the gate returns true the optimized version runs, otherwise the original code runs ✅[^D1-compiler-incr] | Meant for A/B tests (comparing two variants on real users) and rollouts by user segment ✅[^D1-compiler-incr] |
| A build that targets React 17 or 18 | Supported; the installation page sends you to the compiler options reference ✅[^D1-compiler-install] | Options exist for special circumstances such as targeting React versions below 19 ✅[^D1-compiler-install] |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Enable for the whole codebase | Nothing to annotate; the compiler is designed to optimize an entire codebase automatically ✅[^D1-compiler-incr] | Every Rules of React violation surfaces at once ✅[^D1-compiler-incr] |
| Babel overrides per directory | Violations are fixed directory by directory, which keeps the migration manageable ✅[^D1-compiler-incr] | Coverage depends on folder layout |
| `"use memo"` annotation mode | Maximum control over single components and Hooks ✅[^D1-compiler-incr] | A directive in every function, and new components are not compiled until someone adds it ✅[^D1-compiler-incr] |
| Runtime gating | Measures real-world impact with feature flags ✅[^D1-compiler-incr] | The optimized code sits behind a runtime check, and you write and maintain the gating function ✅[^D1-compiler-incr] |

## [D1] Takeaways
- Put `babel-plugin-react-compiler` first in the Babel plugin list. [rule-candidate]
- Turn on the `recommended-latest` preset of `eslint-plugin-react-hooks` together with the compiler: its errors are the list of components the compiler skips. [rule-candidate]
- Use `"use no memo"` only as a temporary opt-out, and remove it once the underlying issue is fixed.
- Check the "Memo ✨" badge in React DevTools before assuming a component is optimized.
- Do not treat "the compiler is on" as proof that manual memoization is never needed: the official pages differ, one field test found components the compiler skipped, and in a lab run a hand-written `memo` was what kept a child of a skipped component from re-rendering.

## [D1] Verification status
- Verified: 36 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] React 19 APIs, minor releases and the Rules of React
Doc D2: `knowledge/react/core/react-19-apis-and-rules.md` · type: reference · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "react.dev reference labelled react@19.3 (read 2026-12-16)"]

## [D2] Summary
**TL;DR:** The react.dev reference for React 19.3 lists 18 Hooks, 6 built-in components, 12 other APIs and 8 legacy APIs in the `react` package. React 19.0 added Actions, `useActionState`, `useOptimistic` and `use`; 19.1 added Owner Stacks; 19.2 added `<Activity>`, `useEffectEvent` and `cacheSignal`; 19.3 added `<ViewTransition>`, `addTransitionType` and Fragment Refs. The Rules of React are stated as rules, not guidelines, and most are worded with "must", "never" or "only".
**Use this when:** you need to know whether an API exists in your React 19 minor, which release introduced it, or the exact wording of a rule before turning it into a lint rule, a review comment or an agent instruction.
**Not this doc:** how the mechanisms behind these APIs work → `react/core/render-commit-and-state.md`, `react/core/effects.md`, `react/core/suspense-transitions-and-actions.md`, `react/core/react-compiler.md`; what was removed in React 19 → `react/core/upgrade-react-18-to-19.md`.

## [D2] Scope
The exports of the `react` package and the entry points of `react-dom` as the react.dev reference labelled react@19.3 lists them; the features each of the four 19.x minor releases (19.0.0 to 19.3.0) added; and the Rules of React, including the Rules of Hooks, with the modal verb each one uses. A Hook is a function such as `useState`: the reference describes Hooks as JavaScript functions that represent a special type of reusable UI (user interface) logic, with restrictions on where they can be called ✅[^D2-ref-index]. Patch releases, Server Components internals and the options of the React Compiler are outside this catalog.

## [D2] Catalog
### The `react` package in 19.3

| Group | Count | Members ✅[^D2-ref-index] |
|---|---|---|
| Hooks | 18 | `useActionState`, `useCallback`, `useContext`, `useDebugValue`, `useDeferredValue`, `useEffect`, `useEffectEvent`, `useId`, `useImperativeHandle`, `useInsertionEffect`, `useLayoutEffect`, `useMemo`, `useOptimistic`, `useReducer`, `useRef`, `useState`, `useSyncExternalStore`, `useTransition` |
| Components | 6 | `<Fragment>` (`<>`), `<Profiler>`, `<StrictMode>`, `<Suspense>`, `<Activity>`, `<ViewTransition>` |
| APIs | 12 | `act`, `addTransitionType`, `cache`, `cacheSignal`, `captureOwnerStack`, `createContext`, `lazy`, `memo`, `startTransition`, `use`, `experimental_taintObjectReference`, `experimental_taintUniqueValue` |
| Legacy APIs (exported, not recommended for newly written code) | 8 | `Children`, `cloneElement`, `Component`, `createElement`, `createRef`, `forwardRef`, `isValidElement`, `PureComponent` |

### `react-dom` and the other reference sections in 19.3

| Section | Members ✅[^D2-ref-index] |
|---|---|
| `react-dom` Hooks | `useFormStatus` |
| `react-dom` APIs | `browser`, `createPortal`, `flushSync`, `requestFormReset`, `preconnect`, `prefetchDNS`, `preinit`, `preinitModule`, `preload`, `preloadModule` |
| `react-dom/client` | `createRoot`, `hydrateRoot` |
| `react-dom/server` | `renderToPipeableStream`, `renderToReadableStream`, `renderToStaticMarkup`, `renderToString`, `resume`, `resumeToPipeableStream` |
| `react-dom/static` | `prerender`, `prerenderToNodeStream`, `resumeAndPrerender`, `resumeAndPrerenderToNodeStream` |
| React Compiler directives | `"use memo"`, `"use no memo"` |
| React Server Components directives | `'use client'`, `'use server'` |
| `eslint-plugin-react-hooks` lints | `exhaustive-deps`, `rules-of-hooks`, `component-hook-factories`, `config`, `error-boundaries`, `gating`, `globals`, `immutability`, `incompatible-library`, `preserve-manual-memoization`, `purity`, `refs`, `set-state-in-effect`, `set-state-in-render`, `static-components`, `unsupported-syntax`, `use-memo` |

### What each 19.x minor added

| Release | Date | New APIs and features | Changed behaviour |
|---|---|---|---|
| 19.0.0 | December 5, 2024 | Actions: `startTransition` can accept async functions; `useActionState`; `useOptimistic`; `use`; `ref` as a prop; the `<form>` `action` prop and the `formAction` prop of `<button>` and `<input>`; `useFormStatus` ✅[^D2-changelog] | Suspense sibling pre-warming: the nearest boundary's fallback commits immediately, and the suspended siblings render afterwards ✅[^D2-changelog] |
| 19.1.0 | March 28, 2025 | Owner Stacks and `captureOwnerStack`, available only in development ✅[^D2-changelog] | Enhanced support for Suspense boundaries anywhere, including the client, the server and during hydration; `useId` format changed from `:r123:` to `«r123»`; `React.act` is no longer available in production builds ✅[^D2-changelog] |
| 19.2.0 | October 1, 2025 | `<Activity>` (hides and restores the UI and internal state of its children); `useEffectEvent`; `cacheSignal` (for React Server Components) ✅[^D2-changelog] | React DOM batches Suspense boundary reveals, matching client-side rendering; IDs generated by `useId` use an underscore instead of `:` ✅[^D2-changelog] |
| 19.3.0 | September 9, 2026 | `<ViewTransition />` and `addTransitionType`; Fragment Refs (refs on `<Fragment />`); `browser()` in `react-dom`, where `use(browser())` inside a `<Suspense>` boundary marks a subtree as browser-only; Trusted Types API integration ✅[^D2-rel-1930] | Owner stacks limited to 10 frames; `onReset` fires when forms are reset automatically; updates from resize events are batched until the next frame; Strict Mode double-invokes Effects after Fast Refresh and during hydration, and no longer invokes Effects on moved children; a development-only warning when a component appears to have been unblocked by calling `use()` conditionally ✅[^D2-rel-1930] |

### Rules of React, with their modal verbs

| Group | Rule | Wording on react.dev ✅[^D2-rules] |
|---|---|---|
| Components and Hooks must be pure | Idempotent components | Components **must** be idempotent: they are assumed to always return the same output for the same props, state and context |
| Components and Hooks must be pure | Side effects | Side effects **must** run outside of render; they **should not** run in render, as React can render components multiple times |
| Components and Hooks must be pure | Props and state | Props and state are immutable snapshots with respect to a single render: **never** mutate them directly |
| Components and Hooks must be pure | Hook arguments and return values | Once values are passed to a Hook, you **should not** modify them |
| Components and Hooks must be pure | Values used in JSX | **Don't** mutate values after they have been used in JSX; move the mutation before the JSX is created |
| React calls Components and Hooks | Component functions | **Never** call component functions directly; components **should only** be used in JSX |
| React calls Components and Hooks | Hooks as values | **Never** pass Hooks around as regular values; Hooks **should only** be called inside of components |
| Rules of Hooks | Top level | **Only** call Hooks at the top level of a React function, before any early returns: **don't** call them inside loops, conditions or nested functions |
| Rules of Hooks | React functions | **Only** call Hooks from React functions: **don't** call them from regular JavaScript functions |

### Constraints of single APIs

| API | Constraint | Source |
|---|---|---|
| `useEffect` dependencies | The list **must** have a constant number of items and be written inline; every reactive value used by the Effect's code **must** be declared | ✅[^D2-useeffect] |
| Effect Events (`useEffectEvent`) | Not reactive; **must always** be omitted from the dependencies of an Effect | ✅[^D2-useeffect] |
| `startTransition` | Has a stable identity: often omitted from Effect dependencies, and including it does not cause the Effect to fire | ✅[^D2-usetransition] |
| `startTransition` after `await` | State updates after any async request **must** be wrapped in another `startTransition` to be marked as Transitions | ✅[^D2-usetransition] |
| Transition updates | **Cannot** be used to control text inputs | ✅[^D2-usetransition] |
| `useOptimistic` set function | **Must** be called inside an Action | ✅[^D2-useoptimistic] |
| `useOptimistic` reducer and updater | **Must** be pure | ✅[^D2-useoptimistic] |
| `use` | Can **only** be called in render, like Hooks; unlike Hooks it can be called conditionally | ✅[^D2-blog-19] |
| Set function during render | React **only** lets a component update its own state during a render; updating another component's state is an error | ✅[^D2-no-effect] |
| Updater functions | **Must** be pure and only return the result | ✅[^D2-queueing] |

## [D2] Lookup notes
- **Rules, not guidelines.** react.dev says the Rules of React are rules, and not just guidelines, in the sense that if they are broken the app likely has bugs; it strongly recommends using Strict Mode alongside React's ESLint plugin to follow them ✅[^D2-rules].
- **A linter cannot prove the rules hold.** A 2026 paper on hook-indexed state notes that React's linter plugin can help catch rule violations but, as a linter, cannot guarantee soundness ✅[^D2-hooks-paper] (Rank 2).
- **Why the top-level rule exists.** In the same paper's `OutOfOrder` example, a `useState` call inside `if (x)` sits between two others; once `x` becomes false, the third call reads the cell of the second, so `z` is bound to 0 instead of "foo". React identifies `useState` calls by their evaluation order within a component instance ✅[^D2-hooks-paper].
- **`use` is the exception to "never in a condition".** It may be called conditionally, and it is listed under APIs, not Hooks ✅[^D2-ref-index]. 19.3.0 nevertheless warns in development about a component that appears to have been unblocked by a conditional `use()` call; the release notes do not describe the pattern further.
- **Legacy APIs still work.** They are exported from the `react` package but not recommended for use in newly written code ✅[^D2-ref-index]. `forwardRef` is in that list; what replaces it in new components since 19.0 is in `react/core/upgrade-react-18-to-19.md`.
- **Two names for one feature.** The React 19 release post calls functions marked with `"use server"` Server Actions ✅[^D2-blog-19]; the 19.0.0 changelog entry says directives, server components and server functions are now stable ✅[^D2-changelog], and the 19.3 reference sidebar lists Server Functions ✅[^D2-ref-index]. This knowledge base says Server Functions; they are explained under `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`.
- **Where 19.3.0 is documented.** The changelog file read for this catalog, at tag v19.3.1, has 19.2.7 as its newest entry, so the 19.3.0 row comes from the GitHub release page ✅[^D2-changelog][^D2-rel-1930].
- **One 19.3.0 line disagrees with the reference.** Whether several Transitions render together is an open conflict between two official sources; it is recorded in `react/core/suspense-transitions-and-actions.md` (Edge cases), with a lab run on 19.3.1 in which each source matched a different case: a Transition suspended on data no longer held up an unrelated one, while two async Actions in flight still committed together.
- **`experimental_` names.** The two taint APIs carry the `experimental_` prefix in the 19.3 list itself ✅[^D2-ref-index].

## [D2] Takeaways
- Check the minor before using `<Activity>`, `useEffectEvent` (19.2) or `<ViewTransition>`, `addTransitionType` and Fragment Refs (19.3). [rule-candidate]
- Quote a rule with its own modal verb: "must" and "never" are requirements, "should" is a recommendation.
- Run both guards react.dev recommends, Strict Mode and the React ESLint plugin, and still review for purity: the linter cannot prove it.
- Do not start new code on the Legacy APIs.

## [D2] Verification status
- Verified: 32 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `react/core/react-compiler.md`
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§2, §3.9, §5.5, §6.1, §6.4, §6.5).
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 2; raw output, with the compiler's logger events and the compiled code, in `out/2-compiler.txt`): babel-plugin-react-compiler 1.0.0 (the `latest` tag on npm that day) run by @babel/core 8.1.8 with default options plus a `logger`, react and react-dom 19.3.1 development build bundled with esbuild 0.28.2, headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11, no StrictMode. It counted a child's renders under a compiled parent, a skipped parent, and a skipped parent with `memo` written by hand. `panicThreshold`, the lint rule, React DevTools and a production build were not run. Backs: Edge cases (manual memoization). [^D1-lab]
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: How it works 1. [^D1-ref-index]
- [Render and Commit](https://react.dev/learn/render-and-commit) — React team (react.dev), living. Rank 1. Backs: Problem (nested components render by default). [^D1-render-commit]
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: How it works 3 (purity allows automatic optimization). [^D1-rules]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: Problem (the 1 ms guidance), Edge cases (one side of the open conflict). [^D1-no-effect]
- [React Compiler](https://react.dev/learn/react-compiler) — React team (react.dev), living. Rank 1. Backs: Edge cases (one side of the open conflict). [^D1-compiler]
- [Installation](https://react.dev/learn/react-compiler/installation) — React team (react.dev, React Compiler section), living. Rank 1. Backs: Mental model artifact, How it works 2 to 6, Worked example, Edge cases. [^D1-compiler-install]
- [Incremental Adoption](https://react.dev/learn/react-compiler/incremental-adoption) — React team (react.dev, React Compiler section), living. Rank 1. Backs: How it works 6, Edge cases, Trade-offs. [^D1-compiler-incr]
- [How React Compiler Performs on Real Code](https://dev.to/adevnadia/how-react-compiler-performs-on-real-code-5gkf) — Nadia Makarevich (DEV Community), 2024. Rank 6. Backs: Edge cases (one field test). [^D1-devto-compiler]

### D2: `react/core/react-19-apis-and-rules.md`
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§2, §5.1 to §5.4, §6.3, §6.4).
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: Scope, Catalog (the `react` package, `react-dom` and the other sections), Lookup notes. [^D2-ref-index]
- [CHANGELOG.md at v19.3.1](https://github.com/react/react/blob/v19.3.1/CHANGELOG.md) — React repository, 2026 (newest entry 19.2.7). Rank 1. Backs: Catalog (19.0.0 to 19.2.0), Lookup notes. [^D2-changelog]
- [Release 19.3.0](https://github.com/react/react/releases/tag/v19.3.0) — React repository, 2026-09-09. Rank 1. Backs: Catalog (19.3.0), Lookup notes. [^D2-rel-1930]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (`use`), Lookup notes (Server Actions). [^D2-blog-19]
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: Catalog (Rules of React), Lookup notes. [^D2-rules]
- [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates) — React team (react.dev), living. Rank 1. Backs: Catalog (updater functions). [^D2-queueing]
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: Catalog (dependencies, Effect Events). [^D2-useeffect]
- [useTransition](https://react.dev/reference/react/useTransition) — React team (react.dev), living. Rank 1. Backs: Catalog (`startTransition`, Transition updates). [^D2-usetransition]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: Catalog (set function during render). [^D2-no-effect]
- [useOptimistic (react.dev source at commit 3d9862b)](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useOptimistic.md) — React team (reactjs/react.dev repository), 2026. Rank 1. Backs: Catalog (`useOptimistic`). [^D2-useoptimistic]
- [On the Expressive Power of Hook-Indexed State](https://arxiv.org/html/2610.32925) — arXiv:2610.32925v2 [cs.PL], 2026. Rank 2. Backs: Lookup notes (linter soundness, conditional Hooks). [^D2-hooks-paper]
