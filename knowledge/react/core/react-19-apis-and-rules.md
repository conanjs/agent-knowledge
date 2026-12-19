---
schema: knowledge-doc/v1
type: reference
topic: react/core
status: verified
applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "react.dev reference labelled react@19.3 (read 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, react-19, hooks, api-reference, rules-of-react, rules-of-hooks, release-notes, react-19-3]
derived-from: [react/core/react-core-deep-dive.md]
ranked-sources: true
---

# React 19 APIs, minor releases and the Rules of React

## Summary
**TL;DR:** The react.dev reference for React 19.3 lists 18 Hooks, 6 built-in components, 12 other APIs and 8 legacy APIs in the `react` package. React 19.0 added Actions, `useActionState`, `useOptimistic` and `use`; 19.1 added Owner Stacks; 19.2 added `<Activity>`, `useEffectEvent` and `cacheSignal`; 19.3 added `<ViewTransition>`, `addTransitionType` and Fragment Refs. The Rules of React are stated as rules, not guidelines, and most are worded with "must", "never" or "only".
**Use this when:** you need to know whether an API exists in your React 19 minor, which release introduced it, or the exact wording of a rule before turning it into a lint rule, a review comment or an agent instruction.
**Not this doc:** how the mechanisms behind these APIs work → `react/core/render-commit-and-state.md`, `react/core/effects.md`, `react/core/suspense-transitions-and-actions.md`, `react/core/react-compiler.md`; what was removed in React 19 → `react/core/upgrade-react-18-to-19.md`.

## Scope
The exports of the `react` package and the entry points of `react-dom` as the react.dev reference labelled react@19.3 lists them; the features each of the four 19.x minor releases (19.0.0 to 19.3.0) added; and the Rules of React, including the Rules of Hooks, with the modal verb each one uses. A Hook is a function such as `useState`: the reference describes Hooks as JavaScript functions that represent a special type of reusable UI (user interface) logic, with restrictions on where they can be called ✅[^ref-index]. Patch releases, Server Components internals and the options of the React Compiler are outside this catalog.

## Catalog
### The `react` package in 19.3

| Group | Count | Members ✅[^ref-index] |
|---|---|---|
| Hooks | 18 | `useActionState`, `useCallback`, `useContext`, `useDebugValue`, `useDeferredValue`, `useEffect`, `useEffectEvent`, `useId`, `useImperativeHandle`, `useInsertionEffect`, `useLayoutEffect`, `useMemo`, `useOptimistic`, `useReducer`, `useRef`, `useState`, `useSyncExternalStore`, `useTransition` |
| Components | 6 | `<Fragment>` (`<>`), `<Profiler>`, `<StrictMode>`, `<Suspense>`, `<Activity>`, `<ViewTransition>` |
| APIs | 12 | `act`, `addTransitionType`, `cache`, `cacheSignal`, `captureOwnerStack`, `createContext`, `lazy`, `memo`, `startTransition`, `use`, `experimental_taintObjectReference`, `experimental_taintUniqueValue` |
| Legacy APIs (exported, not recommended for newly written code) | 8 | `Children`, `cloneElement`, `Component`, `createElement`, `createRef`, `forwardRef`, `isValidElement`, `PureComponent` |

### `react-dom` and the other reference sections in 19.3

| Section | Members ✅[^ref-index] |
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
| 19.0.0 | December 5, 2024 | Actions: `startTransition` can accept async functions; `useActionState`; `useOptimistic`; `use`; `ref` as a prop; the `<form>` `action` prop and the `formAction` prop of `<button>` and `<input>`; `useFormStatus` ✅[^changelog] | Suspense sibling pre-warming: the nearest boundary's fallback commits immediately, and the suspended siblings render afterwards ✅[^changelog] |
| 19.1.0 | March 28, 2025 | Owner Stacks and `captureOwnerStack`, available only in development ✅[^changelog] | Enhanced support for Suspense boundaries anywhere, including the client, the server and during hydration; `useId` format changed from `:r123:` to `«r123»`; `React.act` is no longer available in production builds ✅[^changelog] |
| 19.2.0 | October 1, 2025 | `<Activity>` (hides and restores the UI and internal state of its children); `useEffectEvent`; `cacheSignal` (for React Server Components) ✅[^changelog] | React DOM batches Suspense boundary reveals, matching client-side rendering; IDs generated by `useId` use an underscore instead of `:` ✅[^changelog] |
| 19.3.0 | September 9, 2026 | `<ViewTransition />` and `addTransitionType`; Fragment Refs (refs on `<Fragment />`); `browser()` in `react-dom`, where `use(browser())` inside a `<Suspense>` boundary marks a subtree as browser-only; Trusted Types API integration ✅[^rel-1930] | Owner stacks limited to 10 frames; `onReset` fires when forms are reset automatically; updates from resize events are batched until the next frame; Strict Mode double-invokes Effects after Fast Refresh and during hydration, and no longer invokes Effects on moved children; a development-only warning when a component appears to have been unblocked by calling `use()` conditionally ✅[^rel-1930] |

### Rules of React, with their modal verbs

| Group | Rule | Wording on react.dev ✅[^rules] |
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
| `useEffect` dependencies | The list **must** have a constant number of items and be written inline; every reactive value used by the Effect's code **must** be declared | ✅[^useeffect] |
| Effect Events (`useEffectEvent`) | Not reactive; **must always** be omitted from the dependencies of an Effect | ✅[^useeffect] |
| `startTransition` | Has a stable identity: often omitted from Effect dependencies, and including it does not cause the Effect to fire | ✅[^usetransition] |
| `startTransition` after `await` | State updates after any async request **must** be wrapped in another `startTransition` to be marked as Transitions | ✅[^usetransition] |
| Transition updates | **Cannot** be used to control text inputs | ✅[^usetransition] |
| `useOptimistic` set function | **Must** be called inside an Action | ✅[^useoptimistic] |
| `useOptimistic` reducer and updater | **Must** be pure | ✅[^useoptimistic] |
| `use` | Can **only** be called in render, like Hooks; unlike Hooks it can be called conditionally | ✅[^blog-19] |
| Set function during render | React **only** lets a component update its own state during a render; updating another component's state is an error | ✅[^no-effect] |
| Updater functions | **Must** be pure and only return the result | ✅[^queueing] |

