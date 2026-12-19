# Joined judge input: 2 typed docs of knowledge/react/ (round 3)

This file joins 2 `knowledge-doc/v1` docs so that one judge can check the added claims left unsampled by rounds 1 and 2 (round 3); each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. `claims.json` lists the claims to ground, each with its doc.


## [D1] React custom Hooks: what they share, how to name them and when to extract one
Doc D1: `knowledge/react/core/custom-hooks.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]

## [D1] Summary
**TL;DR:** A custom Hook is your own function whose name starts with `use` and a capital letter and which calls other Hooks. It shares stateful logic between components, never the state itself: every call gets its own state and Effects. Extract one to name a piece of logic, most often an Effect, by its purpose; do not extract every small duplication, and do not wrap `useEffect` in "lifecycle" Hooks such as `useMount`.
**Use this when:** two components repeat the same state-and-Effect code; you are naming a helper and wonder whether it needs the `use` prefix; you expect two components that call one Hook to see the same value; or a review finds `useMount`, `useEffectOnce` or `useUpdateEffect`.
**Not this doc:** how Effects themselves run and when no Effect is needed → `react/core/effects.md`; the Rules of Hooks → `react/core/react-19-apis-and-rules.md`; sharing state between components → `react/state-management/where-state-belongs.md`; the full research notes → `react/core/refs-hooks-and-hydration-deep-dive.md`.

## [D1] Problem
Two components that track the same thing (whether the browser is online, the current chat room) end up with the same `useState` plus `useEffect` block copied into each. Pulling that block into a function fixes the duplication, but three mistakes follow: a helper that calls no Hooks gets the `use` prefix and can no longer be called inside a condition; a developer assumes the two components now share one state variable and expects a change in one to reach the other; and a generic `useMount(fn)` wrapper hides a missing dependency that the linter would otherwise report.

## [D1] Mental model
**Analogy:** a custom Hook is a recipe, not a shared pot. Two cooks who follow the same recipe each cook their own soup; the soups taste alike only when both cooks use the same ingredients. Here the "ingredients" are an outside source such as the browser's network status.

**Artifact:** the logic that both a status bar and a save button need, written once:
```jsx
import { useState, useEffect } from 'react';

