---
schema: knowledge-doc/v1
type: concept
topic: react/core
status: verified
applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, react-19, suspense, transitions, startTransition, useTransition, actions, form-actions, useActionState, useOptimistic, use, useFormStatus]
derived-from: [react/core/react-core-deep-dive.md]
ranked-sources: true
---

# Suspense, Transitions and Actions in React 19

## Summary
**TL;DR:** A `<Suspense>` boundary shows a fallback while something inside it is not ready. A Transition is a state update marked as non-urgent with `startTransition`: React keeps the content already on screen instead of swapping it for a fallback, and lets urgent updates interrupt it. An Action is any function passed to `startTransition`, synchronous or asynchronous; React 19 built pending state, form submission (`<form action>`), `useActionState` and optimistic updates (`useOptimistic`) on top of Actions, and added `use` to read a Promise or a context during render.
**Use this when:** a click replaces a whole page with a spinner, you decide where to put loading states, a form needs a pending flag, an error or an instant "optimistic" result, an optimistic value flashes and disappears, or a state update after an `await` does not behave like the ones before it.
**Not this doc:** how a render and a commit work → `react/core/render-commit-and-state.md`; fetching inside `useEffect` → `react/core/effects.md`; Server Components and Server Functions → `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`; form libraries → `react-hook-form/`.

## Problem
Loading data and saving data both take time, and the UI (user interface) has to show something meanwhile. Written by hand, that is an `isLoading` flag, an `error` state and a "saved value versus shown value" pair in every component, each a chance to show a spinner too early, to leave a button enabled during a request, or to show a stale value after a failure. React 19 moves these into the framework, but the pieces have precise rules: which things make a boundary wait, which updates count as part of a Transition, and where an optimistic setter may be called.

## Mental model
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

## How it works
Four actors take part:
- **The suspending component** — its job: tell React it is not ready, via `use(promise)` or `lazy`.
- **The Suspense boundary** — its job: show a fallback in place of its children, via the `fallback` prop.
- **Your event handler or form** — its job: say which updates are not urgent and what work to wait for, via `startTransition`, `useTransition`, a form `action`, `useActionState` and `useOptimistic`.
- **React** — its job: decide what to show and when, via its scheduler.

