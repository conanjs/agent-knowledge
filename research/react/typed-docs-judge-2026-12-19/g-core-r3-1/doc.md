# Joined judge input: 2 typed docs of knowledge/react/ (round 3)

This file joins 2 `knowledge-doc/v1` docs so that one judge can check the added claims left unsampled by rounds 1 and 2 (round 3); each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. `claims.json` lists the claims to ground, each with its doc.


## [D1] React rendering, commit and state snapshots
Doc D1: `knowledge/react/core/render-commit-and-state.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]

## [D1] Summary
**TL;DR:** React updates the screen in three steps: something triggers a render, React calls your components to work out what the UI (user interface) should be, and React commits only the differences to the DOM (Document Object Model, the browser's tree of page elements). The state a component reads is a fixed snapshot for that render, so a set function queues a new render instead of changing the variable, and the updates made in one event handler are processed together. In development, Strict Mode calls components and updater functions twice to expose code that is not pure.
**Use this when:** a component re-rendered and you want to know why, a state value looks stale right after a set call, a counter adds 1 where you expected 3, state survives (or is lost) when the data behind a component changes, or something runs twice in development only.
**Not this doc:** code that runs after the commit → `react/core/effects.md`; what React shows while data loads, and non-urgent updates → `react/core/suspense-transitions-and-actions.md`; the full list of rules with their exact wording → `react/core/react-19-apis-and-rules.md`; where a piece of state should live → `react/state-management/where-state-belongs.md`.

## [D1] Problem
Three beliefs break React code. The first is that calling a set function changes the variable on the next line: it does not, so `setNumber(number + 1)` three times in one handler adds 1, not 3. The second is that "render" means "the browser redraws": in React it means "React calls your component function", which can happen without any DOM change. The third is that a component function runs exactly once per update: in development under Strict Mode it runs twice, and code that changes something outside itself during render then shows a bug that was already there.

## [D1] Mental model
**Analogy:** react.dev compares React to a restaurant: components are cooks in the kitchen, React is the waiter, and an update is an order that is delivered to the kitchen (trigger), prepared (render) and placed on the table (commit) ✅[^D1-render-commit]. The waiter does not run to the kitchen at the first dish mentioned: they let the guest finish the whole order first, which is how updates in one event handler are batched ✅[^D1-queueing]. State works like a photograph taken when the render starts: every line of that render, and every event handler created in it, looks at the same photograph, however many new photographs have been ordered since.

**Artifact:** a counter whose handler asks for three updates and gets one:
```jsx
import { useState } from 'react';

