---
schema: knowledge-doc/v1
type: reference
topic: react/state-management
status: verified
applies-to: ["React 19 (react.dev pages showing react@19.3, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "Jotai 3", "MobX 7 with mobx-react-lite", "XState 5 stable with @xstate/react (the XState v6 beta pages are marked as such)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, state-management, redux-toolkit, react-redux, zustand, jotai, mobx, xstate, selectors, atoms, observables, actors]
derived-from: [react/state-management/state-management-deep-dive.md]
ranked-sources: true
---

# React stores compared: Redux Toolkit, Zustand, Jotai, MobX, XState

## Summary
**TL;DR:** The five stores differ in how they hold state, and that decides what re-renders a component: one immutable store read through selectors (Redux Toolkit, Zustand), composable atoms tracked by dependency (Jotai) ✅[^z-compare], observables tracked by `observer` (MobX) ✅[^mobx-react], and actors that run state machines (XState) ✅[^xstate-actors]. Each project states its own rules and says when it fits; the tables below keep each statement's own wording of "must", "should" and "prefer".
**Use this when:** you pick a store for a React app, review code written for one of the five, or need the exact rule a project's docs state (store count, selector equality, where `observer` goes).
**Not this doc:** whether the value needs a store at all → `react/state-management/where-state-belongs.md`; a store in the Next.js App Router → `react/state-management/stores-with-server-components.md`.

## Scope
Five stores as their own docs described them on 2026-12-16, used from React 19 function components. Versions the pages name: the React reference shows react@19.3 ✅[^rd-uses]; the Jotai pages are the Jotai v3 documentation ✅[^jotai-docs]; the MobX site links "Migrating to MobX 7", and `observer` for function components comes from the `mobx-react-lite` package (`mobx-react` adds class component support) ✅[^mobx-readme][^mobx-react]; the `@xstate/react` and actors pages are marked "XState v5 stable" ✅[^xstate-react][^xstate-actors]; Zustand's `useShallow` page describes behaviour "since v5" ✅[^z-shallow]. The Redux pages name no version. Not covered: Valtio, Recoil, signals, data-fetching libraries (RTK Query, TanStack Query, SWR), and exact package versions.

Four terms, each with a plain-English picture and one line of code:

| Term | Plain English | In code |
|---|---|---|
| Selector | Asking a librarian for one page instead of the whole book: a function that picks the part of the store a component needs | `(state) => state.count` |
| Atom | One cell of a spreadsheet: a small unit of state that other cells can be computed from | `const priceAtom = atom(10)` |
| Observable | A value with a visitor's book: it records who read it and tells those readers when it changes | `myTimer.secondsPassed` read inside an `observer` component |
| Actor | A clerk with an inbox: it handles one message at a time and only the clerk changes its own records | `createActor(toggleMachine).start()` |

## Catalog
### How each store holds state and subscribes a component

| Store | State is held as | A component subscribes with | It re-renders when | Provider |
|---|---|---|---|---|
| Redux Toolkit with React-Redux | One immutable store ✅[^z-compare]; a standard Redux app should only have a single store instance, used by the whole application ✅[^redux-style] | The hooks `useSelector` and `useDispatch`, which the style guide prefers as the default way to interact with the store ✅[^redux-style] | A value it selects changes ✅[^z-compare] | Needed ✅[^z-compare]: the store should be passed to the tree through `<Provider>` or referenced indirectly through middleware such as thunks; ideally no app logic imports it directly ✅[^redux-style] |
| Zustand | One immutable store ✅[^z-compare] | The hook that `create` returns, which should take a selector function as its only argument ✅[^z-create] | A value it selects changes ✅[^z-compare]; the default equality check on a selector's result is `Object.is` ✅[^z-shallow] | Not needed ✅[^z-compare] |
| Jotai | Composable atoms ✅[^z-compare]; an atom config is an immutable object that holds no value, and the atom value exists in a store ✅[^jotai-atom] | `useAtom(anAtom)` or `useAtomValue(anAtom)` (`useSetAtom` does not subscribe) ✅[^jotai-atom]; `useAtom` is one of the four core categories the docs list (`atom`, `useAtom`, Store, `Provider`) ✅[^jotai-docs] | An atom it uses changes ✅[^z-compare] | Not needed ✅[^z-compare]: without a `Provider` an atom uses the default state ("provider-less mode"); a `Provider` provides state for a component subtree ✅[^jotai-provider] |
| MobX | Observable state, updated by actions that events invoke ✅[^mobx-readme] | The `observer` wrapper, which subscribes the component to the observables used during its rendering ✅[^mobx-react] | An observable it read while rendering changes; observables it can reach but does not read never cause a re-render ✅[^mobx-react] | Optional: using observables directly works, but it typically introduces module state, which might complicate unit testing, so MobX recommends React Context ✅[^mobx-react] |
| XState | An actor: a running state machine with internal state that only the actor itself can update ✅[^xstate-actors] | `useActor`, `useActorRef` or `useSelector` from `@xstate/react` ✅[^xstate-react] | `useActor` flushes each update from the machine to the component; with `useSelector`, it re-renders only when the selected value changes; `useActorRef` returns a static reference that does not re-render when the actor's state changes ✅[^xstate-react] | Optional: `createActorContext(logic)` returns a React Context object that creates an actor and makes it available through context ✅[^xstate-react] |