1. **A boundary switches to its fallback.** When `children` suspends while rendering, the Suspense boundary switches to rendering `fallback`, and switches back to `children` when the data is ready; if the fallback itself suspends, the closest parent Suspense boundary is activated. The whole tree inside a boundary is treated as a single unit by default: if one component in it suspends, all of them together are replaced by the fallback ✅[^suspense].
2. **What makes a boundary wait.** Lazy-loading component code with `lazy`, and reading a Promise with `use`, keep a boundary from revealing its content. Suspense does not detect data fetched inside an Effect or an event handler ✅[^suspense].
3. **Fallback first, siblings later (React 19).** When a component suspends, React immediately commits the fallback of the nearest Suspense boundary without waiting for the entire sibling tree to render, and after the fallback commits it schedules another render for the suspended siblings to "pre-warm" lazy requests in the rest of the tree ✅[^upgrade].
4. **Content that suspends again.** If a boundary was displaying content and then suspends again, the fallback is shown again unless the update causing it was caused by `startTransition` or `useDeferredValue`. React reveals suspended content at most once every 300 ms, measured from the last reveal, and boundaries that become ready within that window are revealed together ✅[^suspense].
5. **A Transition.** React calls the function passed to `startTransition` immediately and marks all state updates scheduled synchronously during that call as Transitions; such updates are non-blocking and do not display unwanted loading indicators. A state update marked as a Transition is interrupted by other state updates: if the user types into an input while a chart is re-rendering in a Transition, React handles the input update and then restarts the rendering work on the chart ✅[^usetransition].
6. **A Transition and Suspense together.** During a Transition React waits until enough data has loaded to prevent an unwanted fallback from appearing, but newly rendered Suspense boundaries still display their fallbacks immediately. React prevents unwanted fallbacks only during non-urgent updates: it does not delay a render that results from an urgent update ✅[^suspense].
7. **An Action.** The function passed to `startTransition` is called an "Action", and it can be synchronous or asynchronous ✅[^usetransition]. React 19.0.0 is the release in which `startTransition` began to accept async functions, and its changelog also calls the functions passed to `startTransition` Actions ✅[^changelog]. With `useTransition`, `isPending` switches to `true` at the first call to `startTransition` and stays `true` until all Actions complete and the final state is shown to the user. If the function passed to `startTransition` throws an error or returns a rejected Promise, the closest error boundary around the component that calls `useTransition` shows its fallback ✅[^usetransition].
8. **Form Actions.** Functions can be passed as the `action` and `formAction` props of `<form>`, `<input>` and `<button>` elements. When a `<form>` Action succeeds, React resets the form automatically for uncontrolled components, and `requestFormReset` resets it manually. `useFormStatus`, from `react-dom`, reads the status of the parent `<form>` as if the form were a Context provider ✅[^blog-19].
9. **`useActionState`.** It accepts a function (the Action) and returns a wrapped Action to call; when the wrapped Action is called, `useActionState` returns the last result of the Action as data and the pending state of the Action ✅[^blog-19].
10. **`useOptimistic`.** The optimistic state is equal to `value` unless an Action is pending, in which case it is equal to the state returned by the reducer, or to the value passed to the set function when no reducer was provided. There is no extra render to clear it: the optimistic and the real state converge in the same render when the Transition completes. If the Action throws an error, the Transition still ends and React renders with whatever `value` currently is ✅[^useoptimistic].
11. **`use`.** Reading a Promise with `use` makes React suspend until the Promise resolves; `use` also reads a context. Like Hooks it can only be called in render, and unlike Hooks it can be called conditionally ✅[^blog-19]. Without a framework, a Promise can be read with `use` directly as long as it is cached so that the same instance is reused across renders ✅[^suspense].

Server Components and Server Functions (functions marked with the `"use server"` directive, which the React 19 release post calls Server Actions ✅[^blog-19]) are not explained here: see `nextjs/rendering-and-routing/` and `nextjs/data-and-caching/`.

## Worked example
The `useOptimistic` reference ships a name editor. The parent holds `name` in state, starting at 'Alice', and passes `name` and an `action` prop (its `setName`) to `EditName`. `EditName` calls `useOptimistic(name)` and renders "Your name is: {optimisticName}" inside `<form action={submitAction}>`. The mock server function `updateName` waits 1000 ms and returns the name it was given ✅[^useoptimistic]. Suppose the user types "Bob" and submits:

| Time | Code that runs in `submitAction` | `name` | `optimisticName` on screen |
|---|---|---|---|
| 0 ms | `setOptimisticName('Bob')`, called directly because a form Action is already an Action | Alice | Bob |
| 0 to 1000 ms | `await updateName('Bob')` | Alice | Bob (React keeps showing it through the `await`) |
| 1000 ms | `startTransition(() => action('Bob'))`: the update after the `await` needs its own `startTransition` | Bob | Bob |
| After that commit | Nothing: no extra render clears the optimistic state | Bob | Bob (now equal to `name`) |