export default function Counter() {
  const [number, setNumber] = useState(0);        // the snapshot for this render
  return (
    <>
      <h1>{number}</h1>
      <button onClick={() => {
        setNumber(number + 1);                    // number is 0 here: queues "replace with 1"
        setNumber(number + 1);                    // still 0: queues "replace with 1"
        setNumber(number + 1);                    // still 0: queues "replace with 1"
      }}>+3</button>
    </>
  );
}
```

## [D1] How it works
Three actors take part:
- **Your component** — its job: return JSX (JavaScript XML, the HTML-like syntax a component returns) for its current props and state, via a function React calls.
- **React** — its job: decide when to call components, compare the new output with the previous one and change the DOM, via the root created with `createRoot`.
- **The browser** — its job: draw the changed DOM on screen.

1. **Trigger.** A component renders for one of two reasons: it is its initial render, or its state, or the state of one of its ancestors, has been updated. The initial render is triggered by calling `createRoot` with the target DOM node and then its `render` method with your component; after that, updating a component's state with its set function automatically queues a render ✅[^D1-render-commit].
2. **Render.** "Rendering" is React calling your components. On the initial render React calls the root component; on later renders it calls the function component whose state update triggered the render, and it continues recursively into every component that one returns until no nested component is left. During a re-render React calculates which properties changed since the previous render, and does nothing with that information until the commit ✅[^D1-render-commit].
3. **Purity is what makes step 2 safe.** Rendering must always be a pure calculation: given the same inputs a component should always return the same JSX, and it should not change any objects or variables that existed before rendering ✅[^D1-render-commit]. The Rules of React state it as: components must be idempotent (they are assumed to always return the same output for the same props, state and context), a component's props and state are immutable snapshots with respect to a single render, and side effects should not run in render, because React can render components multiple times ✅[^D1-rules].
4. **Commit, then paint.** For the initial render React uses the `appendChild()` DOM API to put the DOM nodes it created on screen; for re-renders it applies the minimal necessary operations, calculated while rendering, to make the DOM match the latest rendering output, and it changes DOM nodes only if there is a difference between renders. After React has updated the DOM, the browser repaints the screen; the React docs call that step "painting" to keep it apart from React's rendering ✅[^D1-render-commit].
5. **State is a snapshot.** Each render's state values are fixed: inside the first render's event handler `number` is always 0, however many times the handler calls the set function. Setting state does not change the variable in the existing render; it requests a new render ✅[^D1-queueing].
6. **Batching.** React waits until all the code in the event handlers has run before it processes the state updates, so the re-render happens only after all the set calls. This lets one handler update several state variables, even from several components, without triggering too many re-renders. React does not batch across multiple intentional events such as clicks: each click is handled separately ✅[^D1-queueing].
7. **The update queue.** A set function accepts a value or an updater function. An updater function such as `n => n + 1` is added to a queue; any other value, such as `5`, adds "replace with 5" to the queue and ignores what is already queued. During the next render React goes through the queue, passing each updater the result of the previous entry, and returns the final value from `useState`. Updater functions run during rendering, so they must be pure and only return the result ✅[^D1-queueing].
8. **Identity and keys.** Normally React preserves a component's state when the same component is rendered in the same spot. A `key` changes that: two components with different keys are treated as two different components that should not share any state, and whenever the key changes React recreates the DOM and resets the state of that component and all of its children ✅[^D1-no-effect]. Keys on list items are rule `JB-F1` in `javascript/best-practices/browser-component-frameworks.md`.
9. **Strict Mode doubles the pure parts in development.** Inside `<StrictMode>`, React calls some functions twice in development, only the ones that should be pure: the component function body (top-level logic, not the code inside event handlers) and the functions passed to `useState`, set functions, `useMemo` or `useReducer` ✅[^D1-strictmode]. For an updater function React discards the second result ✅[^D1-queueing]. In React 19 the second render reuses the `useMemo` and `useCallback` results of the first, and ref callback functions are double-invoked on initial mount, to simulate a mounted component being replaced by a Suspense fallback ✅[^D1-upgrade]. Strict Mode also runs one extra setup and cleanup cycle for every Effect in development ✅[^D1-strictmode]; `react/core/effects.md` explains what that tests. The checks run only in development ✅[^D1-strictmode].

## [D1] Worked example
The counter of the Mental model starts at 0. One click on "+3", four variants of the handler ✅[^D1-queueing]:

| Handler body | Queue after the handler | Next render shows | Why |
|---|---|---|---|
| `setNumber(number + 1)` three times | replace with 1, replace with 1, replace with 1 | 1 | `number` is 0 in this render, so each call is `setNumber(0 + 1)` |
| `setNumber(n => n + 1)` three times | three updater functions | 3 | React passes 0 to the first updater, 1 to the second and 2 to the third, and stores 3 |
| `setNumber(number + 5)`, then `setNumber(n => n + 1)` | replace with 5, one updater | 6 | The updater receives 5 |
| `setNumber(number + 5)`, `setNumber(n => n + 1)`, `setNumber(42)` | replace with 5, one updater, replace with 42 | 42 | A plain value ignores what is already queued |

In every variant React calls `Counter` once more after the handler finishes, compares the new JSX with the old, and changes only the text of the `<h1>`.

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
| A parent re-renders every second and its child holds an `<input>` the user typed into | The typed text stays ✅[^D1-render-commit] | React sees the `<input>` in the same place in the JSX as last time and does not touch it or its value ✅[^D1-render-commit] |
| The same component is rendered in the same spot for different data (a profile page for another user) | Its state is kept: in react.dev's example the comment draft is not reset, and it is easy to post a comment on the wrong user's profile ✅[^D1-no-effect] | State belongs to the position in the tree; pass the user ID as a `key` to make React treat it as a different component ✅[^D1-no-effect] |
| A component calls a set function during its own render | React throws away the returned JSX and immediately retries rendering; a condition such as `items !== prevItems` is necessary to avoid loops ✅[^D1-no-effect] | Allowed only for the same component's state: updating another component's state during a render is an error ✅[^D1-no-effect] |
| A render changes an object or variable that existed before it | Confusing bugs and unpredictable behaviour as the codebase grows in complexity ✅[^D1-render-commit] | The same inputs no longer give the same output; Strict Mode's double call helps surface it ✅[^D1-render-commit] |
| The updated component is very high in the tree | Every component nested inside it renders too, which is not optimal for performance ✅[^D1-render-commit] | Recursion is the default; react.dev points to opt-in fixes and says not to optimize prematurely ✅[^D1-render-commit] |
| `<StrictMode>` wraps only part of the app | Checks run only for the components inside it, and React does not re-run Effects an extra time on initial mount ✅[^D1-strictmode] | React only enables behaviours that are possible in production: child Effects firing twice without the parent's cannot happen there ✅[^D1-strictmode] |
| Render time is measured in development | Each component renders twice when Strict Mode is on, so the timings are not the most accurate ✅[^D1-no-effect] | Build for production and test on a device like your users have ✅[^D1-no-effect] |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Batching (what React does) | The app runs much faster, and there are no "half-finished" renders where only some variables are updated ✅[^D1-queueing] | The UI is not updated until the event handler, and any code in it, completes ✅[^D1-queueing] |
| Pass a value to a set function | Reads naturally for "set to this" | Based on this render's snapshot, so several calls in one handler do not accumulate ✅[^D1-queueing] |
| Pass an updater function | Each call builds on the queued state ✅[^D1-queueing] | An uncommon need according to react.dev; the function must be pure ✅[^D1-queueing] |

## [D1] Takeaways
- Read "render" as "React calls my function", not "the screen changes". The DOM changes only in the commit, and only where the output differs.
- Never expect a state variable to change inside the handler that set it. Compute the next value into a local variable, or pass an updater function. [rule-candidate]
- Keep render pure: no mutation of props, state or anything created before the render, and no side effects. [rule-candidate]
- When a component must start fresh for different data, give it a `key` made from that data's ID. [rule-candidate]
- Treat a development-only double call as a test of purity, not as a bug to switch off.

## [D1] Verification status
- Verified: 36 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] Suspense, Transitions and Actions in React 19
Doc D2: `knowledge/react/core/suspense-transitions-and-actions.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]

