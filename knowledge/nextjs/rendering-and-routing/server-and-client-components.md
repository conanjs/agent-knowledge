---
schema: knowledge-doc/v1
type: concept
topic: nextjs/rendering-and-routing
status: verified
applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3", "lab run 2026-12-19: next 16.5.2 (Turbopack), react 19.3.1, Node.js 24.22.1 on Windows 11", "harness probe 2026-12-19: the same versions on Linux (image kb-probe-next16:16.5.2)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, react, app-router, server-components, client-components, use-client, rsc-payload, hydration, serialization, server-only]
derived-from: [nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md]
ranked-sources: true
---

# Server and Client Components in the Next.js App Router

## Summary
**TL;DR:** In the App Router, layouts and pages are Server Components by default, and Client Components are added where a route needs interactivity or browser APIs ✅[^sc]. The `'use client'` directive draws a boundary in the module dependency tree (the graph of files linked by `import`), not in the render tree ✅[^useclient], so a Client Component can still show a Server Component that is passed to it as `children` ✅[^sc]. Client Components can also be rendered on the server during initial page generation ✅[^gloss], so "client" never means "browser only".
**Use this when:** you decide which file gets `'use client'`, a prop fails to cross from a Server Component to a Client Component, a hydration error appears, server code or a secret ends up in a module that the browser loads, or a review finds `'use client'` at the top of a layout or page.
**Not this doc:** when a route is prerendered or rendered per request, and streaming → `nextjs/rendering-and-routing/rendering-modes-and-streaming.md`; which file is a layout, page or template → `nextjs/rendering-and-routing/file-conventions-reference.md`; Server Functions (`'use server'`) → `nextjs/data-and-caching/`; where `'use client'` goes for UI (user interface) libraries → `react/ui-libraries/styling-and-server-components.md`.

## Problem
The two names suggest two machines: Server Components on the server, Client Components in the browser. Three wrong conclusions follow from that reading, and each one costs something:
- "A Client Component only runs in the browser", so code that reads `window` or `Date.now()` during render looks safe, and then produces a hydration error.
- "A Client Component cannot contain server-rendered UI", so `'use client'` is moved up to a layout or page, and every module below it is shipped to the browser.
- "Anything can be passed as a prop", so a class instance or a plain function is handed across the boundary and the render fails.

## Mental model
**Analogy:** a restaurant with a kitchen and tables. Most dishes are finished in the kitchen and arrive ready to eat (Server Components: only the result leaves the kitchen). A few dishes are tabletop grills (Client Components): the kitchen still plates them so they look right on arrival, and the waiter also brings the burner and the instructions so the guest can cook at the table. `'use client'` is a mark on a recipe card, not on a plate: the mark says "this recipe and every recipe it refers to travels to the table". A finished kitchen dish can still be set down inside a tabletop set, because it arrives as a result, not as a recipe.

**Artifact:** a Server Component page that passes one number to a Client Component, following the example of the Next.js docs ✅[^sc] (the docs leave the body of the button as `// ...`; it is filled in here for illustration):
```tsx
// app/[id]/page.tsx — a Server Component (no directive)
import LikeButton from '@/app/ui/like-button'
import { getPost } from '@/lib/data'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const post = await getPost(id)
  return <LikeButton likes={post.likes} />   // only `likes` crosses the boundary
}
```
```tsx
// app/ui/like-button.tsx — a Client Component
'use client'
import { useState } from 'react'

export default function LikeButton({ likes }: { likes: number }) {
  const [count, setCount] = useState(likes)
  return <button onClick={() => setCount(count + 1)}>{count} likes</button>
}
```

Terms used below:
- **RSC Payload** (React Server Component Payload): the serialized result of rendering the Server Components, like the kitchen's ticket that lists each finished dish and where the tabletop grills go. Example: for the page above it holds the rendered output of `Page`, a placeholder for `LikeButton` with a reference to its JavaScript file, and the prop `likes`.
- **Hydration:** React attaching event handlers to HTML that is already on screen, like plugging in a display model that was delivered assembled. Example: the `<button>` is visible before hydration, and its `onClick` works after it.
- **SSR** (server-side rendering): turning components into the page's first HTML on a server.