### Reading and writing, per store

| Store | API fact |
|---|---|
| Redux Toolkit | `configureStore` includes a middleware that catches mutations during development, and `createSlice` uses Immer so that state updates cannot accidentally mutate the real data ✅[^redux-style] |
| Zustand | `create` returns a React Hook with `setState`, `getState`, `getInitialState` and `subscribe` attached ✅[^z-create] |
| Zustand | `set` performs a shallow merge by default; `replace` set to `true` replaces the whole state; `set` merges only the top level, so nested objects must be copied with the spread syntax ✅[^z-create] |
| Zustand | `useShallow`, imported from `zustand/react/shallow`, returns a memoized version of a selector that uses a shallow comparison ✅[^z-shallow] |
| Jotai | A primitive atom is created from an initial value; a derived atom from a read function and an optional write function ✅[^jotai-atom] |
| Jotai | `get` in the read function tracks dependencies: once `get` is used for an atom, the read is re-evaluated whenever that atom's value changes; `get` in the write function is not tracked ✅[^jotai-atom] |
| Jotai | Primitive atoms are always writable; derived atoms are writable if the write function is specified ✅[^jotai-atom] |
| MobX | State is changed with a normal JavaScript assignment, and the reactivity system detects the change and propagates it to the computations and side effects that depend on it ✅[^mobx-readme] |
| MobX | `observer` automatically applies `memo`, so `observer` components never need to be wrapped in `memo` ✅[^mobx-react] |
| XState | Running a state machine makes it an actor, a process that receives and sends events; it processes one message at a time from an internal "mailbox" ✅[^xstate-actors] |
| XState | `useActor(actorLogic)` creates and starts an actor that runs for the lifetime of the component and returns `[snapshot, send, actorRef]`; `useMachine` is an alias for `useActor` ✅[^xstate-react] |
| XState | An actor's snapshot can be read synchronously with `actor.getSnapshot()` or subscribed to with `actor.subscribe(observer)`; exception: callback actors do not produce a snapshot with `.getSnapshot()` and do not emit values with `.subscribe()` ✅[^xstate-actors] |

### Rules each project states

"Strength" is the source's own wording.

| Store | Rule | Strength |
|---|---|---|
| Redux | Do not mutate state, in reducers or in any other application code ✅[^redux-style] | Priority A ("Essential"); "should always be avoided" |
| Redux | Reducers depend only on their `state` and `action` arguments; no asynchronous logic, no random values, no changes to variables outside the reducer ✅[^redux-style] | Priority A; "must not" |
| Redux | No non-serializable values (Promises, Symbols, Maps/Sets, functions, class instances) in state or actions; exception: an action that a middleware intercepts and stops before it reaches the reducers ✅[^redux-style] | Priority A; "avoid" |
| Redux | Only one Redux store per app ✅[^redux-style] | Priority A; "should only have" |
| Redux | Use Redux Toolkit for writing Redux logic ✅[^redux-style] | Priority B ("Strongly Recommended"); "you are not required to use RTK" |
| Redux | Keep the data in the store as minimal as possible and derive additional values from it as needed ✅[^redux-style] | "whenever possible" |
| Redux | Call `useSelector` many times, each retrieving a smaller amount of data, instead of one larger call that returns several results in an object, while keeping a balance of granularity: if a component needs all fields in a slice of the state, write one `useSelector` that returns that whole slice ✅[^redux-style] | "prefer" |
| Redux | Values that are "local" stay in the nearest UI component: the single-store principle does not mean every value in the app must be kept in the store ✅[^redux-style] | "should generally" |
| Redux | Most form state should not go in Redux ✅[^redux-style] (for form state see `react-hook-form/`) | "shouldn't" |
| Zustand | `set`, `get` and `store` are not called synchronously during initialization; they are safe only after the store has been created ✅[^z-create] | "must not" |
| Zustand | Treat objects stored in state as immutable: to update one, create a new object or a copy and set the state to it ✅[^z-create] | "should" |
| Jotai | An atom created in a render function needs `useMemo` or `useRef` for a stable reference; otherwise it can cause an infinite loop with `useAtom` ✅[^jotai-atom] | "is required" |
| MobX | Wrap in `observer` all components that read observable data: `observer` enhances only the component it wraps, not the components that component calls ✅[^mobx-react] | "usually all your components should" |
| MobX | Under server-side rendering, call `enableStaticRendering(true)` so that `observer` does not subscribe to the observables used ✅[^mobx-react] | "make sure to" |
| MobX | Do not replace the value of a context `Provider` with a different one; update the shared observable itself ✅[^mobx-react] | "we don't recommend ever" |
| XState | `useSelector` compares with strict reference equality (`===`) by default, so a selector that returns objects or arrays either returns the same reference or gets a shallow or deep comparator ✅[^xstate-react] | "should" |

