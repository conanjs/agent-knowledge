# Research plan: refs, custom Hooks, hydration and streaming in React 19

Requested by V on 2026-12-16 (tracker item T-33hcp5, gaps of the `react/` topic). React version: 19.3.1 (npm `latest` on 2026-12-16).

## Question

How do refs and DOM access, custom Hooks, and hydration with streaming server rendering work in React 19 (19.0 to 19.3), which rules must a user follow for each, and what goes wrong when the common beliefs about them are acted on?

The three areas are the gaps that `knowledge/react/learning-path.md` lists under "React core": "Refs and DOM access; custom Hooks; ... streaming server rendering, hydration and the 19.2 resume APIs".

## Sub-questions per profile

### `taxonomy`
Define the terms, the entry point (`react`, `react-dom/client`, `react-dom/server`, `react-dom/static`) and the React version of each, and how they relate:
- refs: ref object (`{ current }`), `useRef`, ref callback and its cleanup function, `ref` as a prop of a function component (19.0), `forwardRef` and its status (legacy API, deprecation announced for a future version), imperative handle (`useImperativeHandle`);
- custom Hooks: what a custom Hook is versus a plain function, the `use` prefix;
- server rendering: hydration, hydration mismatch and recoverable error, the shell, streaming, a Suspense boundary's fallback while streaming, bootstrap scripts, prerender (static generation), postponed state, resume (`resume`, `resumeToPipeableStream`, `resumeAndPrerender`, `resumeAndPrerenderToNodeStream`) and the Web Streams versus Node.js streams variants.
Match the terms the knowledge base already uses: "ref callback", "Effect", "custom Hook", "hydration", "Suspense boundary", "Transition".

### `ground-truth`
The exact behaviour and rules, with their modal verbs, from the reference pages:
- when React sets and clears `ref.current` (commit), the rule on reading or writing `ref.current` during render and its exception (lazy initialization), when a ref callback runs and when its cleanup runs, what a ref callback may return, `ref` as a prop in 19, `useImperativeHandle` parameters and dependencies;
- `hydrateRoot`: signature and options (`onRecoverableError`, `onCaughtError`, `onUncaughtError`, `identifierPrefix`), what React does on a hydration mismatch in 19 and what it logs, the exact scope of `suppressHydrationWarning`, the two-pass pattern for content that differs on purpose;
- `renderToReadableStream` / `renderToPipeableStream`: parameters, the callbacks and `allReady`, how a shell error and an error inside a Suspense boundary are handled, status codes, aborting and timeouts;
- `prerender` / `prerenderToNodeStream` and the 19.2 resume APIs: inputs, what they return (`prelude`, `postponed`), which runtime each needs.

### `practitioner`
How the APIs are used in practice: when a ref and when state; managing a list of refs with a ref callback; focusing, scrolling and measuring; exposing a narrow imperative handle and when not to; when to extract a custom Hook, what to name it, passing event handlers to it, Hooks to avoid (lifecycle wrappers such as `useMount`); setting up streaming with a shell and Suspense boundaries, choosing a status code, rendering client-only content without a mismatch.

### `pitfall`
The misconceptions V named, each with the source that refutes it and the harm of acting on it:
1. "a ref is just a mutable variable I can read during render";
2. "two components using the same custom Hook share its state";
3. "hydration mismatches are only warnings" / "`suppressHydrationWarning` fixes them everywhere";
4. "`forwardRef` is still required in 19".
Plus other recorded failures: changing DOM that React manages (removing nodes), mismatches from `Date`, random values, `typeof window` checks or browser extensions, an implicit return from a ref callback, overusing `useImperativeHandle`.

## Out of scope, and what to link instead

| Not covered here | Covered by (link, do not repeat) |
|---|---|
| Render and commit, state snapshots, Strict Mode double calls (including the double-invoked ref callback) | `knowledge/react/core/render-commit-and-state.md` |
| Effects, cleanup, dependencies, `useEffectEvent` beyond its use in a custom Hook | `knowledge/react/core/effects.md` |
| Suspense, Transitions and Actions on the client | `knowledge/react/core/suspense-transitions-and-actions.md` |
| The 19.3 API inventory and Rules of Hooks | `knowledge/react/core/react-19-apis-and-rules.md` |
| The 18 to 19 changes already tabled: `forwardRef` replaced by `ref` as a prop, ref callback cleanup, `useRef` requires an argument, `ReactDOM.hydrate` removed | `knowledge/react/core/upgrade-react-18-to-19.md` |
| React Compiler and custom Hooks under `"use memo"` | `knowledge/react/core/react-compiler.md` |
| Server Components, Server Functions, streaming and hydration in Next.js | `knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md`, `knowledge/nextjs/rendering-and-routing/server-and-client-components.md` |
| Hydrating client caches and stores (`HydrationBoundary`, `getServerSnapshot`, a store per request) | `knowledge/react/data-fetching/client-cache-with-nextjs-app-router.md`, `knowledge/react/state-management/stores-with-server-components.md` |
| `'use client'` placement and hydration cost | `knowledge/javascript/best-practices/browser-component-frameworks.md` (`JB-F9`), `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` |
| The DOM itself (nodes, focus, scrolling, events) | `knowledge/javascript/` (browser subtopics) |
| Class component refs, `createRef`, string refs, `renderToString` / `renderToStaticMarkup` in depth, `<Activity>`, `<ViewTransition>`, `useDeferredValue`, React Native | not covered |

## Settings

- `topic:` `react/core`
- `MODE:` `full-verified`
- `CAP:` 4 sources per profile
- Seeds (candidates; each worker confirms its own):
  - `taxonomy`: https://react.dev/reference/react-dom/static ; the React 19.2 release post on react.dev/blog (the worker finds its URL) for the `prerender` and resume APIs
  - `ground-truth`: https://react.dev/learn/referencing-values-with-refs , https://react.dev/learn/manipulating-the-dom-with-refs , https://react.dev/reference/react-dom/client/hydrateRoot , https://react.dev/reference/react-dom/server/renderToReadableStream
  - `practitioner`: https://react.dev/learn/reusing-logic-with-custom-hooks , https://react.dev/reference/react/useImperativeHandle
  - `pitfall`: https://react.dev/reference/react/useRef (its Pitfall boxes refute misconception 1)
  - With 4 seeds, `ground-truth` is at its cap: `renderToPipeableStream` and the `resume` reference pages are reached through the taxonomy and pitfall sources or replace a seed only if the worker judges them more needed.
- Rate limits: other sessions fetch at the same time; each worker is told to back off on a rate limit (wait, then retry once or twice) rather than retry hard.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers at cap 4, about 135k each | about 540k |
| Judge, round 1, at most 80 claims at about 2,600 per claim | about 210k |
| Up to 2 patch rounds, about 210k each (only if round 1 fails) | 0 to 420k |
| Orchestrator (reading passages, writing, checks) | about 150k |
| Total | about 900k with one judge round; about 1.3M in the worst case |

The doc covers three areas in at most 80 checked claims, so each area gets roughly 25: the doc keeps to rules, mechanisms and the four misconceptions, and links the rest.
