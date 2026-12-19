---
schema: topic-index/v1
kind: subtopic
topic: react/core
last-updated: 2026-12-16
---

# React core

How React 19 (19.0 to 19.3) renders and updates components: the trigger, render and commit steps, state snapshots and batching, Effects, Suspense, Transitions and Actions, refs and DOM access, custom Hooks, streaming server rendering with hydration, the React Compiler, the API inventory with the Rules of React, and the upgrade from React 18. Not covered: Server Components and Server Functions, which are only named here (see `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`); where state belongs and state libraries (see `react/state-management/`); fetching libraries (see `react/data-fetching/`); form libraries (see `react-hook-form/`); class component refs, `createRef` and string refs; `renderToString`, `renderToStaticMarkup` and the less common server rendering options. There is no how-to for the upgrade, because the upgrade guide gives an order of work but no single check that proves it complete.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [render-commit-and-state.md](render-commit-and-state.md) | concept | Trigger, render, commit and paint; purity; state as a snapshot, the update queue and batching; keys and identity; Strict Mode's development double calls | verified |
| [effects.md](effects.md) | concept | What an Effect is for, setup, cleanup and `Object.is` dependencies, why object and function dependencies change every render (one probe), fetch races, and the cases that need no Effect | verified |
| [suspense-transitions-and-actions.md](suspense-transitions-and-actions.md) | concept | Suspense boundaries and what makes them wait, Transitions, Actions, form Actions, `useActionState`, `useOptimistic`, `use`; whether several Transitions render together, settled for two cases on 19.3.1 by a lab run | verified |
| [react-compiler.md](react-compiler.md) | concept | Build-time automatic memoization: Babel plugin order, the lint rule and skipped components, opt-out and incremental adoption; an open conflict on manual `useMemo`/`useCallback`/`memo`, with a lab run showing a skipped component where `memo` still mattered | verified |
| [react-19-apis-and-rules.md](react-19-apis-and-rules.md) | reference | The `react` and `react-dom` APIs listed for 19.3, what 19.0 to 19.3 each added, the Rules of React and of Hooks with their modal verbs | verified |
| [upgrade-react-18-to-19.md](upgrade-react-18-to-19.md) | reference | Order of work, install and codemod commands, removed and deprecated APIs with replacements, behaviour changes, TypeScript type changes | verified |
| [react-core-deep-dive.md](react-core-deep-dive.md) | deep-dive | The research run of 2026-12-16 end to end: mental model, the three phases, Effects, Suspense, Actions, Strict Mode, the compiler, the 18 to 19 changes, four misconceptions and the conflicts between sources; synthesized into the six docs above | verified |
| [refs-and-dom-access.md](refs-and-dom-access.md) | concept | `useRef` and the render rule, when React sets DOM refs, ref callbacks and their React 19 cleanup, `ref` as a prop, `useImperativeHandle`, DOM changes React does not expect; one open conflict on the future of the `null` call | verified |
| [custom-hooks.md](custom-hooks.md) | concept | What a custom Hook shares (logic) and does not share (state), the `use` prefix, when to extract one, lifecycle wrapper Hooks to avoid | verified |
| [hydration-and-streaming-ssr.md](hydration-and-streaming-ssr.md) | concept | The shell and Suspense boundaries while streaming, `hydrateRoot`, mismatches and `suppressHydrationWarning`, status codes, `prerender` and the 19.2 resume APIs; one open conflict on whether a mismatch is a warning or an error | verified |
| [server-rendering-apis-reference.md](server-rendering-apis-reference.md) | reference | `react-dom/server`, `react-dom/static` and `hydrateRoot` entry points: runtime, returns, options, and the release that added each | verified |
| [refs-hooks-and-hydration-deep-dive.md](refs-hooks-and-hydration-deep-dive.md) | deep-dive | The research run of 2026-12-16 on refs, custom Hooks, hydration and streaming server rendering: mechanisms, worked examples, four misconceptions and two open conflicts; synthesized into the four docs above | verified |

## References
- [React Reference Overview](https://react.dev/reference/react) — Meta and the React team, living. Backs: subtopic scope.
- `research/react/core-2026-12-16/` — the research run behind the first six docs: saved source pages, ledgers, the judge's verdicts and the probe.
- `research/react/refs-hooks-and-hydration-2026-12-16/` — the research run behind the refs, custom Hooks and server rendering docs: saved source pages, ledgers and the judge's verdict.

## Related
- `react/state-management/` — where state belongs, context and external stores.
- `react/data-fetching/` — server state and the libraries that hold it.
- `nextjs/rendering-and-routing/` — Server and Client Components, layouts and pages.
- `javascript/best-practices/browser-component-frameworks.md` — rules `JB-F1` (list keys), `JB-F5` and `JB-F6` (memoization, with and without the compiler), `JB-F7` (Effect fetch waterfalls).
- `javascript/async/event-loop-and-async-await.md` — the event loop under event handlers and Promises.
- `react-hook-form/` — form state and validation.