## How it works
Four actors take part:
- **The bundler** — its job: decide which modules belong to the server and which to the client, via the `'use client'` directive and the `import` statements.
- **The React Server environment** — its job: render the Server Components and serialize the result, via the RSC Payload.
- **The Next.js server** — its job: produce the first HTML, via the RSC Payload plus the Client Components.
- **The browser** — its job: show the HTML and make the Client Components interactive, via hydration.

1. **Two component types.** React defines a Server Component as a component that renders ahead of time, before bundling, in an environment separate from the client app or the SSR server; that environment can run once at build time on a CI (continuous integration) server or for each request on a web server ✅[^rsc]. In Next.js terms, Server Components are the default component type in the App Router: they render on the server, can fetch data directly, do not add to the client JavaScript bundle, and cannot use state or browser APIs ✅[^gloss]. A Client Component is a component that runs in the browser; in Next.js it can also be rendered on the server during initial page generation, it can use state, effects, event handlers and browser APIs, and it is marked with `"use client"` at the top of a file ✅[^gloss]. There is no directive for Server Components ✅[^rsc].
2. **The directive.** `'use client'` must be at the very beginning of a file, above any imports or other code (comments are OK), written with single or double quotes but not backticks; in a module that is imported from another client-rendered module the directive has no effect ✅[^useclient].
3. **The boundary is in the module graph.** A module graph is a graph of file dependencies: each file is a node, and import/export relationships form the edges ✅[^gloss]. React says `'use client'` introduces a server-client boundary in the module dependency tree, creating a subtree of Client modules ✅[^useclient]; Next.js says it declares a boundary between the Server and Client module graphs ✅[^sc]. Once a file is marked, all of its imports and the components it directly renders are included in the client bundle, so the directive is not needed on every component meant for the client ✅[^sc].
4. **What falls on the client side.** A component usage is a Client Component if it is defined in a module with the directive or is a transitive dependency of such a module; otherwise it is a Server Component ✅[^useclient]. All code that is part of the Client module sub-tree, not only components, is sent to and run by the client, and a single module may be evaluated on the server when imported from server code and on the client when imported from client code ✅[^useclient].
5. **Rendering on the server.** Next.js splits the rendering work into chunks by route segment (layouts and pages), including parallel route slots whether or not they are displayed; Server Components are rendered into the RSC Payload, and Client Components and the RSC Payload are used to prerender HTML ✅[^sc]. The RSC Payload is a compact, serialized representation of the rendered Server Components tree that contains the rendered result of Server Components, placeholders for where Client Components should be rendered with references to their JavaScript files, and any props passed from a Server Component to a Client Component ✅[^sc].
6. **First load in the browser.** The HTML immediately shows a fast non-interactive preview of the route, the RSC Payload is used to reconcile the Client and Server Component trees, and JavaScript hydrates the Client Components; hydration is React's process for attaching event handlers to the DOM (Document Object Model, the browser's tree of page elements) to make the static HTML interactive ✅[^sc].
7. **Later navigations.** The RSC Payload is prefetched and cached for instant navigation, and Client Components are rendered entirely on the client, without the server-rendered HTML ✅[^sc]. Prefetching and the cache are explained in `nextjs/rendering-and-routing/navigation-and-prefetching.md`.
8. **Props must be serializable.** Props are serialized into the RSC Payload, which is inlined in the page's HTML on the initial load and fetched on client-side navigations ✅[^sc]. Serializable props are: primitives (a symbol only when registered with `Symbol.for`), iterables containing serializable values (String, Array, Map, Set, TypedArray and ArrayBuffer), Date, plain objects with serializable properties, functions that are Server Functions, Client or Server Component elements (JSX), and Promises ✅[^useclient]. Not supported: functions that are neither exported from client-marked modules nor marked with `'use server'`, classes, objects that are instances of any other class or that have a null prototype, and symbols not registered globally ✅[^useclient]. When a server-evaluated module imports values from a `'use client'` module, the values must be a React component or supported serializable prop values to be passed to a Client Component; any other use throws an exception ✅[^useclient].
9. **Composition.** A Server Component can be passed as a prop to a Client Component, commonly as `children`; such components are not imported into the Client Component's module graph, they are rendered on the server and passed in as rendered output ✅[^sc]. React states the reason: Client Components can render Server Components because JSX can be passed as props, and a parent-child render relationship does not guarantee the same render environment ✅[^useclient].
10. **Context.** React context is not supported in Server Components; to use it, create a Client Component that accepts `children` and renders the provider ✅[^sc]. Providers should be rendered as deep as possible in the tree, wrapping `{children}` instead of the entire `<html>` document, which makes it easier for Next.js to optimize the static parts of the Server Components ✅[^sc].

