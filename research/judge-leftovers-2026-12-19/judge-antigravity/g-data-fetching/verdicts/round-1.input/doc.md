# Phase-2 judge input: commit 55a0f674 excerpts (3 docs of knowledge/react/)

Phase-2 check of the React judge leftovers fixed in commit 55a0f674. This file holds only the passages added, changed, or moved by commit 55a0f674 (plus surrounding context lines/table headers/heading names and the References entries those lines cite). Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the exact claims to ground, each with its doc, doc_line, and the earlier finding it replaces (or null for a new/updated passage without an earlier claim id).

## [D1] The client server-state cache: keys, staleness, refetching and invalidation
Doc D1: `knowledge/react/data-fetching/client-cache-model.md` · type: concept · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"] · earlier group: `react/g-data-fetching-r3-1`

## [D1] How it works
…
5. **Stopping staleness-based refetches.** `staleTime: Infinity` prevents staleness-based refetches until manual invalidation; `staleTime: 'static'` also makes `queryClient.invalidateQueries()` ineffective and blocks `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` set to `"always"`. Periodic `refetchInterval` is independent of `staleTime` ✅[^D1-tq-defaults].

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
…
| `staleTime: Infinity` | No staleness-based refetch until manual invalidation; `refetchOnMount`, `refetchOnWindowFocus` and `refetchOnReconnect` set to `"always"`, and `refetchInterval`, can still trigger refetches ✅[^D1-tq-defaults] | Use manual invalidation when a change should make this fresh data stale |

## [D2] TanStack Query, SWR, RTK Query and Apollo Client compared
Doc D2: `knowledge/react/data-fetching/libraries-compared.md` · type: reference · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router"] · earlier group: `react/g-data-fetching-r3-2`

## [D2] Lookup notes
…
- **RTK Query: a list and its items.** A mutation that invalidates `{ type: 'Post', id: 1 }` does not invalidate a query that provides only `'Post'`; a mutation invalidating `'Post'` without an ID still refetches that query. If mutations invalidate single items by ID, a list query that should refetch when any item changes has to provide a tag for each item, or a tag with an ID such as `'LIST'` that mutations also invalidate ✅[^D2-rtk-refetching]. `'LIST'` is an arbitrary string, and a custom ID must not be able to collide with an ID a query result returns ✅[^D2-rtk-refetching].

## [D3] Prefetch in a Server Component and hydrate with TanStack Query in the App Router
Doc D3: `knowledge/react/data-fetching/prefetch-and-hydrate-tanstack-query.md` · type: how-to · status: verified · applies-to: ["@tanstack/react-query v5 (docs marked v5 latest, read 2026-12-16; pending-query streaming since 5.40.0)", "swr 2.x (SWR docs read 2026-12-16; cacheData needs 2.5.0-beta.1 or later)", "RTK Query in @reduxjs/toolkit (docs read 2026-12-16; the pages state no version)", "@apollo/client 4 (docs marked v4 latest, read 2026-12-16)", "@apollo/client-integration-nextjs 0.14.5", "Next.js App Router", "lab run 2026-12-16: next 16.5.2 (Turbopack), react and react-dom 19.3.1, @tanstack/react-query 5.108.7, Node.js 24.22.1 on Windows 11, headless Edge (Chromium 159)"] · earlier group: `react/g-data-fetching-r3-3`

## [D3] Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
…
| With step 6 and the persist adapter, promises are saved to storage | Pending queries are dehydrated ✅[^D3-tq-ssr] | In `PersistQueryClientProvider`, set `persistOptions={{ persister, dehydrateOptions: { shouldDehydrateQuery: defaultShouldDehydrateQuery } }}` so only successful queries persist ✅[^D3-tq-ssr] |
| Non-JSON values such as Temporal objects arrive in a different format | The data crosses the server-to-client boundary | If you serialize non-JSON query results on the server, set `dehydrate.serializeData` and `hydrate.deserializeData` under `defaultOptions` in `makeQueryClient()`, using a transformer that supports those types. For streaming, also serialize the server `queryFn` result, as in `getPosts().then(serialize)` ✅[^D3-tq-ssr] |

## References

### D1: `react/data-fetching/client-cache-model.md`
- [Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) — TanStack Query docs (v5 latest), living. Rank 1. Backs: stale, fresh, inactive, refetch triggers, `refetchInterval`, `staleTime` values, `gcTime`, retries, structural sharing (Summary, How it works 3–8, Edge cases, Trade-offs). [^D1-tq-defaults]

### D2: `react/data-fetching/libraries-compared.md`
- [Automated Re-fetching](https://redux-toolkit.js.org/rtk-query/usage/automated-refetching) — Redux Toolkit docs, living. Rank 1. Backs: subscriptions, tag invalidation and matching rules, `'LIST'` IDs, the 100-posts example (Summary, Catalog, Lookup notes). [^D2-rtk-refetching]

### D3: `react/data-fetching/prefetch-and-hydrate-tanstack-query.md`
- [Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) — TanStack Query docs (v5 latest), living. Rank 1. Backs: every step, the Verify checks and the Troubleshooting rows except the last. [^D3-tq-ssr]
