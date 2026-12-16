---
schema: knowledge-doc/v1
type: reference
topic: react
status: verified
applies-to: ["React 19.3 (react.dev Learn and Reference sidebars as saved on 2026-12-16, labelled v19.3 and react@19.3)", "the libraries the subtopic docs cover: Redux Toolkit with React-Redux, Zustand 5, Jotai 3, MobX 7, XState 5; @tanstack/react-query v5, swr 2.x, RTK Query, @apollo/client 4; Radix Primitives, @base-ui/react 1.9.0, React Aria Components, Headless UI, shadcn/ui, @mui/material 9.6.0, Mantine 9.9.1, Chakra UI v3, Tailwind CSS 4.3", "Next.js 16 App Router (docs 16.5.2)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [react, react-19, learning-path, map, documentation, coverage]
ranked-sources: true
---

# React learning path and map of the official documentation

## Summary
**TL;DR:** A reading order for React 19 in nine stages, and a map from the sections of react.dev (four Learn chapters and the groups of the Reference sidebar) and from each library covered here to the docs under `knowledge/react/` that explain the same ground. The docs here were written from a selection of official pages, so many map rows say "not yet": for those, read the official page. A third table lists what is not covered at all.
**Use this when:** you start learning React 19, look for the doc that covers a topic, or need to know whether this knowledge base has checked something before you rely on it.
**Not this doc:** the practices that follow from the docs → `react/best-practices.md`; Server Components, Server Functions and the App Router itself → `nextjs/`; form libraries → `react-hook-form/`.

## Scope
The map follows react.dev as two saved pages show it on 2026-12-16. The Learn sidebar, labelled v19.3, has a "GET STARTED" part (Quick Start, Installation, Setup, React Compiler) and a "LEARN REACT" part with four chapters: Describing the UI, Adding Interactivity, Managing State and Escape Hatches ✅[^learn-nav]. The Reference sidebar has the groups `react@19.3` (Hooks, Components, APIs), `react-dom@19.3` (Hooks, Components, APIs, Client APIs, Server APIs, Static APIs), React Compiler, React DevTools, eslint-plugin-react-hooks, Rules of React, React Server Components and Legacy APIs ✅[^ref-nav]. Page names in the tables below are copied from those two sidebars; the sidebars are flat lists in the saved text, so the chapter a page belongs to is read from its position after the chapter's name.

"Covered" means a doc here explains the topic from sources it cites. It says nothing about the official page's exercises and examples, which these docs do not replace. "Topic only" means a doc here covers the subject from a different official page, and the page in that row was not read. Library rows describe the docs of this knowledge base and the pages they cite, not the structure of each library's documentation site, which was not mapped. All paths are relative to `knowledge/react/` unless they start with another topic's name.

## Catalog
### Reading order

| Stage | Goal | Read here | Then the official pages | Self-check |
|---|---|---|---|---|
| 1. Render and state | What a render, a commit and a state snapshot are; why render has to be pure | `core/render-commit-and-state.md` | react.dev Learn: Describing the UI (Keeping Components Pure, Rendering Lists), Adding Interactivity (Render and Commit, State as a Snapshot, Queueing a Series of State Updates) | Why does `setNumber(number + 1)` called three times in one handler add 1? |
| 2. Effects | What an Effect is for, cleanup, dependencies, and the cases that need no Effect | `core/effects.md` | react.dev Learn: Escape Hatches (Synchronizing with Effects, You Might Not Need an Effect, Lifecycle of Reactive Effects, Removing Effect Dependencies); Reference: `useEffect` | A search box fetches per keystroke and shows results for an older query: what is missing? |
| 3. Where state belongs | One owner per value; lifting, reducers, context, external stores, server state | `state-management/where-state-belongs.md` | react.dev Learn: Managing State (all seven pages); Reference: `useContext`, `useSyncExternalStore` | Which components re-render when a context provider gets a new value, and does `memo` stop it? |
| 4. Loading and saving | Suspense boundaries, Transitions, Actions, `useActionState`, `useOptimistic`, `use` | `core/suspense-transitions-and-actions.md` | react.dev Reference: `<Suspense>`, `useTransition`, `useOptimistic`; the React v19 release post | Why is a set call after an `await` inside an Action not part of the Transition? |
| 5. Rules, APIs and the compiler | The Rules of React with their wording, what each 19.x minor added, automatic memoization | `core/react-19-apis-and-rules.md`, `core/react-compiler.md` | react.dev Reference: Rules of React, React Compiler; Learn: React Compiler (Introduction, Installation, Incremental Adoption) | What does the compiler do with a component in which its lint rule reports an error? |
| 6. Server state | What a client cache of server data does, and how four libraries differ | `data-fetching/client-cache-model.md`, then `data-fetching/libraries-compared.md` | TanStack Query: Important Defaults, Caching Examples, Optimistic Updates; the SWR, RTK Query and Apollo Client pages listed in `data-fetching/libraries-compared.md` | What do `staleTime` and `gcTime` each decide? |
| 7. Client stores | How five stores hold state and subscribe a component, and when each fits | `state-management/stores-compared.md` | The Redux style guide and FAQ; the Zustand, Jotai, MobX and Stately pages listed in that doc | Why does a Zustand 5 selector that returns a new object loop? |
| 8. React on a server that renders | A store and a cache per request, hydration, two layers after a mutation, styles under Server Components | `state-management/stores-with-server-components.md`, `data-fetching/client-cache-with-nextjs-app-router.md`, `data-fetching/prefetch-and-hydrate-tanstack-query.md`, `ui-libraries/styling-and-server-components.md` | The Redux and Zustand Next.js guides; TanStack Query: Advanced Server Rendering; Next.js: Mutating Data, CSS-in-JS; `nextjs/rendering-and-routing/` | After a mutation, which two things have to be refreshed, and by which call each? |
| 9. UI libraries, upgrades, review | Which layers a UI library owns; moving from React 18; the practices as a checklist | `ui-libraries/ui-library-families.md`, `ui-libraries/ui-libraries-compared.md`, `ui-libraries/set-up-mantine-in-the-app-router.md`, `core/upgrade-react-18-to-19.md`, `best-practices.md` | Each library's own pages as listed in `ui-libraries/ui-libraries-compared.md`; the React 19 Upgrade Guide | What does an unstyled primitive leave for you to do about accessibility? |

Each subtopic also has a deep dive that tells its whole story in one file (`core/react-core-deep-dive.md`, `state-management/state-management-deep-dive.md`, `data-fetching/data-fetching-libraries-deep-dive.md`, `ui-libraries/ui-libraries-deep-dive.md`); read it after the typed docs of that stage when you want the misconceptions and the conflicts between sources.

### Map of react.dev

| Section | Pages in the sidebar | Covered here by |
|---|---|---|
| Learn: GET STARTED ✅[^learn-nav] | Quick Start (Tutorial: Tic-Tac-Toe, Thinking in React); Installation (Creating a React App, Build a React App from Scratch, Add React to an Existing Project); Setup (Editor Setup, Using TypeScript, React Developer Tools); React Compiler (Introduction, Installation, Incremental Adoption, Debugging and Troubleshooting) | React Compiler (the section's landing page), Installation, Incremental Adoption: `core/react-compiler.md`; Introduction: cited by rule `JB-F6` of `javascript/best-practices/browser-component-frameworks.md`; Debugging and Troubleshooting not yet; Quick Start, Installation and Setup not covered (the tutorials teach by building; these docs explain) |
| Learn: Describing the UI ✅[^learn-nav] | Your First Component, Importing and Exporting Components, Writing Markup with JSX, JavaScript in JSX with Curly Braces, Passing Props to a Component, Conditional Rendering, Rendering Lists, Keeping Components Pure, Your UI as a Tree | Topic only: purity in `core/render-commit-and-state.md` §How it works 3, list keys in rule `JB-F1` of `javascript/best-practices/browser-component-frameworks.md`; the other seven pages not yet |
| Learn: Adding Interactivity ✅[^learn-nav] | Responding to Events, State: A Component's Memory, Render and Commit, State as a Snapshot, Queueing a Series of State Updates, Updating Objects in State, Updating Arrays in State | Render and Commit, Queueing a Series of State Updates: `core/render-commit-and-state.md`; State as a Snapshot: topic only, same doc; the other four pages not yet |
| Learn: Managing State ✅[^learn-nav] | Reacting to Input with State, Choosing the State Structure, Sharing State Between Components, Preserving and Resetting State, Extracting State Logic into a Reducer, Passing Data Deeply with Context, Scaling Up with Reducer and Context | The chapter's overview page, Sharing State Between Components, Passing Data Deeply with Context, Scaling Up with Reducer and Context: `state-management/where-state-belongs.md`; Preserving and Resetting State: topic only (`key` in `core/render-commit-and-state.md` §How it works 8); Extracting State Logic into a Reducer: topic only (one step in `state-management/where-state-belongs.md`); Reacting to Input with State, Choosing the State Structure not yet |
| Learn: Escape Hatches ✅[^learn-nav] | Referencing Values with Refs, Manipulating the DOM with Refs, Synchronizing with Effects, You Might Not Need an Effect, Lifecycle of Reactive Effects, Separating Events from Effects, Removing Effect Dependencies, Reusing Logic with Custom Hooks | You Might Not Need an Effect: `core/effects.md`; Synchronizing with Effects, Lifecycle of Reactive Effects, Removing Effect Dependencies: topic only (`core/effects.md`, from the `useEffect` reference); Separating Events from Effects: topic only (`useEffectEvent` in `core/effects.md` §How it works 7); the two pages on refs and Reusing Logic with Custom Hooks not yet |
| Reference: Hooks ✅[^ref-nav] | The 18 Hooks of `react@19.3`, from `useActionState` to `useTransition` | All 18 listed in `core/react-19-apis-and-rules.md`. Explained: `useState` in `core/render-commit-and-state.md`; `useEffect`, `useEffectEvent` in `core/effects.md`; `useTransition`, `useActionState`, `useOptimistic` in `core/suspense-transitions-and-actions.md`; `useContext`, `useSyncExternalStore`, and `useReducer` in one step, in `state-management/where-state-belongs.md`; `useMemo`, `useCallback` in rules `JB-F5` and `JB-F6`. Named only: `useDeferredValue`, `useLayoutEffect`. Not yet: `useRef`, `useImperativeHandle`, `useInsertionEffect`, `useId`, `useDebugValue` |
| Reference: Components ✅[^ref-nav] | `<Fragment>`, `<Profiler>`, `<StrictMode>`, `<Suspense>`, `<Activity>`, `<ViewTransition>` | `<StrictMode>`: `core/render-commit-and-state.md`; `<Suspense>`: `core/suspense-transitions-and-actions.md`; `<Activity>`, `<ViewTransition>`: named with their release in `core/react-19-apis-and-rules.md`, not explained; `<Fragment>`, `<Profiler>` not yet |
| Reference: APIs ✅[^ref-nav] | `act`, `addTransitionType`, `cache`, `cacheSignal`, `captureOwnerStack`, `createContext`, `lazy`, `memo`, `startTransition`, `use`, and two `experimental_taint…` APIs | All 12 listed in `core/react-19-apis-and-rules.md`. Explained: `startTransition`, `use` in `core/suspense-transitions-and-actions.md`; `createContext` in `state-management/where-state-belongs.md`; `lazy` in rule `JB-F8`, `memo` in rule `JB-F5`; `cache` only as used for a client per request in `data-fetching/client-cache-with-nextjs-app-router.md`. The other six not yet |
| Reference: Rules of React ✅[^ref-nav] | Overview, Components and Hooks must be pure, React calls Components and Hooks, Rules of Hooks | Overview with each rule's modal verb: `core/react-19-apis-and-rules.md`; the three detail pages not read |
| Reference: React Compiler ✅[^ref-nav] | Configuration (`compilationMode`, `gating`, `logger`, `panicThreshold`, `target`), Directives (`"use memo"`, `"use no memo"`), Compiling Libraries | Directives, `compilationMode` and `gating`: `core/react-compiler.md` (from the Learn pages); `logger`, `panicThreshold`, `target`, Compiling Libraries not yet |
| Reference: eslint-plugin-react-hooks ✅[^ref-nav] | Lints, 17 of them, from `exhaustive-deps` to `use-memo` | Names listed in `core/react-19-apis-and-rules.md`; the preset to enable in `core/react-compiler.md`; no lint's own page read |
| Reference: React DevTools ✅[^ref-nav] | React Performance tracks, React DevTools for agents | Not yet |
| Reference: React Server Components ✅[^ref-nav] | Server Components, Server Functions, Directives (`'use client'`, `'use server'`) | `'use client'`: `ui-libraries/styling-and-server-components.md` §How it works 6 and rule `JB-F9`; Server Components and Server Functions: not here, see `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`; `'use server'` not yet here |
| Reference: `react-dom@19.3` ✅[^ref-nav] | Hooks (`useFormStatus`); Components (Common, `<form>`, `<input>` and ten more); APIs (`browser`, `createPortal`, `flushSync`, `requestFormReset`, the `preconnect` and `preload` family); Client APIs; Server APIs; Static APIs | Entry points listed in `core/react-19-apis-and-rules.md`. Explained: `<form>` Actions, `useFormStatus`, `requestFormReset` in `core/suspense-transitions-and-actions.md` §How it works 8; `createRoot` in `core/render-commit-and-state.md` and, as the replacement for `ReactDOM.render`, in `core/upgrade-react-18-to-19.md`. Components other than `<form>`, `createPortal`, `flushSync`, the resource-loading APIs, the Server APIs and the Static APIs not yet |
| Reference: Legacy APIs ✅[^ref-nav] | `Children`, `cloneElement`, `Component`, `createElement`, `createRef`, `forwardRef`, `isValidElement`, `PureComponent` | Listed in `core/react-19-apis-and-rules.md`; what replaces `forwardRef` in `core/upgrade-react-18-to-19.md`; class components not covered |
| Blog | React v19, React 19 Upgrade Guide | `core/upgrade-react-18-to-19.md`, `core/suspense-transitions-and-actions.md`; other posts not read |

### Map of the libraries

| Library | Covered here by | Not yet |
|---|---|---|
| Redux Toolkit with React-Redux | `state-management/stores-compared.md` (style-guide rules, when it fits); `state-management/stores-with-server-components.md` (a store per request) | An API page of Redux Toolkit or React-Redux; exact versions |
| Zustand 5 | `state-management/stores-compared.md`; `state-management/stores-with-server-components.md` | Middleware other than `unstable_ssrSafe`; exact versions |
| Jotai 3 | `state-management/stores-compared.md` | Jotai with Next.js |
| MobX 7 | `state-management/stores-compared.md` | Server rendering beyond `enableStaticRendering` |
| XState 5 | `state-management/stores-compared.md` | A stable v5 page on when to choose it (that row comes from a v6 beta page); `@xstate/store` |
| TanStack Query 5 | `data-fetching/client-cache-model.md`, `data-fetching/libraries-compared.md`, `data-fetching/client-cache-with-nextjs-app-router.md`, `data-fetching/prefetch-and-hydrate-tanstack-query.md` | Infinite queries; query-key factories; the Pages Router |
| SWR 2 | `data-fetching/libraries-compared.md`; App Router entry points in `data-fetching/client-cache-with-nextjs-app-router.md` | Pitfalls specific to SWR; `useSWRInfinite` |
| RTK Query | `data-fetching/libraries-compared.md` | RTK Query with the App Router |
| Apollo Client 4 | `data-fetching/libraries-compared.md`; `data-fetching/client-cache-with-nextjs-app-router.md` | `keyFields`, `typePolicies`, `cache.evict`; polling; GraphQL servers |
| Radix Primitives, Base UI, React Aria Components, Headless UI | `ui-libraries/ui-library-families.md`, `ui-libraries/ui-libraries-compared.md` | Their behaviour in Server Components; confirmed versions of `radix-ui`, React Aria Components and Headless UI |
| shadcn/ui | `ui-libraries/ui-library-families.md`, `ui-libraries/ui-libraries-compared.md` | An official rule for updating copied components; the CLI's version |
| Material UI 9 | `ui-libraries/styling-and-server-components.md` (worked example), `ui-libraries/ui-libraries-compared.md` | A setup how-to of its own; whether Pigment CSS is a default in v9 |
| Mantine 9 | `ui-libraries/set-up-mantine-in-the-app-router.md`, `ui-libraries/styling-and-server-components.md`, `ui-libraries/ui-libraries-compared.md` | Its upgrade model and codemods |
| Chakra UI v3 | `ui-libraries/ui-libraries-compared.md` (from its v3 announcement) | Anything after v3 |
| Tailwind CSS 4 | `ui-libraries/ui-library-families.md`, `ui-libraries/styling-and-server-components.md`, `ui-libraries/ui-libraries-compared.md` | How v4 treats class names assembled at run time |

### Not covered yet

| Area | What is missing |
|---|---|
| React core | Refs and DOM access; custom Hooks; `useDeferredValue` beyond one mention; `<Activity>` and `<ViewTransition>` beyond their names; streaming server rendering, hydration and the 19.2 resume APIs; Strict Mode's checks for deprecated APIs; code patterns that make the compiler skip a component; what the 19.3.1 patch changed; migration notes for 19.1 to 19.3 |
| Server Components | Server Components and Server Functions are only named under `react/`; they are covered under `nextjs/` |
| Upgrade | No how-to: the upgrade guide gives an order of work but no single check that proves an upgrade complete |
| State | Recoil, Valtio, signals, class components; a how-to for choosing an approach (the sources give no ordered steps with a check) |
| Data fetching | Only the TanStack Query prefetch-and-hydrate flow was run in a lab (recorded in `data-fetching/prefetch-and-hydrate-tanstack-query.md`, whose Verify section marks the checks that were not run); the other facts are what the docs state |
| UI libraries | Ant Design, React Native kits, charting, data-grid and editor products, design tokens, bundle-size comparisons, any ranking; only the Mantine setup was run in a lab, and the Verify section of `ui-libraries/set-up-mantine-in-the-app-router.md` lists the commands that were not run |
| Whole topic | Forms (see `react-hook-form/`), React Native, testing React components, routing outside Next.js |

## Lookup notes
- **Two rows of one sidebar can point to one doc.** The docs here are organised by mechanism, not by react.dev's chapters: `core/effects.md` draws on a Learn page and a Reference page, and `state-management/where-state-belongs.md` on four Learn pages and two Reference pages.
- **"Topic only" is weaker than "covered".** The subject is explained here, but from a different official page, so details that appear only on the unread page are missing.
- **The Reference sidebar is versioned.** It is labelled `react@19.3` and `react-dom@19.3` ✅[^ref-nav]; `core/react-19-apis-and-rules.md` says which 19.x release added each newer API, so check the minor before following a row to an API your project may not have.
- **Two names for one feature.** The sidebar lists Server Functions ✅[^ref-nav]; older texts and the React 19 release post say Server Actions. `core/react-19-apis-and-rules.md` §Lookup notes has the detail.
- **Library docs sites were not mapped.** For a library, "not yet" lists gaps that the subtopic docs or their research runs name, or that a search of the docs here shows, not every page of that library's documentation.

## Takeaways
- Read stages 1 to 3 before using a state library or a data-fetching library: both subtopics assume them.
- Read stage 8 before adding any store, cache or runtime-styled UI library to a Next.js App Router app.
- When a row says "not yet" or "topic only", read the official page; do not infer behaviour from a neighbouring topic.

## Verification status
- Verified: 19 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/react/core-2026-12-16/cache/14ab7e48008b.txt` and `research/react/core-2026-12-16/cache/2d498f66722d.txt` — the saved text of the two react.dev pages whose sidebars this map follows, fetched 2026-12-16.
- `research/react/core-2026-12-16/report.md`, `research/react/state-management-2026-12-16/report.md`, `research/react/data-fetching-2026-12-16/report.md`, `research/react/ui-libraries-2026-12-16/report.md` — the research runs' reports, which list what each run left out or did not cover.
- [Adding Interactivity](https://react.dev/learn/adding-interactivity) — React team (react.dev), living. Rank 1. Backs: the Learn sidebar labelled v19.3 (GET STARTED, the four LEARN REACT chapters and their pages). [^learn-nav]
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: the groups and entries of the Reference sidebar. [^ref-nav]

## Related
- `react/best-practices.md` — the practices that follow from the covered docs.
- `nextjs/` — Server Components, Server Functions and the App Router.
- `javascript/best-practices/browser-component-frameworks.md` — rules `JB-F1` to `JB-F9`, which several map rows point to.
- `react-hook-form/` — forms.
