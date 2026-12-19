# Run report: React fetching and caching libraries

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdicts:** round 1 FAIL, 4.25 (citations 5, ranks 5, grounding 3, structure 4): one CRITICAL_FAIL (§4.3 used the tag type `'Post'` where the source has `'Posts'`) and two warnings (an overstated "keep updating"; a `useQuery` reason taken from the Pages Router example). Only those three claims were patched. Round 2 PASS, 4.75 (5, 5, 5, 4). 80 of 80 claims checkable, all 80 entail in round 2. Quote check: round 1 found 3, missed 0.
- **Warning left (structure):** §4.1 and §4.2 repeat the docs' code without run output; §6 has no decision table. No probe: the harness has no network to install the libraries.
- **Tokens:** taxonomy 69,216; ground-truth 128,048; practitioner 93,126; pitfall 87,376; judge round 1 193,485; judge round 2 175,635; 746,886 for these agents (the orchestrator's own share not included).
- **Tier B ranks:** Rank 1, each for claims about its own project: TanStack Query docs (4 pages), SWR docs (4), Redux Toolkit docs (4), Apollo docs (3), the Apollo Next.js README at tag 0.14.5. Rank 6: three tkdodo.eu posts.
- **Proposed rules (none added; V decides):** Rank 1 for `tanstack.com/query/`, `swr.vercel.app/docs/`, `redux-toolkit.js.org/`, `www.apollographql.com/docs/`, `github.com/apollographql/`; Rank 6 for `tkdodo.eu/blog/`.
- **Terms:** none dropped or renamed.
- **Conflicts:** none open. For a `QueryClient` on the server the Rank 1 TanStack guidance governs; the maintainer's answer in discussion #9314 (Rank 6) agrees, in §6.3.
- **Tool note:** the ledger check's default cap is 4; Stage 1 ran with `--cap 6` for the ground-truth ledger.
- **Left out for want of a source:** the Next.js 16 mutation story (a Server Action calling `revalidatePath` or `revalidateTag` together with client-cache invalidation; only a 2023 Rank 6 discussion, in §6.4, labelled as 2023 behaviour); RTK Query with the App Router; query-key factories; Apollo `keyFields`, `typePolicies` and `cache.evict`; pitfalls specific to SWR, RTK Query and Apollo; exact minor versions.
- **Cut for the 80-claim cap, though sourced:** TanStack Query structural sharing; SWR `revalidateOnMount` and `useSWRMutation`'s `populateCache` default; RTK Query `refetchOnMountOrArgChange` and the `'LIST'` id rule; Apollo `awaitRefetchQueries`, active-query rule for `refetchQueries`, singletons in tests, `update` running twice, per-query `fetchOptions`; custom hooks per query; `visibilitychange` in v5.
- **Not covered:** Next.js's own caches (sibling run), infinite queries, the Pages Router.

## Caller's checks (2026-12-16)

- `verdicts/round-2.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Edits after the PASS, made in `knowledge/` during the pre-commit review: §5.2's Apollo sentence reworded to the README's "should generally try not to have overlapping queries"; a pointer after §4.1 to the how-to whose lab run shows the page must render per request. No judge saw these edits.
