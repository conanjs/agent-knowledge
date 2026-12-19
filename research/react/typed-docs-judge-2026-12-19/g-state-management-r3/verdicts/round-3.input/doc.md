# Joined judge input: 3 typed docs of knowledge/react/ (round 3)

This file joins 3 `knowledge-doc/v1` docs so that one judge can check the added claims left unsampled by rounds 1 and 2 (round 3); each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. `claims.json` lists the claims to ground, each with its doc.


## [D1] React stores compared: Redux Toolkit, Zustand, Jotai, MobX, XState
Doc D1: `knowledge/react/state-management/stores-compared.md` · type: reference · status: verified · applies-to: ["React 19 (react.dev pages showing react@19.3, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "Jotai 3", "MobX 7 with mobx-react-lite", "XState 5 stable with @xstate/react (the XState v6 beta pages are marked as such)"]

## [D1] Summary
**TL;DR:** The five stores differ in how they hold state, and that decides what re-renders a component: one immutable store read through selectors (Redux Toolkit, Zustand), composable atoms tracked by dependency (Jotai) ✅[^D1-z-compare], observables tracked by `observer` (MobX) ✅[^D1-mobx-react], and actors that run state machines (XState) ✅[^D1-xstate-actors]. Each project states its own rules and says when it fits; the tables below keep each statement's own wording of "must", "should" and "prefer".
**Use this when:** you pick a store for a React app, review code written for one of the five, or need the exact rule a project's docs state (store count, selector equality, where `observer` goes).
**Not this doc:** whether the value needs a store at all → `react/state-management/where-state-belongs.md`; a store in the Next.js App Router → `react/state-management/stores-with-server-components.md`.

## [D1] Scope
Five stores as their own docs described them on 2026-12-16, used from React 19 function components. Versions the pages name: the React reference shows react@19.3 ✅[^D1-rd-uses]; the Jotai pages are the Jotai v3 documentation ✅[^D1-jotai-docs]; the MobX site links "Migrating to MobX 7", and `observer` for function components comes from the `mobx-react-lite` package (`mobx-react` adds class component support) ✅[^D1-mobx-readme][^D1-mobx-react]; the `@xstate/react` and actors pages are marked "XState v5 stable" ✅[^D1-xstate-react][^D1-xstate-actors]; the Zustand pages describe behaviour "since v5" ✅[^D1-z-shallow]. The Redux pages name no version. Not covered: Valtio, Recoil, signals, data-fetching libraries (RTK Query, TanStack Query, SWR), and exact package versions.

Four terms, each with a plain-English picture and one line of code:

| Term | Plain English | In code |
|---|---|---|
| Selector | Asking a librarian for one page instead of the whole book: a function that picks the part of the store a component needs | `(state) => state.count` |
| Atom | One cell of a spreadsheet: a small unit of state that other cells can be computed from | `const priceAtom = atom(10)` |
| Observable | A value with a visitor's book: it records who read it and tells those readers when it changes | `myTimer.secondsPassed` read inside an `observer` component |
| Actor | A clerk with an inbox: it handles one message at a time and only the clerk changes its own records | `createActor(toggleMachine).start()` |

## [D1] Catalog
### How each store holds state and subscribes a component

| Store | State is held as | A component subscribes with | It re-renders when | Provider |
|---|---|---|---|---|
| Redux Toolkit with React-Redux | One immutable store ✅[^D1-z-compare]; a standard Redux app should only have a single store instance, used by the whole application ✅[^D1-redux-style] | The hooks `useSelector` and `useDispatch`, which the style guide prefers as the default way to interact with the store ✅[^D1-redux-style] | A value it selects changes ✅[^D1-z-compare] | Needed ✅[^D1-z-compare]: the store should be passed to the tree through `<Provider>` or referenced indirectly through middleware such as thunks; ideally no app logic imports it directly ✅[^D1-redux-style] |
| Zustand | One immutable store ✅[^D1-z-compare] | The hook that `create` returns, which should take a selector function as its only argument ✅[^D1-z-create] | A value it selects changes ✅[^D1-z-compare]; the default equality check on a selector's result is `Object.is` ✅[^D1-z-shallow] | Not needed ✅[^D1-z-compare] |
| Jotai | Composable atoms ✅[^D1-z-compare]; an atom config is an immutable object that holds no value, and the atom value exists in a store ✅[^D1-jotai-atom] | Using the atom in the component; `useAtom` is one of the four core categories the docs list (`atom`, `useAtom`, Store, `Provider`) ✅[^D1-jotai-docs] | An atom it uses changes ✅[^D1-z-compare] | Not needed ✅[^D1-z-compare]: without a `Provider` an atom uses the default state ("provider-less mode"); a `Provider` provides state for a component subtree ✅[^D1-jotai-provider] |
| MobX | Observable state, updated by actions that events invoke ✅[^D1-mobx-readme] | The `observer` wrapper, which subscribes the component to the observables used during its rendering ✅[^D1-mobx-react] | An observable it read while rendering changes; observables it can reach but does not read never cause a re-render ✅[^D1-mobx-react] | Optional: using observables directly works, but it typically introduces module state, which might complicate unit testing, so MobX recommends React Context ✅[^D1-mobx-react] |
| XState | An actor: a running state machine with internal state that only the actor itself can update ✅[^D1-xstate-actors] | `useActor`, `useActorRef` or `useSelector` from `@xstate/react` ✅[^D1-xstate-react] | `useActor` flushes each update from the machine to the component; with `useSelector`, it re-renders only when the selected value changes; `useActorRef` returns a static reference that does not re-render when the actor's state changes ✅[^D1-xstate-react] | Optional: `createActorContext(logic)` returns a React Context object that creates an actor and makes it available through context ✅[^D1-xstate-react] |

### Reading and writing, per store

| Store | API fact |
|---|---|
| Redux Toolkit | `configureStore` includes a middleware that catches mutations during development, and `createSlice` uses Immer so that state updates cannot accidentally mutate the real data ✅[^D1-redux-style] |
| Zustand | `create` returns a React Hook with `setState`, `getState`, `getInitialState` and `subscribe` attached ✅[^D1-z-create] |
| Zustand | `set` performs a shallow merge by default; `replace` set to `true` replaces the whole state; `set` merges only the top level, so nested objects must be copied with the spread syntax ✅[^D1-z-create] |
| Zustand | `useShallow`, imported from `zustand/react/shallow`, returns a memoized version of a selector that uses a shallow comparison ✅[^D1-z-shallow] |
| Jotai | A primitive atom is created from an initial value; a derived atom from a read function and an optional write function ✅[^D1-jotai-atom] |
| Jotai | `get` in the read function tracks dependencies: once `get` is used for an atom, the read is re-evaluated whenever that atom's value changes; `get` in the write function is not tracked ✅[^D1-jotai-atom] |
| Jotai | Primitive atoms are always writable; derived atoms are writable if the write function is specified ✅[^D1-jotai-atom] |
| MobX | State is changed with a normal JavaScript assignment, and the reactivity system detects the change and propagates it to the computations and side effects that depend on it ✅[^D1-mobx-readme] |
| MobX | `observer` automatically applies `memo`, so `observer` components never need to be wrapped in `memo` ✅[^D1-mobx-react] |
| XState | Running a state machine makes it an actor, a process that receives and sends events; it processes one message at a time from an internal "mailbox" ✅[^D1-xstate-actors] |
| XState | `useActor(actorLogic)` creates and starts an actor that runs for the lifetime of the component and returns `[snapshot, send, actorRef]`; `useMachine` is an alias for `useActor` ✅[^D1-xstate-react] |
| XState | An actor's snapshot can be read synchronously with `actor.getSnapshot()` or subscribed to with `actor.subscribe(observer)` ✅[^D1-xstate-actors] |

### Rules each project states

"Strength" is the source's own wording.

| Store | Rule | Strength |
|---|---|---|
| Redux | Do not mutate state, in reducers or in any other application code ✅[^D1-redux-style] | Priority A ("Essential"); "should always be avoided" |
| Redux | Reducers depend only on their `state` and `action` arguments; no asynchronous logic, no random values, no changes to variables outside the reducer ✅[^D1-redux-style] | Priority A; "must not" |
| Redux | No non-serializable values (Promises, Symbols, Maps/Sets, functions, class instances) in state or actions; exception: an action that a middleware intercepts and stops before it reaches the reducers ✅[^D1-redux-style] | Priority A; "avoid" |
| Redux | Only one Redux store per app ✅[^D1-redux-style] | Priority A; "should only have" |
| Redux | Use Redux Toolkit for writing Redux logic ✅[^D1-redux-style] | Priority B ("Strongly Recommended"); "you are not required to use RTK" |
| Redux | Keep the data in the store as minimal as possible and derive additional values from it as needed ✅[^D1-redux-style] | "whenever possible" |
| Redux | Call `useSelector` many times, each retrieving a smaller amount of data, instead of one larger call that returns several results in an object, while keeping a balance of granularity: if a component needs all fields in a slice of the state, write one `useSelector` that returns that whole slice ✅[^D1-redux-style] | "prefer" |
| Redux | Values that are "local" stay in the nearest UI component: the single-store principle does not mean every value in the app must be kept in the store ✅[^D1-redux-style] | "should generally" |
| Redux | Most form state should not go in Redux ✅[^D1-redux-style] (for form state see `react-hook-form/`) | "shouldn't" |
| Zustand | `set`, `get` and `store` are not called synchronously during initialization; they are safe only after the store has been created ✅[^D1-z-create] | "must not" |
| Zustand | Treat objects stored in state as immutable: to update one, create a new object or a copy and set the state to it ✅[^D1-z-create] | "should" |
| Jotai | An atom created in a render function needs `useMemo` or `useRef` for a stable reference; otherwise it can cause an infinite loop with `useAtom` ✅[^D1-jotai-atom] | "is required" |
| MobX | Wrap in `observer` all components that read observable data: `observer` enhances only the component it wraps, not the components that component calls ✅[^D1-mobx-react] | "usually all your components should" |
| MobX | Under server-side rendering, call `enableStaticRendering(true)` so that `observer` does not subscribe to the observables used ✅[^D1-mobx-react] | "make sure to" |
| MobX | Do not replace the value of a context `Provider` with a different one; update the shared observable itself ✅[^D1-mobx-react] | "we don't recommend ever" |
| XState | `useSelector` compares with strict reference equality (`===`) by default, so a selector that returns objects or arrays either returns the same reference or gets a shallow or deep comparator ✅[^D1-xstate-react] | "should" |

### When each fits, in its own maintainers' words

| Store | Fits when | Named cost, limit or design note |
|---|---|---|
| Redux | Large amounts of application state needed in many places; state updated frequently; complex update logic; a medium or large codebase worked on by many people; a need to see how state is updated over time ✅[^D1-redux-faq] | Not designed to be the shortest or fastest way to write code: more concepts to learn, more code to write, some indirection, and restrictions to follow ✅[^D1-redux-faq] |
| Zustand | You want a simple module state, or you prefer Redux DevTools (as Jotai's comparison puts it) ✅[^D1-jotai-compare] | Designed "module first, and context second" ✅[^D1-jotai-compare] |
| Jotai | You need a replacement for `useState` plus `useContext`, code splitting is important, or you want to use Suspense ✅[^D1-jotai-compare] | Designed "context first, and module second" ✅[^D1-jotai-compare] |
| MobX | Its README says tracking all uses of your data at runtime means computations such as React components run only when strictly needed, with no need to optimize components by hand with memoization and selectors, and that MobX lets you manage application state outside of any UI framework ✅[^D1-mobx-readme] | Works best when object references are passed down and their properties are read as late as possible, only inside the `observer` component that renders them ✅[^D1-mobx-react] |
| XState | Behaviour depends on both the current state and an event: steps in a specific order; async work with loading, success, failure, cancellation or retry states; rules about which events are allowed (from the v6 beta docs) ✅[^D1-xstate-choose] | When the behaviour is small and has few meaningful transitions, such as a menu that is only open or closed, local variables, functions or framework state are enough; when events update shared data without depending on a statechart, the same page points to `@xstate/store` ✅[^D1-xstate-choose] |

## [D1] Lookup notes
- **Where the first table's classification comes from.** "One immutable store", "composable atoms", the render-optimization column and "provider needed" are from Zustand's comparison page, which describes Redux and Jotai as well as itself ✅[^D1-z-compare]. The same page says the Recoil repository was archived in January 2025 and the library is no longer maintained ✅[^D1-z-compare], which is why Recoil is out of scope.
- **XState version.** The Stately docs home leads with the XState v6 beta, whose APIs and behaviour may change before the stable release ✅[^D1-stately-home]. The hook and actor facts above come from the v5 stable pages; only the "when it fits" row comes from a v6 beta page.
- **Selectors that return a new object or array.** Since Zustand v5, a selector that returns a new reference on every call triggers an infinite update loop, because the default equality check is `Object.is`; the fixes are `useShallow` or one selector per value ✅[^D1-z-shallow]. A user who upgraded from v4 to v5 reported such a loop in code that had worked on v4, and a maintainer answered that v5 exposes errors that were hidden on v4 and that stable selector results matter because v5 uses `useSyncExternalStore` ✅[^D1-z-2790]. The Redux form of the same mistake is rule `JB-F2` in `javascript/best-practices/browser-component-frameworks.md`; the worked loop is in `react/state-management/state-management-deep-dive.md` §4.2.
- **Read early or read late.** MobX contrasts its "read as late as possible" tip with react-redux, where it calls dereferencing early and passing primitives down good practice ✅[^D1-mobx-react]. This does not conflict with the Redux rule about many small `useSelector` calls: each rule holds for its own library's way of subscribing.
- **"Provider not needed" is about a browser-only app.** On a server that renders for many users the picture changes; see `react/state-management/stores-with-server-components.md`.
- **Not every app needs one of these.** The Redux FAQ quotes the advice "don't use Redux until you have problems with vanilla React" ✅[^D1-redux-faq].

## [D1] Takeaways
- Pick by state model first: one store with selectors, atoms, observables or a state machine; the re-render behaviour follows from it.
- In Redux and Zustand, make each selector return a primitive or a stored reference: in Zustand, one selector per value or `useShallow`; in Redux, several small `useSelector` calls, or one that returns a whole slice when the component needs all of its fields. [rule-candidate]
- In MobX, wrap every component that reads an observable in `observer` and read properties inside it. [rule-candidate]
- Use a state machine only when which events are allowed depends on the current state; a boolean does not need one.
- Keep form state and local values out of a global store.

## [D1] Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] Client stores in the Next.js App Router: one store per request
Doc D2: `knowledge/react/state-management/stores-with-server-components.md` · type: concept · status: verified · applies-to: ["Next.js App Router (the Redux and Zustand setup guides, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org; the pages name no version)", "Zustand 5", "React 19", "Node.js 24.22.1 (probe)"]

## [D2] Summary
**TL;DR:** A Next.js server can handle several requests at the same time, so the Redux guide says the store should be created per request and not shared across requests, and React Server Components (RSC) should not read or write it ✅[^D2-redux-next]. Both the Redux and the Zustand guide create the store inside a Client Component with a `useState` initializer and pass it down through context ✅[^D2-redux-next][^D2-z-next]. A store defined at the top of a module lives as long as the server process; Zustand's guide calls it safe only as long as nothing writes to it on the server ✅[^D2-z-next].
**Use this when:** you add Redux Toolkit or Zustand to an App Router app, review a `const store = …` at the top of a module that server code imports, or debug a hydration error that involves store state.
**Not this doc:** whether the value needs a store at all → `react/state-management/where-state-belongs.md`; how the stores differ → `react/state-management/stores-compared.md`; Server and Client Components themselves → `nextjs/rendering-and-routing/`.

## [D2] Problem
In a single-page application (SPA) the store is a module-level variable and that is fine: SPAs do not execute on the server and can define stores as global variables ✅[^D2-redux-next]. In the App Router the same line runs on a server. Global variables such as the Redux store are shared across requests, so the store could be contaminated with data from other requests ✅[^D2-redux-next]; if anything writes to a module-level Zustand store on the server, the next request, possibly from another user, sees that state ✅[^D2-z-next]. Marking the module `'use client'` does not make it browser-only, because Client Components are also rendered on the server and import the same module there ✅[^D2-z-next].

## [D2] Mental model
**Analogy:** a restaurant kitchen. A whiteboard on the kitchen wall is seen by every waiter serving every table: an order written there for table 4 is read by the waiter of table 7. An order pad is handed out per table and thrown away when the table leaves. A module-level store on a server is the whiteboard; a store created per request is the order pad.

**Artifact:** the provider from Zustand's guide, a Client Component that creates the store once per mount and puts the store itself, not its state, into context ✅[^D2-z-next]:
```tsx
'use client'
export const CounterStoreProvider = ({ initState, children }: CounterStoreProviderProps) => {
  const [store] = useState(() => createCounterStore(initState))
  return <CounterStoreContext.Provider value={store}>{children}</CounterStoreContext.Provider>
}
```

## [D2] How it works
Four actors take part:
- **The Next.js server** — its job: render the component tree for each incoming request, several requests at the same time.
- **Server Components** — their job: read data on the server; they cannot call hooks or read context and are not meant to hold state ✅[^D2-z-next].
- **Client Components** — their job: hold state and handle events; they render on the server for the first HTML and again in the browser ✅[^D2-z-next].
- **The store** — its job: hold client state, reached through React context.

1. **A factory, not an instance.** The module exports a function that returns a new store: the Redux guide moves from a global or module-singleton `store` to a `makeStore` function that returns a new store for each request ✅[^D2-redux-next]; the Zustand guide exports a function that creates the store from an initial state, with `createStore` from `zustand/vanilla`, because the store is passed through context instead of being used as a global hook ✅[^D2-z-next].
2. **A provider Client Component creates the store.** It calls the factory in a `useState` initializer, which runs only on the first render, so the store is created once per mount: once per request on the server and once in the browser ✅[^D2-z-next]. The Redux guide says the same of its `StoreProvider`: it is rendered once per request on the server but might be re-rendered several times on the client, and the lazy initializer keeps the store created exactly once ✅[^D2-redux-next].
3. **Context carries the store.** Any component that creates, provides, reads or writes the Redux store needs to be a Client Component, because accessing the store requires React context, and context is only available in Client Components ✅[^D2-redux-next]. Context holds the store itself, not its state, so components still re-render only when the values they select change ✅[^D2-z-next].
4. **Where the provider sits decides the store's lifetime.** In the root layout, one store is shared across the whole app; the layout is a Server Component, which can render the provider but not read the store ✅[^D2-z-next]. Rendered in a page, the provider scopes the store to that route: it is created when the page mounts and discarded on navigating away ✅[^D2-z-next].
5. **Server data enters as props.** Read data in a Server Component and pass it to Client Components as props ✅[^D2-z-next]. Props passed from a Server Component to a Client Component must be serializable, so pass only data, never the store or its actions ✅[^D2-z-next]. In the Redux guide the data is a prop on the client `StoreProvider`, and a Redux action on the slice sets it in the store ✅[^D2-redux-next].
6. **Hydration.** Hydration is React attaching to the HTML the server sent. The first render in the browser must match that HTML, so the browser store is created from the same initial state the server used; with either setup, do not read browser-only values such as `localStorage` or `window` during render ✅[^D2-z-next]. The Redux guide names the failure a "hydration error" and has the store initialized on the server and re-initialized on the client with the same data ✅[^D2-redux-next].

## [D2] Worked example
**The leak, observed once.** A probe stood in for a store defined at the top of a module and imported by a request handler: a plain Node.js HTTP server (not Next.js) whose handler imports one module holding `{ cart: [] }`. User A's request added `book`; user B's request then read the cart. On Node.js 24.22.1, in one run, the probe printed `user B sees cart=book`: the second request read what the first had written ✅[^probe-01]. This is an observation of one runtime, not a rule; the probe's code is in `react/state-management/state-management-deep-dive.md` §4.4.

**The setup that avoids it,** with the values from Zustand's guide ✅[^D2-z-next]:

| Step | Where it runs | Value |
|---|---|---|
| `Home`, an async Server Component in `src/app/page.tsx`, awaits `getInitialCount()` | Server | `5` |
| It renders `<CounterStoreProvider initState={{ count }}>` | Server | The prop `{ count: 5 }`, plain data |
| The provider's `useState` initializer calls `createCounterStore(initState)` | Server, for this request only | A new store with `count: 5` |
| `Counter` reads `useCounterStore((state) => state.count)` | Server, then the browser | `5` in the HTML |
| In the browser the provider mounts and creates the browser store from the same `initState` | Browser, once | `count: 5`, matching the HTML |
| The user clicks "Increment count" | Browser | `count: 6` in that browser's store only |

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| A module-level Zustand store that the server never writes to | Safe in Next.js ✅[^D2-z-next] | Its state on the server is always the initial state, so there is nothing to leak; in practice the initial state does not depend on the request, and `setState` or an action is never called while rendering, in a Server Component or in a route handler ✅[^D2-z-next] |
| You want a server write to a module-level Zustand store to fail loudly | The `unstable_ssrSafe` middleware replaces `set` and `setState` on the server with functions that throw `Cannot set state of Zustand store in SSR` ✅[^D2-z-next] | It is experimental, and its name and behaviour may change in a minor release ✅[^D2-z-next] |
| The Redux store is provided in a layout and holds per-route data | The store is preserved across route changes, so the route-specific data has to be reset when the route changes ✅[^D2-redux-next] | A store created and provided in a layout is kept for all its routes; this is not a problem if the store is only used for global, mutable data ✅[^D2-redux-next] |
| The store is initialized in a `useEffect` | Hydration errors or flicker ✅[^D2-redux-next] | `useEffect` runs only on the client ✅[^D2-redux-next] |
| The Zustand store is created with `useMemo` | A new store may appear ✅[^D2-z-next] | React may discard memoized values ✅[^D2-z-next] |
| A Server Component needs a value from the store | It cannot read it: RSCs cannot use hooks or context ✅[^D2-redux-next] | Read the data in the Server Component and pass it down as props (step 5) |
| MobX on the server | Not covered by the two guides | The one MobX rule about server rendering is in `react/state-management/stores-compared.md` |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A store per request, provided with context (Zustand's guide marks it "recommended") | Fits when the initial state comes from the server (cookies, the user, route params, fetched data) or a store should belong to one route ✅[^D2-z-next] | A factory, a provider and a context hook to write; every reader is a Client Component |
| A global (module-level) store | Fits when the initial state is always the same and the store is only updated in the browser ✅[^D2-z-next] | One server write leaks to other requests (Problem) |
| Less store | The Redux guide recommends using Redux only for globally shared, mutable data, and a combination of Next.js state (search params, route parameters, form state), React context and React hooks for all other state management ✅[^D2-redux-next] | The guide names none |

## [D2] Takeaways
- In an App Router app, export a store factory and create the store in a provider Client Component with a `useState` initializer. [rule-candidate]
- Never write to a module-level store while rendering, in a Server Component or in a route handler. [rule-candidate]
- Pass server data to the provider as serializable props; never pass the store or its actions across the server-to-client boundary. [rule-candidate]
- Do not create the store in `useEffect` or `useMemo`.
- Reset per-route data yourself when the store lives in a layout.

## [D2] Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D3] Where a piece of React state belongs
Doc D3: `knowledge/react/state-management/where-state-belongs.md` · type: concept · status: verified · applies-to: ["React 19 (react.dev pages showing react@19.3, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "TanStack Query docs (the page on client state, read 2026-12-16)"]

## [D3] Summary
**TL;DR:** Every piece of state gets one owning component, which React calls a "single source of truth" ✅[^D3-rd-sharing], and state should not hold redundant or duplicated information: a value that can be calculated from other state can be calculated while rendering instead of being stored ✅[^D3-rd-managing]. Start with React's own tools (local state, lifting, a reducer, context): React recommends `useState` and `useReducer` over `useSyncExternalStore` when possible ✅[^D3-rd-uses]. Data that a backend owns is server state: TanStack Query's docs say client-state libraries can store it, "albeit inefficiently" compared with a server-state library ✅[^D3-tanstack].
**Use this when:** you decide whether a value lives in a component, a parent, a context or a store; you review a context that re-renders too much; someone proposes copying fetched data into a client store.
**Not this doc:** how the five stores differ → `react/state-management/stores-compared.md`; a store in the Next.js App Router → `react/state-management/stores-with-server-components.md`; form state → `react-hook-form/`.

## [D3] Problem
React's docs name redundant or duplicate state as a common source of bugs: if there is unnecessary state, it is easy to forget to update it ✅[^D3-rd-managing]. Two more habits make it worse. Context is easy to overuse: needing to pass props several levels deep does not by itself mean the information should go into context ✅[^D3-rd-context]. And fetched data ends up in client stores, where libraries such as Redux, MobX and Zustand can hold it but less efficiently than a tool built for it ✅[^D3-tanstack]. Without a rule for where each value lives, the same value is kept in two places and the copies drift apart.

## [D3] Mental model
**Analogy:** a household keeps one shopping list on the fridge door. Everyone reads that list and everyone who wants a change writes on that list; nobody keeps a private copy, because private copies stop matching. A photo of the list on your phone is a different thing: it shows the list as it was when you took the picture. State owned by a component is the list on the fridge; data fetched from a backend is the photo.

**Artifact:** React's own example keeps two state variables and calculates the third value during rendering ✅[^D3-rd-managing]:
```jsx
const [firstName, setFirstName] = useState('');
const [lastName, setLastName] = useState('');
const fullName = firstName + ' ' + lastName; // calculated while rendering, not a third useState
```

## [D3] How it works
The places a value can live, from the narrowest to the widest. Move one step only when the step before no longer fits.

1. **Local state.** A component holds the value itself with `useState`. Nothing else can read it.
2. **Lifted state.** When two components need the same value, remove the state from both, move it to their closest common parent and pass it down through props; React calls this lifting state up ✅[^D3-rd-sharing]. The parent is now the one owner: having a single source of truth does not mean that all state lives in one place, but that for each piece of state a specific component holds it ✅[^D3-rd-sharing].
3. **A reducer.** A reducer is one function that holds all the state update logic of a component, so that event handlers only specify the user "actions" ✅[^D3-rd-managing]. It changes how updates are written, not where the state lives.
4. **Context.** Context lets a parent make information available to any component in the tree below it without passing it through props ✅[^D3-rd-managing]. `useContext` returns the value passed to the closest provider of that context above the calling component, or the `defaultValue` given to `createContext` when there is no provider ✅[^D3-rd-usecontext]. When a provider receives a different value (compared with `Object.is`), React re-renders all the children that use that context, and skipping re-renders with `memo` does not stop them from receiving the fresh value ✅[^D3-rd-usecontext]. Context holds no state of its own: in React's reducer-plus-context example the state still "lives" in the top-level component, managed with `useReducer`, and context only makes it available below ✅[^D3-rd-scaling]. Before using context, React's docs advise passing props, then extracting components and passing JSX as `children` ✅[^D3-rd-context].
5. **An external store.** A store outside React, including a third-party state management library, is read with `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot?)` ✅[^D3-rd-uses]. `subscribe` takes a callback and subscribes it to the store; when the store changes it should call the callback, and it should return a function that cleans up the subscription ✅[^D3-rd-uses]. `getSnapshot` returns the data the component needs: while the store has not changed, repeated calls must return the same value, and when the returned value differs by `Object.is`, React re-renders the component ✅[^D3-rd-uses]. `getServerSnapshot` is used only during server rendering and hydration; its snapshot must be the same on the client and the server, and if it is omitted, rendering the component on the server throws an error ✅[^D3-rd-uses]. The difference from context is the unit of re-rendering: a component re-renders when its own snapshot changes, not when any part of a shared value changes.
6. **Server state stays out.** TanStack Query describes itself as a server-state library, responsible for managing asynchronous operations between server and client, and says that for a vast majority of applications, once async code has moved to it, the truly global client state left over is usually very tiny ✅[^D3-tanstack]. Client state is what the browser alone owns (which tab is open); server state is a cached copy of backend data. The libraries that hold server state are covered in `react/data-fetching/`.

## [D3] Worked example
React's tasks example, one click from start to finish ✅[^D3-rd-scaling]:

| Step | What happens | Where the state is |
|---|---|---|
| Setup | A `TasksProvider` component manages the task list with a reducer and provides two contexts: `TasksContext` for the current list of tasks and `TasksDispatchContext` for the function that dispatches actions | In `TasksProvider`'s `useReducer` |
| Read | A list component calls `useContext(TasksContext)` | Still in the provider; the list component holds no copy |
| Click | The user ticks a task's checkbox; the component calls `dispatch({ type: 'changed', task: { ...task, done: e.target.checked } })`, with `dispatch` read from `useContext(TasksDispatchContext)` | An action travels up; no state moved |
| Update | The reducer returns a new `tasks` value, so `TasksContext` receives a different value | In the provider, replaced |
| Render | React re-renders the components that read `TasksContext` ✅[^D3-rd-usecontext] | Unchanged |

The provider's full code is in `react/state-management/state-management-deep-dive.md` §4.1.

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
| A context value that is an object holding a function, built in the provider's render | Every component that calls `useContext` on it re-renders whenever the provider's component re-renders; in smaller apps this is not a problem ✅[^D3-rd-usecontext] | The object is a different one on each render; wrapping the function in `useCallback` and the object in `useMemo` is a performance optimization after which readers re-render only when the underlying data changes ✅[^D3-rd-usecontext]. Rule `JB-F4` in `javascript/best-practices/browser-component-frameworks.md` covers the split of fast-changing values |
| A provider above the component passes `value={undefined}` | The component receives `undefined`, not the default ✅[^D3-rd-usecontext] | The default value is used only when there is no matching provider above at all ✅[^D3-rd-usecontext] |
| A component renders a provider and calls `useContext` for the same context | The call is not affected by that provider ✅[^D3-rd-usecontext] | The provider needs to be above the component that calls `useContext` ✅[^D3-rd-usecontext] |
| `getSnapshot` returns a different value on every call | An infinite loop and an error ✅[^D3-rd-uses] | React re-renders whenever the return value differs from the last one; the snapshot must be immutable, and a store with mutable data returns a new snapshot only when the data has changed and a cached one otherwise ✅[^D3-rd-uses]. Rule `JB-F3` in the same doc gives the code |
| A different `subscribe` function is passed on a re-render | React re-subscribes to the store ✅[^D3-rd-uses] | Declaring `subscribe` outside the component prevents it ✅[^D3-rd-uses] |
| A second `useState` kept in sync with other state by a `useEffect` | One practitioner's example: `categories` computed from fetched `data`, stored again and also set by a button, goes back to the computed value when the data refetches, which he calls "a hard to track bug that will only occur every now and then" ✅[^D3-tkdodo-state] | His test: a value you can compute from other state or props is not state; whenever a state setter is only used synchronously in an effect, remove the state ✅[^D3-tkdodo-state] |
| A reducer plus context over a large state that changes often | When `useReducer` produces a new state value, every component subscribed to that context re-renders, even if it cares about only part of the data; this may cause performance issues depending on the size of the state, the number of subscribers and how often they re-render ✅[^D3-erikson] | Context delivers one value to all its readers (step 4) |
| Fetched data copied into a global store once | The local copy is not updated often enough ✅[^D3-tkdodo-rq] | The frontend does not "own" fetched data; it shows a "snapshot" of how the data looked when it was retrieved ✅[^D3-tkdodo-rq] |
| Fetched data kept local and fetched on every mount | It potentially refetches too often, and the data is not there on the second fetch ✅[^D3-tkdodo-rq] | The local state is gone when the component unmounts |
| An app with a massive amount of synchronous client-only state, such as a visual designer | It will probably still want a client state manager, and TanStack Query can run alongside most of them ✅[^D3-tanstack] | A server-state library is not a replacement for client state management ✅[^D3-tanstack] |

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Props and lifted state | It is very clear which components use which data ✅[^D3-rd-context] | Passing a dozen props down through a dozen components may feel like a slog ✅[^D3-rd-context] |
| Context, alone or with a reducer | Distant components read and change state without props; React's docs call a reducer together with context a common way to manage complex state ✅[^D3-rd-context] | All readers re-render on a new value (step 4). Two practitioners go further: one calls context a form of dependency injection that does not "manage" anything, the other advises using it for dependency injection only ✅[^D3-erikson][^D3-tkdodo-ctx]. React's own docs (Rank 1) govern; the practitioners' view (Rank 6) holds as a performance warning, not as a ban |
| An external store | Each component re-renders on its own snapshot (step 5) | Not every app needs one: the Redux FAQ says not all apps need Redux and encourages learning the UI library's built-in state system first, which might be all you need ✅[^D3-redux-faq]. `react/state-management/stores-compared.md` lists when each store fits |
| A server-state library for backend data | The client store shrinks to what the client owns (step 6) | One more library; outside this doc's sources, see `react/data-fetching/` |

## [D3] Takeaways
- Give every piece of state one owner; calculate what can be calculated from it during rendering. [rule-candidate]
- Do not sync two pieces of React state with an effect; derive one from the other.
- Try props, then `children`, then context, and reach for a store only when the built-in tools no longer fit.
- Keep fetched backend data in a server-state library, not in a client store. [rule-candidate]
- Treat a context that holds a large, often-changing value as a re-render risk and measure it before splitting it or moving it to a store.

## [D3] Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `react/state-management/stores-compared.md`
- `react/state-management/state-management-deep-dive.md` — the deep dive this doc was distilled from (§2.2, §3.3 to §3.7, §5.2, §5.3, §6.2, §6.6, §6.8).
- [useSyncExternalStore – React](https://react.dev/reference/react/useSyncExternalStore) — React team, living (page shows react@19.3). Rank 1. Backs: Scope, React version. [^D1-rd-uses]
- [Style Guide | Redux](https://redux.js.org/style-guide/) — Redux maintainers, living. Rank 1. Backs: Catalog, Redux rows of the first three tables. [^D1-redux-style]
- [General | Redux (FAQ: When should I use Redux?)](https://redux.js.org/faq/general#when-should-i-use-redux) — Redux maintainers, living. Rank 1. Backs: Catalog, when Redux fits; Lookup notes. [^D1-redux-faq]
- [create - Zustand Docs](https://zustand.docs.pmnd.rs/reference/apis/create) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Catalog, Zustand rows. [^D1-z-create]
- [useShallow - Zustand Docs](https://zustand.docs.pmnd.rs/reference/hooks/use-shallow) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Scope, Catalog, Lookup notes. [^D1-z-shallow]
- [Comparison - Zustand Docs](https://zustand.docs.pmnd.rs/learn/getting-started/comparison) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Summary, Catalog first table, Lookup notes. [^D1-z-compare]
- [Documentation — Jotai](https://jotai.org/docs) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Scope, Jotai v3; Catalog, core exports. [^D1-jotai-docs]
- [atom — Jotai](https://jotai.org/docs/core/atom) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Catalog, Jotai rows. [^D1-jotai-atom]
- [Provider — Jotai](https://jotai.org/docs/core/provider) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Catalog, provider-less mode. [^D1-jotai-provider]
- [Comparison — Jotai](https://jotai.org/docs/basics/comparison) — Jotai maintainers (pmndrs), living. Rank 1. Backs: Catalog, when Zustand or Jotai fits. [^D1-jotai-compare]
- [About MobX](https://mobx.js.org/README.html) — MobX maintainers, living. Rank 1. Backs: Scope, Catalog, MobX rows. [^D1-mobx-readme]
- [React integration · MobX](https://mobx.js.org/react-integration.html) — MobX maintainers, living. Rank 1. Backs: Summary, Scope, Catalog, Lookup notes. [^D1-mobx-react]
- [Stately & XState docs](https://stately.ai/docs) — Stately, living (read 2026-12-16). Rank 1. Backs: Lookup notes, XState version. [^D1-stately-home]
- [@xstate/react | Stately](https://stately.ai/docs/xstate-react) — Stately, living (XState v5 stable). Rank 1. Backs: Scope, Catalog, XState rows. [^D1-xstate-react]
- [Actors | Stately](https://stately.ai/docs/actors) — Stately, living (XState v5 stable). Rank 1. Backs: Summary, Scope, Catalog, XState rows. [^D1-xstate-actors]
- [Choose XState | Stately](https://stately.ai/docs/xstate/v6/choose-xstate) — Stately, living (XState v6 beta docs). Rank 1. Backs: Catalog, when XState fits. [^D1-xstate-choose]
- [Infinite loop error with V5 · pmndrs/zustand Discussion #2790](https://github.com/pmndrs/zustand/discussions/2790) — Zustand maintainers and users, 2024. Rank 6. Backs: Lookup notes. [^D1-z-2790]

### D2: `react/state-management/stores-with-server-components.md`
- `react/state-management/state-management-deep-dive.md` — the deep dive this doc was distilled from (§3.8, §4.4, §5.4, §6.4).
- [`research/react/state-management-2026-12-16/probes/probe-01.js`](../../../research/react/state-management-2026-12-16/probes/probe-01.js) — the probe of the research run of 2026-12-16: one run on Node.js 24.22.1 (`node:24.22.1-alpine`), printed `user B sees cart=book`; the harness result is in `research/react/state-management-2026-12-16/verdicts/round-1.harness.json`. [^probe-01]
- [Redux Toolkit Setup with Next.js | Redux](https://redux.js.org/usage/nextjs) — Redux maintainers, living. Rank 1. Backs: Summary, Problem, How it works 1, 2, 3, 5, 6, Edge cases, Trade-offs. [^D2-redux-next]
- [Setup with Next.js - Zustand Docs](https://zustand.docs.pmnd.rs/learn/guides/nextjs) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Summary, Problem, Mental model artifact, How it works 1 to 6, Worked example, Edge cases, Trade-offs. [^D2-z-next]

### D3: `react/state-management/where-state-belongs.md`
- `react/state-management/state-management-deep-dive.md` — the deep dive this doc was distilled from (§1, §2.1, §3.1, §3.2, §4.1, §5.1, §6.1 to §6.3, §6.5, §6.7).
- [Managing State – React](https://react.dev/learn/managing-state) — React team, living (react.dev, read 2026-12-16). Rank 1. Backs: Summary, Problem, Mental model artifact, How it works 3, 4. [^D3-rd-managing]
- [Sharing State Between Components – React](https://react.dev/learn/sharing-state-between-components) — React team, living. Rank 1. Backs: Summary, How it works 2. [^D3-rd-sharing]
- [useSyncExternalStore – React](https://react.dev/reference/react/useSyncExternalStore) — React team, living (page shows react@19.3). Rank 1. Backs: Summary, How it works 5, Edge cases. [^D3-rd-uses]
- [useContext – React](https://react.dev/reference/react/useContext) — React team, living. Rank 1. Backs: How it works 4, Worked example, Edge cases. [^D3-rd-usecontext]
- [Passing Data Deeply with Context – React](https://react.dev/learn/passing-data-deeply-with-context) — React team, living. Rank 1. Backs: Problem, How it works 4, Trade-offs. [^D3-rd-context]
- [Scaling Up with Reducer and Context – React](https://react.dev/learn/scaling-up-with-reducer-and-context) — React team, living. Rank 1. Backs: How it works 4, Worked example. [^D3-rd-scaling]
- [General | Redux (FAQ: When should I use Redux?)](https://redux.js.org/faq/general#when-should-i-use-redux) — Redux maintainers, living. Rank 1. Backs: Trade-offs. [^D3-redux-faq]
- [Does TanStack Query replace Redux, MobX or other global state managers?](https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state) — TanStack, living. Rank 1. Backs: Summary, Problem, How it works 6, Edge cases. [^D3-tanstack]
- [Blogged Answers: Why React Context is Not a "State Management" Tool (and Why It Doesn't Replace Redux)](https://blog.isquaredsoftware.com/2021/01/context-redux-differences/) — Mark Erikson, 2021. Rank 6. Backs: Edge cases, Trade-offs. [^D3-erikson]
- [React Query and React Context](https://tkdodo.eu/blog/react-query-and-react-context) — Dominik Dorfmeister (TkDodo), 2023. Rank 6. Backs: Trade-offs. [^D3-tkdodo-ctx]
- [React Query as a State Manager](https://tkdodo.eu/blog/react-query-as-a-state-manager) — Dominik Dorfmeister (TkDodo), 2021. Rank 6. Backs: Edge cases. [^D3-tkdodo-rq]
- [Don't over useState](https://tkdodo.eu/blog/dont-over-use-state) — Dominik Dorfmeister (TkDodo), 2020. Rank 6. Backs: Edge cases. [^D3-tkdodo-state]