export function useOnlineStatus() {           // "use" + capital letter: a Hook
  const [isOnline, setIsOnline] = useState(true);
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return isOnline;                             // each caller gets its own isOnline
}
```

## [D1] How it works
1. **Naming.** Hook names must start with `use` followed by a capital letter, such as `useState` or `useOnlineStatus` ✅[^D1-hooks]. The convention lets a reader see where state and Effects might hide: a `getColor()` call cannot contain React state, while a `useOnlineStatus()` call most likely calls other Hooks ✅[^D1-hooks]. A linter configured for React enforces it, and only Hooks and components can call other Hooks ✅[^D1-hooks].
2. **When the prefix belongs.** A function that calls no Hooks should avoid the `use` prefix and be a regular function, which can then be called anywhere, including inside conditions; a function that uses at least one Hook should get the prefix ✅[^D1-hooks]. React does not technically enforce this, and the page allows one exception: a function that does not call Hooks yet but will, such as a `useAuth` that returns a test user for now ✅[^D1-hooks].
3. **What is shared.** Custom Hooks let components share stateful logic but not state itself: each call to a Hook is completely independent from every other call to the same Hook ✅[^D1-hooks]. Calling `useOnlineStatus()` in two components works the same way as writing the `useState` and `useEffect` pair in each of them ✅[^D1-hooks].
4. **When the code runs.** The code inside a custom Hook re-runs during every re-render of its component, so, like components, custom Hooks need to be pure ✅[^D1-hooks]. Because they re-render together with the component, they always receive the latest props and state ✅[^D1-hooks].
5. **Event handlers passed in.** If a custom Hook receives an event handler and lists it in its Effect's dependencies, the Effect re-connects every time the component re-renders; the page wraps the handler in an Effect Event (`useEffectEvent`) to remove it from the dependencies ✅[^D1-hooks]. How Effect Events work is in `react/core/effects.md`.

## [D1] Worked example
A `StatusBar` and a `SaveButton` both call `useOnlineStatus()`:

```jsx
function StatusBar() {
  const isOnline = useOnlineStatus();
  return <h1>{isOnline ? '✅ Online' : '❌ Disconnected'}</h1>;
}
function SaveButton() {
  const isOnline = useOnlineStatus();
  return <button disabled={!isOnline}>{isOnline ? 'Save progress' : 'Reconnecting...'}</button>;
}
```

| Step | `StatusBar`'s `isOnline` | `SaveButton`'s `isOnline` | Screen |
|---|---|---|---|
| First render | `true` (its own `useState(true)`) | `true` (a second, separate `useState(true)`) | The heading says Online; the button says "Save progress" |
| The browser fires `offline` | Its own listener sets it to `false` | Its own listener sets it to `false` | The heading says Disconnected; the button is disabled and says "Reconnecting..." |

Both components change together, yet these are two completely independent state variables and Effects; they hold the same value only because both are synchronized with the same external value, whether the network is on ✅[^D1-hooks].

The payoff comes later. This version assumes the browser is online when the component mounts, which may be wrong if the network already went offline, and reading `navigator.onLine` directly would not work on the server when it generates the initial HTML; react.dev rewrites `useOnlineStatus` with `useSyncExternalStore`, and neither `StatusBar` nor `SaveButton` has to change ✅[^D1-hooks].

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
| Two components must really see one shared value | A custom Hook shares stateful logic, not state itself ✅[^D1-hooks] | Lift the state up and pass it down instead ✅[^D1-hooks] |
| A `useFormInput` Hook that wraps a single `useState` call | Probably unnecessary ✅[^D1-hooks] | Some duplication is fine; not every small duplicated piece needs a Hook ✅[^D1-hooks] |
| A `useSorted(items)` that calls no Hooks | Avoid: name it `getSorted` ✅[^D1-hooks] | A regular function can be called conditionally; a Hook cannot (How it works 2) |
| Custom "lifecycle" Hooks: `useMount(fn)`, `useEffectOnce(fn)`, `useUpdateEffect(fn)` | Avoid them ✅[^D1-hooks] | The page's `useMount` example does not react to `roomId` or `serverUrl` changes, and the linter does not warn, because it only checks direct `useEffect` calls ✅[^D1-hooks] |
| Two Effects in one component fetch different things (cities, then areas) | Keep them as separate Effects; extract their shared code into one Hook (`useData(url)`) that is called twice ✅[^D1-hooks] | They synchronize two different things, so they should not be merged into one Effect ✅[^D1-hooks] |
| No clear name comes to mind for the Hook | The Effect may be too coupled to the rest of the component, and not yet ready to be extracted ✅[^D1-hooks] | Ideally, the name is clear enough that even a person who does not write code often could guess what the Hook does, takes and returns ✅[^D1-hooks] |
| A Hook for an external system uses that system's jargon (`useMediaQuery(query)`, `useSocket(url)`) | Fine ✅[^D1-hooks] | It only has to be clear to a person familiar with that system ✅[^D1-hooks] |
| An event handler such as `onReceiveMessage` passed into a Hook | The chat re-connects on every re-render while the handler is a dependency ✅[^D1-hooks] | Wrap it in an Effect Event (How it works 5) |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Wrap an Effect in a custom Hook named after its purpose (`useChatRoom`, `useImpressionLog`) | The data flow in and out is explicit, components show intent instead of implementation, and when React adds new features the Effect can be removed without changing any component ✅[^D1-hooks]; hiding the Effect also keeps others from adding unnecessary dependencies to it ✅[^D1-hooks] | An abstract Hook API that does not constrain its use cases is likely, in the long run, to introduce more problems than it solves ✅[^D1-hooks] |
| Keep the raw `useEffect` calls in the component | What the page recommends as the starting point when writing an Effect ✅[^D1-hooks] | Repeated code across components until a clear purpose and name emerge |

## [D1] Takeaways
- Give the `use` prefix to a function that calls at least one Hook, and not to one that calls none and never will. [rule-candidate]
- Never wrap `useEffect` in generic lifecycle Hooks (`useMount`, `useEffectOnce`, `useUpdateEffect`); name a Hook after the concrete purpose it serves. [rule-candidate]
- A custom Hook shares logic, not state: to share one value, lift the state up.
- When you write an Effect, consider whether a custom Hook named after its purpose would make it clearer.
- Keep a custom Hook pure; it runs on every render of its component.
- Wrap event handlers a Hook receives in an Effect Event instead of listing them as dependencies.

## [D1] Verification status
- Verified: 30 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] React hydration and streaming server rendering
Doc D2: `knowledge/react/core/hydration-and-streaming-ssr.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]