## [D2] Summary
**TL;DR:** A `<Suspense>` boundary shows a fallback while something inside it is not ready. A Transition is a state update marked as non-urgent with `startTransition`: React keeps the content already on screen instead of swapping it for a fallback, and lets urgent updates interrupt it. An Action is any function passed to `startTransition`, synchronous or asynchronous; React 19 built pending state, form submission (`<form action>`), `useActionState` and optimistic updates (`useOptimistic`) on top of Actions, and added `use` to read a Promise or a context during render.
**Use this when:** a click replaces a whole page with a spinner, you decide where to put loading states, a form needs a pending flag, an error or an instant "optimistic" result, an optimistic value flashes and disappears, or a state update after an `await` does not behave like the ones before it.
**Not this doc:** how a render and a commit work → `react/core/render-commit-and-state.md`; fetching inside `useEffect` → `react/core/effects.md`; Server Components and Server Functions → `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`; form libraries → `react-hook-form/`.

## [D2] Problem
Loading data and saving data both take time, and the UI (user interface) has to show something meanwhile. Written by hand, that is an `isLoading` flag, an `error` state and a "saved value versus shown value" pair in every component, each a chance to show a spinner too early, to leave a button enabled during a request, or to show a stale value after a failure. React 19 moves these into the framework, but the pieces have precise rules: which things make a boundary wait, which updates count as part of a Transition, and where an optimistic setter may be called.