## Worked example
**Recorded run** (`probe-19`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The JavaScript form of the composition example in the Next.js docs ✅[^sc]: `app/ui/cart.js` imports `'server-only'`, holds a string marker `SERVER_CART_MARKER` (only its length is passed to a DOM attribute), and renders `<p>Cart: 2 items</p>`; `app/ui/modal.js` starts with `'use client'` and renders `<div data-modal="CLIENT_MODAL_MARKER">{children}</div>`. Build A passes `<Cart />` from `app/page.js` into `<Modal>` as `children`; Build B changes `modal.js` to import `cart.js` directly:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/worked-nextjs-antigravity 1

# output (probe-19, exit 0, 18.3 s, trimmed):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
build A exit: 0
build B exit: 1
Error: Turbopack build failed with 2 errors:
Error: You're importing a module that depends on "server-only" into a React Client Component module.
Error: 'server-only' cannot be imported from a Client Component module
result: buildA exit=0 clientHasModal=true clientHasCart=false ssrHasCart=true rscHasCart=true; buildB exit=1 serverOnlyError=true
```

The table records what next 16.5.2 with react 19.3.1 did in that run ✅[^probe-19].

| Step | Where | Observed outcome (Build A) / rule |
|---|---|---|
| 1 | Bundler (`.next/static/chunks/*.js`) | `CLIENT_MODAL_MARKER` appeared in built client JS chunks; `SERVER_CART_MARKER` did not (`cart.js` stayed off the client module graph) ✅[^sc] |
| 2 | Server (`next start`, `GET /`) | The SSR HTML contained both `data-modal="CLIENT_MODAL_MARKER"` and `Cart: 2 items` ✅[^sc] |
| 3 | RSC Payload (`self.__next_f.push` scripts) | The serialized flight payload contained `Cart: 2 items` (rendered server output passed as `children`) ✅[^sc] |
| 4 | Counter-case (Build B: `modal.js` imports `cart.js`) | `next build` exited `1` with `'server-only' cannot be imported from a Client Component module`, confirming all imports of a marked file enter the client module graph ✅[^sc] |

Browser hydration of `Modal` after the initial HTML preview was not observed (`probe-19` runs no browser); the hydration step is covered in How it works, step 6. The other recorded runs on next 16.5.2 are the lab and `probe-03` in Edge cases.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Belief: "`'use client'` means the component renders only in the browser" | Wrong: in Next.js, Client Components can also be rendered on the server during initial page generation ✅[^gloss] | In the React working group's discussion (a GitHub discussion, Rank 6), the participant gaearon explains that Client Components are the components React always had, they could be rendered to HTML on a server before, so they still are; "Client" means the "React Client", which typically runs in both environments: in the browser it manages the DOM, elsewhere it generates the initial HTML ✅[^rwg]. React's reference calls Client Components the components "rendered on the client" ✅[^useclient], which holds for that sense of "client" |
| A Client Component whose render uses a `typeof window` branch, `Date.now()` or `Math.random()`, date formatting in the user's locale, external changing data without a snapshot, or invalid HTML nesting | React reports that server-rendered attributes did not match the client properties and that this "won't be patched up"; a browser extension that changes the HTML before React loads can cause the same error ✅[^hydration] | The component rendered once for the first HTML and again in the browser, with different results (error text quoted in a GitHub discussion, Rank 6) |
| Belief: "Server Components replace server-side rendering" | Wrong: React describes SSR as an optional later step that turns the bundle of rendered Server Components and Client Components into the page's initial HTML ✅[^rsc] | RSC adds a new layer that runs before the existing React code and does not change the earlier model (working group discussion, Rank 6) ✅[^rwg] |
| Belief: "a Client Component cannot have Server Component children" | Wrong: a Server Component passed as JSX is fully executed before the Client Component that receives it starts rendering ✅[^useclient] | The boundary is on the module dependency tree, not the render tree ✅[^useclient] |
| A whole object passed as a prop, for example `post` instead of `post.likes` | Every field is serialized into the RSC Payload; the docs say to pass Client Components only the fields they use ✅[^sc] | Props travel in the HTML on the initial load and in the fetched payload on navigations ✅[^sc] |
| A module that reads `process.env.API_KEY` is imported by client code | It can be imported and executed on the client, but will not work as expected: only variables prefixed with `NEXT_PUBLIC_` are included in the client bundle, and others are replaced with an empty string ✅[^sc] | JavaScript modules can be shared between Server and Client Component modules ✅[^sc] |
| The same module with `import 'server-only'` at the top | Importing it into a Client Component is a build-time error ✅[^sc] | The `server-only` package exists to prevent that accidental usage; a matching `client-only` package marks modules with client-only logic such as code that accesses `window` ✅[^sc] |
| A third-party component that uses `useState` but whose module has no `"use client"` | It works inside a Client Component; used directly in a Server Component it causes an error ✅[^sc] | Next.js does not know it uses client-only features; the fix is to re-export it from your own file that starts with `'use client'` ✅[^sc]. Library-specific placement is in `react/ui-libraries/styling-and-server-components.md` |
| A Server Component calls a plain function exported from a `'use client'` module, for example a parser kept next to the Client Component that uses it | The call throws "Attempted to call parseTab() from the server but parseTab is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component." ✅[^flight-refs][^lab-client-fn]. In next 16.5.2 with react 19.3.1, in a lab on Windows 11 and in a harness probe on Linux, a prerendered page with the call failed `next build`; a page that awaits `searchParams` built cleanly and answered a request with status 500 ✅[^lab-client-fn][^probe-03]. In the probe, the same per-request page importing the function from a module without the directive answered 200 with the function's result ✅[^probe-03]. An app on 16.5.2 hit it on such a per-request page, which `next build` had passed, and fixed it by moving the function to a module without the directive ✅[^app] | A server module that imports from a `'use client'` module may use what it imports only as a component or as serializable prop values: "Any other use case will throw an exception" ✅[^useclient]. In `react-server-dom-webpack` 19.3.1, a named export read from a client module on the server is a client reference whose function throws that error when it is called ✅[^flight-refs]. In next 16.5.2, in the lab and in the probe, the error pointed to the call in the page's render (`app/static/page.js:3:27`), and `next build` reported it only for the page it prerendered: the per-request page that makes the same call built cleanly ✅[^lab-client-fn][^probe-03] |
| `"use client"` added to every file below a boundary | Not needed ✅[^mistakes] | Siblings of a component that is already inside the client boundary become Client Components (a vendor engineering blog, Rank 4) ✅[^mistakes] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `'use client'` on the files of interactive components only | Smaller client JavaScript bundles: the docs recommend this instead of marking large parts of the UI as Client Components ✅[^sc] | More files, and data must be passed down as serializable props |
| `'use client'` on a layout, page or widely imported module | One directive | All of its imports and the components it renders directly are included in the client bundle ✅[^sc] |
| Server UI passed as `children` into a Client Component | The server part stays out of the Client Component's module graph ✅[^sc] | The Client Component cannot import that component itself; a parent Server Component has to do the wiring |

The Next.js docs list when each type fits: Client Components for state and event handlers, lifecycle logic such as `useEffect`, browser-only APIs and custom hooks; Server Components for fetching data close to the source, using API keys and other secrets without exposing them to the client, and reducing the JavaScript sent to the browser ✅[^sc].

## Takeaways
- Put `'use client'` on the files of interactive components, never on a layout or page for convenience; this is rule `JB-F9` in `javascript/best-practices/browser-component-frameworks.md`. [rule-candidate]
- Pass server-rendered UI into a Client Component as `children` instead of importing it there. [rule-candidate]
- Pass a Client Component only the fields it uses, and only serializable values. [rule-candidate]
- Add `import 'server-only'` to every module that reads a secret or talks to the database. [rule-candidate]
- Treat a Client Component's render as code that also runs on the server: no `window`, time or random values during render.
- Render context providers as deep in the tree as possible, in a Client Component that takes `children`.

## Verification status
- Verified: 63 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md` — the deep dive this doc was synthesized from.
- [Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: defaults, the render flow, the RSC Payload, hydration, the module graph, props, composition, context, third-party components, `server-only`. [^sc]
- [Glossary](https://nextjs.org/docs/app/glossary) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: definitions of Server Component, Client Component and module graph. [^gloss]
- [Server Components](https://react.dev/reference/rsc/server-components) — React team, living (v19.3). Rank 1. Backs: React's definition of a Server Component, SSR as an optional step, no directive for Server Components. [^rsc]
- ['use client'](https://react.dev/reference/rsc/use-client) — React team, living (v19.3). Rank 1. Backs: directive rules, the module dependency tree, serializable props, Server Components as JSX props. [^useclient]
- [ReactFlightWebpackReferences.js at v19.3.1](https://github.com/react/react/blob/v19.3.1/packages/react-server-dom-webpack/src/ReactFlightWebpackReferences.js) — React team, 2026. Rank 1. Backs: Edge cases, the error a server call of a client function throws, from the client reference's function body. [^flight-refs]
- [Common mistakes with the Next.js App Router and how to fix them](https://vercel.com/blog/common-mistakes-with-the-next-js-app-router-and-how-to-fix-them) — Vercel blog, 2024 (updated December 2026). Rank 4. Backs: Edge cases, `"use client"` on every file. [^mistakes]
- [Why do Client Components get SSR'd to HTML? (reactwg/server-components discussion 4)](https://github.com/reactwg/server-components/discussions/4) — React working group discussion, 2023. Rank 6. Backs: Edge cases, the two "Client" and SSR misconceptions. [^rwg]
- [Hydration Error (discussion 72537)](https://github.com/vercel/next.js/discussions/72537) — GitHub discussion, 2024. Rank 6. Backs: Edge cases, the hydration error text. [^hydration]
- [`research/nextjs/lab-client-function-2026-12-19/`](../../../research/nextjs/lab-client-function-2026-12-19/README.md) — the lab of 2026-12-19: next 16.5.2 (Turbopack), react 19.3.1, Node.js 24.22.1 on Windows 11; raw outputs `out/build-1-static-and-dynamic.txt`, `out/build-2-dynamic-only.txt`, `out/start.txt`, `out/curl-dynamic.txt`. [^lab-client-fn]
- [`research/social-network-app-2026-12-16/`](../../../research/social-network-app-2026-12-16/README.md) — findings from building an app on next 16.5.2 (entry E1). [^app]
- [`research/judge-leftovers-2026-12-19/harness-probes/probes/probe-03.js`](../../../research/judge-leftovers-2026-12-19/harness-probes/probes/probe-03.js) — the `probe-03` block of `research/judge-leftovers-2026-12-19/harness-probes/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-next16:16.5.2` (next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). It rebuilds the lab's four files, adds a per-request page that imports the function from a module without the directive, and sets `turbopack.root` to `/` because the app's `node_modules` links to the image's packages; it prints each `next build`'s exit code and error lines and each request's status. The harness result is in `research/judge-leftovers-2026-12-19/harness-probes/verdicts/round-1.harness.json`. [^probe-03]
- [`research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-19.js`](../../../research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-19.js) — `probe-19`, verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network), 2026-12-19; result in `verdicts/round-1.harness.json`. Backs: Worked example. [^probe-19]

## Related
- `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` — when the server render happens: ahead of time or per request.
- `nextjs/rendering-and-routing/navigation-and-prefetching.md` — how the RSC Payload is prefetched and cached between pages.
- `nextjs/rendering-and-routing/file-conventions-reference.md` — the files that become layouts, pages and templates.
- `nextjs/data-and-caching/server-functions.md` — Server Functions, the functions that may cross the boundary as props.
- `nextjs/data-and-caching/` — fetching, caching and revalidating the data that Server Components render.
- `react/ui-libraries/styling-and-server-components.md` — `'use client'` placement for UI libraries.
- `javascript/best-practices/browser-component-frameworks.md` — rule `JB-F9`, `'use client'` on interactive leaves.
- `react/core/suspense-transitions-and-actions.md` — Suspense and Transitions in React itself.
