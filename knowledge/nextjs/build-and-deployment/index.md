---
schema: topic-index/v1
kind: subtopic
topic: nextjs/build-and-deployment
last-updated: 2026-12-16
---

# Next.js build and deployment

How a Next.js 16 app is built and run: the `proxy.ts` file and why authorization must not rest on it, Turbopack and the React Compiler option, what `next build` emits for the Node.js server, the standalone output and a static export, environment variables at build time and at run time, and what several instances must share (cache handler, Server Functions encryption key, deployment ID, unbuffered streaming), with the official container build as a how-to. Not covered: rendering and routing (`nextjs/rendering-and-routing/`), the caching directives and revalidation themselves (`nextjs/data-and-caching/`), the support policy and the 15 → 16 upgrade (`nextjs/versions-and-upgrade.md`), and vendor-specific platform adapters.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [proxy.md](proxy.md) | concept | What `proxy.ts` is, its place in the request chain, matcher rules, the `nodejs`-only runtime, and why authorization belongs next to the data (CVE-2025-29927) | verified |
| [build-outputs-and-self-hosting.md](build-outputs-and-self-hosting.md) | concept | What `next build` emits per output mode, build-time versus run-time variables, per-instance caches and shared handlers, version skew and the deployment ID, streaming behind proxies, the startup hook | verified |
| [self-host-with-docker-standalone.md](self-host-with-docker-standalone.md) | how-to | Building and running the standalone output with the official three-stage Dockerfile; static files, environment variables and secrets in the image | verified |
| [build-and-config-reference.md](build-and-config-reference.md) | reference | Bundler flags, the `reactCompiler` option, output modes, features a static export does not support, environment-variable rules, cache options, deployment and build IDs | verified |
| [build-and-deployment-deep-dive.md](build-and-deployment-deep-dive.md) | deep-dive | Building, running and upgrading Next.js 16 end to end, with the misconceptions and source conflicts; synthesized into the four docs above and `nextjs/versions-and-upgrade.md` | verified |

## References
- [Next.js App Router documentation](https://nextjs.org/docs/app) — Vercel, living. Backs: subtopic scope.

## Related
- `nextjs/rendering-and-routing/` — how the App Router renders a route, including the streaming that proxies must not buffer.
- `nextjs/data-and-caching/` — the caching layers, revalidation and Server Functions that the cache handlers and Proxy serve.
- `nextjs/versions-and-upgrade.md` — support policy, version floors and the 15 → 16 changes.
- `kubernetes/workloads/deployments-and-rollouts.md` — rolling updates, where version skew appears.
- `kubernetes/volumes-secrets-and-projected.md` — delivering run-time config and secrets to pods.
- `operations/config-at-startup.md` — environment variables as config, validated at startup.
- `security/jwt-storage-and-revocation-deep-dive.md` — where session and authorization data lives.
