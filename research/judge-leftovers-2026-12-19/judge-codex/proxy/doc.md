# Changed passages: knowledge/nextjs/build-and-deployment/proxy.md
Commit: bb25b9d3. Only claims.json is in scope; unchanged rows are context. Source walkthrough labels are provenance disclosures, not evidence of execution.


## Worked example
**Source walkthrough, not a recorded run.** The artifact above (`matcher: '/about/:path*'`, redirect to `/home`) under five requests. The outcomes are derived from the matcher rules and the execution order of the convention page, not observed ✅[^proxy-ref]:

| Request | Does Proxy run? | Outcome | Rule |
|---|---|---|---|
| `GET /about/a/b/c` | Yes | Redirect to `/home`, after `headers` and `redirects` from `next.config.js` were applied | `*` means zero or more segments |
| `GET /blog/about` | No | Continues to `beforeFiles` rewrites and the filesystem routes | Patterns are anchored to the start of the path |
| `GET /_next/static/app.js` | No | Served as a filesystem route | A `matcher` is set and this path is outside it; with no `matcher`, Proxy would run here too |
| `POST` of a Server Function used on the page `/about/a` | Yes | The Proxy function runs before the Server Function | A Server Function is a POST to the route where it is used |
| `POST` of a Server Function used on the page `/dashboard` | No | The Server Function runs with no Proxy check at all | A matcher that excludes a path skips its Server Function calls |

The last row is the reason for step 7: the only check that always runs for that function is the one inside it.


## Trade-offs
…
| Option | Gains | Costs |
|---|---|---|
| Optimistic check in Proxy (read the session cookie, redirect) | Runs on every route, so it centralizes redirect logic and pre-filters unauthorized users; the way to protect static routes ✅[^auth] | The guide says to avoid database checks there to prevent performance issues (Edge cases gives the reason); it should not be your only line of defense ✅[^auth] |

## References
- [proxy.js (file convention, v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the file and its exports, execution order, matcher rules, Server Functions as POST requests, the `runtime` option, `waitUntil`, the example file. [^proxy-ref]
- [How to implement authentication in Next.js](https://nextjs.org/docs/app/guides/authentication) — Next.js docs, 2026. Rank 1. Backs: Data Access Layer, Proxy as an optional optimistic check, static routes, no database checks in Proxy. [^auth]
