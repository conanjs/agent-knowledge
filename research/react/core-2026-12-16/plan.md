# Research plan: React 19 core, how it renders and updates

- Requested: 2026-12-16 by V. React current stable: 19.3.1 (npm `latest` on 2026-12-16).
- Run folder: `research/react/core-2026-12-16`
- Doc topic: `react/core` (folder exists, empty index)
- MODE: `full-verified`. CAP: 4 sources per profile.

## Question

How does React 19 render and update a UI? Covers components and purity, the render and commit phases, state as a snapshot and batching, the Rules of Hooks, effects (and when not to use one), Suspense and transitions, `use`, Actions (`useActionState`, `useOptimistic`, form actions), the React Compiler and StrictMode. Also: what changed from React 18 to 19 (upgrade notes, removed APIs), and what the 19.1, 19.2 and 19.3 minors added. Server Components and Server Functions appear only as far as react.dev defines the terms.

## Sub-questions per profile

- **taxonomy**: Which terms does react.dev use, and what does each mean? It must find the official names and one-line definitions for render, commit, component purity, state snapshot, batching, Hook, effect, Suspense boundary, transition, Action, `use`, React Compiler, StrictMode, and the react.dev definitions of Server Component and Server Function. It must also give the API inventory of the `react` package in 19.x (Hooks, components, APIs) and which minor added each new one (19.1, 19.2, 19.3).
- **ground-truth**: What do the official sources state as the mechanism and the rules? It must find: what triggers a render, how render and commit run, and what React changes in the DOM; state as a snapshot, the update queue, and automatic batching; the Rules of React (pure components, Rules of Hooks, props and state immutable); effect setup and cleanup, and the dependency array; how Suspense and `startTransition`/`useTransition` behave; the contracts of `use`, `useActionState`, `useOptimistic` and `<form action>`; what StrictMode double-invokes in development; the React 19 breaking changes and the upgrade steps from 18 to 19 (removed APIs, ref as a prop, ref cleanup functions, `<Context>` as a provider); and what each 19.1–19.3 release changed (react.dev blog or facebook/react GitHub releases).
- **practitioner**: How should you apply this in real code? It must find react.dev's guidance on when an effect is not needed (derived state, event handlers, resetting state with a `key`, fetching), how the React Compiler is installed and adopted incrementally and what it needs from code, and worked examples with real inputs and outputs (a form with an Action and an optimistic update, a transition that keeps old UI visible, a Suspense fallback).
- **pitfall**: What goes wrong, and which beliefs are false? It must find sources, with what breaks when you act on each belief, for these misconceptions: "`useEffect` is the place for data fetching and derived state"; "memoize everything with `useMemo`/`useCallback`" (and what the React Compiler changes); "setState updates the variable immediately"; "keys are only for lists / index keys are fine". Also: stale closures in effects, missing or lying dependency arrays, mutating state, conditional Hook calls, and effects that run twice under StrictMode.

## Out of scope

- Server Components and Server Functions in depth, `'use client'`/`'use server'` boundaries, streaming SSR and hydration: the sibling Next.js run (`knowledge/nextjs/rendering-and-routing/`, `knowledge/nextjs/data-and-caching/`).
- State-management libraries and Context-at-scale (`knowledge/react/state-management/`), fetching and caching libraries (`knowledge/react/data-fetching/`), UI libraries (`knowledge/react/ui-libraries/`), forms libraries (`knowledge/react-hook-form/`), React Native, class components beyond upgrade notes.
- The JavaScript language and event loop.

## Already in the knowledge base (link, do not repeat)

- `knowledge/javascript/best-practices/browser-component-frameworks.md`: list keys (`JB-F1`), context value memoization (`JB-F4`), the 1 ms `useMemo` threshold (`JB-F5`), the React Compiler and manual memoization (`JB-F6`), effect fetch waterfalls (`JB-F7`), `lazy` (`JB-F8`). The doc explains the mechanism behind these rules and links to that catalog for the rules themselves.
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md`: hydration, unstable list identity, broad subscriptions.
- `knowledge/javascript/async/event-loop-and-async-await.md` and `knowledge/javascript/browser/index.md`: event loop, DOM, events.
- `knowledge/js-runtime/index.md`: V8 and Node.js runtime.
- `knowledge/react-hook-form/index.md`: forms with react-hook-form.
- `knowledge/nextjs/index.md`: sibling run, Server Components and Server Functions in Next.js.

## Seeds (workers confirm each)

- taxonomy: https://react.dev/reference/react
- ground-truth: https://react.dev/learn/render-and-commit , https://react.dev/reference/rules , https://react.dev/blog/2024/12/05/react-19 , https://react.dev/blog/2024/04/25/react-19-upgrade-guide ; also look for the 19.1/19.2/19.3 posts on react.dev/blog or the facebook/react GitHub releases.
- practitioner: https://react.dev/learn/you-might-not-need-an-effect , https://react.dev/learn/react-compiler
- pitfall: none given.

Workers back off on rate limits (eight other sessions fetch at the same time) and do not retry hard.

## Scope risk

The question has eleven areas, and one doc holds at most 80 ✅ claims (about 7 per area). Priority if claims run short: render/commit, state snapshot and batching, Rules of React and Hooks, effects, the 18 to 19 changes; then Actions, Suspense and transitions, `use`, the Compiler, StrictMode; minor-release additions last. What does not fit is listed in the report as not covered.

## Probes

React behaviour probes need `react` and `react-dom` installed in the `node24` runtime. If the harness has no package access, the doc has no probes and rests on react.dev text alone.

## Token estimate

- 4 workers at about 135k each (CAP 4): about 540k.
- Judge: about 2,600 tokens per claim, 80 claims: about 210k per round; 1 round expected, up to 3 rounds (2 patch rounds) at worst: 210k to 630k.
- Orchestrator (reading passages, writing, patching): about 200k.
- Total: about 950k expected, about 1.4M at worst.
