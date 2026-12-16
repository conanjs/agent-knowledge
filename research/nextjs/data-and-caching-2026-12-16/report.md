# Run report: Next.js 16 data fetching, caching and Server Functions

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdicts:** round 1 FAIL, 4.0 (citation 5, rank 4, grounding 3, structure 4): 61 supported, 6 overstated, 1 contradicted. One patch round fixed 9 points (dropped conditions such as `deploymentId`, progressive enhancement only in Server Components, the previous model's caching heuristic; dropped hedges; the 2023 post's date and its rank, 1 to 4). Round 2 PASS, 4.5 (5, 5, 4, 4): 66 supported, 2 overstated. 68 of 68 checked claims checkable in both rounds. The doc has 78 ✅ claims and no probes (probe containers have no network).
- **Tokens:** taxonomy 83,858; ground-truth 124,646; practitioner 107,460; pitfall 86,359; judges 182,065 and 173,150; 757,538 for these agents (the orchestrator's own share not included).
- **Tier B ranks:** Rank 1: 11 nextjs.org docs pages, the next-16 release post, react.dev. Rank 4: "How to Think About Security in Next.js" (nextjs.org/blog, 2023, re-rated by the judge), vercel.com/kb/fde, a vercel.com/blog 2024 post, blog.arcjet.com.
- **Proposed rules (none added; V decides):** Rank 1 for `nextjs.org/docs/` and `react.dev/reference/`; not `nextjs.org/blog/`, which mixes release notes and essays.
- **Terms:** "Request Memoization" became "Memoization" and "Router Cache" became "Client Cache" (the 16 glossary's names); "Full Route Cache" dropped (no 16 page uses it; the doc says static shell); "Data Cache" kept only as the previous model's "`fetch` Data Cache"; `experimental.serverActions.allowedOrigins` as the docs write it.
- **Open conflicts (⚖️, both sides Rank 1):** what makes a Server Function a Server Action (Next.js glossary versus react.dev); which APIs count as request-time APIs (the glossary lists `draftMode`, the Caching page lists `params`).
- **Quote check:** one quote not found (C34, round 2): the page text is at the `cacheLife` page lines 258–260, split by bold markup and a line break.
- **Warnings left:** the thesis says caching in 16 is "opt-in" without "with Cache Components"; the 30-second `stale` minimum lacks "applies only to time-based expiration"; the worked examples are doc snippets, not runs.
- **Left out for want of a source:** a mapping from the old cache names to the new; the harm of confusing `use cache` with `use server`; whether `use cache: private` and `use cache: remote` are stable; the owner and status of `connection()`; exact `updateTag` and `refresh` signatures; the `staleTimes` defaults; a Rank 1 rule for naming tags.
- **Cut for the 80-claim cap, though sourced:** the 128-tags-per-`cacheTag` limit; `.bind()` arguments not encrypted (2023 post); `Promise.allSettled`; a layout that blocks `loading.js`; "caching mistakes raise no errors"; `useFormStatus` and `useActionState` details; the React 19 semver note; the missing-revalidation mistake (2024 Vercel post).
- **Process note:** workers wrote the shared `sources.json` at the same time and one write dropped entries; the ground-truth worker saved them again.

## Caller's checks (2026-12-16)

- `verdicts/round-2.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Edits after the PASS, made on promotion to `knowledge/`: the two qualifiers named under "Warnings left" restored. No judge saw these edits.
- Further edits in the pre-commit review: a pointer from the `updateTag` call-site sentence to the open conflict recorded in the reference doc; two reference titles and one year corrected to the saved pages.