## [D2] Summary
**TL;DR:** With SSR (server-side rendering), React on the server turns the component tree into HTML and, with a streaming API, sends the shell (everything outside any `<Suspense>` boundary) first and each boundary's content later, together with a small inline script that swaps it in. In the browser, `hydrateRoot` attaches React to that HTML and expects the client's first render to produce the same output; a mismatch is a bug to fix, not a message to silence. `prerender` and, since React 19.2, the `resume` APIs split this work into a static part made ahead of time and a dynamic part rendered per request.
**Use this when:** you set up `renderToPipeableStream`, `renderToReadableStream`, `prerender` or `resume` yourself; a page logs a hydration error; you choose where `<Suspense>` boundaries go in a server-rendered page; or you need the right HTTP status code for a streamed page.
**Not this doc:** every option and return value of these APIs, and which release added each → `react/core/server-rendering-apis-reference.md`; Suspense, Transitions and Actions on the client → `react/core/suspense-transitions-and-actions.md`; how Next.js streams and hydrates → `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`; the full research notes → `react/core/refs-hooks-and-hydration-deep-dive.md`.

## [D2] Problem
Server rendering promises a page the user can read before the JavaScript arrives. Three things break that promise. A component renders something different on the server and in the browser (the current time, a `typeof window` check, a `window.matchMedia` result), and the console reports that hydration failed. A page wraps everything in one `<Suspense>` at the root, so the first bytes the user sees are a spinner instead of the page layout. And a server sends status 200 for a page whose data failed, or tries to set a 500 after streaming has started, when the status line has already gone out.

## [D2] Mental model
**Analogy:** the server sends a printed photo of the page; hydration wires live buttons onto the photo. The wiring only fits where the photo matches what the browser would have drawn itself. Streaming sends the photo in pieces: the frame and the parts that are ready first, with grey placeholders for the rest, then each missing piece with a note saying "glue this over placeholder 3".

**Artifact:** the two halves of a streamed page on Node.js, a server entry and the client script it loads:
```jsx
// server.js: runs on Node.js for each request
import { renderToPipeableStream } from 'react-dom/server';

const { pipe } = renderToPipeableStream(<App />, {   // App renders the whole <html> document
  bootstrapScripts: ['/main.js'],                    // emits <script src="/main.js">
  onShellReady() {                                    // the shell is rendered
    response.setHeader('content-type', 'text/html');
    pipe(response);                                   // start streaming
  },
});

// main.js: runs in the browser
import { hydrateRoot } from 'react-dom/client';
hydrateRoot(document, <App />);                       // attach React to the streamed HTML
```

## [D2] How it works
Four actors take part:
- **The server renderer** — its job: turn the component tree into an HTML stream, via `renderToPipeableStream` (Node.js Streams) or `renderToReadableStream` (Web Streams) from `react-dom/server`.
- **The browser** — its job: show the HTML as it arrives and run the scripts in it, via the HTTP response.
- **Client React** — its job: attach to the HTML and take over the page, via `hydrateRoot` from `react-dom/client`.
- **Your components** — their job: produce the same output in both places, via the same component code run twice.

```
SERVER (react-dom/server)                         BROWSER                          CLIENT REACT
render <App />
  shell = everything outside <Suspense>
  onShellReady → status code, pipe()
  ════════════ network: HTML stream ═══════════▶ shows the shell and
                                                  each boundary's fallback
  a boundary's data arrives
  ═══ its HTML + inline <script> ══════════════▶ the script replaces
                                                  that fallback
                                                  loads /main.js ────────────────▶ hydrateRoot(document, <App />)
                                                                                    renders once, compares with
                                                                                    the HTML, attaches handlers
```

