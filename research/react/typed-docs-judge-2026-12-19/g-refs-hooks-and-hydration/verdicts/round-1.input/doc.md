# Joined judge input: 4 typed docs of knowledge/react/

This file joins 4 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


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



## [D3] React refs and DOM access: `useRef`, ref callbacks, `ref` as a prop and imperative handles
Doc D3: `knowledge/react/core/refs-and-dom-access.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]

## [D3] Summary
**TL;DR:** A ref is a plain object with one property, `current`, that React keeps between renders but does not watch, so changing it never re-renders the component; do not read or write `ref.current` while the component renders, except to initialize it. React puts DOM nodes into refs during the commit, and in React 19 a function component receives `ref` as an ordinary prop and a ref callback can return a cleanup function.
**Use this when:** you store a timer id, a DOM node or another value that the screen does not show; you pass a ref to your own component; you write a ref callback or `useImperativeHandle`; or a value read from a ref is `null` or out of date.
**Not this doc:** the render and commit phases in general, and Strict Mode's extra calls → `react/core/render-commit-and-state.md`; the 18 → 19 ref changes as an upgrade checklist (`forwardRef`, string refs, `useRef` needing an argument, TypeScript) → `react/core/upgrade-react-18-to-19.md`; the full research notes → `react/core/refs-hooks-and-hydration-deep-dive.md`.

## [D3] Problem
A ref looks like a mutable variable that survives re-renders, so it gets used like state: a click count shown as `{countRef.current}` stays at 0 on the screen while the real count climbs. The opposite mistake reads a DOM ref while the component renders and gets `null`, because the node does not exist yet. A third mistake changes DOM nodes that React manages (removing a `<p>` by hand, for example) and later crashes when React tries to show that node again. Each of these comes from not knowing when React reads, writes and ignores a ref.

## [D3] Mental model
**Analogy:** a ref is a sticky note in the component's pocket. React re-reads props and state each time it draws the component, but it never looks in the pocket, so writing a new number on the note changes nothing on screen. For a DOM ref, React itself slips the real DOM (Document Object Model, the browser's tree of page elements) node into the pocket once the node is on the page, and takes it out again when the node leaves.

**Artifact:** a stopwatch keeps the interval id in a ref, because the id is needed to stop the timer but never to draw the screen:
```jsx
import { useRef } from 'react';

