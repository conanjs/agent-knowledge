# Judge input: Judge of commit dd669f91 (Antigravity), server-and-client-components.md: every claim the commit added or changed in the Worked example and the probe-19 References entry (HEAD e7f66f6f)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Server and Client Components in the Next.js App Router
Doc D1: `knowledge/nextjs/rendering-and-routing/server-and-client-components.md` · type: concept · status: verified · applies-to: ["Next.js 16.x App Router (docs at v16.5.2)", "React 19.3", "lab run 2026-12-19: next 16.5.2 (Turbopack), react 19.3.1, Node.js 24.22.1 on Windows 11", "harness probe 2026-12-19: the same versions on Linux (image kb-probe-next16:16.5.2)"]

## [D1] How it works
…
6. **First load in the browser.** The HTML immediately shows a fast non-interactive preview of the route, the RSC Payload is used to reconcile the Client and Server Component trees, and JavaScript hydrates the Client Components; hydration is React's process for attaching event handlers to the DOM (Document Object Model, the browser's tree of page elements) to make the static HTML interactive ✅[^D1-sc].

## [D1] Worked example
**Recorded run** (`probe-19`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The JavaScript form of the composition example in the Next.js docs ✅[^D1-sc]: `app/ui/cart.js` imports `'server-only'`, holds a string marker `SERVER_CART_MARKER` (only its length is passed to a DOM attribute), and renders `<p>Cart: 2 items</p>`; `app/ui/modal.js` starts with `'use client'` and renders `<div data-modal="CLIENT_MODAL_MARKER">{children}</div>`. Build A passes `<Cart />` from `app/page.js` into `<Modal>` as `children`; Build B changes `modal.js` to import `cart.js` directly:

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
| 1 | Bundler (`.next/static/chunks/*.js`) | `CLIENT_MODAL_MARKER` appeared in built client JS chunks; `SERVER_CART_MARKER` did not (`cart.js` stayed off the client module graph) ✅[^D1-sc] |
| 2 | Server (`next start`, `GET /`) | The SSR HTML contained both `data-modal="CLIENT_MODAL_MARKER"` and `Cart: 2 items` ✅[^D1-sc] |
| 3 | RSC Payload (`self.__next_f.push` scripts) | The serialized flight payload contained `Cart: 2 items` (rendered server output passed as `children`) ✅[^D1-sc] |
| 4 | Counter-case (Build B: `modal.js` imports `cart.js`) | `next build` exited `1` with `'server-only' cannot be imported from a Client Component module`, confirming all imports of a marked file enter the client module graph ✅[^D1-sc] |

Browser hydration of `Modal` after the initial HTML preview was not observed (no browser in the harness); the hydration step is covered in How it works, step 6. The other recorded runs on next 16.5.2 are the lab and `probe-03` in Edge cases.

## References

### D1: `nextjs/rendering-and-routing/server-and-client-components.md`
- [Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) — Vercel (Next.js docs), living (v16.5.2). Rank 1. Backs: defaults, the render flow, the RSC Payload, hydration, the module graph, props, composition, context, third-party components, `server-only`. [^D1-sc]
- [`research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-19.js`](../../../research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-19.js) — `probe-19`, verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network), 2026-12-19; result in `verdicts/round-1.harness.json`. Backs: Worked example. [^probe-19]
