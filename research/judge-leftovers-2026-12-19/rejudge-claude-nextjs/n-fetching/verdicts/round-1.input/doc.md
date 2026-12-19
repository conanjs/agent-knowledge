# Judge input: Re-judge of commits fe92d939 and fcb9d8e5 (Claude), fetching-data-in-server-components.md: the Worked example (HEAD fcb9d8e5)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Fetching data in Server Components (Next.js 16)
Doc D1: `knowledge/nextjs/data-and-caching/fetching-data-in-server-components.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D1] Worked example
## Worked example
**Recorded run** (`probe-12`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The JavaScript counterpart of the Fetching Data page's item example ✅[^D1-fetching] talks to an in-process mock HTTP server where both `/check/<mode>` and `/items/<mode>/42` wait 400 ms before responding. `/item/42` calls `preload('preload', '42')` before awaiting `checkIsAvailable`, then renders `<Item mode="preload" id="42" />` (which calls the same `fetch` URL); `/item-no-preload/42` omits `preload` and calls `getItem` only after `checkIsAvailable`:

```text
# command that runs the recorded probes from the repo (all nine of research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/doc.md, round <n>):
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/worked-nextjs-antigravity <n>
# the probe-12 output below is not from that command: after probe-12's timing was changed to measure from the start of
# /check/<mode>, it ran once with probe-13 from a scratch run folder that was then deleted, and their two rows were
# merged by hand with the seven unchanged round-1 rows into verdicts/round-2.harness.json

# output (probe-12, exit 0, 10.0 s):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
build exit: 0
preload: status=200 hits=1 itemMinusCheckStartMs=-1 checkDurMs=403 totalReqMs=795 bodyHasWidget=true
waterfall: status=200 hits=1 itemMinusCheckStartMs=402 checkDurMs=400 totalReqMs=822 bodyHasWidget=true
result: preload hits=1 startedBeforeCheckDone=true; waterfall hits=1 startedAfterCheckDone=true
```

Observed in next 16.5.2 with react 19.3.1 in that run ✅[^probe-12].
1. On `/item/42`, `preload('preload', '42')` started `GET /items/preload/42` **before** the 400 ms `/check/preload` call had finished (`startedBeforeCheckDone=true`), so the two calls overlapped ✅[^D1-fetching].
2. The mock server recorded `hits=1` for `/items/preload/42`, so `<Item>` reused the request that `preload()` started instead of issuing a second `fetch` ✅[^D1-fetching].
3. On `/item-no-preload/42`, `GET /items/waterfall/42` reached the mock server only **after** the 400 ms `/check/waterfall` call had finished (`startedAfterCheckDone=true`): a request waterfall ✅[^D1-fetching].

The page keeps `preload` next to the component that consumes the data, which makes the dependency easier to find if the component is moved or removed ✅[^D1-fetching].

## References

### D1: `nextjs/data-and-caching/fetching-data-in-server-components.md`
- [Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) — Next.js docs, 2026. Rank 1. Backs: `fetch` and database access, memoization, sequential and parallel fetching, `React.cache`, preloading, streaming, the worked example. [^D1-fetching]
- [`research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-12.js`](../../../research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-12.js) — `probe-12`, verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network), 2026-12-19; result in `verdicts/round-2.harness.json`. Backs: Worked example. [^probe-12]