## Lookup notes
- **Rules, not guidelines.** react.dev says the Rules of React are rules, and not just guidelines, in the sense that if they are broken the app likely has bugs; it strongly recommends using Strict Mode alongside React's ESLint plugin to follow them ✅[^rules].
- **A linter cannot prove the rules hold.** A 2026 paper on hook-indexed state notes that React's linter plugin can help catch rule violations but, as a linter, cannot guarantee soundness ✅[^hooks-paper] (Rank 2).
- **Why the top-level rule exists.** In the same paper's `OutOfOrder` example, a `useState` call inside `if (x)` sits between two others; once `x` becomes false, the third call reads the cell of the second, so `z` is bound to 0 instead of "foo". React identifies `useState` calls by their evaluation order within a component instance ✅[^hooks-paper].
- **`use` can be called conditionally in render, unlike Hooks.** It can only be called in render, similar to Hooks, and unlike Hooks it may be called conditionally ✅[^blog-19], and it is listed under APIs, not Hooks ✅[^ref-index]. 19.3.0 nevertheless warns in development about a component that appears to have been unblocked by a conditional `use()` call; the release notes do not describe the pattern further.
- **Legacy APIs still work.** They are exported from the `react` package but not recommended for use in newly written code ✅[^ref-index]. `forwardRef` is in that list; what replaces it in new components since 19.0 is in `react/core/upgrade-react-18-to-19.md`.
- **Two names for one feature.** The React 19 release post calls functions marked with `"use server"` Server Actions ✅[^blog-19]; the 19.0.0 changelog entry says directives, server components and server functions are now stable ✅[^changelog], and the 19.3 reference sidebar lists Server Functions ✅[^ref-index]. This knowledge base says Server Functions; they are explained under `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`.
- **Where 19.3.0 is documented.** The changelog file read for this catalog, at tag v19.3.1, has 19.2.7 as its newest entry, so the 19.3.0 row comes from the GitHub release page ✅[^changelog][^rel-1930].
- **One 19.3.0 line disagrees with the reference.** Whether several Transitions render together is an open conflict between two official sources; it is recorded in `react/core/suspense-transitions-and-actions.md` (Edge cases), with a lab run on 19.3.1 in which each source matched a different case: a Transition suspended on data no longer held up an unrelated one, while two async Actions in flight still committed together.
- **`experimental_` names.** The two taint APIs carry the `experimental_` prefix in the 19.3 list itself ✅[^ref-index].

## Takeaways
- Check the minor before using `<Activity>`, `useEffectEvent` (19.2) or `<ViewTransition>`, `addTransitionType` and Fragment Refs (19.3). [rule-candidate]
- Quote a rule with its own modal verb: "must" and "never" are requirements, "should" is a recommendation.
- Run both guards react.dev recommends, Strict Mode and the React ESLint plugin, and still review for purity: the linter cannot prove it.
- Do not start new code on the Legacy APIs.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§2, §5.1 to §5.4, §6.3, §6.4).
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: Scope, Catalog (the `react` package, `react-dom` and the other sections), Lookup notes. [^ref-index]
- [CHANGELOG.md at v19.3.1](https://github.com/react/react/blob/v19.3.1/CHANGELOG.md) — React repository, 2026 (newest entry 19.2.7). Rank 1. Backs: Catalog (19.0.0 to 19.2.0), Lookup notes. [^changelog]
- [Release 19.3.0](https://github.com/react/react/releases/tag/v19.3.0) — React repository, 2026-09-09. Rank 1. Backs: Catalog (19.3.0), Lookup notes. [^rel-1930]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (`use`), Lookup notes (Server Actions). [^blog-19]
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: Catalog (Rules of React), Lookup notes. [^rules]
- [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates) — React team (react.dev), living. Rank 1. Backs: Catalog (updater functions). [^queueing]
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: Catalog (dependencies, Effect Events). [^useeffect]
- [useTransition](https://react.dev/reference/react/useTransition) — React team (react.dev), living. Rank 1. Backs: Catalog (`startTransition`, Transition updates). [^usetransition]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: Catalog (set function during render). [^no-effect]
- [useOptimistic (react.dev source at commit 3d9862b)](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useOptimistic.md) — React team (reactjs/react.dev repository), 2026. Rank 1. Backs: Catalog (`useOptimistic`). [^useoptimistic]
- [On the Expressive Power of Hook-Indexed State](https://arxiv.org/html/2610.32925) — arXiv:2610.32925v2 [cs.PL], 2026. Rank 2. Backs: Lookup notes (linter soundness, conditional Hooks). [^hooks-paper]

## Related
- `react/core/render-commit-and-state.md` — purity, snapshots and the update queue explained.
- `react/core/effects.md` — the dependency rules in use.
- `react/core/suspense-transitions-and-actions.md` — the 19.0 APIs explained, and the open conflict on Transitions.
- `react/core/react-compiler.md` — why the compiler needs these rules.
- `react/core/upgrade-react-18-to-19.md` — what 19.0 removed and deprecated.
- `nextjs/rendering-and-routing/` — Server Components and the `'use client'` and `'use server'` directives.