## [D2] Mental model
**Analogy:** a shop that is being rearranged. A Suspense boundary is a "back in a moment" sign that covers one shelf while it is restocked; the rest of the shop stays open. A Transition is rearranging in the back room: customers keep seeing the old shelf until the new one is ready, and if a customer asks for something urgent, the staff serve them first and then start the rearranging again. An Action is an errand a staff member runs while a "busy" light is on. An optimistic update is writing the expected price on the tag in pencil before the supplier confirms it: when the errand ends, the tag shows whatever the supplier said, and the pencil mark is gone.

**Artifact:** one boundary, one Transition and one `use` call; `fetchAlbums` stands for a function that returns a cached Promise:
```jsx
import { Suspense, use, useState, startTransition } from 'react';

function Albums({ albumsPromise }) {
  const albums = use(albumsPromise);               // suspends until the Promise resolves
  return <ul>{albums.map(a => <li key={a.id}>{a.title}</li>)}</ul>;
}

export default function ArtistPage() {
  const [artistId, setArtistId] = useState('the-beatles');
  return (
    <>
      <button onClick={() => startTransition(() => setArtistId('queen'))}>Next artist</button>
      <Suspense fallback={<p>Loading albums…</p>}>
        <Albums albumsPromise={fetchAlbums(artistId)} />
      </Suspense>
    </>
  );
}
```

## [D2] How it works
Four actors take part:
- **The suspending component** — its job: tell React it is not ready, via `use(promise)` or `lazy`.
- **The Suspense boundary** — its job: show a fallback in place of its children, via the `fallback` prop.
- **Your event handler or form** — its job: say which updates are not urgent and what work to wait for, via `startTransition`, `useTransition`, a form `action`, `useActionState` and `useOptimistic`.
- **React** — its job: decide what to show and when, via its scheduler.

1. **A boundary switches to its fallback.** When `children` suspends while rendering, the Suspense boundary switches to rendering `fallback`, and switches back to `children` when the data is ready; if the fallback itself suspends, the closest parent Suspense boundary is activated. The whole tree inside a boundary is treated as a single unit by default: if one component in it suspends, all of them together are replaced by the fallback ✅[^D2-suspense].
2. **What makes a boundary wait.** Lazy-loading component code with `lazy`, and reading a Promise with `use`, keep a boundary from revealing its content. Suspense does not detect data fetched inside an Effect or an event handler ✅[^D2-suspense].
3. **Fallback first, siblings later (React 19).** When a component suspends, React immediately commits the fallback of the nearest Suspense boundary without waiting for the entire sibling tree to render, and after the fallback commits it schedules another render for the suspended siblings to "pre-warm" lazy requests in the rest of the tree ✅[^D2-upgrade].
4. **Content that suspends again.** If a boundary was displaying content and then suspends again, the fallback is shown again unless the update causing it was caused by `startTransition` or `useDeferredValue`. React reveals suspended content at most once every 300 ms, measured from the last reveal, and boundaries that become ready within that window are revealed together ✅[^D2-suspense].
5. **A Transition.** React calls the function passed to `startTransition` immediately and marks all state updates scheduled synchronously during that call as Transitions; such updates are non-blocking and do not display unwanted loading indicators. A state update marked as a Transition is interrupted by other state updates: if the user types into an input while a chart is re-rendering in a Transition, React handles the input update and then restarts the rendering work on the chart ✅[^D2-usetransition].
6. **A Transition and Suspense together.** During a Transition React waits until enough data has loaded to prevent an unwanted fallback from appearing, but newly rendered Suspense boundaries still display their fallbacks immediately. React prevents unwanted fallbacks only during non-urgent updates: it does not delay a render that results from an urgent update ✅[^D2-suspense].
7. **An Action.** The function passed to `startTransition` is called an "Action", and it can be synchronous or asynchronous ✅[^D2-usetransition]. React 19.0.0 is the release in which `startTransition` began to accept async functions, and its changelog also calls the functions passed to `startTransition` Actions ✅[^D2-changelog]. With `useTransition`, `isPending` switches to `true` at the first call to `startTransition` and stays `true` until all Actions complete and the final state is shown to the user. If the function passed to `startTransition` throws an error or returns a rejected Promise, the closest error boundary around the component that calls `useTransition` shows its fallback ✅[^D2-usetransition].
8. **Form Actions.** Functions can be passed as the `action` and `formAction` props of `<form>`, `<input>` and `<button>` elements. When a `<form>` Action succeeds, React resets the form automatically for uncontrolled components, and `requestFormReset` resets it manually. `useFormStatus`, from `react-dom`, reads the status of the parent `<form>` as if the form were a Context provider ✅[^D2-blog-19].
9. **`useActionState`.** It accepts a function (the Action) and returns a wrapped Action to call; when the wrapped Action is called, `useActionState` returns the last result of the Action as data and the pending state of the Action ✅[^D2-blog-19].
10. **`useOptimistic`.** The optimistic state is equal to `value` unless an Action is pending, in which case it is equal to the state returned by the reducer, or to the value passed to the set function when no reducer was provided. There is no extra render to clear it: the optimistic and the real state converge in the same render when the Transition completes. If the Action throws an error, the Transition still ends and React renders with whatever `value` currently is ✅[^D2-useoptimistic].
11. **`use`.** Reading a Promise with `use` makes React suspend until the Promise resolves; `use` also reads a context. Like Hooks it can only be called in render, and unlike Hooks it can be called conditionally ✅[^D2-blog-19]. Without a framework, a Promise can be read with `use` directly as long as it is cached so that the same instance is reused across renders ✅[^D2-suspense].

