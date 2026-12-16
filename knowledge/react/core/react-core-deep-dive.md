---
schema: deep-dive/v1
topic: react/core
status: verified
last-verified: 2026-12-16
applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "babel-plugin-react-compiler (react.dev installation page, read 2026-12-16)"]
last-updated: 2026-12-16
synthesized-into:
  - { path: react/core/render-commit-and-state.md, on: 2026-12-16 }
  - { path: react/core/effects.md, on: 2026-12-16 }
  - { path: react/core/suspense-transitions-and-actions.md, on: 2026-12-16 }
  - { path: react/core/react-compiler.md, on: 2026-12-16 }
  - { path: react/core/react-19-apis-and-rules.md, on: 2026-12-16 }
  - { path: react/core/upgrade-react-18-to-19.md, on: 2026-12-16 }
tags: [react, react-19, rendering, commit, state-snapshot, batching, hooks, effects, suspense, transitions, actions, use, react-compiler, strict-mode, upgrade]
ranked-sources: true
---

# React 19 core: how React renders and updates a UI

## Summary
**TL;DR:** React updates the screen in three steps: something triggers a render, React calls your components to work out what the UI should be, and React commits only the differences to the DOM (Document Object Model, the browser's tree of page elements). State is a fixed snapshot per render, so a set function queues a new render instead of changing the variable, and updates made in one event handler are batched into one re-render. React 19 lets Actions (the functions passed to `startTransition`) be async, and adds `use`, `useActionState` and `useOptimistic`, and removes several legacy APIs; 19.1 to 19.3 add Owner Stacks, `<Activity>`, `useEffectEvent`, `<ViewTransition>` and Fragment Refs.
**Use this when:** you need to know why a component re-rendered, why a state value looks stale, when an Effect runs (or should not exist), how Suspense and Transitions decide what to show while data loads, how a form Action with an optimistic update behaves, what Strict Mode does twice in development, how to adopt the React Compiler, or what breaks when upgrading from React 18 to 19.
**Depth:** the trigger, render and commit phases; state snapshots, the update queue and batching; the Rules of React and of Hooks; the Effect lifecycle and dependencies; Suspense boundaries and Transitions; Actions, `<form action>`, `useActionState`, `useOptimistic` and `use`; Strict Mode; the React Compiler's installation and incremental adoption; the 18 to 19 breaking changes; what 19.1, 19.2 and 19.3 added; and the common misconceptions about Effects, memoization, state updates, keys and dependencies. Server Components and Server Functions are only defined here; Next.js covers them in depth.

## 1. Mental model

**The problem.** A UI has to show the current data, and the data keeps changing because of clicks, typing and network responses. Writing DOM changes by hand for each change is slow and error-prone. React's answer is that you describe what the UI should look like for given inputs, and React works out the DOM changes.

**The thesis.** "Rendering" means React calling your components; it is not the same as the browser drawing pixels. React updates the screen in three steps: triggering a render, rendering the component, and committing to the DOM. After React has updated the DOM, the browser repaints the screen, which the React docs call "painting" to keep it apart from React's rendering ✅[^render-commit].

**The analogy.** react.dev compares this to a restaurant: components are cooks in the kitchen, React is the waiter, and the three steps are delivering the guest's order to the kitchen (trigger), preparing the order (render) and placing it on the table (commit) ✅[^render-commit].

**A concrete case.** A counter's button handler calls `setNumber(number + 1)` three times. The state update queues a render; React runs the whole handler first, then calls `Counter` once more, compares the new JSX (JavaScript XML, the HTML-like syntax components return) with the old, and changes only what differs, here the `<h1>` text. Section 4.1 shows why the counter shows 1, not 3.

**Scope.** This doc covers client-side React 19 (19.0 to 19.3): rendering, state, Hooks, Effects, Suspense, Transitions, Actions, `use`, Strict Mode, the React Compiler, and the upgrade from 18. It defines Server Components and Server Functions only by name. State-management libraries, fetching libraries, forms libraries, streaming server rendering and hydration are out of scope (see Related).

## 2. Concept architecture

| Part | What it is | Relates to |
|---|---|---|
| Component | A function React calls during rendering; it must return the same output for the same props, state and context | Hooks, render phase |
| Props and state | The inputs of one render; immutable snapshots for that render | Trigger (a state update), render |
| Hook | A function such as `useState` or `useEffect`, with rules on where it may be called | Component |
| Effect | Code that synchronizes a component with an external system, run after commit | Commit phase |
| Suspense boundary | A component that shows a `fallback` while its children are not ready | `use`, `lazy`, Transitions |
| Transition | A state update marked as non-urgent with `startTransition` | Suspense, Actions |
| Action | The function passed to `startTransition`, synchronous or asynchronous (React 19 adds async support), with automatic pending state | Transitions, forms, `useActionState`, `useOptimistic` |
| React Compiler | A build step that adds memoization (caching of results between renders) | Rules of React |
| Strict Mode | A development-only mode that runs some code twice to expose bugs | Purity, Effects |

- **Components, props and state.** Components must be idempotent: they are assumed to always return the same output for the same props, state and context; and a component's props and state are immutable snapshots with respect to a single render ✅[^rules]. Example: a click handler created during the render where `count` is 0 sees `count === 0` for its whole life.
- **Hooks.** Hooks are JavaScript functions that represent a special type of reusable UI logic, with restrictions on where they can be called ✅[^ref-index].
- **Effects.** Effects are for synchronizing with external systems, such as keeping a jQuery widget in sync with React state, or keeping search results in sync with the current query ✅[^no-effect].
- **Actions.** React 19 adds support for async functions in Transitions, to handle pending states, errors, forms and optimistic updates automatically ✅[^blog-19]. The `useTransition` reference calls the function passed to `startTransition` the "Action", and says it can be synchronous or asynchronous ✅[^usetransition].
- **React Compiler.** The React Compiler is a build-time optimization tool that automatically memoizes React components and values ✅[^ref-index].
- **Server Components and Server Functions (definitions only).** Server Components render ahead of time, before bundling, in an environment separate from the client application or the SSR (server-side rendering) server. A function marked with the `"use server"` directive gets a reference that the framework passes to the Client Component, and calling it on the client makes React send a request to the server to run it; the post calls such functions Server Actions, and says there is no directive for Server Components ✅[^blog-19]. The naming of these functions changed between sources (section 6.4); the Next.js side is in `knowledge/nextjs/`.

## 3. How it works

### 3.1 Step 1: trigger a render

A component renders for one of two reasons: it is the component's initial render, or the state of the component or one of its ancestors has been updated. The initial render is triggered by calling `createRoot` with the target DOM node and then its `render` method with your component; after that, updating a component's state with its set function automatically queues a render ✅[^render-commit].

```js
import { createRoot } from 'react-dom/client';
const root = createRoot(document.getElementById('root'));
root.render(<Image />);
```

### 3.2 Step 2: React renders your components

On the initial render React calls the root component; on later renders it calls the function component whose state update triggered the render, and it recurses into every component that one returns until nothing nested is left. During a re-render React calculates which properties changed since the previous render, but does nothing with that until the commit phase ✅[^render-commit].

Side effects therefore belong outside render (section 5.3).

### 3.3 Step 3: React commits to the DOM, then the browser paints

For the initial render React uses `appendChild()` to put the created DOM nodes on screen; for re-renders it applies the minimal operations, calculated while rendering, that make the DOM match the latest output, and it changes DOM nodes only where renders differ ✅[^render-commit]. So text typed into an `<input>` survives a re-render of its parent when the `<input>` itself did not change.

### 3.4 State as a snapshot, the update queue and batching

- **Snapshot.** Each render's state values are fixed: inside the first render's event handler, `number` is 0 however many times the handler calls `setNumber`. **Batching.** React waits until all the code in an event handler has run before processing the state updates, so the UI is not updated until the handler completes; this is called batching, and it lets you update several state variables, even in several components, without extra re-renders. React does not batch across separate intentional events such as two clicks: each click is handled separately ✅[^queueing].
- **The queue.** An updater function such as `n => n + 1` is queued and, during the next render, React goes through the queue to give the final state; a plain value such as `5` adds "replace with 5" to the queue and ignores what is already queued. **Updaters are part of rendering.** Updater functions run during rendering, so they must be pure and only return the result; in Strict Mode React runs each one twice and discards the second result ✅[^queueing].

### 3.5 Effects: setup, cleanup and dependencies

When the component commits, React runs the Effect's setup function; after every commit where a dependency changed, React first runs the cleanup with the old values and then the setup with the new values; after the component is removed from the DOM, React runs the cleanup once more. React compares each dependency with its previous value using `Object.is`; an Effect with no dependency array re-runs after every commit, and one with an empty array does not re-run when the component's props or state change ✅[^useeffect].

Timing: an Effect not caused by an interaction generally runs after the browser has painted the updated screen, while one caused by an interaction such as a click may run before the paint; and Effects only run on the client, never during server rendering ✅[^useeffect].

### 3.6 Suspense and Transitions

1. **What suspends, and the fallback.** A Suspense boundary is activated by lazy-loaded component code (`lazy`) and by reading a Promise with `use`; it does not detect data fetched inside an Effect or an event handler. It switches to its `fallback` while its children suspend and back to them when the data is ready, and if the fallback itself suspends, the closest parent boundary is activated ✅[^suspense].
2. **Pre-warming (new in 19).** In React 19, when a component suspends, React commits the nearest boundary's fallback at once, without waiting for the whole sibling tree, and then schedules another render of the suspended siblings to "pre-warm" lazy requests ✅[^upgrade].
3. **Re-suspending and reveal throttling.** If content already shown suspends again, the fallback comes back unless the update came from `startTransition` or `useDeferredValue`. During a Transition React waits until enough data has loaded to avoid an unwanted fallback, but newly rendered boundaries still show their fallbacks at once, and React never delays a render that results from an urgent update. React reveals suspended content at most once every 300 ms, measured from the last reveal, and reveals boundaries that become ready within that window together ✅[^suspense].
4. **What `startTransition` marks, and interruption.** React calls the function passed to `startTransition` at once and marks the state updates scheduled synchronously during that call as Transitions; set functions called after an `await` currently need another `startTransition` wrapper, and state updates inside a `setTimeout` are not marked as Transitions. A Transition update is interrupted by other state updates: if the user types while a chart re-renders in a Transition, React handles the input and then restarts rendering the chart ✅[^usetransition].

### 3.7 Actions, forms, `useActionState`, `useOptimistic` and `use`

- **Pending state.** An async Transition sets `isPending` to true at once, makes the requests, and sets it back to false after the Transitions finish; the pending state resets when the final state update is committed. **`useActionState`** takes an Action and returns a wrapped Action; when the wrapped Action is called, the Hook returns the Action's last result as data and its pending state ✅[^blog-19].
- **Forms.** Functions can be passed as the `action` and `formAction` props of `<form>`, `<input>` and `<button>`; when a `<form>` Action succeeds, React resets the form automatically for uncontrolled components, and `requestFormReset` resets it by hand. `useFormStatus` (from `react-dom`) reads the status of the parent `<form>` as if the form were a Context provider ✅[^blog-19].
- **`useOptimistic`.** The optimistic state equals `value` unless an Action is pending; while one is, it equals the reducer's result, or the value passed to the set function when there is no reducer. If the Action throws, the Transition still ends and React renders with whatever `value` currently is ✅[^useoptimistic].
- **`use`.** Reading a promise with `use` suspends until the promise resolves. Like a Hook, `use` can only be called in render, but unlike Hooks it can be called conditionally ✅[^blog-19].

### 3.8 Strict Mode in development

- Strict Mode calls each component function twice during development to surface mistakes caused by impure functions ✅[^render-commit].
- It runs one extra development-only setup and cleanup cycle of each Effect before the first real setup, a stress test that the cleanup mirrors the setup ✅[^useeffect].
- In React 19, the second render reuses the `useMemo` and `useCallback` results of the first, and ref callbacks are double-invoked on initial mount, to simulate a mounted component being replaced by a Suspense fallback ✅[^upgrade].

### 3.9 What the React Compiler does to a component

The compiled output imports `c` from `react/compiler-runtime` and keeps the returned JSX in a cache slot, so a component that returns `<div>Hello World</div>` builds that element once and reuses it on later renders. When the compiler's ESLint rule reports an error, the compiler skips only that component or Hook and keeps optimizing the rest of the codebase ✅[^compiler-install].

## 4. Worked examples

### 4.1 Batching and the snapshot: the "+3" counter

Input: a button whose handler calls `setNumber(number + 1)` three times, starting from 0. One might expect three increments, but `number` is 0 in that render, so all three calls are `setNumber(0 + 1)`. With `setNumber(n => n + 1)` three times, React passes 0 to the first updater, 1 to the second and 2 to the third, stores 3 as the final result and returns it from `useState` ✅[^queueing].

### 4.2 Derived state: `fullName`

Input: `firstName` 'Taylor' and `lastName` 'Swift'. Storing `fullName` in state and setting it in an Effect does an entire render pass with a stale `fullName`, then re-renders with the updated value; the fix is `const fullName = firstName + ' ' + lastName;` computed during rendering ✅[^no-effect].

### 4.3 A fetch race in an Effect

Input: the user types "hello" quickly, so the query goes "h", "he", "hel", "hell", "hello" and each change starts a fetch. If the "hell" response arrives after the "hello" response, it calls `setResults()` last and the wrong results show; the fix is a cleanup function that ignores stale responses ✅[^no-effect].

```js
useEffect(() => {
  let ignore = false;
  fetchResults(query, page).then(json => {
    if (!ignore) setResults(json);
  });
  return () => { ignore = true; };
}, [query, page]);
```

### 4.4 A form Action with an optimistic update

The `useOptimistic` reference walks through one update: with `value` 'a', calling `setOptimistic('b')` renders 'b' at once and keeps showing it through an `await` and through suspension, then the new value commits for both `value` and the optimistic state in a single render; if `saveChanges` returns 'c', both end as 'c', not 'b'. Its form example starts with the name 'Alice'; the mock `updateName` waits 1000 ms and returns the submitted name. On submit, the optimistic name shows the new name at once while the request runs; when it completes, both the name and the optimistic name show the name the request returned. The setter is called directly in the form Action, and the state update after the `await` is wrapped in `startTransition` ✅[^useoptimistic]:

```js
async function submitAction(formData) {
  const newName = formData.get('name');
  setOptimisticName(newName);
  const updatedName = await updateName(newName);
  startTransition(() => {
    action(updatedName);
  });
}
```

### 4.5 Suspense: a fallback, then a Transition that keeps the old page

- `<Suspense fallback={<Loading />}>` around `Albums`: while `Albums` suspends to fetch its list, React shows `Loading`; when the data arrives, it hides `Loading` and renders the albums. Search input: type "a", wait for the results, then type "ab"; without deferral, the results for "a" are replaced by the loading fallback ✅[^suspense-md].
- Navigation: pressing a button made a component inside `ArtistPage` suspend, and since the closest boundary was near the root, the whole layout was replaced by `BigSpinner`; wrapping `setPage(url)` in `startTransition` tells React to keep showing the previous page instead. The Transition only waits long enough to avoid hiding already revealed content: a new nested boundary around `Albums` still shows its fallback. To show the fallback when navigating to different content, such as another user's profile, give the boundary a `key` ✅[^suspense-md].

### 4.6 Why a function or object dependency changes every render (a JavaScript probe)

Each render calls the component function again, so a function or object created in its body is a new value each time. `Object.is`, the comparison React uses for dependencies, then reports a change.

```js verify id=probe-01 runtime=node24 expect="stdout:sameFn=false sameObj=false nanEqual=true"
// A plain function called twice, the way React calls a component once per render.
function Component() {
  const handleClick = () => {};
  const options = { page: 1 };
  return { handleClick, options };
}
const r1 = Component();
const r2 = Component();
console.log(
  `sameFn=${Object.is(r1.handleClick, r2.handleClick)} ` +
  `sameObj=${Object.is(r1.options, r2.options)} ` +
  `nanEqual=${Object.is(NaN, NaN)}`
);
```

On Node.js 24.22.1 (image `node:24.22.1-alpine`, Linux kernel 6.18.58.1-microsoft-standard-WSL2), run on 2026-12-16, this printed `sameFn=false sameObj=false nanEqual=true`: two calls produced two different functions and two different objects, and `Object.is` treats `NaN` as equal to itself ✅[^probe-01].

## 5. Reference & invariants

### 5.1 The `react` package in 19.3

The react.dev reference, versioned 19.3, lists the following, and says its Legacy APIs are still exported from `react` but not recommended for new code ✅[^ref-index]:

| Group | Members |
|---|---|
| Hooks | `useActionState`, `useCallback`, `useContext`, `useDebugValue`, `useDeferredValue`, `useEffect`, `useEffectEvent`, `useId`, `useImperativeHandle`, `useInsertionEffect`, `useLayoutEffect`, `useMemo`, `useOptimistic`, `useReducer`, `useRef`, `useState`, `useSyncExternalStore`, `useTransition` |
| Components | `<Fragment>` (`<>`), `<Profiler>`, `<StrictMode>`, `<Suspense>`, `<Activity>`, `<ViewTransition>` |
| APIs | `act`, `addTransitionType`, `cache`, `cacheSignal`, `captureOwnerStack`, `createContext`, `lazy`, `memo`, `startTransition`, `use`, `experimental_taintObjectReference`, `experimental_taintUniqueValue` |
| Legacy APIs | `Children`, `cloneElement`, `Component`, `createElement`, `createRef`, `forwardRef`, `isValidElement`, `PureComponent` |

### 5.2 What each 19.x minor added

| Release | Added or changed |
|---|---|
| 19.0.0 (December 5, 2024) | `startTransition` accepts async functions; `useActionState`, `useOptimistic` and `use` ✅[^changelog] |
| 19.1.0 (March 28, 2025) | Owner Stacks and `captureOwnerStack`, development builds only; enhanced support for Suspense boundaries anywhere, including the client, the server and during hydration; `useId` format changed from `:r123:` to `«r123»`; `React.act` no longer in production builds ✅[^changelog] |
| 19.2.0 (October 1, 2025) | `<Activity>` (hides and restores its children's UI and internal state), `useEffectEvent` (Effect Events), `cacheSignal` (for Server Components); React DOM batches Suspense boundary reveals, matching client-side rendering; `useId` uses underscores instead of `:` ✅[^changelog] |
| 19.3.0 (September 9, 2026) | `<ViewTransition />` and `addTransitionType`; Fragment Refs (refs on `<Fragment />`); `react-dom`'s `browser()`, so that `use(browser())` inside a Suspense boundary marks a subtree browser-only; Trusted Types integration; Owner Stacks limited to 10 frames; `onReset` fires on automatic form resets; resize-event updates batched until the next frame; Strict Mode double-invokes Effects after Fast Refresh and during hydration, and no longer invokes Effects on moved children; a development-only warning when a component appears to have been unblocked by calling `use()` conditionally ✅[^rel-1930] |

### 5.3 Rules of React

- The Rules of React are rules, not guidelines: if they are broken, the app likely has bugs; react.dev strongly recommends Strict Mode together with React's ESLint plugin to follow them. Props and state are immutable: never mutate them directly. Values passed to or returned from a Hook should not be modified, and values must not be mutated after being used in JSX. Never call component functions directly (use them only in JSX), and never pass Hooks around as regular values. Rules of Hooks: call Hooks only at the top level of a React function, before any early return, never inside loops, conditions or nested functions, and only from React functions, never from regular JavaScript functions ✅[^rules].
- During a render a component may update only its own state; updating another component's state during render is an error, and a guard condition such as `items !== prevItems` is needed to avoid loops ✅[^no-effect].

### 5.4 Effects, Transitions and Actions

- Dependencies list every reactive value used in the setup (props, state, and variables and functions declared in the component body); the list must have a constant number of items and be written inline. Effect Events (`useEffectEvent`) are not reactive and must always be left out of an Effect's dependencies ✅[^useeffect].
- `startTransition` has a stable identity: it is often left out of Effect dependencies, and including it does not make the Effect fire. Transition updates cannot be used to control text inputs ✅[^usetransition].
- The `useOptimistic` set function must be called inside an Action; called outside one, React warns "An optimistic state update occurred outside a Transition or Action" and the optimistic state renders only briefly ✅[^useoptimistic].
- `use`: without a framework, a Promise read with `use` must be cached so the same instance is reused across renders ✅[^suspense-md].

### 5.5 React Compiler setup

- Install: `npm install -D babel-plugin-react-compiler@latest`. It is designed to work best with React 19 and also supports React 17 and 18, and to work without configuration by default; options are for special circumstances such as targeting React versions below 19. The compiler must run first in the Babel plugin pipeline, because it needs the original source. Vite: with `@vitejs/plugin-react` 6.0.0 or later you can use `reactCompilerPreset`; 6.0.0 removed the inline Babel option, which older versions can still use ✅[^compiler-install].
- Lint: the compiler rules ship in `eslint-plugin-react-hooks`, in the `recommended-latest` preset, and report violations of the Rules of React. Check it works: compiled components show a "Memo ✨" badge in React DevTools. If a component causes issues after compilation, you can temporarily opt it out with the `"use no memo"` directive ✅[^compiler-install].
- Incremental adoption has three approaches: Babel overrides per directory, opt-in with `"use memo"`, and runtime gating with feature flags. With `compilationMode: 'annotation'`, you must add `"use memo"` to every component and custom Hook you want optimized, including new ones; a Babel `overrides` entry with `test: './src/modern/**/*.{js,jsx,ts,tsx}'` applies the compiler only to that directory; and with gating, the optimized version runs when the gate returns true and the original code runs otherwise ✅[^compiler-incr].

### 5.6 Upgrading from React 18 to 19

- React 18.3 is 18.2 plus warnings for the deprecated APIs and other changes needed for 19; the upgrade guide recommends moving to 18.3 first, and React 19 requires the new JSX transform. Commands: `npm install --save-exact react@^19.0.0 react-dom@^19.0.0`, then the codemods `npx codemod@latest react/19/migration-recipe` and, for TypeScript types, `npx types-react-codemod@latest preset-19 ./path-to-app` ✅[^upgrade].
- Removed in 19 ✅[^upgrade]:

  | Removed | Use instead |
  |---|---|
  | `propTypes` checks (now silently ignored) | TypeScript or another type checker |
  | `defaultProps` on function components | ES6 default parameters (class components keep `defaultProps`) |
  | Legacy Context (`contextTypes`, `getChildContext`) | `contextType` |
  | String refs | Ref callbacks |
  | Module pattern factories | Regular functions |
  | `React.createFactory` | JSX |
  | `ReactDOM.render`, `ReactDOM.hydrate` | `createRoot`, `hydrateRoot` |
  | `ReactDOM.unmountComponentAtNode` | `root.unmount()` |
  | `ReactDOM.findDOMNode` | DOM refs |
  | `act` from `react-dom/test-utils` (other test-utils functions now error) | `act` from `react` |
  | UMD (Universal Module Definition) builds | For a script tag, an ESM-based (ECMAScript module) CDN such as esm.sh |

- Errors: errors not caught by an Error Boundary are reported to `window.reportError`, and caught ones to `console.error`. Deprecated: `element.ref` in favour of `element.props.ref`; `react-test-renderer` logs a deprecation warning and uses concurrent rendering ✅[^upgrade].
- New in 19: function components receive `ref` as a prop, so new components no longer need `forwardRef`; `<Context>` can be rendered as a provider instead of `<Context.Provider>`; a ref callback may return a cleanup function, which React calls on unmount instead of calling the ref with `null`. Because of ref cleanups, TypeScript rejects any other return value from a ref callback, and the usual fix is to stop using implicit returns: `ref={current => (instance = current)}` becomes `ref={current => {instance = current}}`. `useActionState` was called `ReactDOM.useFormState` in the Canary releases; it was renamed and `useFormState` deprecated ✅[^blog-19].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

**"`useEffect` is the place for derived state and data fetching."** Wrong for derived state: when a value can be calculated from props or state, react.dev says not to put it in state but to calculate it during rendering. The harm of the Effect version: a whole render pass with a stale value, then another render, and state variables that can get out of sync. For fetching the belief is half true: react.dev allows fetching in an Effect to keep results in sync with a query, but says modern frameworks provide more efficient built-in data fetching ✅[^no-effect], and Suspense does not detect data fetched in an Effect (section 3.6). Acting on it also costs caching: in the React issue tracker, gaearon (marked as a repository Collaborator) advises using the framework's data fetching, else a client-side cache, and notes that without any caching the Back button always shows a spinner instead of cached data ✅[^issue-24502]. Instead: compute derived values in render (section 4.2), and fetch through a framework or a cache; when you do fetch in an Effect, add the cleanup of section 4.3.

**"Memoize everything with `useMemo`, `useCallback` and `memo`."** Wrong: react.dev says memoizing a calculation might make sense when its logged time adds up to a significant amount (say, 1 ms or more), and that the most accurate timings come from a production build, since Strict Mode renders each component twice in development ✅[^no-effect]. Wrapping alone does not help: `memo` stops a re-render only when no prop has changed, and if a single prop changes the component re-renders as if no memoization happened; objects and functions declared inside the component are re-created on every re-render, their references change, and memoization does not work ✅[^devto-compiler]. Instead: measure first, and see section 6.4 for how far the React Compiler replaces manual memoization. The rule catalog is `JB-F5` and `JB-F6` in `knowledge/javascript/best-practices/browser-component-frameworks.md`.

**"`setState` updates the variable immediately."** Wrong: each render's state values are fixed, so in a handler of the render where `number` is 0, three `setNumber(number + 1)` calls are all `setNumber(0 + 1)`, not three increments ✅[^queueing] (section 4.1). The overreacted guide to `useEffect` puts it as: the `count` constant inside a render does not change over time; the component is called again, and each render sees its own `count` ✅[^overreacted]. Worse, calling a setter unconditionally in the component body (`setX(x + 2)`) does not render 2: React re-renders at once whenever a setter runs during render, so the component never terminates ✅[^hooks-paper]. Instead: read the new value in the next render, or pass an updater function (`n => n + 1`) when the next state depends on the queued ones (section 3.4).

**"Keys are only for lists."** Wrong: a `key` on a single component tells React to treat components with different keys as different components; changing it recreates the DOM and resets the state of that component and all its children. The harm of not using one: React normally preserves state when the same component renders in the same spot, so in react.dev's example the comment state is not reset when the user navigates to another profile, and it is easy to post a comment on the wrong user's profile ✅[^no-effect]. List keys are covered by `JB-F1` in the catalog above.

### 6.2 Effects that go wrong

- **Stale closures.** An interval Effect with `[]` that calls `setCount(count + 1)` only increments once: the Effect from the first render keeps calling `setCount(0 + 1)` every second. With the updater form `setCount(c => c + 1)` the Effect no longer reads `count` from the render scope, so it no longer needs `count` as a dependency ✅[^overreacted]. For values an Effect must read without re-running, see Effect Events in section 5.4.
- **Lying dependency arrays.** `[]` is safe only when the Effect uses no value from React's data flow, and is a common source of bugs when it does. "A function never changes" is a misconception: a function defined inside a component changes on every render (the probe in section 4.6 shows the JavaScript side). Fetching in an Effect with no dependency array, or with a value that always changes, can cause an infinite loop, and removing a used dependency or writing `[]` is usually the wrong fix. The `exhaustive-deps` rule of `eslint-plugin-react-hooks` reports missing dependencies as you type ✅[^overreacted].
- **Effects run twice in development.** Effects firing twice under `<React.StrictMode>` was added in React 18 and is expected behaviour ✅[^issue-24502]. react.dev's fix: if the extra development cycle causes a problem, implement the cleanup function so that it stops or undoes whatever the setup does ✅[^useeffect]; an `ignore` flag set in the cleanup does not prevent the second fetch in development, but discards the first result, and production makes only one fetch ✅[^issue-24502].

### 6.3 Rules that fail silently

- **Mutating state or props.** Rendering must be a pure calculation that does not change objects or variables that existed before rendering; otherwise you can encounter confusing bugs and unpredictable behaviour as the codebase grows in complexity ✅[^render-commit].
- **Conditional Hook calls.** React identifies `useState` calls by their evaluation order within a component instance; in the paper's `OutOfOrder` example, a `useState` inside a condition makes a later `useState` read the wrong cell (`z` becomes 0) once the condition flips. The React linter can catch Rule violations, but as a linter it cannot guarantee soundness ✅[^hooks-paper].
- **`use` and the 19.3 warning.** `use` may be called conditionally (section 3.7), but 19.3.0 added a development-only warning for a component that appears to have been unblocked by a conditional `use()` call (section 5.2); the release notes do not describe the pattern further.

### 6.4 Conflicts between sources

- ⚖️ open conflict — **Do several Transitions render together?** The `useTransition` reference says that with several ongoing Transitions React currently batches them together, a limitation that may be removed in a future release ✅[^usetransition] (Rank 1). The 19.3.0 release notes say Transitions now render independently instead of being entangled into a single render ✅[^rel-1930] (Rank 1). Both are Rank 1, and the reference page is labelled v19.3 yet still says React currently batches them; no source settles which describes 19.3.
  Lab observation since (react 19.3.1, development build, with 19.2.9 as the control): an unrelated Transition committed while another was suspended on data, which 19.2.9 did not do, but the updates of two async Actions in flight at once still committed together when the slower one finished, on both versions; see [suspense-transitions-and-actions.md](suspense-transitions-and-actions.md), Edge cases, and `research/nextjs/lab-conflicts-2026-12-16/README.md`, run 1.
- **What is an Action? (settled)** The React 19 release post says, by convention, functions that use async transitions are called Actions ✅[^blog-19] (Rank 1), which adds an async condition. The `useTransition` reference (Rank 1, labelled v19.3) settles it: any function passed to `startTransition` is an Action, synchronous or asynchronous (section 2), and the 19.0.0 changelog also calls functions passed to `startTransition` Actions. The post's wording is the narrower usage: it holds for the async Actions it introduces.
- ⚖️ open conflict — **Does the React Compiler remove manual memoization?** The compiler overview says it handles memoization for you, eliminating the need for manual `useMemo`, `useCallback` and `React.memo` ✅[^compiler] (Rank 1). "You Might Not Need an Effect" says it removes the need for manual `useMemo` in many cases ✅[^no-effect] (Rank 1). A practitioner's test on a real app (Rank 6) found that of 9 noticeable re-render cases the compiler fixed 2 fully, none in 2 others, and part of the rest; where nothing was fixed, the compiler had bailed out of the component because of one call into an external fuzzy-search library; the same author expects that for most apps, turning the compiler on and forgetting about memoization is enough ✅[^devto-compiler].
  Lab observation since (babel-plugin-react-compiler 1.0.0, react 19.3.1): the compiler cached a clean parent's child element without `useMemo` or `memo`, and skipped a parent that wrote a ref during render, where only a hand-written `memo` kept the child from re-rendering; one component pair cannot settle "always" against "in many cases". See [react-compiler.md](react-compiler.md), Edge cases, and `research/nextjs/lab-conflicts-2026-12-16/README.md`, run 2.
- **Server Functions or Server Actions.** The React 19 release post (December 2024) calls functions marked `"use server"` Server Actions ✅[^blog-19]; the 19.0.0 changelog calls the same feature "server functions" ✅[^changelog]. It is a renaming, not a disagreement on behaviour; this knowledge base uses Server Functions, like `knowledge/nextjs/`.
- **When a form resets.** The React 19 post's summary says function `action` props reset the form automatically after submission ✅[^blog-19]; its detailed section narrows this to a successful Action and uncontrolled components (section 3.7), which governs.
- **Fetch races: a flag or a framework?** The overreacted guide offers cancelling in the cleanup, or tracking it with a boolean as the easiest stopgap ✅[^overreacted] (Rank 6); the issue thread points to a framework or a client cache first ✅[^issue-24502] (Rank 6). react.dev (Rank 1) holds both: a cleanup that ignores stale responses (section 4.3) and frameworks as the more efficient option (section 6.1).

### 6.5 Trade-offs

| Choice | Option A | Option B | Where the evidence is |
|---|---|---|---|
| Fetching data | In an Effect, with a cleanup that ignores stale responses: Suspense does not see it, and without a cache the Back button shows a spinner | A framework's data fetching or a client-side cache: react.dev calls framework fetching more efficient | Sections 4.3, 3.6, 6.1 |
| Memoization | Manual `useMemo` / `memo` where a measured calculation takes about 1 ms or more | The React Compiler: automatic, but how much manual memoization it replaces is an open conflict | Sections 6.1, 6.4 |
| A state update that suspends | Urgent update: already shown content is replaced by the fallback | `startTransition`: React keeps the shown content until enough data has loaded | Sections 3.6, 4.5 |

- Batching makes updates faster and avoids "half-finished" renders, but the UI does not update until the event handler and all its code complete ✅[^queueing].

## References

- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: §2 Hooks and React Compiler, §5.1 API inventory. [^ref-index]
- [CHANGELOG.md at v19.3.1](https://github.com/react/react/blob/v19.3.1/CHANGELOG.md) — React repository, 2026 (newest entry 19.2.7). Rank 1. Backs: §5.2 19.0.0 to 19.2.0, §6.4 naming. [^changelog]
- [Release 19.3.0](https://github.com/react/react/releases/tag/v19.3.0) — React repository, 2026-09-09. Rank 1. Backs: §5.2 19.3.0, §6.4 independent Transitions. [^rel-1930]
- [Render and Commit](https://react.dev/learn/render-and-commit) — React team (react.dev), living. Rank 1. Backs: §1, §3.1 to §3.3, §3.8, §6.3 purity. [^render-commit]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: §2 Actions and Server Components, §3.7, §5.6 new in 19, §6.4. [^blog-19]
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: §2 purity and snapshots, §5.3. [^rules]
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: §3.6 pre-warming, §3.8 Strict Mode in 19, §5.6. [^upgrade]
- [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates) — React team (react.dev), living. Rank 1. Backs: §3.4, §4.1, §6.1, §6.5. [^queueing]
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: §3.5, §3.8, §5.4, §6.2. [^useeffect]
- [useTransition](https://react.dev/reference/react/useTransition) — React team (react.dev), living. Rank 1. Backs: §2 Actions, §3.6, §5.4, §6.4. [^usetransition]
- [&lt;Suspense&gt;](https://react.dev/reference/react/Suspense) — React team (react.dev), living. Rank 1. Backs: §3.6. [^suspense]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: §2 Effects, §4.2, §4.3, §5.3, §6.1, §6.4. [^no-effect]
- [React Compiler](https://react.dev/learn/react-compiler) — React team (react.dev), living. Rank 1. Backs: §6.4 compiler conflict. [^compiler]
- [Installation](https://react.dev/learn/react-compiler/installation) — React team (react.dev, React Compiler section), living. Rank 1. Backs: §3.9, §5.5. [^compiler-install]
- [Incremental Adoption](https://react.dev/learn/react-compiler/incremental-adoption) — React team (react.dev, React Compiler section), living. Rank 1. Backs: §5.5 incremental adoption. [^compiler-incr]
- [useOptimistic (react.dev source at commit 3d9862b)](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useOptimistic.md) — React team (reactjs/react.dev repository), 2026. Rank 1. Backs: §3.7, §4.4, §5.4. [^useoptimistic]
- [Suspense (react.dev source at commit 3d9862b)](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/Suspense.md) — React team (reactjs/react.dev repository), 2026. Rank 1. Backs: §4.5, §5.4. [^suspense-md]
- [On the Expressive Power of Hook-Indexed State](https://arxiv.org/html/2610.32925) — arXiv:2610.32925v2 [cs.PL], 2026. Rank 2. Backs: §6.1 setter during render, §6.3 conditional Hooks. [^hooks-paper]
- [How React Compiler Performs on Real Code](https://dev.to/adevnadia/how-react-compiler-performs-on-real-code-5gkf) — Nadia Makarevich (DEV Community), 2024. Rank 6. Backs: §6.1 memoization, §6.4 compiler test. [^devto-compiler]
- [Bug: useEffect runs twice on component mount (StrictMode, NODE_ENV=development) · Issue #24502](https://github.com/react/react/issues/24502) — React GitHub issue, 2022. Rank 6. Backs: §6.1 fetching advice, §6.2 double Effects, §6.4. [^issue-24502]
- [A Complete Guide to useEffect](https://overreacted.io/a-complete-guide-to-useeffect/) — overreacted (personal blog), 2019. Rank 6. Backs: §6.1 state per render, §6.2 stale closures and dependencies, §6.4. [^overreacted]
- [`research/react/core-2026-12-16/probes/probe-01.js`](../../../research/react/core-2026-12-16/probes/probe-01.js) — the `probe-01` block in §4.6 as `run-code-harness.mjs` extracted it in the research run of 2026-12-16: verify, Node.js 24.22.1 (image `node:24.22.1-alpine`, Linux kernel 6.18.58.1-microsoft-standard-WSL2, Docker 29.9.2), prints `sameFn=false sameObj=false nanEqual=true`. [^probe-01]

## Related

- `react/core/render-commit-and-state.md`, `react/core/effects.md`, `react/core/suspense-transitions-and-actions.md`, `react/core/react-compiler.md`, `react/core/react-19-apis-and-rules.md`, `react/core/upgrade-react-18-to-19.md` — the typed docs distilled from this deep dive.
- `javascript/best-practices/browser-component-frameworks.md` — the rule catalog: list keys (`JB-F1`), context value memoization (`JB-F4`), the 1 ms `useMemo` threshold (`JB-F5`), the React Compiler and manual memoization (`JB-F6`), Effect fetch waterfalls (`JB-F7`), `lazy` (`JB-F8`).
- `performance/code-review/problem-classes-web-and-mobile-clients.md` — hydration, unstable list identity, broad subscriptions.
- `javascript/async/event-loop-and-async-await.md` and `javascript/browser/index.md` — the event loop, the DOM and events.
- `js-runtime/index.md` — V8 and Node.js.
- `react-hook-form/index.md` — forms with react-hook-form.
- `nextjs/index.md` — Server Components and Server Functions in Next.js.
- `react/state-management/index.md`, `react/data-fetching/index.md`, `react/ui-libraries/index.md` — sibling React subtopics.