function Stopwatch() {
  const intervalRef = useRef(0);          // { current: 0 }, the same object on every render

  function handleStartClick() {
    intervalRef.current = setInterval(() => { /* tick */ }, 1000); // no re-render
  }
  function handleStopClick() {
    clearInterval(intervalRef.current);   // read in an event handler, not during render
  }
  // ...
}
```

## [D3] How it works
Three actors take part:
- **Your component** — its job: create the ref and decide where it is read and written, via `useRef` and the `ref` attribute in JSX (JavaScript XML, the HTML-like syntax components return).
- **React** — its job: keep the ref object between renders and fill DOM refs, via its render and commit phases.
- **The browser DOM** — its job: hold the real nodes that a DOM ref points to, via the node objects React creates.

```
render (your component runs)        commit (React updates the DOM)            later
─────────────────────────────       ──────────────────────────────────        ─────────────────────
useRef(0) → same { current }        1. affected ref.current = null            event handlers and
DOM ref.current: null (1st          2. DOM updated                            Effects read and write
render) or the old node             3. ref.current = new node;                ref.current
→ do not read or write here            ref callbacks called with the node
```

1. **Creating the ref.** `useRef(initialValue)` returns an object with a single property, `current`, set at first to `initialValue`; on the next renders it returns the same object, and the argument is ignored after the initial render ✅[^D3-useref].
2. **Changing it.** When code changes `ref.current`, React does not re-render the component, because a ref is a plain JavaScript object and React is not aware of the change ✅[^D3-useref]. The new value is there at once: after `ref.current = 5`, `console.log(ref.current)` prints 5, unlike state, which acts like a snapshot for every render ✅[^D3-refvalues].
3. **The render rule.** Do not write or read `ref.current` during rendering, except for initialization ✅[^D3-useref]. React expects the body of a component to behave like a pure function, and reading or writing a ref during rendering breaks that expectation; read or write refs from event handlers or Effects instead ✅[^D3-useref].
4. **DOM refs.** When a ref object is passed as the `ref` attribute of a JSX node, React sets `ref.current` to that DOM node after it creates the node and puts it on the screen, and sets it back to `null` when the node is removed from the screen ✅[^D3-useref]. During the first render the node does not exist yet, so `ref.current` is `null`; during the render of an update the DOM is not updated yet; React sets `ref.current` during the commit, first to `null` for the affected refs before it updates the DOM and to the matching nodes right after ✅[^D3-domrefs].
5. **Ref callbacks.** A function passed to `ref` is a ref callback: React calls it with the DOM node when the node is added to the screen, and calls the cleanup function it returned when the node is removed ✅[^D3-common]. React 19 added these cleanup functions ✅[^D3-common], and they also work for refs to class components and for `useImperativeHandle` ✅[^D3-r19]. When a different callback is passed on a re-render (an inline arrow function is a new function every render), React calls the previous function's cleanup and then the next function with the node; if no cleanup was returned, it calls the previous function with `null` instead ✅[^D3-common].
6. **`ref` as a prop.** Starting in React 19, a function component can access `ref` as a prop; refs passed to class components are not passed as props, since they reference the component instance ✅[^D3-r19]. Your own components do not expose their inner DOM nodes by default: the component adds `ref` to the props it accepts and passes it to a built-in child such as `<input>` ✅[^D3-useref].
7. **Imperative handles.** `useImperativeHandle` makes React give the parent your own object as the ref's value instead of the DOM node ✅[^D3-domrefs]. Its form is `useImperativeHandle(ref, createHandle, dependencies?)`: `ref` is the ref received as a prop, `createHandle` takes no arguments and returns the handle, and when a dependency changes (compared with `Object.is`) or the list is left out, `createHandle` runs again and the new handle is assigned to the ref ✅[^D3-imph].

## [D3] Worked example
A list of 10 cats, each an `<li>` with an image, and three buttons (Neo, Millie, Bella) that scroll to cats 0, 5 and 8. A component cannot call `useRef` once per item, because Hooks must only be called at the top level, not inside a `map()` call ✅[^D3-domrefs]. Instead, one ref holds a `Map` from each cat to its node, and each item's ref callback keeps the `Map` up to date ✅[^D3-domrefs]:

```jsx
function CatFriends({ catList }) {               // catList: 10 items, ids 0 to 9
  const itemsRef = useRef(null);
  const getMap = () => (itemsRef.current ??= new Map()); // created on first use, not during render

  function scrollToCat(cat) {
    getMap().get(cat).scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }

  return (
    <>
      <button onClick={() => scrollToCat(catList[5])}>Millie</button>
      <ul>
        {catList.map(cat => (
          <li key={cat.id} ref={node => {
            getMap().set(cat, node);              // the node was added to the screen
            return () => getMap().delete(cat);    // the node was removed
          }}>
            <img src={cat.imageUrl} />
          </li>
        ))}
      </ul>
    </>
  );
}
```

| Step | Who acts | `Map` size |
|---|---|---|
| First commit | React calls 10 ref callbacks, one per `<li>` | 10 |
| Click "Millie" | The event handler reads the node of `catList[5]` and scrolls it into view | 10 |
| A later re-render | Each inline callback is a new function, so React runs the 10 old cleanups and calls the 10 new callbacks ✅[^D3-common] | 10 after the commit |
| One cat leaves the list | React runs that item's cleanup | 9 |

The `Map` is read only in the event handler, never while the list renders, which keeps to the render rule (How it works 3).

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
| A click count kept in a ref and shown as `{ref.current}` | The number on the screen does not update on click ✅[^D3-useref] | Setting `ref.current` does not trigger a re-render; information used for rendering belongs in state ✅[^D3-useref] |
| `if (playerRef.current === null) playerRef.current = new VideoPlayer();` in the component body | Allowed ✅[^D3-useref] | The result is always the same and the condition only runs during initialization, so it is fully predictable ✅[^D3-useref] |
| `<MyInput ref={inputRef} />` where `MyInput` does not accept `ref` | The console can show `TypeError: Cannot read properties of null` ✅[^D3-useref] | Your own components do not expose refs to their inner DOM nodes until they pass `ref` on (How it works 6) ✅[^D3-useref] |
| An inline arrow function as the ref callback | The callback is cleaned up and re-created during every re-render ✅[^D3-common] | Only the same function reference on every render avoids it ✅[^D3-common] |
| `ref={current => (instance = current)}` in TypeScript | Rejected: since ref cleanup functions exist, any other return value from a ref callback is rejected by TypeScript ✅[^D3-r19] | Write a block body; the codemod is in `react/core/upgrade-react-18-to-19.md` |
| A node React manages is removed by hand, then `setState` shows it again | A crash ✅[^D3-domrefs] | React no longer knows how to manage that DOM; changes by hand are safe only in parts React has no reason to update, such as a `<div>` that is always empty in the JSX ✅[^D3-domrefs] |
| A parent receives the raw `<input>` node | It can call `focus()`, but it can also do something else, such as change the node's CSS (Cascading Style Sheets) styles ✅[^D3-domrefs] | Expose a narrower handle with `useImperativeHandle` when that matters (Trade-offs) |
| A `Modal` exposes `{ open, close }` through a handle | Overuse of refs ✅[^D3-imph] | Refs are for imperative behaviours that props cannot express, such as scrolling, focusing, triggering an animation or selecting text; take `isOpen` as a prop instead ✅[^D3-imph] |
| Strict Mode in development | Ref callbacks run twice ✅[^D3-domrefs] | A stress test of the cleanup; see `react/core/render-commit-and-state.md` |
| `forwardRef` in new code | New function components no longer need it ✅[^D3-r19] | Starting with React 19, `ref` is available as a prop; React 18 and earlier needed `forwardRef` to get it ✅[^D3-imph]. The React team says future versions will deprecate and remove `forwardRef` ✅[^D3-r19] |
| ⚖️ open conflict: the future of the `null` call to a ref callback that returns no cleanup | The common components reference (Rank 1) says this behaviour will be removed in a future version ✅[^D3-common]; the React 19 post (Rank 1) says calling refs with `null` when unmounting will be deprecated in future versions ✅[^D3-r19] | Neither page gives a version; returning a cleanup function avoids the `null` call either way ✅[^D3-r19] |
| Today's behaviour on unmount, next to the open conflict above (lab run, react and react-dom 19.3.1, development build, no `<StrictMode>`) | A ref callback that returned nothing was called with the `<p>` node on mount and with `null` on unmount; one that returned a cleanup function was called with its node on mount and, on unmount, only the cleanup function ran, with no `null` call ✅[^D3-lab] | It matches How it works 5 on 19.3.1; it shows only current behaviour, not when the `null` call will be removed or deprecated, so the open conflict above stays open |

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A ref for a value the screen does not show | Changing it does not re-render; it can be changed outside rendering ✅[^D3-refvalues] | It should not be read or written during rendering ✅[^D3-refvalues]; if much of the logic relies on refs, react.dev suggests rethinking the approach ✅[^D3-refvalues] |
| State for the same value | Changing it re-renders, and it can be read at any time ✅[^D3-refvalues] | Each render has its own snapshot of state, which does not update synchronously ✅[^D3-refvalues] |
| Pass the `ref` straight to the inner DOM node | The parent can call `focus()` on the node ✅[^D3-domrefs] | The parent can also do anything else to the node ✅[^D3-domrefs] |
| Expose a handle with `useImperativeHandle` | The parent gets only the methods you choose, such as `focus` and `scrollIntoView`, and no full access to the `<input>` node ✅[^D3-imph] | One more Hook and a dependency list to keep correct (How it works 7) |

## [D3] Takeaways
- Keep a value in a ref only when the screen never shows it; anything rendered belongs in state. [rule-candidate]
- Read and write `ref.current` in event handlers and Effects, never in the component body, except for a one-time lazy initialization. [rule-candidate]
- Return a cleanup function from every ref callback that registers something, instead of relying on the `null` call. [rule-candidate]
- In React 19 code, accept `ref` as a prop; do not add new `forwardRef` wrappers.
- Prefer a prop to an imperative handle; when a handle is needed, expose only the methods the parent must call.
- Do not add, remove or change children of DOM nodes React manages.

## [D3] Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D4] React server rendering and hydration APIs: entry points, options and returns
Doc D4: `knowledge/react/core/server-rendering-apis-reference.md` · type: reference · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"]

## [D4] Summary
**TL;DR:** Streaming server rendering lives in `react-dom/server` (`renderToPipeableStream` for Node.js Streams, `renderToReadableStream` for Web Streams, and the 19.2 `resume` APIs), static generation in `react-dom/static` (`prerender` and its relatives), and hydration in `react-dom/client` (`hydrateRoot`). This page lists what each returns, which options it takes, and which release added it where the sources say so.
**Use this when:** you wire a server entry or a client entry by hand and need an option name, a callback's timing, a return shape, or whether an API exists in your React version and runtime.
**Not this doc:** how streaming and hydration work, mismatches and status codes → `react/core/hydration-and-streaming-ssr.md`; the full `react` and `react-dom` API list → `react/core/react-19-apis-and-rules.md`; `ReactDOM.hydrate` and other removed APIs → `react/core/upgrade-react-18-to-19.md`.

## [D4] Scope
The server rendering, static generation and hydration entry points of `react-dom` 19.0 to 19.3, with the options and returns their react.dev reference pages (labelled v19.3, read 2026-12-16) give, and the release that added an API where the React 19 and React 19.2 posts name one. SSR is server-side rendering; SSG is static site generation; the shell is the part of the app outside any `<Suspense>` boundary; Node.js Streams and Web Streams are the two stream interfaces (Node's own `stream` module, and the `ReadableStream` standard found in browsers, Deno and some modern edge runtimes). Left out: `renderToString` and `renderToStaticMarkup`, and the options `formState`, `importMap`, `maxHeadersLength`, `namespaceURI`, `nonce`, `onHeaders`, `onBrowserBailout` and `progressiveChunkSize`. A dash (—) in the Added column means the saved pages give no release for that API.

## [D4] Catalog
### Entry points

| API | Package | Runs where | Returns | Added |
|---|---|---|---|---|
| `renderToPipeableStream(reactNode, options?)` | `react-dom/server` | Node.js only; environments with Web Streams should use `renderToReadableStream` ✅[^D4-rps] | `{ pipe, abort }`: `pipe` writes the HTML into a Writable Node.js Stream, `abort` stops server rendering and leaves the rest to the client ✅[^D4-rps] | — |
| `renderToReadableStream(reactNode, options?)` | `react-dom/server` | Web Streams ✅[^D4-rrs]; also Node.js since 19.2 ✅[^D4-r192] | A Promise that resolves to a Readable Web Stream if the shell renders and rejects if the shell fails; the stream has an `allReady` Promise ✅[^D4-rrs] | — |
| `resume(reactNode, postponedState, options?)` | `react-dom/server` | Web Streams; on Node.js the page points to `resumeToPipeableStream` ✅[^D4-resume]; available in Node.js since 19.2 ✅[^D4-r192] | A Promise that resolves to a Readable Web Stream if a shell was produced and rejects with the error if the shell fails; the stream has `allReady` ✅[^D4-resume] | 19.2 ✅[^D4-r192] |
| `resumeToPipeableStream` | `react-dom/server` | Node.js Streams ✅[^D4-r192] | — (its page was not saved) | 19.2 ✅[^D4-r192] |
| `prerender(reactNode, options?)` | `react-dom/static` | Web Streams: browsers, Deno and some modern edge runtimes; Node.js has it for compatibility, but it is not recommended there due to worse performance ✅[^D4-static] | A Promise of `{ prelude, postponed }`; rejected if rendering fails ✅[^D4-prerender] | 19.0 ✅[^D4-r19]; returns a postponed state since 19.2 ✅[^D4-r192] |
| `prerenderToNodeStream` | `react-dom/static` | Node.js Streams ✅[^D4-static] | — (its page was not saved) | 19.0 ✅[^D4-r19] |
| `resumeAndPrerender` | `react-dom/static` | Web Streams ✅[^D4-static] | In the 19.2 post's example, an object with `prelude`, the complete HTML for SSG ✅[^D4-r192] | 19.2 ✅[^D4-r192] |
| `resumeAndPrerenderToNodeStream` | `react-dom/static` | Node.js Streams ✅[^D4-static] | — (its page was not saved) | 19.2 ✅[^D4-r192] |
| `hydrateRoot(domNode, reactNode, options?)` | `react-dom/client` | The browser | An object with two methods, `render` and `unmount` ✅[^D4-hydrate] | — |

### Options of the server and static APIs

| Option | Taken by | Meaning |
|---|---|---|
| `bootstrapScripts` | `renderToPipeableStream`, `renderToReadableStream`, `prerender`; not `resume` | An array of URL strings for `<script>` tags to emit; use it to include the `<script>` that calls `hydrateRoot`, and omit it if React should not run on the client at all ✅[^D4-rrs] |
| `bootstrapModules` | the same; not `resume` | Like `bootstrapScripts`, but emits `<script type="module">` ✅[^D4-rrs] |
| `bootstrapScriptContent` | the same; not `resume` | A string placed in an inline `<script>` tag ✅[^D4-rrs] |
| `identifierPrefix` | `renderToPipeableStream`, `renderToReadableStream`, `prerender`; not `resume` | The prefix of the IDs `useId` generates; must be the same prefix as passed to `hydrateRoot` ✅[^D4-rps] |
| `onError` | all of them, `resume` included | Fires on every server error, recoverable or not; by default it only calls `console.error`, and an override that logs crash reports should still call `console.error` ✅[^D4-rrs] ✅[^D4-resume]; on the streaming APIs it can also adjust the status code before the shell is emitted ✅[^D4-rrs] |
| `onShellReady` | `renderToPipeableStream` | Fires right after the initial shell has rendered; set the status code and call `pipe` here to start streaming ✅[^D4-rps] |
| `onShellError` | `renderToPipeableStream` | Fires on an error in the initial shell, with the error; no bytes have been emitted, and neither `onShellReady` nor `onAllReady` will be called, so a fallback HTML shell can be sent ✅[^D4-rps] |
| `onAllReady` | `renderToPipeableStream` | Fires when all rendering is complete, shell and other content; for crawlers and static generation, at the cost of progressive loading ✅[^D4-rps] |
| `signal` | `renderToReadableStream`, `prerender`, `resume` | An abort signal: aborting stops server rendering (or prerendering) and leaves the rest to the client ✅[^D4-rrs] ✅[^D4-prerender] |

### Return values and the hand-over from prerender to resume

| Item | From | Meaning |
|---|---|---|
| `allReady` | the stream of `renderToReadableStream` or `resume` | A Promise that resolves when all rendering is complete; awaiting it before responding gives up progressive loading, and the stream then holds the final HTML ✅[^D4-rrs] |
| `prelude` | `prerender` | A Web Stream of HTML, sent in chunks or read into a string ✅[^D4-prerender] |
| `postponed` | `prerender` | A JSON-serializable, opaque object to pass to `resume` if the prerender did not finish; `null` when the prelude holds all the content and no resume is needed ✅[^D4-prerender] |
| `reactNode` | parameter of `resume` | The node `prerender` was called with ✅[^D4-resume] |
| `postponedState` | parameter of `resume` | The opaque object a prerender API returned, loaded from wherever it was stored ✅[^D4-resume] |

### `hydrateRoot` options

| Option | Called or used when |
|---|---|
| `onCaughtError` | An Error Boundary catches an error; called with the error and an `errorInfo` holding the `componentStack` ✅[^D4-hydrate] |
| `onUncaughtError` | An error is thrown and no Error Boundary catches it ✅[^D4-hydrate] |
| `onRecoverableError` | React recovers from an error automatically; some such errors carry the original cause as `error.cause` ✅[^D4-hydrate] |
| `identifierPrefix` | The prefix of `useId` IDs; must be the same prefix as on the server ✅[^D4-hydrate] |

## [D4] Lookup notes
- **`resume` takes no bootstrap options.** `bootstrapScripts`, `bootstrapScriptContent` and `bootstrapModules` go to the `prerender` call that produced the postponed state, and `identifierPrefix` is not accepted because it must be the same in `prerender` and `resume` ✅[^D4-resume].
- **`prerender` is not a streaming render.** It waits for all data to load before resolving, unlike `renderToString`; to stream content as it loads, the page points to a streaming SSR API such as `renderToReadableStream` ✅[^D4-prerender]. The React 19 post says the same of both prerender APIs: they do not support streaming content as it loads ✅[^D4-r19].
- **Pick the stream type by runtime.** On Node.js the 19.2 post still highly recommends `renderToPipeableStream`, `resumeToPipeableStream`, `prerenderToNodeStream` and `resumeAndPrerenderToNodeStream`, because Node Streams are much faster there and Web Streams do not support compression by default ✅[^D4-r192].
- **Where errors surface.** `onShellError` exists only on `renderToPipeableStream`; with `renderToReadableStream`, `prerender` and `resume`, a shell failure rejects the returned Promise (see the Entry points table). How errors inside and outside the shell decide the status code is in `react/core/hydration-and-streaming-ssr.md`.
- **One `hydrateRoot` per app.** An app will likely have only one `hydrateRoot` call, and a framework may make it for you ✅[^D4-hydrate].

## [D4] Takeaways
- On Node.js, use the Node Streams APIs; use the Web Streams APIs on runtimes that only have Web Streams. [rule-candidate]
- Give `identifierPrefix` the same value on the server and in `hydrateRoot`, or leave it out on both.
- Pass bootstrap scripts to `prerender`, never to `resume`.
- Await `allReady` (or use `onAllReady`) only for crawlers and static generation.

## [D4] Verification status
- Verified: 49 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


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

### D3: `react/core/refs-and-dom-access.md`
- `react/core/refs-hooks-and-hydration-deep-dive.md` — the deep dive this doc was distilled from (§1, §2, §3.1, §3.2, §4.1, §4.2, §5.1, §6.1, §6.4 to §6.7, §6.10); the run's saved pages are in `research/react/refs-hooks-and-hydration-2026-12-16/cache/`.
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run C; raw output in `out/C-ref-callbacks.txt`): react and react-dom 19.3.1, development build bundled with esbuild 0.28.2, `createRoot` in headless Microsoft Edge 159 (Chromium 159) driven by playwright-core 1.66.0, Node.js 24.22.1 on Windows 11. Two `<p>` elements with module-level ref callbacks, one returning nothing and one returning a cleanup, were mounted and then removed with `setState(false)`. `<StrictMode>` and object refs were not run. Backs: Edge cases (unmount calls). [^D3-lab]
- [useRef](https://react.dev/reference/react/useRef) — React team (react.dev), living. Rank 1. Backs: Summary, How it works 1 to 4 and 6, Edge cases. [^D3-useref]
- [Referencing Values with Refs](https://react.dev/learn/referencing-values-with-refs) — React team (react.dev), living. Rank 1. Backs: How it works 2, Trade-offs (refs and state compared). [^D3-refvalues]
- [Manipulating the DOM with Refs](https://react.dev/learn/manipulating-the-dom-with-refs) — React team (react.dev), living. Rank 1. Backs: How it works 4 and 7, Worked example, Edge cases, Trade-offs. [^D3-domrefs]
- [Common components (e.g. `<div>`)](https://react.dev/reference/react-dom/components/common) — React team (react.dev), living. Rank 1. Backs: How it works 5, Worked example, Edge cases (inline callbacks, open conflict). [^D3-common]
- [useImperativeHandle](https://react.dev/reference/react/useImperativeHandle) — React team (react.dev), living. Rank 1. Backs: How it works 7, Edge cases, Trade-offs. [^D3-imph]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team, 2024. Rank 1. Backs: How it works 5 and 6, Edge cases (TypeScript returns, `forwardRef`, open conflict). [^D3-r19]

### D4: `react/core/server-rendering-apis-reference.md`
- `react/core/refs-hooks-and-hydration-deep-dive.md` — the deep dive this doc was distilled from (§2, §5.3 to §5.5); the run's saved pages are in `research/react/refs-hooks-and-hydration-2026-12-16/cache/`.
- [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot) — React team (react.dev), living. Rank 1. Backs: Catalog (`hydrateRoot` row and options), Lookup notes. [^D4-hydrate]
- [renderToReadableStream](https://react.dev/reference/react-dom/server/renderToReadableStream) — React team (react.dev), living. Rank 1. Backs: Catalog (entry point, bootstrap options, `onError`, `signal`, `allReady`). [^D4-rrs]
- [renderToPipeableStream](https://react.dev/reference/react-dom/server/renderToPipeableStream) — React team (react.dev), living. Rank 1. Backs: Catalog (entry point, `identifierPrefix`, shell callbacks, `onAllReady`). [^D4-rps]
- [Static React DOM APIs](https://react.dev/reference/react-dom/static) — React team (react.dev), living. Rank 1. Backs: Catalog (where each static API runs). [^D4-static]
- [prerender](https://react.dev/reference/react-dom/static/prerender) — React team (react.dev), living. Rank 1. Backs: Catalog (returns, `signal`), Lookup notes. [^D4-prerender]
- [resume](https://react.dev/reference/react-dom/server/resume) — React team (react.dev), living. Rank 1. Backs: Catalog (entry point, parameters, `onError`), Lookup notes. [^D4-resume]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team, 2024. Rank 1. Backs: Catalog (prerender APIs added in 19.0), Lookup notes. [^D4-r19]
- [React 19.2](https://react.dev/blog/2025/10/01/react-19-2) — React team, 2025. Rank 1. Backs: Catalog (resume APIs, postponed state, Web Streams on Node.js), Lookup notes. [^D4-r192]