### When each fits, in its own maintainers' words

| Store | Fits when | Named cost, limit or design note |
|---|---|---|
| Redux | Large amounts of application state needed in many places; state updated frequently; complex update logic; a medium or large codebase worked on by many people; a need to see how state is updated over time ✅[^redux-faq] | Not designed to be the shortest or fastest way to write code: more concepts to learn, more code to write, some indirection, and restrictions to follow ✅[^redux-faq] |
| Zustand | You want a simple module state, or you prefer Redux DevTools (as Jotai's comparison puts it) ✅[^jotai-compare] | Designed "module first, and context second" ✅[^jotai-compare] |
| Jotai | You need a replacement for `useState` plus `useContext`, code splitting is important, or you want to use Suspense ✅[^jotai-compare] | Designed "context first, and module second" ✅[^jotai-compare] |
| MobX | Its README says tracking all uses of your data at runtime means computations such as React components run only when strictly needed, with no need to optimize components by hand with memoization and selectors, and that MobX lets you manage application state outside of any UI framework ✅[^mobx-readme] | Works best when object references are passed down and their properties are read as late as possible, only inside the `observer` component that renders them ✅[^mobx-react] |
| XState | Behaviour depends on both the current state and an event: steps in a specific order; async work with loading, success, failure, cancellation or retry states; rules about which events are allowed (from the v6 beta docs) ✅[^xstate-choose] | When the behaviour is small and has few meaningful transitions, such as a menu that is only open or closed, local variables, functions or framework state are enough; when events update shared data without depending on a statechart, the same page points to `@xstate/store` ✅[^xstate-choose] |

## Lookup notes
- **Where the first table's classification comes from.** "One immutable store", "composable atoms", the render-optimization column and "provider needed" are from Zustand's comparison page, which describes Redux and Jotai as well as itself ✅[^z-compare]. The same page says the Recoil repository was archived in January 2025 and the library is no longer maintained ✅[^z-compare], which is why Recoil is out of scope.
- **XState version.** The Stately docs home leads with the XState v6 beta, whose APIs and behaviour may change before the stable release ✅[^stately-home]. The hook and actor facts above come from the v5 stable pages; only the "when it fits" row comes from a v6 beta page.
- **Selectors that return a new object or array.** Since Zustand v5, a selector that returns a new reference on every call triggers an infinite update loop, because the default equality check is `Object.is`; the fixes are `useShallow` or one selector per value ✅[^z-shallow]. A user who upgraded from v4 to v5 reported such a loop in code that had worked on v4, and a maintainer answered that v5 exposes errors that were hidden on v4 and that stable selector results matter because v5 uses `useSyncExternalStore` ✅[^z-2790]. The Redux form of the same mistake is rule `JB-F2` in `javascript/best-practices/browser-component-frameworks.md`; the worked loop is in `react/state-management/state-management-deep-dive.md` §4.2.
- **Read early or read late.** MobX contrasts its "read as late as possible" tip with react-redux, where it calls dereferencing early and passing primitives down good practice ✅[^mobx-react]. This does not conflict with the Redux rule about many small `useSelector` calls: each rule holds for its own library's way of subscribing.
- **"Provider not needed" is about a browser-only app.** On a server that renders for many users the picture changes; see `react/state-management/stores-with-server-components.md`.
- **Not every app needs one of these.** The Redux FAQ quotes the advice "don't use Redux until you have problems with vanilla React" ✅[^redux-faq].

## Takeaways
- Pick by state model first: one store with selectors, atoms, observables or a state machine; the re-render behaviour follows from it.
- In Redux and Zustand, make each selector return a primitive or a stored reference: in Zustand, one selector per value or `useShallow`; in Redux, several small `useSelector` calls, or one that returns a whole slice when the component needs all of its fields. [rule-candidate]
- In MobX, wrap every component that reads an observable in `observer` and read properties inside it. [rule-candidate]
- Use a state machine only when which events are allowed depends on the current state; a boolean does not need one.
- Keep form state and local values out of a global store.

## Verification status
- Verified: 79 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/state-management/state-management-deep-dive.md` — the deep dive this doc was distilled from (§2.2, §3.3 to §3.7, §5.2, §5.3, §6.2, §6.6, §6.8).
- [useSyncExternalStore – React](https://react.dev/reference/react/useSyncExternalStore) — React team, living (page shows react@19.3). Rank 1. Backs: Scope, React version. [^rd-uses]
- [Style Guide | Redux](https://redux.js.org/style-guide/) — Redux maintainers, living. Rank 1. Backs: Catalog, Redux rows of the first three tables. [^redux-style]
- [General | Redux (FAQ: When should I use Redux?)](https://redux.js.org/faq/general#when-should-i-use-redux) — Redux maintainers, living. Rank 1. Backs: Catalog, when Redux fits; Lookup notes. [^redux-faq]
- [create - Zustand Docs](https://zustand.docs.pmnd.rs/reference/apis/create) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Catalog, Zustand rows. [^z-create]
- [useShallow - Zustand Docs](https://zustand.docs.pmnd.rs/reference/hooks/use-shallow) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Scope, Catalog, Lookup notes. [^z-shallow]
- [Comparison - Zustand Docs](https://zustand.docs.pmnd.rs/learn/getting-started/comparison) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Summary, Catalog first table, Lookup notes. [^z-compare]
- [Documentation — Jotai](https://jotai.org/docs) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Scope, Jotai v3; Catalog, core exports. [^jotai-docs]
- [atom — Jotai](https://jotai.org/docs/core/atom) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Catalog, Jotai rows. [^jotai-atom]
- [Provider — Jotai](https://jotai.org/docs/core/provider) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Catalog, provider-less mode. [^jotai-provider]
- [Comparison — Jotai](https://jotai.org/docs/basics/comparison) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Catalog, when Zustand or Jotai fits. [^jotai-compare]
- [About MobX](https://mobx.js.org/README.html) — MobX maintainers, living. Rank 1. Backs: Scope, Catalog, MobX rows. [^mobx-readme]
- [React integration · MobX](https://mobx.js.org/react-integration.html) — MobX maintainers, living. Rank 1. Backs: Summary, Scope, Catalog, Lookup notes. [^mobx-react]
- [Stately & XState docs](https://stately.ai/docs) — Stately, living (read 2026-12-16). Rank 1. Backs: Lookup notes, XState version. [^stately-home]
- [@xstate/react | Stately](https://stately.ai/docs/xstate-react) — Stately, living (XState v5 stable). Rank 1. Backs: Scope, Catalog, XState rows. [^xstate-react]
- [Actors | Stately](https://stately.ai/docs/actors) — Stately, living (XState v5 stable). Rank 1. Backs: Summary, Scope, Catalog, XState rows. [^xstate-actors]
- [Choose XState | Stately](https://stately.ai/docs/xstate/v6/choose-xstate) — Stately, living (XState v6 beta docs). Rank 1. Backs: Catalog, when XState fits. [^xstate-choose]
- [Infinite loop error with V5 · pmndrs/zustand Discussion #2790](https://github.com/pmndrs/zustand/discussions/2790) — Zustand maintainers and users, 2024. Rank 6. Backs: Lookup notes. [^z-2790]

## Related
- `react/state-management/where-state-belongs.md` — whether a value needs a store at all.
- `react/state-management/stores-with-server-components.md` — a store per request in the Next.js App Router.
- `javascript/best-practices/browser-component-frameworks.md` — rule `JB-F2` (Redux selector returning a new object).
- `performance/code-review/problem-classes-web-and-mobile-clients.md` — problem class `broad-store-subscription`.
- `react-hook-form/` — form state.