1. **Server: the shell.** The part of the app outside any `<Suspense>` boundary is called the shell ✅[^D2-rps]. `onShellReady` fires right after the initial shell has been rendered, and the server can set the status code and call `pipe` there to start streaming ✅[^D2-rps]. With `renderToReadableStream`, the returned Promise resolves to a Readable Web Stream once the shell renders, and is rejected if the shell fails, which is where a fallback shell is sent ✅[^D2-rrs].
2. **Server → browser: the boundaries.** For a boundary whose data is still loading, React sends the HTML of its loading fallback first, then, once the data has loaded, the remaining HTML with an inline `<script>` tag that replaces the fallback ✅[^D2-rps]. Starting in 19.2, React batches the reveals of server-rendered Suspense boundaries for a short time, so more content appears together, as it does on the client; before, streamed content replaced each fallback at once ✅[^D2-r192]. React uses heuristics so that this throttling does not hurt core web vitals: for example, if the total page load time approaches 2.5 s, the time considered "good" for LCP (Largest Contentful Paint), React stops batching and reveals content immediately ✅[^D2-r192].
3. **Browser: the client script.** The server API emits `<script>` tags for the URLs in `bootstrapScripts`; the page says to use it to include the script that calls `hydrateRoot` ✅[^D2-rrs]. The other bootstrap options are in the reference doc.
4. **Client React: attaching.** `hydrateRoot` attaches to the HTML inside the DOM (Document Object Model) node it is given and takes over managing the DOM inside it ✅[^D2-hydrate]. It expects the rendered content to be identical to the server-rendered content, and the page says to treat mismatches as bugs and fix them ✅[^D2-hydrate].
5. **Client React: a mismatch.** When an element rendered on the client does not match the element in the server HTML, React forces a client re-render to fix up the content ✅[^D2-r19]. There is no guarantee that attribute differences are patched up: mismatches are rare in most apps, so validating all markup would be prohibitively expensive ✅[^D2-hydrate]. In React 19, unexpected tags in `<head>` and `<body>`, such as those inserted by third-party scripts or browser extensions, are skipped over ✅[^D2-r19].
6. **A server error inside a boundary.** React emits the closest boundary's loading fallback into the HTML, gives up rendering that content on the server, and retries it on the client; if the client retry also fails, the closest error boundary decides what the user sees, and if it succeeds the user never notices, but the server `onError` and the client `onRecoverableError` callbacks still fire ✅[^D2-rrs].
7. **Ahead of time: prerender and resume.** `prerender` (from `react-dom/static`) is for static generation: unlike `renderToString`, it waits for all data to load before resolving ✅[^D2-prerender]. React 19.2 adds "Partial Pre-rendering": pre-render the static parts of an app, serve them from a CDN (content delivery network), and later resume rendering the shell to fill in the dynamic content ✅[^D2-r192]. When a prerender is aborted, every Suspense boundary with incomplete children goes into the HTML it produced (the prelude) in its fallback state ✅[^D2-prerender]. `resume` then re-renders from the root until it finds a component that was not fully pre-rendered; only fully prerendered components, the component and its children, are skipped entirely ✅[^D2-resume].

## [D2] Worked example
A Node.js server streams a page and picks the status code. It records whether any error happened while the shell was being generated:

```jsx
let didError = false;
const { pipe } = renderToPipeableStream(<App />, {
  bootstrapScripts: ['/main.js'],
  onShellReady() {
    response.statusCode = didError ? 500 : 200;
    response.setHeader('content-type', 'text/html');
    pipe(response);
  },
  onShellError() {
    response.statusCode = 500;
    response.setHeader('content-type', 'text/html');
    response.send('<h1>Something went wrong</h1>');
  },
  onError(error) {
    didError = true;
    console.error(error);                 // keep the default logging
  },
});
```

| Run | What throws | Callbacks that fire | Status sent | What the user sees |
|---|---|---|---|---|
| A | Nothing | `onShellReady` | 200 | The shell, then each boundary's content |
| B | A component inside a `<Suspense>` boundary, while the shell is being generated | `onError` and `onShellReady` (not `onShellError`) | 500 | The shell with that boundary's fallback; the client retries the content |
| C | A component in the shell | `onError`, `onShellError` | 500 | The fallback HTML `<h1>Something went wrong</h1>` |
| D | A component inside a boundary, after the shell was sent | `onError` | 200, already sent | The fallback, then the client's retry |

