# Changed passages: knowledge/nextjs/data-and-caching/caching-layers.md
Commit: bb25b9d3. Only claims.json is in scope; unchanged rows are context. Source walkthrough labels are provenance disclosures, not evidence of execution.


## Trade-offs
…
| Option | Gains | Costs |
|---|---|---|
…
| `use cache: private` | Request data can be read directly, and the result can join a prefetch ✅[^caching] | Results live only in the browser ✅[^caching]; the docs say it might be needed very rarely, for compliance requirements or when code cannot be refactored to pass runtime data as arguments to a `use cache` scope ✅[^use-cache] |

## References
- [Caching](https://nextjs.org/docs/app/getting-started/caching) — Next.js docs, 2026. Rank 1. Backs: the two models, cache keys, storage, the static shell, deploy scope, bots, the worked example. [^caching]
- [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache) — Next.js docs, 2026. Rank 1. Backs: what `use cache` is, cache output, runtime behaviour per environment, request data, `React.cache` isolation, Draft Mode. [^use-cache]
