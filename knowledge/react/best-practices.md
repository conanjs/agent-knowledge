---
schema: knowledge-doc/v1
type: reference
topic: react
status: verified
applies-to: ["react and react-dom 19.0 to 19.3 (react.dev reference labelled react@19.3, read 2026-12-16)", "babel-plugin-react-compiler with eslint-plugin-react-hooks, preset recommended-latest", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "MobX 7 with mobx-react-lite", "XState 5 with @xstate/react", "@tanstack/react-query v5", "RTK Query in @reduxjs/toolkit (the pages state no version)", "@apollo/client 4 with @apollo/client-integration-nextjs 0.14.5", "Next.js 16 App Router (docs 16.5.2)", "@base-ui/react 1.9.0", "@mui/material 9.6.0", "Mantine 9.9.1", "Tailwind CSS 4.3"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [react, react-19, best-practices, catalog, effects, transitions, react-compiler, state-management, server-state, app-router, ui-libraries]
ranked-sources: true
---

# React best practices

## Summary
**TL;DR:** Forty practices (`RB-1` to `RB-40`) for React 19 code and the libraries around it, each with the situation it applies to, what to do, when it matters, and its evidence: the official page that states it and the doc under `knowledge/react/` that explains it. Most come down to four rules: keep rendering pure, use an Effect only to synchronize with something outside React, give every piece of data one owner, and create anything that holds per-user data once per request when React also renders on a server. Each practice keeps the modal verb of its source, so a "should" there is not a "must" here.
**Use this when:** you write or review React code, need one line to justify a review comment, or want the official source behind a habit.
**Not this doc:** the explanation behind a practice → the doc in its Evidence column; the review rules `JB-F1` to `JB-F9` (list keys, selectors, `useSyncExternalStore` snapshots, context values, memoization, fetch waterfalls, `lazy`, `'use client'` placement) → `javascript/best-practices/browser-component-frameworks.md`; practices for Next.js itself → `nextjs/`.

## Scope
Practices `RB-1` to `RB-40` in eight groups, for the versions in `applies-to`. Every practice is stated by a Rank 1 to 4 source (official documentation, a project's own repository or release post, or a vendor's engineering blog) that a doc under `knowledge/react/` cites; paths in the Evidence column are relative to that folder. Practices that only a community source (Rank 6) states are in Lookup notes, labelled as reports.

**Applies** takes one of these values:

| Value | Meaning |
|---|---|
| `always` | Any React 19 code; no reason to do otherwise |
| `compiler` | Only when the React Compiler is part of the build |
| `library` | Only when the project uses the library the row names |
| `app-router` | Only when the Next.js App Router renders the app, so that Client Components also render on a server that handles many requests |
| `upgrade` | Only while moving to a new major version |

A rule that `javascript/best-practices/browser-component-frameworks.md` already states is not repeated: the row links to it by its id and adds only what the React docs add.

## Catalog
### Components and rendering

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| RB-1 | Code in a component body or in a Hook | Keep it pure: the same props, state and context give the same output; never mutate props, state or a value that existed before the render; run side effects in event handlers or Effects, not in render | always | The Rules of React say components "must" be idempotent, that props and state are "never" mutated directly, and that side effects "should not" run in render, because React can render a component several times ✅[^rules]; `core/render-commit-and-state.md` §How it works 3, `core/react-19-apis-and-rules.md` §Catalog (Rules of React) |
| RB-2 | Several set calls in one handler have to build on each other | Pass an updater function (`setNumber(n => n + 1)`) and keep it pure; do not expect the state variable to change inside the handler that set it | always | A value passed to a set function is based on this render's snapshot, an updater receives the result of the queue so far, and updaters "must" be pure ✅[^queueing]; `core/render-commit-and-state.md` §How it works 5 to 7, §Worked example |
| RB-3 | The same component stays in the same position while the data behind it changes (another user's profile) | Give it a `key` made from the data's ID; do not reset its state in an Effect | always | With a different key React recreates the DOM and resets the state of the component and all its children ✅[^no-effect]; `core/render-commit-and-state.md` §How it works 8, §Edge cases. Keys of list items are `JB-F1` |
| RB-4 | Calling Hooks and components | Call Hooks only at the top level of a React function, before any early return, and only from React functions; never call a component function directly or pass a Hook around as a value. `use` is the one API of this kind that may sit in a condition | always | The Rules of Hooks are worded with "only" and "don't", the rules on calling with "never" ✅[^rules]; `use` can be called conditionally, unlike Hooks ✅[^blog-19]; `core/react-19-apis-and-rules.md` §Catalog (Rules of React, Constraints of single APIs), §Lookup notes |
| RB-5 | Keeping a codebase inside the rules | Wrap the app in `<StrictMode>` and run `eslint-plugin-react-hooks`; read a development-only double call as a test of purity, not as a bug to switch off | always | react.dev "strongly recommends" Strict Mode together with React's ESLint plugin ✅[^rules]; Strict Mode calls the functions that should be pure twice, in development only ✅[^strictmode]; `core/react-19-apis-and-rules.md` §Lookup notes, `core/render-commit-and-state.md` §How it works 9 |
| RB-6 | Moving an application from React 18 to 19 | Upgrade to React 18.3 first and clear its warnings, enable the new JSX transform, install 19, then run `npx codemod@latest react/19/migration-recipe` and, with TypeScript, `npx types-react-codemod@latest preset-19` | upgrade | The upgrade guide recommends 18.3 to find issues first, requires the new JSX transform, and gives both commands ✅[^upgrade]; `core/upgrade-react-18-to-19.md` §Catalog (Order of work) |

### Effects

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| RB-7 | A value can be calculated from props or state | Calculate it during rendering; do not keep it in state and set it from an Effect | always | The Effect version costs an entire render pass with a stale value and then an immediate re-render ✅[^no-effect]; `core/effects.md` §Edge cases, `state-management/where-state-belongs.md` §Mental model |
| RB-8 | Logic that runs because the user did something (a notification after a click, a request on submit) | Put it in the event handler; keep in an Effect only what runs because the component was displayed | always | react.dev's test is why the code runs: because the user saw the component, or because of a particular interaction ✅[^no-effect]; `core/effects.md` §Edge cases |
| RB-9 | An Effect's setup starts something (a connection, a subscription, a timer) | Return a cleanup function that stops or undoes it | always | The cleanup is to mirror the setup, Strict Mode's extra development cycle tests that, and when the cycle causes a problem react.dev says to implement the cleanup function ✅[^useeffect]; `core/effects.md` §How it works 2 and 8 |
| RB-10 | Fetching in an Effect | Add a cleanup that makes the Effect ignore a stale response; consider a framework's data fetching or a client-side cache first | always | Without the cleanup a late response for an older input wins the race ✅[^no-effect]; react.dev recommends a framework's built-in data fetching, otherwise a client-side cache ✅[^useeffect]; `core/effects.md` §Worked example, §Edge cases, §Trade-offs. Chained Effect fetches are `JB-F7` |
| RB-11 | Writing an Effect's dependency list | List every reactive value the Effect's code reads; do not suppress the linter to change when the Effect runs | always | Every reactive value used by the Effect's code "must" be declared, and react.dev marks suppressing the linter as something to avoid ✅[^useeffect]; `core/effects.md` §How it works 3, §Edge cases |
| RB-12 | An Effect depends on an object or a function created during rendering | Create the object, or declare the function, inside the Effect, so that the Effect depends only on the primitive values it reads | always | Such an object is different on every render, so the Effect re-runs after every commit; `useMemo` and `useCallback` are the last resort ✅[^useeffect]; `core/effects.md` §How it works 5, §Edge cases |

### Transitions, Suspense and Actions

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| RB-13 | A state update can make already visible content suspend (a navigation) | Wrap the set call in `startTransition`; inside an async Action, wrap the set calls that follow each `await` in another `startTransition` | always | During a Transition React keeps the content already revealed instead of showing the fallback ✅[^suspense]; state updates after an `await` "must" be wrapped again to be marked as Transitions ✅[^usetransition]; `core/suspense-transitions-and-actions.md` §How it works 5 and 6, §Edge cases |
| RB-14 | Placing `<Suspense>` boundaries | Place them where the design wants a loading state, not around every component | always | Boundaries "should not" be more granular than the loading sequence the user is meant to experience ✅[^suspense]; `core/suspense-transitions-and-actions.md` §Edge cases |
| RB-15 | Showing an optimistic value with `useOptimistic` | Call its set function only inside an Action (a form `action`, or a function passed to `startTransition`), and let the real state carry the final result | always | The reference says the set function "must" be called inside an Action; outside one React warns and the optimistic value appears briefly, then reverts ✅[^useoptimistic]; `core/suspense-transitions-and-actions.md` §How it works 10, §Worked example, §Edge cases |
| RB-16 | Reading a Promise with `use` | Pass a Promise that is cached, so that the same instance is reused across renders; do not create it in the render that reads it | always | A Promise created during render makes React warn about an uncached promise ✅[^blog-19]; without a framework, the Promise has to be cached ✅[^suspense]; `core/suspense-transitions-and-actions.md` §How it works 11, §Edge cases |

### The React Compiler

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| RB-17 | Adding the compiler to a Babel-based build | Put `babel-plugin-react-compiler` first in the plugin list, then check for the "Memo ✨" badge in React DevTools | compiler | The plugin "must" run first, because it needs the original source information; optimized components show the badge ✅[^compiler-install]; `core/react-compiler.md` §How it works 2 and 5, §Worked example |
| RB-18 | Knowing which components the compiler left alone | Enable the `recommended-latest` preset of `eslint-plugin-react-hooks` and treat its errors as the list of skipped components and Hooks | compiler | When the rule reports an error the compiler skips that component or Hook and keeps optimizing the rest; the rules are in that preset ✅[^compiler-install]; `core/react-compiler.md` §How it works 4, §Edge cases |
| RB-19 | A component misbehaves after compilation, or the codebase cannot be compiled all at once | Opt the component out with `"use no memo"` only temporarily, then fix the cause and remove the directive; for a gradual rollout choose Babel overrides per directory, `"use memo"` annotation mode, or runtime gating | compiler | The installation page describes the directive as a temporary opt-out ✅[^compiler-install]; the three rollout approaches are the incremental-adoption page's ✅[^compiler-incr]; `core/react-compiler.md` §How it works 6, §Trade-offs. Manual memoization with the compiler on is `JB-F6` |

### State

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| RB-20 | Two components need the same value | Remove the state from both, move it to their closest common parent and pass it down; keep no second copy, and no state that can be computed from other state | always | React calls this lifting state up: for each piece of state one specific component holds it ✅[^rd-sharing]; redundant state is easy to forget to update ✅[^rd-managing]; `state-management/where-state-belongs.md` §How it works 2, §Problem |
| RB-21 | Props have to travel several levels down | Try passing props, then extracting components and passing JSX as `children`, before reaching for context | always | React's docs give that order and note that deep prop passing does not by itself mean the information belongs in context ✅[^rd-context]; `state-management/where-state-belongs.md` §How it works 4, §Trade-offs. Memoizing a provider value is `JB-F4` |
| RB-22 | Deciding whether a value needs a store outside React | Start with `useState` and `useReducer`; when a store outside React is read, read it with `useSyncExternalStore` and declare `subscribe` outside the component | always | React recommends the built-in state Hooks "when possible", and re-subscribes whenever a different `subscribe` function is passed ✅[^rd-uses]; the Redux FAQ says not all apps need Redux ✅[^redux-faq]; `state-management/where-state-belongs.md` §How it works 5, §Edge cases, §Trade-offs. The cached snapshot is `JB-F3` |
| RB-23 | Deciding what goes into a Redux store | Keep the store minimal and derive the rest; leave values that are local in the nearest component; keep most form state out | library | The Redux style guide's wording is "whenever possible", "should generally" and "shouldn't" for these three ✅[^redux-style]; `state-management/stores-compared.md` §Catalog (Rules each project states) |
| RB-24 | A Zustand 5 or `@xstate/react` selector returns a new object or array | Select one value per call, or wrap the selector in `useShallow` (Zustand) or pass a comparator (XState) | library | Since Zustand v5 a selector that returns a new reference triggers an infinite update loop, because the default check is `Object.is` ✅[^z-shallow]; XState's `useSelector` compares with `===` by default ✅[^xstate-react]; `state-management/stores-compared.md` §Lookup notes, §Catalog. The Redux form of this rule is `JB-F2` |
| RB-25 | Components that read MobX observables | Wrap each of them in `observer`, and read an observable's properties inside the `observer` component that renders them | library | `observer` enhances only the component it wraps, so MobX says "usually all your components should" be wrapped, and it works best when properties are read as late as possible ✅[^mobx-react]; `state-management/stores-compared.md` §Catalog (Rules each project states, When each fits) |

### Server state and client caches

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| RB-26 | Data that a backend owns is about to go into a client store | Hold it in a server-state cache; keep the client store for what the browser alone owns | always | TanStack Query's docs say client-state libraries can store server state, "albeit inefficiently", and that the client state left over is usually very small ✅[^tq-client-state]; `state-management/where-state-belongs.md` §How it works 6, §Edge cases |
| RB-27 | TanStack Query sends more requests than wanted | Set `staleTime` for that kind of data before turning off `refetchOnMount`, `refetchOnWindowFocus` or `refetchOnReconnect` | library | Setting `staleTime` is the recommended way to avoid excessive refetches; the flags only move the trigger points ✅[^tq-defaults]; `data-fetching/client-cache-model.md` §How it works 3 to 5, §Trade-offs |
| RB-28 | An optimistic update written into the TanStack Query cache | In `onMutate` cancel outgoing refetches, snapshot the old value and write the new one; restore the snapshot in `onError`; invalidate the key in `onSettled`. When the result shows in one place only, render the mutation's `variables` | library | The optimistic-updates guide gives this recipe and the simpler `variables` route ✅[^tq-optimistic]; `data-fetching/client-cache-model.md` §How it works 9 and 10, §Trade-offs |
| RB-29 | Defining RTK Query endpoints and tags | In most cases call `createApi` once per base URL; let a list query provide a `'LIST'` ID and have mutations that change the list invalidate that ID, not the root tag | library | "One API slice per base URL" is the overview's rule of thumb ✅[^rtk-overview]; invalidating the root tag re-runs every query that provides it (100 requests in the docs' example, one with `'LIST'`) ✅[^rtk-refetching]; `data-fetching/libraries-compared.md` §Catalog (Rules each project states), §Lookup notes |
| RB-30 | Writing an Apollo Client mutation | Return every object the mutation modified in its response; write an `update` function only where a list has to change | library | Apollo calls returning the modified objects a best practice, and a newly cached object is not added to list fields automatically ✅[^apollo-mutations]; `data-fetching/libraries-compared.md` §Catalog (Invalidation after a mutation, Rules each project states) |

### With the Next.js App Router

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| RB-31 | A Redux or Zustand store in an app the server also renders | Export a store factory and create the store in a provider Client Component with a `useState` initializer, not in `useEffect` or `useMemo`; never write to a module-level store on the server; pass server data to the provider as serializable props, never the store or its actions | app-router | The Redux guide says the store "should" be created per request and not shared across requests ✅[^redux-next]; Zustand's guide calls a module-level store safe only while nothing writes to it on the server, and requires serializable props ✅[^z-next]; `state-management/stores-with-server-components.md` §How it works 1 to 5, §Edge cases |
| RB-32 | Prefetching with TanStack Query in a Server Component | Create the `QueryClient` inside the Server Component, or once per request through React's `cache()`, never at module level; set a default `staleTime` above 0 | app-router | A new client per prefetching Server Component is the guide's recommended approach, `cache()` scopes a shared one per request, and the `staleTime` avoids a refetch right after hydration ✅[^tq-ssr]; `data-fetching/client-cache-with-nextjs-app-router.md` §How it works 2 and 4, §Trade-offs, `data-fetching/prefetch-and-hydrate-tanstack-query.md` §Steps 1 and 3 |
| RB-33 | The same server data could be rendered by a Server Component and read from a client cache | Give it one owner: use the Server Component only to prefetch, and render the data from Client Components | app-router | React Query cannot revalidate a Server Component, so TanStack's rule of thumb is to avoid rendering the query result on the server ✅[^tq-ssr]; Apollo's integration says you should generally try not to have overlapping queries between Server Components and the server-side rendering of Client Components ✅[^apollo-nextjs]; `data-fetching/client-cache-with-nextjs-app-router.md` §How it works 7, §Worked example |
| RB-34 | A mutation changes data that both layers show | Refresh both: invalidate or update the library's cache with its own API, and call `refresh`, `revalidatePath` or `revalidateTag` in the Server Function for what Next.js rendered | app-router | A client-side refetch does not re-render Server Component output ✅[^tq-ssr]; the Next.js docs give the three calls for refreshing the router and revalidating its cache ✅[^next-mutating]; `data-fetching/client-cache-with-nextjs-app-router.md` §How it works 8 |
| RB-35 | Choosing what a `queryFn` calls | Do not fetch through a Next.js Server Action in a `queryFn`; fetch from an API route or an RPC (remote procedure call) layer, and keep Server Actions for `useMutation` | app-router | Called from the client, Server Actions run serially, which can leave queries stuck pending; the guide does not recommend them for fetching ✅[^tq-ssr]; `data-fetching/libraries-compared.md` §Catalog (Rules each project states), `data-fetching/prefetch-and-hydrate-tanstack-query.md` §Troubleshooting |
| RB-36 | A theme, a style engine or another context provider at the top of the tree | Put each provider in its own Client Component that renders `children`; for a library that generates its CSS at run time, wire its style registry or cache provider into the root layout | app-router | A provider that takes `children` lets Server and Client Components interleave below it ✅[^vercel-mistakes]; a registry puts the CSS rules into the server-rendered HTML, which prevents a flash of unstyled content ✅[^next-cssinjs]; Material UI recommends its `AppRouterCacheProvider` so that styles land in `<head>` ✅[^mui-nextjs]; `ui-libraries/styling-and-server-components.md` §How it works 4 to 6. Where `'use client'` itself goes is `JB-F9` |

### UI libraries

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| RB-37 | Building on unstyled ("headless") primitives | Style the focus indicator (`:focus` or `:focus-visible`), meet colour contrast in your styles, and give custom controls an accessible name | library | Base UI lists these three as the developer's part; the library handles ARIA and role attributes, keyboard navigation and focus management ✅[^baseui-a11y]; `ui-libraries/ui-library-families.md` §Worked example, §Edge cases |
| RB-38 | A Mantine compound component in a file without `'use client'` | Write the flat form (`PopoverTarget`, not `Popover.Target`), or add `'use client'` to the top of the file | app-router | Mantine states that compound components cannot be used in Server Components and gives both fixes ✅[^mantine-next]; `ui-libraries/styling-and-server-components.md` §How it works 7, `ui-libraries/set-up-mantine-in-the-app-router.md` §Troubleshooting |
| RB-39 | Styling a reusable component with Tailwind CSS | In general never put two conflicting classes on one element; expose specific props for styling variations; use inline styles for values that come from a database or an API | library | Of two classes for one CSS property the later one in the stylesheet wins whatever the order in `class`, and classes added from outside a component will often conflict ✅[^tw-utility]; `ui-libraries/ui-libraries-compared.md` §Catalog (Rules each project states) |
| RB-40 | A major upgrade of a UI library (Tailwind CSS v4, Material UI v9) | Check its browser and Node.js requirements first; run the upgrade tool or codemods in a new branch, then review the diff and test in the browser | upgrade | Tailwind v4.0 targets Safari 16.4, Chrome 111 and Firefox 128, its upgrade tool needs Node.js 20 or higher, and the guide says to run it in a new branch ✅[^tw-upgrade]; Material UI v9 raised its default bundle targets and ships a codemod per removed API ✅[^mui-v9]; `ui-libraries/ui-libraries-compared.md` §Catalog (Rules each project states) |

## Lookup notes
- **Read the verb in the Evidence column.** `RB-1` (idempotent components, no mutation), `RB-2` (pure updaters), `RB-4`, `RB-11`, `RB-13` (after an `await`), `RB-15` and `RB-17` rest on "must", "never" or "only" in their source. Every other row rests on "should", "recommend", "prefer", "rule of thumb" or a described consequence, and is a recommendation.
- **Rules that live in `javascript/best-practices/browser-component-frameworks.md`.** `JB-F1` list keys, `JB-F2` Redux selectors, `JB-F3` the `getSnapshot` cache, `JB-F4` context values, `JB-F5` and `JB-F6` memoization without and with the compiler, `JB-F7` fetch waterfalls in Effects, `JB-F8` `lazy`, `JB-F9` `'use client'` on leaves. This catalog has no row for them.
- **Manual memoization with the compiler on.** Two official pages word it differently ("eliminating the need" for manual `useMemo`, `useCallback` and `React.memo` on one, "in many cases" on the other); `core/react-compiler.md` §Edge cases records it as an open conflict, so no row here says to remove existing memoization.
- **Several Transitions at once.** Whether they render together is an open conflict between the `useTransition` reference and the 19.3.0 release notes, recorded in `core/suspense-transitions-and-actions.md` §Edge cases; test on your version before relying on either behaviour.
- **Reported practices (Rank 6, not in the Catalog).** Each is one practitioner's or one user's statement, with no Rank 1 to 4 source in the docs under `knowledge/react/`:
  - Put every variable the query function reads into the query key: the TanStack Query maintainer's blog treats the key like an Effect's dependency array ✅[^tkdodo-practical]. `data-fetching/client-cache-model.md` §Edge cases.
  - Do not copy query data into local state: the same post notes that the copy stops receiving background updates ✅[^tkdodo-practical]. Same section.
  - When a state setter is only called synchronously in an Effect, remove that state: the same author's test for state that should have been derived ✅[^tkdodo-state]. `state-management/where-state-belongs.md` §Edge cases; `RB-7` is the Rank 1 form of the same idea.
  - Mark every local change to a component that the shadcn/ui CLI copied in, keeping the original code in a comment, so that an update works like a merge: one user's workaround in a discussion ✅[^shadcn-790]. `ui-libraries/ui-library-families.md` §Edge cases.
  - Write Tailwind class names out in full instead of assembling them at run time: one developer's 2024 report of interpolated classes missing in a production build ✅[^devto-tw]. `ui-libraries/styling-and-server-components.md` §Edge cases, which also says no saved source describes how Tailwind v4 treats the pattern.
- **What ran in a lab.** Four behaviours behind these rows were run: `Object.is` on two functions and two objects built by the same code (`RB-12`, in `core/effects.md`), a second request reading a module-level store (`RB-31`, in `state-management/stores-with-server-components.md`), the prefetch page of `RB-32` (in `data-fetching/prefetch-and-hydrate-tanstack-query.md`, where the page carried the data only once it rendered per request), and the flat and dotted forms of `RB-38` (in `ui-libraries/set-up-mantine-in-the-app-router.md`, where the flat form also failed when its child was bare text). Everything else is what the cited pages state for the versions in `applies-to`.

## Takeaways
- Review new React code against `RB-1`, `RB-7`, `RB-11` and `RB-20` first: impure render, derived state kept in state, a dependency list that does not match the code, and a value with two owners.
- In an App Router app, add `RB-31` to `RB-34` to every review: anything created at module level on the server is shared by all requests, and a mutation has two layers to refresh.
- Quote a practice with its source's own verb; only seven rows here are requirements.

## Verification status
- Verified: 61 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: RB-1, RB-4, RB-5. [^rules]
- [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates) — React team (react.dev), living. Rank 1. Backs: RB-2. [^queueing]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: RB-3, RB-7, RB-8, RB-10. [^no-effect]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: RB-4 (`use` in a condition), RB-16 (uncached promise). [^blog-19]
- [&lt;StrictMode&gt;](https://react.dev/reference/react/StrictMode) — React team (react.dev), living. Rank 1. Backs: RB-5. [^strictmode]
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: RB-6. [^upgrade]
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: RB-9 to RB-12. [^useeffect]
- [&lt;Suspense&gt;](https://react.dev/reference/react/Suspense) — React team (react.dev), living. Rank 1. Backs: RB-13, RB-14, RB-16. [^suspense]
- [useTransition](https://react.dev/reference/react/useTransition) — React team (react.dev), living. Rank 1. Backs: RB-13 (after an `await`). [^usetransition]
- [useOptimistic (react.dev source at commit 3d9862b)](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useOptimistic.md) — React team (reactjs/react.dev repository), 2026. Rank 1. Backs: RB-15. [^useoptimistic]
- [Installation](https://react.dev/learn/react-compiler/installation) — React team (react.dev, React Compiler section), living. Rank 1. Backs: RB-17, RB-18, RB-19. [^compiler-install]
- [Incremental Adoption](https://react.dev/learn/react-compiler/incremental-adoption) — React team (react.dev, React Compiler section), living. Rank 1. Backs: RB-19 (rollout approaches). [^compiler-incr]
- [Sharing State Between Components – React](https://react.dev/learn/sharing-state-between-components) — React team, living. Rank 1. Backs: RB-20. [^rd-sharing]
- [Managing State – React](https://react.dev/learn/managing-state) — React team, living. Rank 1. Backs: RB-20 (redundant state). [^rd-managing]
- [Passing Data Deeply with Context – React](https://react.dev/learn/passing-data-deeply-with-context) — React team, living. Rank 1. Backs: RB-21. [^rd-context]
- [useSyncExternalStore – React](https://react.dev/reference/react/useSyncExternalStore) — React team, living (page shows react@19.3). Rank 1. Backs: RB-22. [^rd-uses]
- [General | Redux (FAQ: When should I use Redux?)](https://redux.js.org/faq/general#when-should-i-use-redux) — Redux maintainers, living. Rank 1. Backs: RB-22. [^redux-faq]
- [Style Guide | Redux](https://redux.js.org/style-guide/) — Redux maintainers, living. Rank 1. Backs: RB-23. [^redux-style]
- [useShallow - Zustand Docs](https://zustand.docs.pmnd.rs/reference/hooks/use-shallow) — Zustand maintainers (pmndrs), living. Rank 1. Backs: RB-24. [^z-shallow]
- [@xstate/react | Stately](https://stately.ai/docs/xstate-react) — Stately, living (XState v5 stable). Rank 1. Backs: RB-24. [^xstate-react]
- [React integration · MobX](https://mobx.js.org/react-integration.html) — MobX maintainers, living. Rank 1. Backs: RB-25. [^mobx-react]
- [Does TanStack Query replace Redux, MobX or other global state managers?](https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state) — TanStack, living. Rank 1. Backs: RB-26. [^tq-client-state]
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: RB-27. [^tq-defaults]
- [Optimistic Updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates) — TanStack Query docs (v5 latest), living. Rank 1. Backs: RB-28. [^tq-optimistic]
- [RTK Query Overview](https://redux-toolkit.js.org/rtk-query/overview) — Redux Toolkit docs, living. Rank 1. Backs: RB-29 (one API slice per base URL). [^rtk-overview]
- [Automated Re-fetching](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: RB-29 (`'LIST'` IDs). [^rtk-refetching]
- [Mutations in Apollo Client](https://www.apollographql.com/docs/react/data/mutations) — Apollo GraphQL docs (Apollo Client v4 latest), living. Rank 1. Backs: RB-30. [^apollo-mutations]
- [Redux Toolkit Setup with Next.js | Redux](https://redux.js.org/usage/nextjs) — Redux maintainers, living. Rank 1. Backs: RB-31. [^redux-next]
- [Setup with Next.js - Zustand Docs](https://zustand.docs.pmnd.rs/learn/guides/nextjs) — Zustand maintainers (pmndrs), living. Rank 1. Backs: RB-31. [^z-next]
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: RB-32 to RB-35. [^tq-ssr]
- [Apollo Client support for the Next.js App Router (README)](https://github.com/apollographql/apollo-client-integrations/blob/%40apollo/client-integration-nextjs%400.14.5/packages/nextjs/README.md) — Apollo GraphQL, `@apollo/client-integration-nextjs` 0.14.5. Rank 1. Backs: RB-33. [^apollo-nextjs]
- [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data) — Next.js docs (v16.5.2, last updated 2026-10-14), living. Rank 1. Backs: RB-34. [^next-mutating]
- [How to use CSS-in-JS libraries](https://nextjs.org/docs/app/guides/css-in-js) — Vercel / Next.js, living. Rank 1. Backs: RB-36 (style registry). [^next-cssinjs]
- [Next.js integration](https://mui.com/material-ui/integrations/nextjs/) — MUI, living. Rank 1. Backs: RB-36 (`AppRouterCacheProvider`). [^mui-nextjs]
- [Accessibility](https://base-ui.com/react/overview/accessibility) — Base UI, living. Rank 1. Backs: RB-37. [^baseui-a11y]
- [Usage with Next.js](https://mantine.dev/guides/next/) — Mantine, living. Rank 1. Backs: RB-38. [^mantine-next]
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) — Tailwind Labs, living. Rank 1. Backs: RB-39. [^tw-utility]
- [Upgrade guide](https://tailwindcss.com/docs/upgrade-guide) — Tailwind Labs, living. Rank 1. Backs: RB-40. [^tw-upgrade]
- [Upgrade to v9](https://mui.com/material-ui/migration/upgrade-to-v9/) — MUI, living. Rank 1. Backs: RB-40. [^mui-v9]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel (Lee Robinson, VP of Developer Experience), 2024. Rank 4. Backs: RB-36 (providers as a separate Client Component). [^vercel-mistakes]
- [Practical React Query](https://tkdodo.eu/blog/practical-react-query) — Dominik Dorfmeister (TanStack Query maintainer), 2020, updated 2023-10-21. Rank 6. Backs: Lookup notes (query keys, copies of query data). [^tkdodo-practical]
- [Don't over useState](https://tkdodo.eu/blog/dont-over-use-state) — Dominik Dorfmeister (TkDodo), 2020. Rank 6. Backs: Lookup notes (a setter used only in an Effect). [^tkdodo-state]
- [Need easy way to update components · Discussion #790](https://github.com/shadcn-ui/ui/discussions/790) — shadcn/ui community, 2023–2026. Rank 6. Backs: Lookup notes (marking local changes). [^shadcn-790]
- [Solved: Tailwind properties missing in production](https://dev.to/utk09/solved-tailwind-properties-missing-in-production-1ghc) — Utkarsh Tiwari on DEV, 2024. Rank 6. Backs: Lookup notes (class names assembled at run time). [^devto-tw]

## Related
- `react/learning-path.md` — the order to read the docs behind these practices, and what they do not cover yet.
- `javascript/best-practices/browser-component-frameworks.md` — rules `JB-F1` to `JB-F9`, which this catalog links to instead of repeating.
- `react/core/react-19-apis-and-rules.md` — the Rules of React with their exact modal verbs.
- `nextjs/` — the App Router that the `app-router` practices assume.
- `react-hook-form/` — form state, which no practice here covers.