What backs each row: once streaming starts, the status code can no longer be set, and an app whose shell rendered may still recover on the client, so "OK" can be sent ✅[^D2-rps]; an error outside the shell does not stop rendering, so `onError` fires but `onShellReady` still comes instead of `onShellError` ✅[^D2-rps]; `onShellError` means no bytes have been sent yet ✅[^D2-rps]; and `onError` fires on every server error, recoverable or not ✅[^D2-rps]. Run D is why the `didError` flag is not exhaustive: it only sees errors outside the shell that happened while the shell was generated, and content whose errors must be known can be moved up into the shell ✅[^D2-rps].

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| Rendering logic uses `typeof window !== 'undefined'`, `window.matchMedia`, or different data on server and client; or extra whitespace surrounds the HTML inside the root node | A hydration error ✅[^D2-hydrate] | The hydrateRoot page lists these as the most common causes ✅[^D2-hydrate] |
| `Date.now()`, `Math.random()`, a date formatted in the user's locale, changing external data sent without a snapshot, invalid HTML tag nesting, or a browser extension that changes the HTML before React loads | A hydration mismatch ✅[^D2-r19] | React 19's mismatch message lists these causes ✅[^D2-r19] |
| Ignoring a hydration error because the page "still works" | React recovers from some hydration errors, but at best they cause a slowdown and at worst event handlers get attached to the wrong elements ✅[^D2-hydrate] | They must be fixed like other bugs ✅[^D2-hydrate] |
| One element's attribute or text is unavoidably different, such as a timestamp | `suppressHydrationWarning={true}` on that element silences the mismatch warning ✅[^D2-hydrate] | It works only one level deep, is an escape hatch not to overuse, and React does not try to patch the text it silences ✅[^D2-hydrate] |
| Content must differ on purpose between server and client | Two-pass rendering: an `isClient` state that an Effect sets to `true`; the first client pass renders what the server rendered, and a second pass runs synchronously right after hydration ✅[^D2-hydrate] | See Trade-offs for its cost |
| The app has no server-rendered HTML | `hydrateRoot()` is not supported; use `createRoot()` ✅[^D2-hydrate] | Hydration needs HTML to attach to |
| `root.render` is called before the root has finished hydrating | React clears the server-rendered HTML and switches the entire root to client rendering ✅[^D2-hydrate] | The server HTML is thrown away |
| One `<Suspense>` boundary at the root of the app | The shell contains only that spinner ✅[^D2-rps] | Place boundaries so the shell is a minimal but complete skeleton of the page layout ✅[^D2-rps] |
| Is a hydration mismatch a warning or an error? Settled for a text mismatch on react-dom 19.3.1 by the lab run (last column); ⚖️ open conflict for the cases the lab did not run | The hydrateRoot reference (Rank 1) says that in development mode React warns about mismatches during hydration ✅[^D2-hydrate] | The React 19 post (Rank 1) shows the single message React 19 logs as `Uncaught Error: Hydration failed because the server rendered HTML didn't match the client`, adding that the tree will be regenerated on the client ✅[^D2-r19]. No saved Rank 1 page says which form 19.3 uses; both treat a mismatch as a bug to fix. In the lab run (react and react-dom 19.3.1, development build, `hydrateRoot` in headless Edge 159, no Next.js), the server rendered `server-text` and the client `client-text`. With no options, no `console.error` appeared; the mismatch reached the page as an uncaught error (a `window` `error` event) reading `Hydration failed because the server rendered text didn't match the client. As a result this tree will be regenerated on the client.`, and the DOM ended with `client-text` ✅[^D2-lab]. With `onRecoverableError`, `onUncaughtError` and `onCaughtError` passed, only `onRecoverableError` was called, with the same message, and the DOM again ended with `client-text` ✅[^D2-lab]. With `suppressHydrationWarning` on the element, no handler was called, nothing was reported and the DOM kept `server-text` ✅[^D2-lab]. Not run: attribute mismatches, a mismatch inside `<Suspense>`, and a framework such as Next.js; for those the two pages still disagree |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Two-pass rendering for content that differs on purpose | No mismatch: the first client pass equals the server HTML ✅[^D2-hydrate] | Hydration is slower, because components render twice, and a UI that changes right after hydration may feel jarring when the JavaScript loads much later than the HTML ✅[^D2-hydrate] |
| Start streaming in `onShellReady` | Progressive loading: the user sees the shell before all data is ready ✅[^D2-rps] | The status code is fixed once streaming starts ✅[^D2-rps] |
| Wait for everything (`onAllReady`, or `await stream.allReady` with Web Streams) | The stream contains the final HTML, for crawlers and static generation ✅[^D2-rps][^D2-rrs] | No progressive loading ✅[^D2-rps] |
| Web Streams APIs on Node.js | Since 19.2, `renderToReadableStream`, `prerender`, `resume` and `resumeAndPrerender` are available in Node.js ✅[^D2-r192] | The 19.2 post still highly recommends the Node Streams APIs in Node.js: they are much faster there, and Web Streams do not support compression by default ✅[^D2-r192] |