Server Components and Server Functions (functions marked with the `"use server"` directive, which the React 19 release post calls Server Actions ✅[^D2-blog-19]) are not explained here: see `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`.

## [D2] Worked example
The `useOptimistic` reference ships a name editor. The parent holds `name` in state, starting at 'Alice', and passes `name` and an `action` prop (its `setName`) to `EditName`. `EditName` calls `useOptimistic(name)` and renders "Your name is: {optimisticName}" inside `<form action={submitAction}>`. The mock server function `updateName` waits 1000 ms and returns the name it was given ✅[^D2-useoptimistic]. Suppose the user types "Bob" and submits:

| Time | Code that runs in `submitAction` | `name` | `optimisticName` on screen |
|---|---|---|---|
| 0 ms | `setOptimisticName('Bob')`, called directly because a form Action is already an Action | Alice | Bob |
| 0 to 1000 ms | `await updateName('Bob')` | Alice | Bob (React keeps showing it through the `await`) |
| 1000 ms | `startTransition(() => action('Bob'))`: the update after the `await` needs its own `startTransition` | Bob | Bob |
| After that commit | Nothing: no extra render clears the optimistic state | Bob | Bob (now equal to `name`) |

The reference describes the same flow in general terms: the optimistic value renders immediately, stays through an `await` and through suspension, and the new value then commits for both in a single render; if the save returned 'c' after an optimistic 'b', both would be 'c', not 'b' ✅[^D2-useoptimistic]. The text input is disabled while `name !== optimisticName`, which is the pending signal in this example ✅[^D2-useoptimistic].

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| A navigation makes a component suspend and the closest boundary is near the root | The whole layout is replaced by the big fallback ✅[^D2-suspense] | The closest parent boundary shows its fallback. Wrap the navigation's set call in `startTransition` and React keeps showing the previous page ✅[^D2-suspense] |
| A Transition renders a page that contains a new, nested boundary | That nested boundary shows its fallback; the Transition does not wait for it ✅[^D2-suspense] | A Transition only waits long enough to avoid hiding already revealed content ✅[^D2-suspense] |
| Navigating to different content of the same kind (another user's profile) inside a Transition | The previous content stays visible while the next loads, unless the boundary has a `key` ✅[^D2-suspense] | With a different key React treats it as different content and resets the boundary, so the fallback shows ✅[^D2-suspense] |
| A search box types "a", waits, then "ab" | The results for "a" are replaced by the loading fallback ✅[^D2-suspense] | The update is urgent. Passing the query through `useDeferredValue` keeps the previous results until the new ones are ready ✅[^D2-suspense] |
| A state update after an `await` inside an Action | It is not marked as a Transition unless it is wrapped in another `startTransition` ✅[^D2-usetransition] | React loses the scope of the async context, a JavaScript limitation that react.dev expects to remove when AsyncContext is available ✅[^D2-usetransition] |
| A state update inside `setTimeout` within `startTransition` | Not marked as a Transition ✅[^D2-usetransition] | Only updates scheduled while the function executes are marked ✅[^D2-usetransition] |
| A text input controlled by state that is updated in a Transition | Not supported: Transition updates cannot be used to control text inputs ✅[^D2-usetransition] | Keep one state for the input (updated synchronously) and a second one, or a deferred value, for the slow part ✅[^D2-usetransition] |
| The same Action is started several times quickly | Earlier requests can finish after later ones, and the state updates out of order ✅[^D2-usetransition] | Actions within a Transition do not guarantee execution order; `useActionState` and `<form>` actions handle ordering ✅[^D2-usetransition] |
| The `useOptimistic` set function is called outside an Action | React warns "An optimistic state update occurred outside a Transition or Action", and the optimistic state appears briefly and then reverts ✅[^D2-useoptimistic] | No Transition holds the optimistic state while the work runs ✅[^D2-useoptimistic] |
| A Promise is created during render and passed to `use` | React warns that the component was suspended by an uncached promise ✅[^D2-blog-19] | Each render creates a new Promise; pass one from a library or framework that caches Promises ✅[^D2-blog-19] |
| A component suspends before it has mounted for the first time | React keeps no state for that render and retries rendering the suspended tree from scratch once it has loaded ✅[^D2-suspense] | Nothing was committed yet |
| A component is unblocked by a conditional `use()` call, on React 19.3.0 | A development-only warning ✅[^D2-rel-1930] | The release notes add the warning without describing the pattern further |
| A boundary around every component | Too many separate loading states: react.dev says boundaries should not be more granular than the loading sequence you want the user to experience ✅[^D2-suspense] | Each boundary reveals on its own |
| Reading older text that says "Actions are async" | The React 19 release post says that, by convention, functions that use async transitions are called Actions ✅[^D2-blog-19] | That is the narrower use, for the async case the post introduces; the `useTransition` reference defines the term for both kinds (How it works 7) |
| Do several ongoing Transitions render together? Settled for two cases on react 19.3.1 by the lab run (last column); ⚖️ open conflict for the cases the lab did not run | The `useTransition` reference, labelled v19.3, says that with multiple ongoing Transitions React currently batches them together, a limitation that may be removed in a future release ✅[^D2-usetransition] (Rank 1). The 19.3.0 release notes say Transitions now render independently instead of being entangled into a single render, so a slow Transition no longer holds up unrelated ones ✅[^D2-rel-1930] (Rank 1) | Both sources are Rank 1 and no other saved source says which one describes 19.3. In the lab run (react and react-dom 19.3.1, development build, headless Edge 159, no StrictMode, no framework), each source matched a different case. Transition B updated state that made a component inside an already revealed `<Suspense>` wait 1500 ms for data, and 300 ms later an unrelated Transition A set state without suspending: A committed at 315 ms while B was still pending, and B at 1511 ms; with the same code on react 19.2.9, A's value committed only at 1516 ms, together with B's ✅[^D2-lab]. Two async Actions started in one click, A resuming after 300 ms and B after 1500 ms, each setting state inside its own `startTransition` after the `await`: A's update did not commit when A resumed (309 ms) but at 1513 ms together with B's, and both `isPending` flags stayed `true` until then, on 19.3.1 as on 19.2.9 ✅[^D2-lab]. Not run: the production build, a slow render without Suspense, and a framework; for those, test on your version |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Urgent update (plain set call) | The new state shows as soon as it can | Content already shown is replaced by the fallback if something suspends ✅[^D2-suspense] |
| `startTransition` / `useTransition` | Keeps revealed content; marks the whole update as non-urgent, which is why frameworks and routers typically use it for navigation ✅[^D2-suspense] | Needs access to the set function; cannot drive a text input ✅[^D2-usetransition] |
| `useDeferredValue` | Lets one part of the UI lag behind the rest, mostly useful in application code ✅[^D2-suspense] | The lagging part shows stale content for a while ✅[^D2-suspense] |

## [D2] Takeaways
- Place Suspense boundaries where the design wants a loading state, not around every component.
- Wrap navigation-like updates in `startTransition` so that already visible content is not replaced by a fallback. [rule-candidate]
- After every `await` inside an Action, wrap the following state updates in `startTransition`. [rule-candidate]
- Call the `useOptimistic` setter only inside an Action, and let the real state (`value`) carry the final result.
- Pass `use` a cached Promise, never one created during the same render. [rule-candidate]

## [D2] Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `react/core/render-commit-and-state.md`
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§1, §3.1 to §3.4, §3.8, §4.1, §6.1, §6.3, §6.5).
- [Render and Commit](https://react.dev/learn/render-and-commit) — React team (react.dev), living. Rank 1. Backs: Mental model analogy, How it works 1 to 4, Edge cases (input, mutation, tree height). [^D1-render-commit]
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: How it works 3. [^D1-rules]
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: How it works 9 (Strict Mode changes in React 19). [^D1-upgrade]
- [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates) — React team (react.dev), living. Rank 1. Backs: Mental model, How it works 5 to 7 and 9, Worked example, Trade-offs. [^D1-queueing]
- [&lt;StrictMode&gt;](https://react.dev/reference/react/StrictMode) — React team (react.dev), living. Rank 1. Backs: How it works 9, Edge cases (partial Strict Mode). [^D1-strictmode]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: How it works 8, Edge cases (keys, set state during render, measuring). [^D1-no-effect]

### D2: `react/core/suspense-transitions-and-actions.md`
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§2, §3.6, §3.7, §4.4, §4.5, §5.4, §6.3, §6.4).
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 1; raw output in `out/1-transitions-react-19.3.1.txt`, `out/1-transitions-suspense-react-19.3.1.txt` and the two `out/1-*-control-react-19.2.9.txt` files): react and react-dom 19.3.1, with 19.2.9 as the control, development build bundled with esbuild 0.28.2, `createRoot` in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11, no StrictMode, no framework. It timed the commits of two Transitions started 300 ms apart, one suspended on data, and of two async Actions finishing 1200 ms apart. The production build and a framework were not run. Backs: Edge cases (several ongoing Transitions). [^D2-lab]
- [CHANGELOG.md at v19.3.1](https://github.com/react/react/blob/v19.3.1/CHANGELOG.md) — React repository, 2026 (newest entry 19.2.7). Rank 1. Backs: How it works 7 (19.0.0: async functions in `startTransition`, the name Action). [^D2-changelog]
- [Release 19.3.0](https://github.com/react/react/releases/tag/v19.3.0) — React repository, 2026-09-09. Rank 1. Backs: Edge cases (independent Transitions, the conditional `use()` warning). [^D2-rel-1930]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: How it works 8, 9 and 11, the Server Functions note, Edge cases (uncached Promise, the async wording). [^D2-blog-19]
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: How it works 3. [^D2-upgrade]
- [useTransition](https://react.dev/reference/react/useTransition) — React team (react.dev), living. Rank 1. Backs: How it works 5 and 7, Edge cases, Trade-offs. [^D2-usetransition]
- [&lt;Suspense&gt;](https://react.dev/reference/react/Suspense) — React team (react.dev), living. Rank 1. Backs: How it works 1, 2, 4, 6 and 11, Edge cases, Trade-offs. [^D2-suspense]
- [useOptimistic (react.dev source at commit 3d9862b)](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useOptimistic.md) — React team (reactjs/react.dev repository), 2026. Rank 1. Backs: How it works 10, Worked example, Edge cases. [^D2-useoptimistic]
