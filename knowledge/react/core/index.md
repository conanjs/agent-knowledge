---
schema: topic-index/v1
kind: subtopic
topic: react/core
last-updated: 2026-12-16
---

# React core

How React 19 (19.0 to 19.3) renders and updates components on the client: the trigger, render and commit steps, state snapshots and batching, Effects, Suspense, Transitions and Actions, the React Compiler, the API inventory with the Rules of React, and the upgrade from React 18. Not covered: Server Components and Server Functions, which are only named here (see `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`); where state belongs and state libraries (see `react/state-management/`); fetching libraries (see `react/data-fetching/`); form libraries (see `react-hook-form/`); streaming server rendering and hydration. There is no how-to for the upgrade, because the upgrade guide gives an order of work but no single check that proves it complete.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [render-commit-and-state.md](render-commit-and-state.md) | concept | Trigger, render, commit and paint; purity; state as a snapshot, the update queue and batching; keys and identity; Strict Mode's development double calls | verified |
| [effects.md](effects.md) | concept | What an Effect is for, setup, cleanup and `Object.is` dependencies, why object and function dependencies change every render (one probe), fetch races, and the cases that need no Effect | verified |
| [suspense-transitions-and-actions.md](suspense-transitions-and-actions.md) | concept | Suspense boundaries and what makes them wait, Transitions, Actions, form Actions, `useActionState`, `useOptimistic`, `use`; one open conflict on whether several Transitions render together | verified |
| [react-compiler.md](react-compiler.md) | concept | Build-time automatic memoization: Babel plugin order, the lint rule and skipped components, opt-out and incremental adoption; one open conflict on manual `useMemo`/`useCallback`/`memo` | verified |
| [react-19-apis-and-rules.md](react-19-apis-and-rules.md) | reference | The `react` and `react-dom` APIs listed for 19.3, what 19.0 to 19.3 each added, the Rules of React and of Hooks with their modal verbs | verified |
| [upgrade-react-18-to-19.md](upgrade-react-18-to-19.md) | reference | Order of work, install and codemod commands, removed and deprecated APIs with replacements, behaviour changes, TypeScript type changes | verified |
| [react-core-deep-dive.md](react-core-deep-dive.md) | deep-dive | The research run of 2026-12-16 end to end: mental model, the three phases, Effects, Suspense, Actions, Strict Mode, the compiler, the 18 to 19 changes, four misconceptions and the conflicts between sources; synthesized into the six docs above | verified |

## References
- [React Reference Overview](https://react.dev/reference/react) — Meta and the React team, living. Backs: subtopic scope.
- `research/react/core-2026-12-16/` — the research run behind these docs: saved source pages, ledgers, the judge's verdicts and the probe.

## Related
- `react/state-management/` — where state belongs, context and external stores.
- `react/data-fetching/` — server state and the libraries that hold it.
- `nextjs/rendering-and-routing/` — Server and Client Components, layouts and pages.
- `javascript/best-practices/browser-component-frameworks.md` — rules `JB-F1` (list keys), `JB-F5` and `JB-F6` (memoization, with and without the compiler), `JB-F7` (Effect fetch waterfalls).
- `javascript/async/event-loop-and-async-await.md` — the event loop under event handlers and Promises.
- `react-hook-form/` — form state and validation.
