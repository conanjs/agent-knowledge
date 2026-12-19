# Judge input: Re-judge of commit fe92d939 (Claude), revalidation.md: the Worked example and the probe-13 References entry (HEAD fcb9d8e5)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Revalidation in Next.js 16
Doc D1: `knowledge/nextjs/data-and-caching/revalidation.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D1] Worked example
## Worked example
**Recorded run** (`probe-13`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). With `cacheComponents: true` and `partialPrefetching: true`, `getProducts()` uses `'use cache'`, `cacheLife('hours')` and `cacheTag('products')` to fetch from an in-process mock HTTP server returning `catalog-v<n>` (starting at `v1`). The probe builds `/products`, invokes the Server Action `updateProduct` (which bumps the backend to `v2` and calls `updateTag('products')`) via direct `POST` with `Next-Action` and `Accept: text/x-component`, bumps to `v3` and calls `POST /api/webhook/swr` (`revalidateTag('products', 'max')`), then bumps to `v4` and calls `POST /api/webhook/expire` (`revalidateTag('products', { expire: 0 })`):

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13 1

# output (probe-13, exit 0, 14.6 s):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
build exit: 0, buildApiHits: 1
before: g1=v1 g2=v1 apiHits=1
updateTag: status=200 revalidatedHdr=1 bodyV=v2 nextGet=v2 apiHits=2
swr: webhook={"ok":true} hitsDelta=0 firstGet=v2 apiHitsAfterWait=3 laterGet=v3
expire0: webhook={"ok":true} hitsDelta=0 firstGet=v4 apiHits=4
result: build exit=0 buildApiHits=1; initial=v1 cached=v1 apiHits=1; updateTag status=200 revalidatedHdr=1 actionBody=v2 nextGet=v2 apiHits=2; swr webhookOkTrue=true webhookHitsDelta=0 firstGet=v2 apiHitsAfterWait=3 laterGet=v3; expire0 webhookOkTrue=true webhookHitsDelta=0 firstGet=v4 apiHits=4
```

In the `result:` line, `webhookOkTrue=true` means that the webhook's response body was exactly `{"ok":true}`.

Observed in next 16.5.2 in that run ✅[^probe-13].
- **Baseline:** `next build` called `/products` once (`buildApiHits: 1`), and two `GET /products` requests returned `catalog-v1` with `apiHits=1` (cached).
- **A. `updateTag('products')` (own write):** `POST /products` returned HTTP `200` with `x-action-revalidated: 1`, its own response body already contained `catalog-v2` (single roundtrip ✅[^D1-server-actions]), and `apiHits` rose to `2`. Called from a Server Action, `updateTag` also clears prefetched routes and the pages kept for back/forward navigation from the Client Cache ✅[^D1-cachelife]; `probe-13` runs no browser, so this was not observed here.
- **B. `revalidateTag('products', 'max')` (webhook SWR):** `POST /api/webhook/swr` returned `{"ok":true}` with `hitsDelta=0` (nothing regenerated on the webhook call ✅[^D1-revalidate-tag]). The first `GET /products` returned stale `catalog-v2` and triggered background revalidation (`apiHitsAfterWait=3` after 500 ms); the next `GET /products` returned `catalog-v3`. Route Handler calls invalidate server-side cached data without immediately refreshing an open page's Client Cache ✅[^D1-revalidate-tag]; `probe-13` runs no browser, so this was not observed here.
- **C. `revalidateTag('products', { expire: 0 })` (webhook, no stale):** `updateTag` is not available in a Route Handler ✅[^D1-revalidate-tag] ✅[^D1-migrating]. `POST /api/webhook/expire` returned `{"ok":true}` with `hitsDelta=0`, and the immediately following `GET /products` returned fresh `catalog-v4` (`apiHits=4`) without serving stale `v3` ✅[^D1-revalidate-tag].

## References

### D1: `nextjs/data-and-caching/revalidation.md`
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: the single-roundtrip response, choosing a cache update. [^D1-server-actions]
- [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag) — Next.js docs, 2026. Rank 1. Backs: stale-while-revalidate behaviour, profiles, assigning tags, client effects, the deprecated form. [^D1-revalidate-tag]
- [cacheLife (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/04-functions/cacheLife.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: profile timings, Client Cache behaviour, the 30-second minimum. [^D1-cachelife]
- [Migrating to Cache Components (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/migrating-to-cache-components.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: `updateTag` call site, the webhook example. [^D1-migrating]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13/probes/probe-13.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13/probes/probe-13.js) — the `probe-13` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries the build's exit code and calls to the mock API, the cached label and the API's call count after each stage, the Server Action's status, `x-action-revalidated` header and response label, and whether each webhook answered exactly `{"ok":true}`; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-13/verdicts/round-1.harness.json`. An earlier run of the same stages, merged by hand into `research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/verdicts/round-2.harness.json`, printed the same values but checked only the labels and webhook deltas. Backs: Worked example. [^probe-13]
