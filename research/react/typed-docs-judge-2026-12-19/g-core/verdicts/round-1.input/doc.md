# Joined judge input: 5 typed docs of knowledge/react/

This file joins 5 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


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



## [D3] React Compiler: automatic memoization at build time
Doc D3: `knowledge/react/core/react-compiler.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3 (the compiler also supports React 17 and 18)", "babel-plugin-react-compiler (react.dev installation page, read 2026-12-16)", "eslint-plugin-react-hooks, preset recommended-latest", "@vitejs/plugin-react 6.0.0 or later for the Vite preset"]

## [D3] Summary
**TL;DR:** The React Compiler is a build-time tool that memoizes components and values automatically (memoization = keeping a result and reusing it while its inputs are unchanged). It ships as a Babel plugin that must run first in the plugin pipeline, works without configuration by default, and skips any component or Hook whose code its lint rule reports, while still compiling the rest. Whether it removes the need for manual `useMemo`, `useCallback` and `memo` is stated differently by two official pages, which this doc records as an open conflict.
**Use this when:** you set up the compiler in a build, roll it out to part of a codebase, find a component that is not optimized or that misbehaves after compilation, or decide whether new code still needs hand-written memoization.
**Not this doc:** why components re-render at all → `react/core/render-commit-and-state.md`; the Rules of React the compiler depends on, with their wording → `react/core/react-19-apis-and-rules.md`; the review rules on memoization (`JB-F5`, `JB-F6`) → `javascript/best-practices/browser-component-frameworks.md`; compiler options in a Next.js build → `nextjs/build-and-deployment/`.

## [D3] Problem
When a component high in the tree updates, React by default renders every component nested inside it, which is not optimal for performance ✅[^D3-render-commit]. The manual answer is to wrap calculations in `useMemo`, and react.dev's guidance for that is to measure first: memoizing a calculation might make sense when its logged time adds up to a significant amount, say 1 ms or more ✅[^D3-no-effect]. Done by hand across a codebase, this is easy to get wrong and easy to overdo. The compiler does the wrapping at build time, but only for code that follows the Rules of React, so a team needs to know how to turn it on, how to see what it skipped, and how to limit it to part of the code.

## [D3] Mental model
**Analogy:** a prep cook who works ahead of the kitchen. For every dish component, the prep cook labels a shelf slot, stores the prepared part there, and on the next order reuses what is on the shelf instead of preparing it again. If a recipe breaks the kitchen's rules, the prep cook leaves that one recipe alone and it is cooked the ordinary way.

**Artifact:** react.dev shows what the build output of a small component looks like after compilation; the import from `react/compiler-runtime` and the cache array `$` are what the compiler added ✅[^D3-compiler-install]:
```js
import { c as _c } from "react/compiler-runtime";
export default function MyApp() {
  const $ = _c(1);                                          // a cache with one slot
  let t0;
  if ($[0] === Symbol.for("react.memo_cache_sentinel")) {   // slot still empty: first render
    t0 = <div>Hello World</div>;
    $[0] = t0;                                              // store the element
  } else {
    t0 = $[0];                                              // later renders reuse it
  }
  return t0;
}
```

## [D3] How it works
Four actors take part:
- **Your source code** — its job: follow the Rules of React, so that reusing a stored result is safe.
- **The compiler** (`babel-plugin-react-compiler`) — its job: rewrite components and Hooks to cache what they compute, via the Babel plugin pipeline of your build tool.
- **The lint rule** (in `eslint-plugin-react-hooks`) — its job: show which code the compiler cannot optimize.
- **React at run time** — its job: provide the cache each compiled component uses, via `react/compiler-runtime`.

1. **What it is.** The React Compiler is a build-time optimization tool that automatically memoizes React components and values ✅[^D3-ref-index].
2. **Where it runs.** It includes a Babel plugin that integrates with the build pipeline, and it must run first in the Babel plugin pipeline, because it needs the original source information and has to process the code before other transformations ✅[^D3-compiler-install].
3. **What it requires.** The compiler is designed to work best with React 19 and also supports React 17 and 18; it is designed to work by default without any configuration, and options are for special circumstances such as targeting React versions below 19 ✅[^D3-compiler-install]. The rules page ties automatic optimization to the Rules of React: in its words, purity in components and Hooks is what allows React to automatically optimize your code ✅[^D3-rules].
4. **What happens to code that breaks the rules.** The compiler includes an ESLint rule that helps identify code that cannot be optimized. When the rule reports an error, the compiler skips optimizing that specific component or Hook; this is safe, and the compiler continues optimizing other parts of the codebase, so violations do not all have to be fixed immediately ✅[^D3-compiler-install]. The compiler rules are available in the `recommended-latest` preset of `eslint-plugin-react-hooks` ✅[^D3-compiler-install].
5. **What it emits.** The compiled code includes memoization logic that the compiler adds, as in the Artifact above, and components optimized by the compiler show a "Memo ✨" badge in React DevTools ✅[^D3-compiler-install].
6. **How to hold it back.** A component that causes issues after compilation can be opted out temporarily with the `"use no memo"` directive, which tells the compiler to skip that component; the underlying issue should be fixed and the directive removed ✅[^D3-compiler-install]. For a gradual rollout there are three main approaches: Babel overrides (apply the compiler to specific directories), opt-in with `"use memo"` (only compile components that explicitly opt in), and runtime gating (control compilation with feature flags) ✅[^D3-compiler-incr].

## [D3] Worked example
Adding the compiler to a Babel-based build, with the values the installation page gives ✅[^D3-compiler-install]:

1. Install the plugin: `npm install -D babel-plugin-react-compiler@latest`.
2. Put it first in `babel.config.js`:
   ```js
   module.exports = {
     plugins: [
       'babel-plugin-react-compiler', // must run first!
       // ... other plugins
     ],
   };
   ```
3. Install the lint plugin: `npm install -D eslint-plugin-react-hooks@latest`, and enable its `recommended-latest` preset.
4. Run the app and open React DevTools: an optimized component has the "Memo ✨" badge next to its name.
5. Open the build output of one component: it starts with `import { c as _c } from "react/compiler-runtime";`.

With Vite and version 6.0.0 or later of `@vitejs/plugin-react`, step 2 uses `reactCompilerPreset` instead; `@vitejs/plugin-react` 6.0.0 removed the inline Babel option, which older versions can still use. For Next.js, the installation page refers to the Next.js docs ✅[^D3-compiler-install].

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
| Does the compiler remove manual memoization? Partly settled by the lab run (last column): it shows one component where manual memoization still mattered; ⚖️ open conflict for "always" against "in many cases", which no single run can settle | The compiler's overview page says it handles memoization for you, eliminating the need for manual `useMemo`, `useCallback` and `React.memo` ✅[^D3-compiler] (Rank 1). "You Might Not Need an Effect" says the compiler can memoize expensive calculations for you, eliminating the need for manual `useMemo` in many cases ✅[^D3-no-effect] (Rank 1) | Both pages are Rank 1 and the saved sources contain no third Rank 1 statement that settles "always" against "in many cases"; this doc takes no side on how many components that covers. A related review rule is `JB-F6` in `javascript/best-practices/browser-component-frameworks.md`. In the lab run (babel-plugin-react-compiler 1.0.0 with default options, react 19.3.1 development build, headless Edge 159), three parents each re-rendered 3 times while passing a constant prop to a child; none used `useMemo`, `useCallback` or `memo`. The compiler compiled the parent that follows the Rules of React (logger: `CompileSuccess`) and cached its `<Child />` element, so the child rendered once ✅[^D3-lab]. It skipped the two parents that write `ref.current` during render (logger: `CompileError`, "Cannot access refs during render"), left their code unchanged, and did not fail the build ✅[^D3-lab]. Under the skipped parent the child rendered 4 times; under the same skipped parent with the child wrapped in `memo` by hand, once ✅[^D3-lab] |
| One practitioner's test on a real app | Of 9 noticeable re-render cases, the compiler fixed 2 completely, none in 2 others, and part of the rest ✅[^D3-devto-compiler] (Rank 6) | In the cases with no fix the compiler had bailed out of the component because of one call into an external fuzzy-search library; the same author still expects that for most people turning the compiler on and forgetting about memoization will be enough ✅[^D3-devto-compiler] |
| The lint rule reports an error in a component | That component or Hook is not optimized; everything else still is ✅[^D3-compiler-install] | Skipping is the compiler's safe default (How it works 4) |
| `compilationMode: 'annotation'` | Only components and Hooks that start with the `"use memo"` directive are compiled: you must add it to every component you want optimized and to every custom Hook, and remember it for new components ✅[^D3-compiler-incr] | Opt-in mode trades coverage for control |
| A Babel `overrides` entry with `test: './src/modern/**/*.{js,jsx,ts,tsx}'` | The compiler applies only to that directory; compiler options can also be set per override ✅[^D3-compiler-incr] | `overrides` lets Babel apply different plugins to different parts of a codebase ✅[^D3-compiler-incr] |
| The `gating` option | The compiler wraps optimized code in a runtime check: if the gate returns true the optimized version runs, otherwise the original code runs ✅[^D3-compiler-incr] | Meant for A/B tests (comparing two variants on real users) and rollouts by user segment ✅[^D3-compiler-incr] |
| A build that targets React 17 or 18 | Supported; the installation page sends you to the compiler options reference ✅[^D3-compiler-install] | Options exist for special circumstances such as targeting React versions below 19 ✅[^D3-compiler-install] |

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Enable for the whole codebase | Nothing to annotate; the compiler is designed to optimize an entire codebase automatically ✅[^D3-compiler-incr] | Every Rules of React violation surfaces at once ✅[^D3-compiler-incr] |
| Babel overrides per directory | Violations are fixed directory by directory, which keeps the migration manageable ✅[^D3-compiler-incr] | Coverage depends on folder layout |
| `"use memo"` annotation mode | Maximum control over single components and Hooks ✅[^D3-compiler-incr] | A directive in every function, and new components are not compiled until someone adds it ✅[^D3-compiler-incr] |
| Runtime gating | Measures real-world impact with feature flags ✅[^D3-compiler-incr] | The optimized code sits behind a runtime check, and you write and maintain the gating function ✅[^D3-compiler-incr] |

## [D3] Takeaways
- Put `babel-plugin-react-compiler` first in the Babel plugin list. [rule-candidate]
- Turn on the `recommended-latest` preset of `eslint-plugin-react-hooks` together with the compiler: its errors are the list of components the compiler skips. [rule-candidate]
- Use `"use no memo"` only as a temporary opt-out, and remove it once the underlying issue is fixed.
- Check the "Memo ✨" badge in React DevTools before assuming a component is optimized.
- Do not treat "the compiler is on" as proof that manual memoization is never needed: the official pages differ, one field test found components the compiler skipped, and in a lab run a hand-written `memo` was what kept a child of a skipped component from re-rendering.

## [D3] Verification status
- Verified: 36 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D4] React 19 APIs, minor releases and the Rules of React
Doc D4: `knowledge/react/core/react-19-apis-and-rules.md` · type: reference · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "react.dev reference labelled react@19.3 (read 2026-12-16)"]

## [D4] Summary
**TL;DR:** The react.dev reference for React 19.3 lists 18 Hooks, 6 built-in components, 12 other APIs and 8 legacy APIs in the `react` package. React 19.0 added Actions, `useActionState`, `useOptimistic` and `use`; 19.1 added Owner Stacks; 19.2 added `<Activity>`, `useEffectEvent` and `cacheSignal`; 19.3 added `<ViewTransition>`, `addTransitionType` and Fragment Refs. The Rules of React are stated as rules, not guidelines, and most are worded with "must", "never" or "only".
**Use this when:** you need to know whether an API exists in your React 19 minor, which release introduced it, or the exact wording of a rule before turning it into a lint rule, a review comment or an agent instruction.
**Not this doc:** how the mechanisms behind these APIs work → `react/core/render-commit-and-state.md`, `react/core/effects.md`, `react/core/suspense-transitions-and-actions.md`, `react/core/react-compiler.md`; what was removed in React 19 → `react/core/upgrade-react-18-to-19.md`.

## [D4] Scope
The exports of the `react` package and the entry points of `react-dom` as the react.dev reference labelled react@19.3 lists them; the features each of the four 19.x minor releases (19.0.0 to 19.3.0) added; and the Rules of React, including the Rules of Hooks, with the modal verb each one uses. A Hook is a function such as `useState` whose calls React tracks per component: the reference describes Hooks as JavaScript functions that represent a special type of reusable UI (user interface) logic, with restrictions on where they can be called ✅[^D4-ref-index]. Patch releases, Server Components internals and the options of the React Compiler are outside this catalog.

## [D4] Catalog
### The `react` package in 19.3

| Group | Count | Members ✅[^D4-ref-index] |
|---|---|---|
| Hooks | 18 | `useActionState`, `useCallback`, `useContext`, `useDebugValue`, `useDeferredValue`, `useEffect`, `useEffectEvent`, `useId`, `useImperativeHandle`, `useInsertionEffect`, `useLayoutEffect`, `useMemo`, `useOptimistic`, `useReducer`, `useRef`, `useState`, `useSyncExternalStore`, `useTransition` |
| Components | 6 | `<Fragment>` (`<>`), `<Profiler>`, `<StrictMode>`, `<Suspense>`, `<Activity>`, `<ViewTransition>` |
| APIs | 12 | `act`, `addTransitionType`, `cache`, `cacheSignal`, `captureOwnerStack`, `createContext`, `lazy`, `memo`, `startTransition`, `use`, `experimental_taintObjectReference`, `experimental_taintUniqueValue` |
| Legacy APIs (exported, not recommended for newly written code) | 8 | `Children`, `cloneElement`, `Component`, `createElement`, `createRef`, `forwardRef`, `isValidElement`, `PureComponent` |

### `react-dom` and the other reference sections in 19.3

| Section | Members ✅[^D4-ref-index] |
|---|---|
| `react-dom` Hooks | `useFormStatus` |
| `react-dom` APIs | `browser`, `createPortal`, `flushSync`, `requestFormReset`, `preconnect`, `prefetchDNS`, `preinit`, `preinitModule`, `preload`, `preloadModule` |
| `react-dom/client` | `createRoot`, `hydrateRoot` |
| `react-dom/server` | `renderToPipeableStream`, `renderToReadableStream`, `renderToStaticMarkup`, `renderToString`, `resume`, `resumeToPipeableStream` |
| `react-dom/static` | `prerender`, `prerenderToNodeStream`, `resumeAndPrerender`, `resumeAndPrerenderToNodeStream` |
| React Compiler directives | `"use memo"`, `"use no memo"` |
| React Server Components directives | `'use client'`, `'use server'` |
| `eslint-plugin-react-hooks` lints | `exhaustive-deps`, `rules-of-hooks`, `component-hook-factories`, `config`, `error-boundaries`, `gating`, `globals`, `immutability`, `incompatible-library`, `preserve-manual-memoization`, `purity`, `refs`, `set-state-in-effect`, `set-state-in-render`, `static-components`, `unsupported-syntax`, `use-memo` |

### What each 19.x minor added

| Release | Date | New APIs and features | Changed behaviour |
|---|---|---|---|
| 19.0.0 | December 5, 2024 | Actions: `startTransition` can accept async functions; `useActionState`; `useOptimistic`; `use`; `ref` as a prop; the `<form>` `action` prop and the `formAction` prop of `<button>` and `<input>`; `useFormStatus` ✅[^D4-changelog] | Suspense sibling pre-warming: the nearest boundary's fallback commits immediately, and the suspended siblings render afterwards ✅[^D4-changelog] |
| 19.1.0 | March 28, 2025 | Owner Stacks and `captureOwnerStack`, available only in development ✅[^D4-changelog] | Enhanced support for Suspense boundaries anywhere, including the client, the server and during hydration; `useId` format changed from `:r123:` to `«r123»`; `React.act` is no longer available in production builds ✅[^D4-changelog] |
| 19.2.0 | October 1, 2025 | `<Activity>` (hides and restores the UI and internal state of its children); `useEffectEvent`; `cacheSignal` (for React Server Components) ✅[^D4-changelog] | React DOM batches Suspense boundary reveals, matching client-side rendering; IDs generated by `useId` use an underscore instead of `:` ✅[^D4-changelog] |
| 19.3.0 | September 9, 2026 | `<ViewTransition />` and `addTransitionType`; Fragment Refs (refs on `<Fragment />`); `browser()` in `react-dom`, where `use(browser())` inside a `<Suspense>` boundary marks a subtree as browser-only; Trusted Types API integration ✅[^D4-rel-1930] | Owner stacks limited to 10 frames; `onReset` fires when forms are reset automatically; updates from resize events are batched until the next frame; Strict Mode double-invokes Effects after Fast Refresh and during hydration, and no longer invokes Effects on moved children; a development-only warning when a component appears to have been unblocked by calling `use()` conditionally ✅[^D4-rel-1930] |

### Rules of React, with their modal verbs

| Group | Rule | Wording on react.dev ✅[^D4-rules] |
|---|---|---|
| Components and Hooks must be pure | Idempotent components | Components **must** be idempotent: they are assumed to always return the same output for the same props, state and context |
| Components and Hooks must be pure | Side effects | Side effects **must** run outside of render; they **should not** run in render, as React can render components multiple times |
| Components and Hooks must be pure | Props and state | Props and state are immutable snapshots with respect to a single render: **never** mutate them directly |
| Components and Hooks must be pure | Hook arguments and return values | Once values are passed to a Hook, you **should not** modify them |
| Components and Hooks must be pure | Values used in JSX | **Don't** mutate values after they have been used in JSX; move the mutation before the JSX is created |
| React calls Components and Hooks | Component functions | **Never** call component functions directly; components **should only** be used in JSX |
| React calls Components and Hooks | Hooks as values | **Never** pass Hooks around as regular values; Hooks **should only** be called inside of components |
| Rules of Hooks | Top level | **Only** call Hooks at the top level of a React function, before any early returns: **don't** call them inside loops, conditions or nested functions |
| Rules of Hooks | React functions | **Only** call Hooks from React functions: **don't** call them from regular JavaScript functions |

### Constraints of single APIs

| API | Constraint | Source |
|---|---|---|
| `useEffect` dependencies | The list **must** have a constant number of items and be written inline; every reactive value used by the Effect's code **must** be declared | ✅[^D4-useeffect] |
| Effect Events (`useEffectEvent`) | Not reactive; **must always** be omitted from the dependencies of an Effect | ✅[^D4-useeffect] |
| `startTransition` | Has a stable identity: often omitted from Effect dependencies, and including it does not cause the Effect to fire | ✅[^D4-usetransition] |
| `startTransition` after `await` | State updates after any async request **must** be wrapped in another `startTransition` to be marked as Transitions | ✅[^D4-usetransition] |
| Transition updates | **Cannot** be used to control text inputs | ✅[^D4-usetransition] |
| `useOptimistic` set function | **Must** be called inside an Action | ✅[^D4-useoptimistic] |
| `useOptimistic` reducer and updater | **Must** be pure | ✅[^D4-useoptimistic] |
| `use` | Can **only** be called in render, like Hooks; unlike Hooks it can be called conditionally | ✅[^D4-blog-19] |
| Set function during render | React **only** lets a component update its own state during a render; updating another component's state is an error | ✅[^D4-no-effect] |
| Updater functions | **Must** be pure and only return the result | ✅[^D4-queueing] |

## [D4] Lookup notes
- **Rules, not guidelines.** react.dev says the Rules of React are rules, and not just guidelines, in the sense that if they are broken the app likely has bugs; it strongly recommends using Strict Mode alongside React's ESLint plugin to follow them ✅[^D4-rules].
- **A linter cannot prove the rules hold.** A 2026 paper on hook-indexed state notes that React's linter plugin can help catch rule violations but, as a linter, cannot guarantee soundness ✅[^D4-hooks-paper] (Rank 2).
- **Why the top-level rule exists.** In the same paper's `OutOfOrder` example, a `useState` call inside `if (x)` sits between two others; once `x` becomes false, the third call reads the cell of the second, so `z` is bound to 0 instead of "foo". React identifies `useState` calls by their evaluation order within a component instance ✅[^D4-hooks-paper].
- **`use` is the exception to "never in a condition".** It may be called conditionally, and it is listed under APIs, not Hooks ✅[^D4-ref-index]. 19.3.0 nevertheless warns in development about a component that appears to have been unblocked by a conditional `use()` call; the release notes do not describe the pattern further.
- **Legacy APIs still work.** They are exported from the `react` package but not recommended for use in newly written code ✅[^D4-ref-index]. `forwardRef` is in that list; what replaces it in new components since 19.0 is in `react/core/upgrade-react-18-to-19.md`.
- **Two names for one feature.** The React 19 release post calls functions marked with `"use server"` Server Actions ✅[^D4-blog-19]; the 19.0.0 changelog entry says directives, server components and server functions are now stable ✅[^D4-changelog], and the 19.3 reference sidebar lists Server Functions ✅[^D4-ref-index]. This knowledge base says Server Functions; they are explained under `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`.
- **Where 19.3.0 is documented.** The changelog file read for this catalog, at tag v19.3.1, has 19.2.7 as its newest entry, so the 19.3.0 row comes from the GitHub release page ✅[^D4-changelog][^D4-rel-1930].
- **One 19.3.0 line disagrees with the reference.** Whether several Transitions render together is an open conflict between two official sources; it is recorded in `react/core/suspense-transitions-and-actions.md` (Edge cases), with a lab run on 19.3.1 in which each source matched a different case: a Transition suspended on data no longer held up an unrelated one, while two async Actions in flight still committed together.
- **`experimental_` names.** The two taint APIs carry the `experimental_` prefix in the 19.3 list itself ✅[^D4-ref-index].

## [D4] Takeaways
- Check the minor before using `<Activity>`, `useEffectEvent` (19.2) or `<ViewTransition>`, `addTransitionType` and Fragment Refs (19.3). [rule-candidate]
- Quote a rule with its own modal verb: "must" and "never" are requirements, "should" is a recommendation.
- Run both guards react.dev recommends, Strict Mode and the React ESLint plugin, and still review for purity: the linter cannot prove it.
- Do not start new code on the Legacy APIs.

## [D4] Verification status
- Verified: 32 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D5] Upgrading React 18 to 19: breaking changes, removals and codemods
Doc D5: `knowledge/react/core/upgrade-react-18-to-19.md` · type: reference · status: verified · applies-to: ["react 18.3 to 19.0", "react-dom 18.3 to 19.0", "@types/react and @types/react-dom 19", "React 19 Upgrade Guide (react.dev, read 2026-12-16)"]

## [D5] Summary
**TL;DR:** The official path is React 18.3 first (18.2 plus warnings for everything 19 removes), then React 19 with the new JSX transform, then the codemod recipe `npx codemod@latest react/19/migration-recipe` and, for TypeScript, `npx types-react-codemod@latest preset-19`. React 19 removes APIs that were deprecated for years (`propTypes` checks, string refs, Legacy Context, `ReactDOM.render`, `findDOMNode`, UMD builds), stops re-throwing render errors, and changes some TypeScript types.
**Use this when:** you plan or review an upgrade from React 18 to 19, a build or test fails after the version bump, or you need the replacement for a removed API and the codemod that applies it.
**Not this doc:** what the new React 19 APIs do → `react/core/suspense-transitions-and-actions.md`; which later minor added what → `react/core/react-19-apis-and-rules.md`; upgrading Next.js itself → `nextjs/versions-and-upgrade.md`.

## [D5] Scope
Everything the React 19 Upgrade Guide lists for moving an application from React 18 to React 19.0: the order of work, the install and codemod commands, removed and deprecated APIs with their replacements, behaviour changes, and TypeScript type changes, plus the React 19 release post's replacements for `forwardRef`, `<Context.Provider>` and `useFormState`. A codemod is a script that rewrites source code automatically, here run through the `codemod` and `types-react-codemod` command-line tools. JSX is JavaScript XML, the HTML-like syntax components return; UMD is Universal Module Definition, a script format that loads without a build step; ESM is ECMAScript modules; a CDN is a content delivery network. This is a reference, not a how-to: the guide gives an order of work but no single check that proves an upgrade complete. Changes in 19.1 to 19.3 are not covered.

## [D5] Catalog
### Order of work

| # | Action | Command or detail |
|---|---|---|
| 1 | Upgrade to React 18.3 first | `react@18.3` is identical to 18.2 but adds warnings for deprecated APIs and other changes that are needed for React 19; the guide recommends it to identify issues before upgrading ✅[^D5-upgrade] |
| 2 | Enable the new JSX transform | Required in React 19; without it React logs a warning that the app or one of its dependencies is using an outdated JSX transform ✅[^D5-upgrade] |
| 3 | Install React 19 | `npm install --save-exact react@^19.0.0 react-dom@^19.0.0` ✅[^D5-upgrade] |
| 4 | Update the types (TypeScript only) | `npm install --save-exact @types/react@^19.0.0 @types/react-dom@^19.0.0` ✅[^D5-upgrade] |
| 5 | Run the codemod recipe | `npx codemod@latest react/19/migration-recipe`; it runs `replace-reactdom-render`, `replace-string-ref`, `replace-act-import`, `replace-use-form-state` and `prop-types-typescript`, and does not include the TypeScript changes ✅[^D5-upgrade] |
| 6 | Run the type codemods (TypeScript only) | `npx types-react-codemod@latest preset-19 ./path-to-app`; with a lot of unsound access to `element.props`, also `npx types-react-codemod@latest react-element-default-any-props ./path-to-your-react-ts-files` ✅[^D5-upgrade] |

### Removed in React 19

| Removed | Deprecated since | Replacement | Codemod (`npx codemod@latest …`) |
|---|---|---|---|
| `propTypes` checks: using them is silently ignored ✅[^D5-upgrade] | April 2017 (v15.5.0) | TypeScript or another type-checking solution | `react/prop-types-typescript` |
| `defaultProps` on function components ✅[^D5-upgrade] | — | ES6 default parameters; class components continue to support `defaultProps` | — |
| Legacy Context (`contextTypes`, `getChildContext`) ✅[^D5-upgrade] | October 2018 (v16.6.0) | `contextType` | — |
| String refs ✅[^D5-upgrade] | March 2018 (v16.3.0) | Ref callbacks | `react/19/replace-string-ref` |
| Module pattern factories ✅[^D5-upgrade] | August 2019 (v16.9.0) | Regular functions | — |
| `React.createFactory` ✅[^D5-upgrade] | February 2020 (v16.13.0) | JSX | — |
| `react-test-renderer/shallow` ✅[^D5-upgrade] | — | Install `react-shallow-renderer` directly; the guide recommends migrating tests to `@testing-library/react` or `@testing-library/react-native` | — |
| `act` from `react-dom/test-utils` ✅[^D5-upgrade] | — | `act` from `react`; all other test-utils functions error when called | `react/19/replace-act-import` |
| `ReactDOM.render` ✅[^D5-upgrade] | March 2022 (v18.0.0) | `createRoot` from `react-dom/client` | `react/19/replace-reactdom-render` |
| `ReactDOM.hydrate` ✅[^D5-upgrade] | March 2022 (v18.0.0) | `hydrateRoot` from `react-dom/client` | `react/19/replace-reactdom-render` |
| `ReactDOM.unmountComponentAtNode` ✅[^D5-upgrade] | March 2022 (v18.0.0) | `root.unmount()` | `react/19/replace-reactdom-render` |
| `ReactDOM.findDOMNode` ✅[^D5-upgrade] | October 2018 (v16.6.0) | DOM refs | — |
| UMD builds ✅[^D5-upgrade] | — | For a script tag, an ESM-based CDN such as esm.sh | — |

### Deprecated in React 19, or announced for deprecation

| Deprecated | Use instead | Source |
|---|---|---|
| `element.ref` | `element.props.ref`, because `ref` is now a regular prop | ✅[^D5-upgrade] |
| `react-test-renderer` (logs a deprecation warning and has switched to concurrent rendering) | `@testing-library/react` or `@testing-library/react-native` | ✅[^D5-upgrade] |
| `ReactDOM.useFormState`, the Canary-release name | `React.useActionState` | ✅[^D5-blog-19] |
| `forwardRef` (not yet deprecated: the post says future versions will deprecate and remove it) | `ref` as a prop of a function component; new function components no longer need `forwardRef` | ✅[^D5-blog-19] |
| `<Context.Provider>` (not yet deprecated: the post says future versions will deprecate it) | Render `<Context>` itself as the provider | ✅[^D5-blog-19] |
| Calling a ref callback with `null` on unmount (not yet deprecated: the post says future versions will deprecate it) | Return a cleanup function from the ref callback; React then calls the cleanup on unmount and skips the `null` call | ✅[^D5-blog-19] |

### Behaviour changes

| Area | React 18 | React 19 |
|---|---|---|
| Errors thrown during render | Caught and rethrown; in development also logged to `console.error`, giving duplicate logs ✅[^D5-upgrade] | Not re-thrown: errors not caught by an Error Boundary are reported to `window.reportError`, and caught ones to `console.error`; `createRoot` and `hydrateRoot` accept `onUncaughtError` and `onCaughtError` for custom handling ✅[^D5-upgrade] |
| A component suspends | The suspended siblings were rendered, and then the fallback was committed ✅[^D5-upgrade] | The fallback is committed, and then the suspended siblings are rendered, so fallbacks display faster ✅[^D5-upgrade] |
| Strict Mode, second render in development | — | `useMemo` and `useCallback` reuse the memoized results of the first render; ref callback functions are double-invoked on initial mount ✅[^D5-upgrade] |
| React internals | `SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED` | Suffix renamed to `_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE`; libraries that depend on internals may block the upgrade ✅[^D5-upgrade] |

### TypeScript type changes

| Change | What to do | Codemod name in `types-react-codemod` |
|---|---|---|
| A ref callback may only return a cleanup function; any other return value is rejected ✅[^D5-upgrade] | Stop using implicit returns: `ref={current => (instance = current)}` becomes `ref={current => {instance = current}}` | `no-implicit-ref-callback-return` (in `preset-19`) |
| `useRef` requires an argument; all refs are mutable; `MutableRefObject` is deprecated in favour of a single `RefObject` type ✅[^D5-upgrade] | Pass an initial value, for example `useRef<T>(null)` or `useRef(undefined)` | `refobject-defaults` (in `preset-19`) |
| The props of a `ReactElement` default to `unknown` instead of `any` ✅[^D5-upgrade] | Pass a type argument to `ReactElement`, or handle `unknown` | `react-element-default-any-props` (separate) |
| The global `JSX` namespace is removed in favour of `React.JSX` ✅[^D5-upgrade] | Wrap module augmentation of the JSX namespace in `declare module "…"`, with the specifier of your JSX runtime | `scoped-jsx` (in `preset-19`) |
| `useReducer` no longer accepts the full reducer type as a type parameter ✅[^D5-upgrade] | Pass no type arguments and annotate the reducer's parameters, or pass both the state and the action type | — |

## [D5] Lookup notes
- **How much breaks.** The guide's own estimate is that the breaking changes are not expected to impact most apps ✅[^D5-upgrade]. The 19.0.0 changelog repeats the advice with a patch number: upgrade to 18.3.1 first ✅[^D5-changelog].
- **One codemod, three removals.** `react/19/replace-reactdom-render` covers `ReactDOM.render`, `ReactDOM.hydrate` and `unmountComponentAtNode` ✅[^D5-upgrade].
- **`codemod`, not `react-codemod`.** The codemods live in the `react-codemod` repository, but the guide recommends running them with the `codemod` command because it runs faster, handles more complex migrations and supports TypeScript better ✅[^D5-upgrade].
- **Error reporting in production.** The guide says the error change should not impact most apps, but an app whose production error reporting relies on errors being re-thrown may need to update its error handling ✅[^D5-upgrade].
- **Tests.** Shallow rendering depends on React internals and can block future upgrades ✅[^D5-upgrade]; plan the move off `react-test-renderer` with the upgrade, not after it.
- **Form resets after the upgrade.** Passing a function to a `<form>` `action` resets the form automatically for uncontrolled components when the Action succeeds ✅[^D5-blog-19]; the mechanism is in `react/core/suspense-transitions-and-actions.md`.
- **Dates on the two posts.** The release post was first published on 04/25/2024 and updated on 12/05/2024 with the stable release ✅[^D5-blog-19]; 19.0.0 itself is dated December 5, 2024 in the changelog ✅[^D5-changelog].
- **Next.js.** The Next.js side of an upgrade is in `nextjs/versions-and-upgrade.md`.

## [D5] Takeaways
- Go through 18.3 and clear its warnings before installing 19. [rule-candidate]
- Run `react/19/migration-recipe` and, in TypeScript projects, `preset-19`, then review the diff: neither covers every row above.
- Search the codebase and its dependencies for the removed APIs, and for libraries that touch React internals, before the version bump.
- After the upgrade, re-test error reporting, loading states and anything that ran once per mount in development.

## [D5] Verification status
- Verified: 45 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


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

### D3: `react/core/react-compiler.md`
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§2, §3.9, §5.5, §6.1, §6.4, §6.5).
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 2; raw output, with the compiler's logger events and the compiled code, in `out/2-compiler.txt`): babel-plugin-react-compiler 1.0.0 (the `latest` tag on npm that day) run by @babel/core 8.1.8 with default options plus a `logger`, react and react-dom 19.3.1 development build bundled with esbuild 0.28.2, headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11, no StrictMode. It counted a child's renders under a compiled parent, a skipped parent, and a skipped parent with `memo` written by hand. `panicThreshold`, the lint rule, React DevTools and a production build were not run. Backs: Edge cases (manual memoization). [^D3-lab]
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: How it works 1. [^D3-ref-index]
- [Render and Commit](https://react.dev/learn/render-and-commit) — React team (react.dev), living. Rank 1. Backs: Problem (nested components render by default). [^D3-render-commit]
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: How it works 3 (purity allows automatic optimization). [^D3-rules]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: Problem (the 1 ms guidance), Edge cases (one side of the open conflict). [^D3-no-effect]
- [React Compiler](https://react.dev/learn/react-compiler) — React team (react.dev), living. Rank 1. Backs: Edge cases (one side of the open conflict). [^D3-compiler]
- [Installation](https://react.dev/learn/react-compiler/installation) — React team (react.dev, React Compiler section), living. Rank 1. Backs: Mental model artifact, How it works 2 to 6, Worked example, Edge cases. [^D3-compiler-install]
- [Incremental Adoption](https://react.dev/learn/react-compiler/incremental-adoption) — React team (react.dev, React Compiler section), living. Rank 1. Backs: How it works 6, Edge cases, Trade-offs. [^D3-compiler-incr]
- [How React Compiler Performs on Real Code](https://dev.to/adevnadia/how-react-compiler-performs-on-real-code-5gkf) — Nadia Makarevich (DEV Community), 2024. Rank 6. Backs: Edge cases (one field test). [^D3-devto-compiler]

### D4: `react/core/react-19-apis-and-rules.md`
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§2, §5.1 to §5.4, §6.3, §6.4).
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: Scope, Catalog (the `react` package, `react-dom` and the other sections), Lookup notes. [^D4-ref-index]
- [CHANGELOG.md at v19.3.1](https://github.com/react/react/blob/v19.3.1/CHANGELOG.md) — React repository, 2026 (newest entry 19.2.7). Rank 1. Backs: Catalog (19.0.0 to 19.2.0), Lookup notes. [^D4-changelog]
- [Release 19.3.0](https://github.com/react/react/releases/tag/v19.3.0) — React repository, 2026-09-09. Rank 1. Backs: Catalog (19.3.0), Lookup notes. [^D4-rel-1930]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (`use`), Lookup notes (Server Actions). [^D4-blog-19]
- [Rules of React](https://react.dev/reference/rules) — React team (react.dev), living. Rank 1. Backs: Catalog (Rules of React), Lookup notes. [^D4-rules]
- [Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates) — React team (react.dev), living. Rank 1. Backs: Catalog (updater functions). [^D4-queueing]
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: Catalog (dependencies, Effect Events). [^D4-useeffect]
- [useTransition](https://react.dev/reference/react/useTransition) — React team (react.dev), living. Rank 1. Backs: Catalog (`startTransition`, Transition updates). [^D4-usetransition]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: Catalog (set function during render). [^D4-no-effect]
- [useOptimistic (react.dev source at commit 3d9862b)](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useOptimistic.md) — React team (reactjs/react.dev repository), 2026. Rank 1. Backs: Catalog (`useOptimistic`). [^D4-useoptimistic]
- [On the Expressive Power of Hook-Indexed State](https://arxiv.org/html/2610.32925) — arXiv:2610.32925v2 [cs.PL], 2026. Rank 2. Backs: Lookup notes (linter soundness, conditional Hooks). [^D4-hooks-paper]

### D5: `react/core/upgrade-react-18-to-19.md`
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§3.6, §3.8, §5.6).
- [CHANGELOG.md at v19.3.1](https://github.com/react/react/blob/v19.3.1/CHANGELOG.md) — React repository, 2026 (newest entry 19.2.7). Rank 1. Backs: Lookup notes (18.3.1 first, the 19.0.0 date). [^D5-changelog]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (deprecations), Lookup notes (form resets, post dates). [^D5-blog-19]
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (order of work, removals, deprecations, behaviour changes, TypeScript changes), Lookup notes. [^D5-upgrade]