## [D2] Takeaways
- Treat every hydration mismatch as a bug: remove the cause instead of adding `suppressHydrationWarning`. [rule-candidate]
- Keep browser-only and changing values (`typeof window` checks, `window.matchMedia`, `Date.now()`, the user's locale) out of the first render of server-rendered components; read them in an Effect or a second pass. [rule-candidate]
- Place `<Suspense>` boundaries so the shell is the page's real layout, not a single spinner.
- Decide the status code in `onShellReady` or `onShellError` (or the `catch` of `renderToReadableStream`); after that it cannot change.
- On Node.js, prefer `renderToPipeableStream` and the other Node Streams APIs.

## [D2] Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `react/core/custom-hooks.md`
- `react/core/refs-hooks-and-hydration-deep-dive.md` — the deep dive this doc was distilled from (§1, §2, §3.3, §5.2, §6.2, §6.8); the run's saved pages are in `research/react/refs-hooks-and-hydration-2026-12-16/cache/`.
- [Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks) — React team (react.dev), living. Rank 1. Backs: How it works 1 to 5, Worked example, Edge cases, Trade-offs. [^D1-hooks]

### D2: `react/core/hydration-and-streaming-ssr.md`
- `react/core/refs-hooks-and-hydration-deep-dive.md` — the deep dive this doc was distilled from (§1, §2, §3.4 to §3.6, §4.3 to §4.5, §5.3, §5.4, §6.3, §6.9, §6.10); the run's saved pages are in `research/react/refs-hooks-and-hydration-2026-12-16/cache/`.
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run B; raw output in `out/B-hydration-mismatch.txt`): react and react-dom 19.3.1, development build bundled with esbuild 0.28.2, server HTML from `renderToString`, `hydrateRoot` in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11, no Next.js. It showed how a text mismatch was reported with no `hydrateRoot` options, with the three error handlers, and with `suppressHydrationWarning`, and which text the DOM kept. Attribute mismatches and a mismatch inside `<Suspense>` were not run. Backs: Edge cases (warning or error). [^D2-lab]
- [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot) — React team (react.dev), living. Rank 1. Backs: How it works 4 and 5, Edge cases, Trade-offs, open conflict. [^D2-hydrate]
- [renderToPipeableStream](https://react.dev/reference/react-dom/server/renderToPipeableStream) — React team (react.dev), living. Rank 1. Backs: How it works 1 and 2, Worked example, Edge cases (root boundary), Trade-offs. [^D2-rps]
- [renderToReadableStream](https://react.dev/reference/react-dom/server/renderToReadableStream) — React team (react.dev), living. Rank 1. Backs: How it works 1, 3 and 6. [^D2-rrs]
- [prerender](https://react.dev/reference/react-dom/static/prerender) — React team (react.dev), living. Rank 1. Backs: How it works 7. [^D2-prerender]
- [resume](https://react.dev/reference/react-dom/server/resume) — React team (react.dev), living. Rank 1. Backs: How it works 7. [^D2-resume]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team, 2024. Rank 1. Backs: How it works 5, Edge cases (mismatch causes, open conflict). [^D2-r19]
- [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) — React team, 2025. Rank 1. Backs: How it works 2 and 7, Trade-offs (Web Streams on Node.js). [^D2-r192]