The reference describes the same flow in general terms: the optimistic value renders immediately, stays through an `await` and through suspension, and the new value then commits for both in a single render; if the save returned 'c' after an optimistic 'b', both would be 'c', not 'b' ✅[^useoptimistic]. The text input is disabled while `name !== optimisticName`, which is the pending signal in this example ✅[^useoptimistic].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A navigation makes a component suspend and the closest boundary is near the root | The whole layout is replaced by the big fallback ✅[^suspense] | The closest parent boundary shows its fallback. Wrap the navigation's set call in `startTransition` and React keeps showing the previous page ✅[^suspense] |
| A Transition renders a page that contains a new, nested boundary | That nested boundary shows its fallback; the Transition does not wait for it ✅[^suspense] | A Transition only waits long enough to avoid hiding already revealed content ✅[^suspense] |
| Navigating to different content of the same kind (another user's profile) inside a Transition | The previous content stays visible while the next loads, unless a different `key` on the boundary or a component above it resets the boundary ✅[^suspense] | With a different key React treats it as different content and resets the boundary, so the fallback shows ✅[^suspense] |
| A search box types "a", waits, then "ab" | The results for "a" are replaced by the loading fallback ✅[^suspense] | The update is urgent. Passing the query through `useDeferredValue` keeps the previous results until the new ones are ready ✅[^suspense] |
| A state update after an `await` inside an Action | It is not marked as a Transition unless it is wrapped in another `startTransition` ✅[^usetransition] | React loses the scope of the async context, a JavaScript limitation that react.dev expects to remove when AsyncContext is available ✅[^usetransition] |
| A state update inside `setTimeout` within `startTransition` | Not marked as a Transition ✅[^usetransition] | Only updates scheduled while the function executes are marked ✅[^usetransition] |
| A text input controlled by state that is updated in a Transition | Not supported: Transition updates cannot be used to control text inputs ✅[^usetransition] | Keep one state for the input (updated synchronously) and a second one, or a deferred value, for the slow part ✅[^usetransition] |
| The same Action is started several times quickly | Earlier requests can finish after later ones, and the state updates out of order ✅[^usetransition] | Actions within a Transition do not guarantee execution order; `useActionState` and `<form>` actions handle ordering ✅[^usetransition] |
| The `useOptimistic` set function is called outside an Action | React warns "An optimistic state update occurred outside a Transition or Action", and the optimistic state appears briefly and then reverts ✅[^useoptimistic] | No Transition holds the optimistic state while the work runs ✅[^useoptimistic] |
| A Promise is created during render and passed to `use` | React warns that the component was suspended by an uncached promise ✅[^blog-19] | Pass a Promise from a Suspense-powered library or framework that supports caching Promises ✅[^blog-19] |
| A component suspends before it has mounted for the first time | React keeps no state for that render and retries rendering the suspended tree from scratch once it has loaded ✅[^suspense] | Nothing was committed yet |
| A component is unblocked by a conditional `use()` call, on React 19.3.0 | A development-only warning ✅[^rel-1930] | The release notes add the warning without describing the pattern further |
| A boundary around every component | Too many separate loading states: react.dev says boundaries should not be more granular than the loading sequence you want the user to experience ✅[^suspense] | Each boundary reveals on its own |
| Reading older text that says "Actions are async" | The React 19 release post says that, by convention, functions that use async transitions are called Actions ✅[^blog-19] | That is the narrower use, for the async case the post introduces; the `useTransition` reference defines the term for both kinds (How it works 7) |
| Do several ongoing Transitions render together? Settled for two cases on react 19.3.1 by the lab run (last column); ⚖️ open conflict for the cases the lab did not run | The `useTransition` reference, labelled v19.3, says that with multiple ongoing Transitions React currently batches them together, a limitation that may be removed in a future release ✅[^usetransition] (Rank 1). The 19.3.0 release notes say Transitions now render independently instead of being entangled into a single render, so a slow Transition no longer holds up unrelated ones ✅[^rel-1930] (Rank 1) | Both sources are Rank 1 and no other saved source says which one describes 19.3. In the lab run (react and react-dom 19.3.1, development build, headless Edge 159, no StrictMode, no framework), each source matched a different case. Transition B updated state that made a component inside an already revealed `<Suspense>` wait 1500 ms for data, and 300 ms later an unrelated Transition A set state without suspending: A committed at 315 ms while B was still pending, and B at 1511 ms; with the same code on react 19.2.9, A's value committed only at 1516 ms, together with B's ✅[^lab]. Two async Actions started in one click, A resuming after 300 ms and B after 1500 ms, each setting state inside its own `startTransition` after the `await`: A's update did not commit when A resumed (309 ms) but at 1513 ms together with B's, and both `isPending` flags stayed `true` until then, on 19.3.1 as on 19.2.9 ✅[^lab]. Not run: the production build, a slow render without Suspense, and a framework; for those, test on your version |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Urgent update (plain set call) | The new state shows as soon as it can | Content already shown is replaced by the fallback if something suspends ✅[^suspense] |
| `startTransition` / `useTransition` | Keeps revealed content; marks the whole update as non-urgent, which is why frameworks and routers typically use it for navigation ✅[^suspense] | Needs access to the set function; cannot drive a text input ✅[^usetransition] |
| `useDeferredValue` | Lets one part of the UI lag behind the rest, mostly useful in application code ✅[^suspense] | The lagging part shows stale content for a while ✅[^suspense] |

## Takeaways
- Place Suspense boundaries where the design wants a loading state, not around every component.
- Wrap navigation-like updates in `startTransition` so that already visible content is not replaced by a fallback. [rule-candidate]
- After every `await` inside an Action, wrap the following state updates in `startTransition`. [rule-candidate]
- Call the `useOptimistic` setter only inside an Action, and let the real state (`value`) carry the final result.
- Pass `use` a cached Promise, never one created during the same render. [rule-candidate]

## Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§2, §3.6, §3.7, §4.4, §4.5, §5.4, §6.3, §6.4).
- `research/nextjs/lab-conflicts-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run 1; raw output in `out/1-transitions-react-19.3.1.txt`, `out/1-transitions-suspense-react-19.3.1.txt` and the two `out/1-*-control-react-19.2.9.txt` files): react and react-dom 19.3.1, with 19.2.9 as the control, development build bundled with esbuild 0.28.2, `createRoot` in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11, no StrictMode, no framework. It timed the commits of two Transitions started 300 ms apart, one suspended on data, and of two async Actions finishing 1200 ms apart. The production build and a framework were not run. Backs: Edge cases (several ongoing Transitions). [^lab]
- [CHANGELOG.md at v19.3.1](https://github.com/react/react/blob/v19.3.1/CHANGELOG.md) — React repository, 2026 (newest entry 19.2.7). Rank 1. Backs: How it works 7 (19.0.0: async functions in `startTransition`, the name Action). [^changelog]
- [Release 19.3.0](https://github.com/react/react/releases/tag/v19.3.0) — React repository, 2026-09-09. Rank 1. Backs: Edge cases (independent Transitions, the conditional `use()` warning). [^rel-1930]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: How it works 8, 9 and 11, the Server Functions note, Edge cases (uncached Promise, the async wording). [^blog-19]
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: How it works 3. [^upgrade]
- [useTransition](https://react.dev/reference/react/useTransition) — React team (react.dev), living. Rank 1. Backs: How it works 5 and 7, Edge cases, Trade-offs. [^usetransition]
- [&lt;Suspense&gt;](https://react.dev/reference/react/Suspense) — React team (react.dev), living. Rank 1. Backs: How it works 1, 2, 4, 6 and 11, Edge cases, Trade-offs. [^suspense]
- [useOptimistic (react.dev source at commit 3d9862b)](https://github.com/reactjs/react.dev/blob/3d9862bce9612a3aefb110d6e1f623e907e8bce2/src/content/reference/react/useOptimistic.md) — React team (reactjs/react.dev repository), 2026. Rank 1. Backs: How it works 10, Worked example, Edge cases. [^useoptimistic]

## Related
- `react/core/render-commit-and-state.md` — renders, commits and why a `key` resets state.
- `react/core/effects.md` — why a fetch in an Effect does not activate a boundary.
- `react/core/react-19-apis-and-rules.md` — which release added each API named here.
- `nextjs/rendering-and-routing/` — Server Components and Client Components.
- `nextjs/data-and-caching/` — Server Functions and cached data.
- `react/data-fetching/` — libraries that supply cached Promises and Suspense support.
- `react-hook-form/` — form state and validation in a library.
