---
schema: deep-dive/v1
topic: react/state-management
status: verified
applies-to: ["React 19 (react.dev pages showing react@19.3, read 2026-12-16)", "Redux Toolkit with React-Redux (redux.js.org, read 2026-12-16; the pages name no version)", "Zustand 5", "Jotai 3", "MobX 7 with mobx-react-lite", "XState 5 stable with @xstate/react (the XState v6 beta pages are marked as such)", "Next.js App Router (the Redux and Zustand setup guides)", "Node.js 24.22.1 (probe)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: react/state-management/where-state-belongs.md, on: 2026-12-16 }
  - { path: react/state-management/stores-compared.md, on: 2026-12-16 }
  - { path: react/state-management/stores-with-server-components.md, on: 2026-12-16 }
tags: [react, state-management, context, useSyncExternalStore, redux-toolkit, zustand, jotai, mobx, xstate, nextjs, app-router, server-state]
ranked-sources: true
---

# React state management: where state lives, how stores subscribe, and why server state stays out

## Summary

**TL;DR:** React's docs ask for one owner per piece of state (a "single source of truth") and no redundant or duplicated state ✅[^rd-sharing][^rd-managing]. Built-in state comes first: React recommends `useState` and `useReducer` over `useSyncExternalStore` when possible ✅[^rd-uses]. The stores differ in how they hold state and so in what re-renders a component: one immutable store read through selectors (Redux Toolkit, Zustand), composable atoms (Jotai), observables tracked by `observer` (MobX), and actors that run state machines (XState) ✅[^z-compare][^mobx-react][^xstate-actors]. In the Next.js App Router the Redux guide says a store should be created per request and Server Components (RSC, React Server Components) should not read or write it ✅[^redux-next].

**Use this when:** you decide where a piece of state should live (component, parent, context, store); you pick between Redux Toolkit, Zustand, Jotai, MobX and XState; you review a context or a store selector that re-renders too much or loops; you set up a store in a Next.js App Router app; someone proposes copying fetched API data into a client store.

**Depth:** React's vocabulary for state (local, lifted, reducer, context, external store, derived state); how context and `useSyncExternalStore` decide re-renders; how each of the five stores holds state and subscribes a component; the store-per-request setup and hydration in the App Router; the official rules (Redux style guide, Zustand, Jotai, MobX, XState, React); four misconceptions and three pitfalls, each with its harm; when each store fits as its maintainers say. Not covered: data-fetching libraries (TanStack Query, SWR, RTK Query), form state, React Native, class components, Recoil, Valtio and signals.

## 1. Mental model

**The problem.** React's docs name redundant or duplicate state as a common source of bugs: if there is unnecessary state, it is easy to forget to update it, and their example removes a redundant `fullName` state variable by calculating it while the component renders ✅[^rd-managing].

**The thesis.** For each unique piece of state, you choose the component that "owns" it; React calls this having a "single source of truth", and it does not mean that all state lives in one place ✅[^rd-sharing]. A Redux app follows the same idea: the "single tree" principle does not mean every value must be kept in the Redux store, and values that are "local" should generally stay in the nearest UI component ✅[^redux-style].

**Analogy (analysis, ours).** Think of each piece of state as a document with one master copy kept in one office. Other offices read it (through props, context or a store subscription) and ask the owner to change it (an event handler, a dispatched action), but no office keeps its own copy, because copies drift. Data fetched from a server is a photocopy of a document another organisation owns: the photocopy goes stale, which is why it gets its own kind of tool (§6.3).

**Two kinds of state.** TanStack Query's docs call it a server-state library, responsible for managing asynchronous operations between your server and client ✅[^tanstack]. Client state is what the client alone owns, such as which tab is open; server state is a cached copy of backend data (definition, ours, from the sources in §6.3).

**Scope.** React 19 function components and five stores: Redux Toolkit with React-Redux, Zustand, Jotai, MobX with mobx-react-lite, and XState with @xstate/react. Data-fetching libraries are named only as the home of server state; see `knowledge/react/data-fetching/` (sibling subtopic) and, for form state, `knowledge/react-hook-form/index.md`.

## 2. Concept architecture

### 2.1 React's built-in tools

| Tool | What it is |
|---|---|
| Local state | State a component holds itself with `useState` (definition, ours) |
| Lifting state up | Remove state from two components, move it to their closest common parent, and pass it down through props ✅[^rd-sharing] |
| Reducer | All the state update logic of a component in one function; event handlers only specify the user "actions" |
| Context | A parent makes information available to any component in the tree below it, without passing it through props |
| Reducer + context | A parent manages complex state with a reducer; components anywhere deep in the tree read the state through context and dispatch actions to update it |
| External store | Data from a store outside React that changes over time, including third-party state management libraries, read with `useSyncExternalStore` ✅[^rd-uses] |

React's "Managing State" chapter defines the reducer, context and reducer-plus-context rows in these terms: a reducer consolidates the state update logic in one function while event handlers only specify user "actions", context lets a parent make information available to any component below it without props, and with reducer plus context a parent manages complex state with a reducer while deep components read it through context and dispatch actions ✅[^rd-managing].

### 2.2 The five stores, by how they hold state

Zustand's comparison page classifies the stores by state model, render optimization and whether a provider is needed: Zustand is one immutable store with selectors and no provider; Redux (Toolkit) is one immutable store with selectors and needs a provider; Jotai is composable atoms optimized by atom dependencies with no provider ✅[^z-compare].

| Store | State is held in | A component re-renders when |
|---|---|---|
| Redux Toolkit + React-Redux | One store for the whole app, passed to the React tree with `<Provider>` or referenced indirectly through middleware (§3.3) | a value its selector returns changes (§3.3) |
| Zustand | One store created by `create`, a hook (§3.4) | a value its selector returns changes (§3.4) |
| Jotai | Atom values in a store; the atom itself is only a config (§3.5) | an atom it uses changes (§3.5) |
| MobX | Observable state, changed by actions (§3.6) | an observable it read while rendering changes (§3.6) |
| XState | An actor: a running state machine (§3.7) | the actor's snapshot, or the part a selector picks, changes (§3.7) |

The Jotai pages read here are the Jotai v3 documentation ✅[^jotai-docs]; the XState pages are discussed in §6.8.

## 3. How it works

### 3.1 Context: who reads it and who re-renders

1. `useContext` returns the value passed to the closest provider of that context above the calling component; with no provider it returns the `defaultValue` given to `createContext`, and React re-renders components that read the context when it changes ✅[^rd-usecontext].
2. React re-renders all the children that use the context starting from the provider that receives a different value, compares old and new values with `Object.is`, and skipping re-renders with `memo` does not stop children from receiving fresh context values ✅[^rd-usecontext].
3. Context itself holds no state: in React's reducer-plus-context example the state still "lives" in the top-level `TaskApp` component, managed with `useReducer`, and context makes `tasks` and `dispatch` available to every component below ✅[^rd-scaling].

### 3.2 `useSyncExternalStore`: how a store outside React triggers a render

The hook is `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot?)`, called at the top level of a component.

1. `subscribe` takes a callback and subscribes it to the store; when the store changes it should call the callback, which makes React call `getSnapshot` again and, if needed, re-render; it should return a function that cleans up the subscription ✅[^rd-uses].
2. `getSnapshot` returns the data the component needs; while the store has not changed, repeated calls must return the same value, and if the returned value differs by `Object.is`, React re-renders the component ✅[^rd-uses].
3. `getServerSnapshot` is used only during server rendering and during hydration; its snapshot must be the same on client and server, and if you omit it, rendering the component on the server throws an error ✅[^rd-uses].

### 3.3 Redux Toolkit with React-Redux

1. A standard Redux app should only have a single store instance, used by the whole application; ideally no app logic imports the store directly, and it should be passed to the React tree with `<Provider>` or referenced indirectly through middleware such as thunks; components use the hooks `useSelector` and `useDispatch`, which the style guide prefers as the default ✅[^redux-style].
2. Zustand's comparison says Redux and Zustand optimize renders the same way: components select the values they need and re-render only when those values change ✅[^z-compare].

### 3.4 Zustand

1. `create` returns a React Hook with `setState`, `getState`, `getInitialState` and `subscribe` attached, which should take a selector function as its only argument; `set` performs a shallow merge by default (`replace` set to `true` replaces the whole state) and merges only the top level, so nested objects must be copied with the spread syntax ✅[^z-create].
2. The default equality check on a selector's result is `Object.is`; `useShallow` returns a memoized selector that uses a shallow comparison instead ✅[^z-shallow].

### 3.5 Jotai

1. An atom config is an immutable object that holds no value (the atom value exists in a store); a primitive atom is created from an initial value, a derived atom from a read function and an optional write function ✅[^jotai-atom].
2. `get` in the read function tracks dependencies: once `get` is used for an atom, the read is re-evaluated whenever that atom's value changes ✅[^jotai-atom].
3. Zustand's comparison describes Jotai's render optimization: a component re-renders when an atom it uses changes ✅[^z-compare].
4. A `Provider` provides state for a component subtree; an atom used without a `Provider` uses a default store, which Jotai calls provider-less mode ✅[^jotai-provider].

### 3.6 MobX

1. You change state with a normal JavaScript assignment and the reactivity system detects the change; in MobX's picture an event invokes an action, the action updates observable state, and the change propagates to the computations and side effects that depend on it ✅[^mobx-readme].
2. `observer` subscribes a React component to the observables used during its rendering; observables the component can reach but does not read never cause a re-render ✅[^mobx-react].

### 3.7 XState

1. Running a state machine makes it an actor, a process that receives and sends events; an actor has internal state that only the actor itself can update, and it processes one message at a time from an internal "mailbox" ✅[^xstate-actors].
2. `useActor(actorLogic)` creates and starts an actor that runs for the lifetime of the component and returns `[snapshot, send, actorRef]`; `useActorRef` returns instead a static reference that does not re-render when the actor's state changes; `useSelector(actorRef, selector)` re-renders only when the selected value changes ✅[^xstate-react].

### 3.8 A store in the Next.js App Router

1. A Next.js server can handle several requests at the same time, so the Redux guide says the store should be created per request and not shared across requests; any component that creates, provides, reads or writes the store needs to be a Client Component, because the store is reached through React context, which is only available in Client Components ✅[^redux-next].
2. Server Components cannot call hooks or read context; Zustand's guide says to read data in a Server Component and pass it to Client Components as props ✅[^z-next].
3. The store is created inside a React component with a `useState` initializer, which runs once per mount (once per request on the server, once in the browser), and context passes the store itself, not its state, so components still re-render only when the values they select change ✅[^z-next].
4. The first render in the browser must match the server's HTML, so the browser store is created from the same initial state the server used, and neither setup reads browser-only values such as `localStorage` or `window` during render ✅[^z-next].
5. A store provided in a layout is preserved across route changes, so per-route data in it must be reset when the route changes ✅[^redux-next].

## 4. Worked examples

### 4.1 Reducer plus context (React's tasks example)

React's example creates two contexts, `TasksContext` for the list of tasks and `TasksDispatchContext` for the function that dispatches actions, and a `TasksProvider` component that manages the state with a reducer, provides both contexts and takes `children` ✅[^rd-scaling]:

```jsx
export function TasksProvider({ children }) {
  const [tasks, dispatch] = useReducer(tasksReducer, initialTasks);
  return (
    <TasksContext value={tasks}>
      <TasksDispatchContext value={dispatch}>
        {children}
      </TasksDispatchContext>
    </TasksContext>
  );
}
// Any component below: const tasks = useContext(TasksContext);
```

Input: a user adds a task in `AddTask`, which calls `dispatch`. Output: when the reducer returns a new `tasks` value, `TasksContext` receives a different value, so every component that reads it re-renders (§3.1).

### 4.2 A Zustand selector that loops, and two fixes

Zustand's `useShallow` page gives this store and component:

```tsx
export const useSearchStore = create<SearchStore>()((set) => ({
  searchValue: '',
  setSearchValue: (searchValue) => set({ searchValue }),
}))

export function SearchInput() {
  const { searchValue, setSearchValue } = useSearchStore((state) => ({
    searchValue: state.searchValue,
    setSearchValue: state.setSearchValue,
  }))
  return <input value={searchValue} onChange={(e) => setSearchValue(e.target.value)} />
}
```

Output: the wrapper object is new on every call, so React's `useSyncExternalStore` never gets the same snapshot twice; in development React logs "The result of getSnapshot should be cached to avoid an infinite loop" and the component re-renders until it throws "Maximum update depth exceeded"; the fixes: wrap the selector in `useShallow` (imported from `zustand/react/shallow`), which returns the previous wrapper when its properties are the same, or subscribe to each value with its own selector ✅[^z-shallow].

### 4.3 An XState actor

The quick start on the Stately docs home, which installs the v6 beta (`npm install xstate@beta`), creates a toggle machine, starts an actor from it and sends events ✅[^stately-home]:

```js
const toggleActor = createActor(toggleMachine); // machine: inactive <-> active on 'toggle'
toggleActor.start();
toggleActor.send({ type: 'toggle' });
console.log(toggleActor.getSnapshot().value); // 'active'
toggleActor.send({ type: 'toggle' });
console.log(toggleActor.getSnapshot().value); // 'inactive'
```

### 4.4 Probe: a module-level store on a server

The block below stands for a store defined at the top of a module (`export const store = …`) and imported by a request handler. User A's request writes to it; user B's request then reads it.

```js verify id=probe-01 runtime=node24 expect="stdout:user B sees cart=book"
const http = require('node:http');
// The store module, as if `export const store = { cart: [] }` sat at the top of store.js.
const storeModule = 'data:text/javascript,export const store = { cart: [] };';
const server = http.createServer(async (req, res) => {
  const { store } = await import(storeModule); // one module instance per process
  const add = new URL(req.url, 'http://localhost').searchParams.get('add');
  if (add) store.cart.push(add); // a write on the server
  res.end(store.cart.join(','));
});
server.listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  await (await fetch(`${base}/?user=A&add=book`)).text();
  const seenByB = await (await fetch(`${base}/?user=B`)).text();
  console.log(`user B sees cart=${seenByB}`);
  server.closeAllConnections();
  server.close();
});
```

On Node.js 24.22.1 the second request, from user B, read the item that user A's request had written: the probe printed `user B sees cart=book` ✅[^probe-01]. This is one run of plain Node.js, not Next.js; it shows the mechanism behind §6.4, not a rule.

## 5. Reference & invariants

### 5.1 React: `useSyncExternalStore`

- The snapshot `getSnapshot` returns must be immutable: if the store holds mutable data, return a new immutable snapshot when the data has changed, and otherwise return a cached last snapshot ✅[^rd-uses]. Rule `JB-F3` in `knowledge/javascript/best-practices/browser-component-frameworks.md` covers the infinite loop a new snapshot on every call causes.
- If a different `subscribe` function is passed during a re-render, React re-subscribes; declaring `subscribe` outside the component prevents this ✅[^rd-uses].

### 5.2 Redux style guide

Priority A is the guide's "Essential" tier and Priority B its "Strongly Recommended" tier.

| Priority | Rule (the guide's words in bold) |
|---|---|
| A | **Do Not Mutate State**: mutation of state values should always be avoided, in reducers and in all other code; `configureStore` checks for mutations in development and `createSlice` uses Immer ✅[^redux-style] |
| A | **Reducers Must Not Have Side Effects**: they should depend only on their state and action arguments, and must not run asynchronous logic, generate random values or modify variables outside the reducer ✅[^redux-style] |
| A | **Do Not Put Non-Serializable Values in State or Actions** (Promises, Symbols, Maps/Sets, functions, class instances); exception: an action a middleware stops before it reaches the reducers ✅[^redux-style] |
| A | **Only One Redux Store Per App** (§3.3) |
| B | **Use Redux Toolkit for Writing Redux Logic**: it is the recommended toolset; you are not required to use it ✅[^redux-style] |

### 5.3 Zustand, Jotai, MobX, XState

- **Zustand:** `set`, `get` and `store` must not be called synchronously during initialization; they are safe only after the store has been created ✅[^z-create].
- **Jotai:** an atom created in a render function needs `useMemo` or `useRef` for a stable reference; otherwise it can cause an infinite loop with `useAtom` ✅[^jotai-atom].
- **MobX:** apply `observer` to all components that read observable data, because `observer` enhances only the component it wraps, not the components it calls ✅[^mobx-react]. With server-side rendering, call `enableStaticRendering(true)` so that `observer` does not subscribe to observables ✅[^mobx-react].
- **XState:** `useSelector` compares with strict reference equality (`===`) by default, so a selector that returns objects or arrays should return the same reference or be given a shallow or deep comparator ✅[^xstate-react].

### 5.4 Next.js App Router

- **No global stores:** the Redux store should be created per request, not defined as a global variable, and Server Components should not read or write it; these rules are specific to the App Router, since single-page applications (SPAs) do not run on the server and can define stores as global variables ✅[^redux-next].
- For App Router apps the Redux guide recommends using Redux only for globally shared, mutable data, and Next.js state (search params, route parameters), React context and hooks for the rest ✅[^redux-next].
- Initializing the store in a `useEffect` would not work: `useEffect` runs only on the client, which gives hydration errors or flicker ✅[^redux-next].
- Do not create a Zustand store with `useMemo`, because React may discard memoized values and create a new store; and since props passed from a Server Component to a Client Component must be serializable, pass only data, never the store or its actions ✅[^z-next].
- A store created with `create` at module level is safe in Next.js as long as nothing writes to it on the server; in practice its initial state does not depend on the request, and you never call `setState` or an action while rendering, in a Server Component or in a route handler ✅[^z-next].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "context is a state manager"

**The belief:** putting a value in context manages it, so context can replace a state library. **What is wrong:** context only carries a value down the tree: in React's own reducer-plus-context example the state still lives in the top-level component's `useReducer` (§3.1) ✅[^rd-scaling]. Mark Erikson, a Redux maintainer, calls context a form of dependency injection, a transport mechanism that does not "manage" anything, and TkDodo writes that React Context is not a state manager and advises using it for dependency injection only ✅[^erikson][^tkdodo-ctx]. **The harm:** when `useReducer` produces a new state value, every component subscribed to that context re-renders, even if it cares about only part of the data, which may cause performance issues depending on the size of the state, the number of subscribers and how often they re-render ✅[^erikson]. **What to do instead:** React's docs advise passing props, or extracting components and passing JSX as `children`, before reaching for context, and they list reducer plus context as a common way to manage complex state passed to distant components ✅[^rd-context]. That Rank 1 statement governs §2 and §4.1, and TkDodo's "dependency injection only" (Rank 6) holds as a performance warning, not as a ban. When components need only part of a large, often-changing state, a store with selectors re-renders only the components whose selected values change (§3.3).

### 6.2 Misconception: "every app needs a global store"

**The belief:** a React app should start with Redux (or another global store). **What is wrong:** the Redux FAQ says not all apps need Redux, and quotes Dan Abramov: "don't use Redux until you have problems with vanilla React" ✅[^redux-faq]. **The harm:** Redux is not designed to be the shortest or fastest way to write code; it brings more concepts to learn, more code, indirection and restrictions ✅[^redux-faq]. **What to do instead:** learn React's built-in state system first, which might be all you need; Redux is most useful with large amounts of state needed in many places, frequent updates, complex update logic, a medium or large codebase worked on by many people, or a need to see how state changes over time ✅[^redux-faq].

### 6.3 Misconception: "API data belongs in the Redux or Zustand store"

**The belief:** data fetched from the backend is app state, so it goes into the client store. **What is wrong:** TanStack Query's docs say Redux, MobX and Zustand are client-state libraries that can store asynchronous data, albeit inefficiently compared with a tool like TanStack Query, and that for a vast majority of applications, once async code moves to TanStack Query, the truly global client state left over is usually very tiny ✅[^tanstack]. TkDodo adds that the frontend does not "own" fetched data: it displays a "snapshot" of how the data looked when it was retrieved ✅[^tkdodo-rq]. **The harm:** "fetch once, distribute globally" does not update the local copy often enough, while "fetch on every mount" potentially refetches too often and shows no data on the second fetch, and his advice is to let a server-state library manage async state and resist syncing server data into a different state manager ✅[^tkdodo-rq]. **What to do instead:** keep server data in a server-state library (`knowledge/react/data-fetching/`). An app with a massive amount of synchronous client-only state, such as a visual designer, will probably still want a client state manager, and TanStack Query can run alongside most of them ✅[^tanstack].

### 6.4 Misconception: "a module-level store is safe on the server"

**The belief:** a store defined at the top of a module (`const useStore = create(...)`, `const store = configureStore(...)`) works in Next.js as it does in a single-page app. **What is wrong:** in the App Router, global variables such as the Redux store are shared across requests, and a module-level Zustand store lives as long as the server process ✅[^redux-next][^z-next]. Marking the module `'use client'` does not make it browser-only, because Client Components are also rendered on the server ✅[^z-next]. **The harm:** the Redux store could be contaminated with data from other requests, and if anything writes to a module-level Zustand store on the server, the next request, possibly from another user, sees that state ✅[^redux-next][^z-next]. §4.4 shows the mechanism in plain Node.js. **What to do instead:** create the store per request in a Client Component (§3.8). A module-level store is acceptable only under the condition in §5.4 (nothing writes to it on the server).

### 6.5 Pitfall: a context value rebuilt on every render

A context value that is an object holding a function becomes a different object every time the provider's component re-renders, so React re-renders every component that calls `useContext` on it; in smaller apps this is not a problem, and wrapping the function in `useCallback` and the object in `useMemo` is a performance optimization after which readers re-render only when the underlying data changes ✅[^rd-usecontext]. Rule `JB-F4` in `browser-component-frameworks.md` covers splitting fast-changing values into their own context.

### 6.6 Pitfall: selectors that return a new object or array

Since Zustand v5, a selector that returns a new reference on every call triggers an infinite update loop (§4.2) ✅[^z-shallow]. A user upgrading from v4 to v5 reported such a loop in code that had worked on v4; a maintainer answered that v5 exposes errors hidden on v4 and that stable selector results matter because v5 uses `useSyncExternalStore` ✅[^z-2790]. The same care applies to XState's `useSelector` (§5.3) and to React-Redux's `useSelector` (`JB-F2`); the code-review problem class `broad-store-subscription` in `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md` lists the review signals.

### 6.7 Pitfall: redundant state kept in sync with effects

TkDodo's test: if you can compute a value from other state or props, it is not state. His example stores `categories` computed from fetched `data` in a second `useState`, synced by a `useEffect`, and also lets a button set it; when the data refetches, `categories` silently resets, "a hard to track bug that will only occur every now and then" ✅[^tkdodo-state]. His rule: whenever a state setter is only used synchronously in an effect, get rid of the state ✅[^tkdodo-state]. This is the redundant state of §1.

### 6.8 Trade-offs and choosing a store

- **Read values late or early.** MobX's `observer` works best when components pass object references down and read properties only in the component that renders them, which MobX contrasts with react-redux, where dereferencing early and passing primitives is good practice ✅[^mobx-react]. This is not a conflict with the Redux style guide's many small `useSelector` calls: each rule holds for its own library's subscription model.
- **Provider or not.** Zustand and Jotai need no provider (§2.2), yet both Next.js guides use a store passed through context (§3.8). Both are Rank 1 and both hold: no provider in a browser-only app, a provider per request on a server that serves many users.
- **Zustand or Jotai**, as Jotai's maintainers put it: Jotai fits as a replacement for `useState` plus `useContext` and when you want Suspense; Zustand fits a simple module state and users of Redux DevTools ✅[^jotai-compare].
- **XState** (from the v6 beta docs): use it when behaviour depends on both the current state and an event, such as steps in a set order, async work with loading, success, failure, cancellation or retry states, or rules about which events are allowed; for small behaviour with few meaningful transitions, such as a menu that is only open or closed, local variables, functions or framework state are enough ✅[^xstate-choose].
- **XState version.** The Stately docs home leads with the v6 beta, whose APIs may change before the stable release, while the `@xstate/react` and actors pages are marked "XState v5 stable" ✅[^stately-home][^xstate-react][^xstate-actors]. Claims here about hooks and actors come from the v5 pages.

## References

- [Managing State – React](https://react.dev/learn/managing-state) — React team, living (react.dev, read 2026-12-16). Rank 1. Backs: Summary, §1 redundant state and derived `fullName`, §2.1 reducer, context, reducer + context. [^rd-managing]
- [Sharing State Between Components – React](https://react.dev/learn/sharing-state-between-components) — React team, living. Rank 1. Backs: Summary, §1 single source of truth, §2.1 lifting state up. [^rd-sharing]
- [useSyncExternalStore – React](https://react.dev/reference/react/useSyncExternalStore) — React team, living (page shows react@19.3). Rank 1. Backs: Summary, §2.1 external store, §3.2, §5.1. [^rd-uses]
- [useContext – React](https://react.dev/reference/react/useContext) — React team, living. Rank 1. Backs: §3.1, §6.5. [^rd-usecontext]
- [Passing Data Deeply with Context – React](https://react.dev/learn/passing-data-deeply-with-context) — React team, living. Rank 1. Backs: §6.1 alternatives to context, reducer + context as a use case. [^rd-context]
- [Scaling Up with Reducer and Context – React](https://react.dev/learn/scaling-up-with-reducer-and-context) — React team, living. Rank 1. Backs: §3.1 state lives in `useReducer`, §4.1, §6.1. [^rd-scaling]
- [Style Guide | Redux](https://redux.js.org/style-guide/) — Redux maintainers, living. Rank 1. Backs: §1 local values, §3.3, §5.2. [^redux-style]
- [General | Redux (FAQ: When should I use Redux?)](https://redux.js.org/faq/general#when-should-i-use-redux) — Redux maintainers, living. Rank 1. Backs: §6.2. [^redux-faq]
- [Redux Toolkit Setup with Next.js | Redux](https://redux.js.org/usage/nextjs) — Redux maintainers, living. Rank 1. Backs: Summary, §3.8, §5.4, §6.4. [^redux-next]
- [create - Zustand Docs](https://zustand.docs.pmnd.rs/reference/apis/create) — Zustand maintainers (pmndrs), living. Rank 1. Backs: §3.4, §5.3. [^z-create]
- [useShallow - Zustand Docs](https://zustand.docs.pmnd.rs/reference/hooks/use-shallow) — Zustand maintainers (pmndrs), living. Rank 1. Backs: §3.4, §4.2, §6.6. [^z-shallow]
- [Comparison - Zustand Docs](https://zustand.docs.pmnd.rs/learn/getting-started/comparison) — Zustand maintainers (pmndrs), living. Rank 1. Backs: Summary, §2.2 state-model table, §3.3, §3.5. [^z-compare]
- [Setup with Next.js - Zustand Docs](https://zustand.docs.pmnd.rs/learn/guides/nextjs) — Zustand maintainers (pmndrs), living. Rank 1. Backs: §3.8, §5.4, §6.4. [^z-next]
- [Documentation — Jotai](https://jotai.org/docs) — Jotai maintainers (pmndrs), living. Rank 1. Backs: §2.2 Jotai v3. [^jotai-docs]
- [atom — Jotai](https://jotai.org/docs/core/atom) — Jotai maintainers (pmndrs), living. Rank 1. Backs: §3.5, §5.3. [^jotai-atom]
- [Provider — Jotai](https://jotai.org/docs/core/provider) — Jotai maintainers (pmndrs), living. Rank 1. Backs: §3.5. [^jotai-provider]
- [Comparison — Jotai](https://jotai.org/docs/basics/comparison) — Jotai maintainers (pmndrs), living. Rank 1. Backs: §6.8 Zustand or Jotai. [^jotai-compare]
- [About MobX](https://mobx.js.org/README.html) — MobX maintainers, living. Rank 1. Backs: §3.6. [^mobx-readme]
- [React integration · MobX](https://mobx.js.org/react-integration.html) — MobX maintainers, living. Rank 1. Backs: Summary, §3.6, §5.3, §6.8. [^mobx-react]
- [Stately & XState docs](https://stately.ai/docs) — Stately, living (read 2026-12-16). Rank 1. Backs: §4.3, §6.8 XState version. [^stately-home]
- [@xstate/react | Stately](https://stately.ai/docs/xstate-react) — Stately, living (XState v5 stable). Rank 1. Backs: §3.7, §5.3, §6.8 XState version. [^xstate-react]
- [Actors | Stately](https://stately.ai/docs/actors) — Stately, living (XState v5 stable). Rank 1. Backs: Summary, §3.7, §6.8 XState version. [^xstate-actors]
- [Choose XState | Stately](https://stately.ai/docs/xstate/v6/choose-xstate) — Stately, living (XState v6 beta docs). Rank 1. Backs: §6.8 when XState fits. [^xstate-choose]
- [Does TanStack Query replace Redux, MobX or other global state managers?](https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state) — TanStack, living. Rank 1. Backs: §1 server-state library, §6.3. [^tanstack]
- [Blogged Answers: Why React Context is Not a "State Management" Tool (and Why It Doesn't Replace Redux)](https://blog.isquaredsoftware.com/2021/01/context-redux-differences/) — Mark Erikson, 2021. Rank 6. Backs: §6.1. [^erikson]
- [React Query and React Context](https://tkdodo.eu/blog/react-query-and-react-context) — Dominik Dorfmeister (TkDodo), 2023. Rank 6. Backs: §6.1. [^tkdodo-ctx]
- [React Query as a State Manager](https://tkdodo.eu/blog/react-query-as-a-state-manager) — Dominik Dorfmeister (TkDodo), 2021. Rank 6. Backs: §6.3. [^tkdodo-rq]
- [Don't over useState](https://tkdodo.eu/blog/dont-over-use-state) — Dominik Dorfmeister (TkDodo), 2020. Rank 6. Backs: §6.7. [^tkdodo-state]
- [Infinite loop error with V5 · pmndrs/zustand Discussion #2790](https://github.com/pmndrs/zustand/discussions/2790) — Zustand maintainers and users, 2024. Rank 6. Backs: §6.6. [^z-2790]
- [`research/react/state-management-2026-12-16/probes/probe-01.js`](../../../research/react/state-management-2026-12-16/probes/probe-01.js) — the `probe-01` block in §4.4 as `run-code-harness.mjs` extracted it in the research run of 2026-12-16: verify, one run on Node.js 24.22.1 (`node:24.22.1-alpine`), printed `user B sees cart=book`; the harness result is in `research/react/state-management-2026-12-16/verdicts/round-1.harness.json`. [^probe-01]

## Related

- `react/state-management/where-state-belongs.md`, `react/state-management/stores-compared.md`, `react/state-management/stores-with-server-components.md` — the typed docs distilled from this deep dive
- `javascript/best-practices/browser-component-frameworks.md` — rules `JB-F2` (Redux selector returning a new object), `JB-F3` (cache the `useSyncExternalStore` snapshot), `JB-F4` (split fast-changing context values, memoize the provider value)
- `performance/code-review/problem-classes-web-and-mobile-clients.md` — problem class `broad-store-subscription`
- `software-design/design-principles/source-of-truth-placement.md` — single source of truth beyond React
- `react-hook-form/index.md` — form state
- `javascript/index.md` — the language (closures, modules, immutability)
- `react/data-fetching/`, `react/core/`, `nextjs/rendering-and-routing/` — sibling subtopics
