# Changed passages: knowledge/nextjs/build-and-deployment/build-outputs-and-self-hosting.md
Commit: bb25b9d3. Only claims.json is in scope; unchanged rows are context. Source walkthrough labels are provenance disclosures, not evidence of execution.


## Trade-offs
…
| Option | Gains | Costs |
|---|---|---|
…
| Docker container with `output: 'standalone'` | Supports all features; runs on any provider that supports Docker containers, including orchestrators such as Kubernetes ✅[^deploying]; no `node_modules` install in the image ✅[^output] | `public` and `.next/static` must be copied or served by a CDN ✅[^output]; all instances must use the same Server Functions encryption key; for consistent caching across instances, the guide says to use `'use cache: remote'` with a custom cache handler that stores data in external storage ✅[^self-hosting] |

## References
- [Deploying](https://nextjs.org/docs/app/getting-started/deploying) — Next.js docs, 2026. Rank 1. Backs: deployment options and their feature support, adapters. [^deploying]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: run-time env vars, the server cache, cache handler requirements, encryption key, version skew, reverse proxy and streaming, graceful shutdown. [^self-hosting]
- [output (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: standalone output, `server.js`, the two folders, env files. [^output]
