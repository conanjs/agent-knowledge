---
schema: knowledge-doc/v1
type: concept
topic: nextjs/build-and-deployment
status: verified
applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, proxy, middleware, matcher, authorization, cve-2025-29927, server-functions]
derived-from: [nextjs/build-and-deployment/build-and-deployment-deep-dive.md]
ranked-sources: true
---

# Next.js Proxy (`proxy.ts`)

## Summary
**TL;DR:** Proxy is the code in `proxy.ts` that Next.js 16 runs before a request is completed; based on the incoming request it can rewrite, redirect, modify request or response headers, or respond directly ✅[^proxy-guide]. It is the renamed `middleware` file, it runs on the `nodejs` runtime only, and its `matcher` decides which paths it sees ✅[^upgrade-16][^proxy-ref]. Use it for routing decisions and optimistic checks; it should not be the only line of defense for data, because most security checks belong as close as possible to the data source ✅[^auth].
**Use this when:** you add or review a `proxy.ts`, write its `matcher`, decide where an authentication or authorization check goes, or assess an app that still protects routes only in `middleware`.
**Not this doc:** the rename steps and codemod of the 15 → 16 upgrade → `nextjs/versions-and-upgrade.md`; running the server that hosts Proxy → `nextjs/build-and-deployment/build-outputs-and-self-hosting.md`.

## Problem
A file that sees every request looks like the natural place for access control, and many apps put their only authorization check there. That check is skipped whenever the request does not pass through Proxy: a `matcher` that excludes the path also skips Server Function calls on that path, and a matcher change or a refactor that moves a Server Function to another route can silently remove Proxy coverage ✅[^proxy-ref]. CVE-2025-29927 (CVE = Common Vulnerabilities and Exposures, the public catalog of security flaws) also allowed authorization checks in middleware to be bypassed in affected apps ✅[^ghsa].

## Mental model
**Analogy:** Proxy is the reception desk in an office building's lobby. The receptionist looks at each visitor and sends them to a floor, turns them back, or pins a note to their badge. The desk is a good place to redirect people early, but the vault upstairs still has its own lock, because a visitor who comes in through the loading dock never passes the desk.

**Artifact:** the file from the official convention page; it redirects every request under `/about/` to `/home` ✅[^proxy-ref]:
```ts
// proxy.ts, in the project root (or in src/), next to app/ or pages/
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export function proxy(request: NextRequest) {
  return NextResponse.redirect(new URL('/home', request.url))
}

export const config = {
  matcher: '/about/:path*',
}
```

## How it works
Three actors take part:
- **The Next.js server** — its job: route each request through a fixed chain of steps, via `next.config.js` and the files in the project.
- **The Proxy function** — its job: inspect the request and choose a routing outcome, via the `proxy` export and the `NextResponse` API.
- **The data layer** (Server Functions, Route Handlers, a Data Access Layer) — its job: decide whether this user may read or change this data, via checks that run next to the data.

1. **The file.** `proxy.ts` (or `.js`) sits in the project root, or inside `src`, at the same level as `pages` or `app`; it must export a single function, either as the default export or named `proxy`, and multiple proxies from the same file are not supported ✅[^proxy-ref]. Only one `proxy.ts` file is supported per project; its logic can be split into modules that the file imports ✅[^proxy-guide].
2. **Its place in the chain.** For each request Next.js runs, in order: `headers` from `next.config.js`, `redirects` from `next.config.js`, Proxy, `beforeFiles` rewrites, filesystem routes (`public/`, `_next/static/`, `pages/`, `app/` and so on), `afterFiles` rewrites, dynamic routes, then `fallback` rewrites ✅[^proxy-ref].
3. **Which requests it sees.** Without a `matcher`, Proxy runs on every request, including static files (`_next/static`), image optimizations (`_next/image`) and assets in `public/` ✅[^proxy-ref]. A `matcher` is one path string or an array of them ✅[^proxy-ref]. Each path pattern MUST start with `/`; it can use named parameters (`/about/:path` matches `/about/a` but not `/about/a/c`), modifiers on them (`*` zero or more, `?` zero or one, `+` one or more) or a regular expression in parentheses (`/about/(.*)` is the same as `/about/:path*`), and it is anchored to the start of the path (`/about` matches `/about/team` but not `/blog/about`) ✅[^proxy-ref]. `matcher` values need to be constants so they can be statically analyzed at build time; dynamic values such as variables are ignored ✅[^proxy-ref].
4. **Server Functions.** They are not separate routes in the chain: they are handled as POST requests to the route where they are used, so a matcher that excludes a path also skips Server Function calls on that path ✅[^proxy-ref].
5. **Where it runs.** The `proxy` runtime is `nodejs` and cannot be configured; the `edge` runtime is not supported in `proxy`, and an app that wants to keep `edge` keeps using `middleware` ✅[^upgrade-16]. The `runtime` config option is not available in Proxy files, and setting it throws an error ✅[^proxy-ref]. Proxy is meant to be invoked separately from the render code, so it should not rely on shared modules or globals; information goes from Proxy to the application through headers, cookies, rewrites, redirects or the URL ✅[^proxy-ref].
6. **What it is for.** Common uses are modifying headers for all pages or a subset, rewriting to different pages for A/B tests or experiments, and programmatic redirects based on request properties; for simple redirects the guide says to consider the `redirects` configuration in `next.config.ts` first ✅[^proxy-guide].
7. **Why authorization must not rest on it.** The Proxy guide says Proxy can help with optimistic checks such as permission-based redirects, but should not be used as a full session-management or authorization solution ✅[^proxy-guide]. The authentication guide recommends creating a Data Access Layer, a module that centralizes data requests and authorization logic, and lists Proxy as optional, for optimistic checks ✅[^auth]. The production checklist says to verify authentication and authorization inside each Server Action, not to rely on Proxy or on layout or page level checks alone, and to move database access to a server-only Data Access Layer ✅[^checklist].
8. **What happened when it did.** CVE-2025-29927 (GitHub Security Advisory GHSA-f82v-jwr5-mffw, severity Critical, score 9.1 on the Common Vulnerability Scoring System) affected `next` from 11.1.4 to before 12.3.5, 13.0.0 to before 13.5.9, 14.0 to before 14.2.25 and 15.0 to before 15.2.3; it is fixed in 12.3.5, 13.5.9, 14.2.25 and 15.2.3, and for 11.x the advisory gives only a workaround: prevent external requests that carry the `x-middleware-subrequest` header from reaching the application ✅[^ghsa]. The post-mortem explains the mechanism: Next.js used that internal header to detect and prevent recursion, and it bypassed the execution of Middleware; self-hosted apps using `next start` and `output: 'standalone'` were impacted, static exports were ruled out because Middleware is not available without a server runtime, and the publisher's own platform was not vulnerable because its routing logic runs in a separate system ✅[^postmortem].

## Worked example
**Recorded run** (`probe-11`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The probe writes the JavaScript equivalent of the artifact above (`proxy.js` with `matcher: '/about/:path*'`, redirecting to `/home` and logging `PROXY_HIT`), adds a `headers()` rule in `next.config.js` setting `x-cfg-header: from-config` on `/about/:path*`, defines two Server Actions (`aboutAction` used in a `<form>` on `/about/a`, `dashAction` used in a `<form>` on `/dashboard`), builds with `next build`, starts `next start -H 127.0.0.1 -p 3123`, and sends five requests (`POST` requests carry the real action IDs from `.next/server/server-reference-manifest.json` and same-host `Origin`):

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/worked-nextjs-antigravity 1

# output (probe-11, exit 0, 9.4 s, trimmed):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
build exit: 0
static chunk: /_next/static/chunks/0cz1d0mv5g_q7.js
result: /about/a/b/c 307->/home cfg=from-config proxy=true; /blog/about 200 proxy=false; /_next/static 200 proxy=false; POST /about/a 307->/home proxy=true action=false; POST /dashboard 200 proxy=false action=true
```

The table records what next 16.5.2 did in that run ✅[^probe-11].

| Request | Did Proxy run? | Observed outcome | Rule explained by the docs |
|---|---|---|---|
| `GET /about/a/b/c` | Yes | `307` redirect to `/home`, with `x-cfg-header: from-config` present | `*` means zero or more segments; `headers` from `next.config.js` runs before Proxy ✅[^proxy-ref] |
| `GET /blog/about` | No | `200`, no `PROXY_HIT` logged | Patterns are anchored to the start of the path ✅[^proxy-ref] |
| `GET` of a JavaScript chunk the build wrote under `/_next/static/chunks/` | No | `200`, no `PROXY_HIT` logged | A `matcher` is set and this path is outside it; with no `matcher`, Proxy would run here too ✅[^proxy-ref] |
| `POST /about/a` (`Next-Action` for `aboutAction`) | Yes | `307` redirect to `/home`; `aboutAction` did not log | A Server Function is a POST to the route where it is used ✅[^proxy-ref] |
| `POST /dashboard` (`Next-Action` for `dashAction`) | No | `200`; `dashAction` ran and logged | A matcher that excludes a path skips its Server Function calls ✅[^proxy-ref] |

The last row is the reason for step 7: the only check that always runs for that function is the one inside it. The probe did not test a `next.config.js` `redirects` rule or a project with no `matcher`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| No `matcher`, and Proxy redirects unauthenticated requests | Auth logic or redirects can unintentionally block CSS, JS or images from loading ✅[^proxy-ref] | Proxy then runs on static files, image optimizations and `public/` assets too ✅[^proxy-ref] |
| `matcher` built from a variable | The value is ignored ✅[^proxy-ref] | Matchers are analyzed statically at build time ✅[^proxy-ref] |
| The app needs the `edge` runtime | It keeps the deprecated `middleware` file ✅[^upgrade-16] | `proxy` is `nodejs` only ✅[^upgrade-16] |
| `output: 'export'` (static export) | Proxy is not supported ✅[^self-hosting] | It requires access to the incoming request, and a static export has no server ✅[^self-hosting] |
| Slow data fetching, or `use cache` / `use server` inside Proxy | Not intended for slow data fetching; the directives have no effect; `fetch` options such as `cache`, `next.revalidate` and `next.tags` do not cache responses ✅[^proxy-guide] | Proxy does not apply directive transforms; reuse cached data through an external cache or data store, or move the work to a Server Component or Route Handler ✅[^proxy-guide] |
| A session check in Proxy that queries the database | Performance issues ✅[^auth] | Proxy runs on every route, including prefetched routes, so the guide says to read only the session from the cookie there ✅[^auth] |
| A static route that shares data between users (for example content behind a paywall) | Protect it with Proxy ✅[^auth] | Its data is fetched at build time, not at request time, so a Data Access Layer check does not run per request ✅[^auth] |
| "The functionality remains the same" after the rename | True of the logic, per the Proxy guide ✅[^proxy-guide]; not of the runtime | `proxy` cannot run on `edge` ✅[^upgrade-16] |
| Background work started with `event.waitUntil()` | Best effort: it is not retried, and it stops when Proxy reaches its time limit or the server stops ✅[^proxy-ref] | `waitUntil` only extends the Proxy invocation until the promise settles ✅[^proxy-ref] |
| An app on a `next` version inside the CVE-2025-29927 ranges that cannot be patched | Block external requests carrying `x-middleware-subrequest` before they reach Next.js ✅[^ghsa] | That header made the server skip Middleware ✅[^postmortem] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Optimistic check in Proxy (read the session cookie, redirect) | Runs on every route, so it centralizes redirect logic and pre-filters unauthorized users; the way to protect static routes ✅[^auth] | The guide says to avoid database checks there to prevent performance issues (Edge cases gives the reason); it should not be your only line of defense ✅[^auth] |
| Check in a Data Access Layer, and inside each Server Function | The placement the guides call for: as close as possible to the data source, and inside each Server Function rather than in Proxy alone ✅[^auth][^proxy-ref] | Does not cover static routes whose shared data was fetched at build time ✅[^auth] |

## Takeaways
- Verify authentication and authorization inside every Server Function and in a server-only Data Access Layer; treat a Proxy check as an early redirect only. [rule-candidate]
- Always give `proxy.ts` a constant `matcher`, and exclude `_next/static`, `_next/image` and public assets when Proxy redirects. [rule-candidate]
- After any matcher change or route move, re-check which Server Functions lost Proxy coverage.
- Keep `next` at or above the fixed versions of CVE-2025-29927 (12.3.5, 13.5.9, 14.2.25, 15.2.3). [rule-candidate]

## Verification status
- Verified: 53 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- [proxy.js (file convention, v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the file and its exports, execution order, matcher rules, Server Functions as POST requests, the `runtime` option, `waitUntil`, the example file. [^proxy-ref]
- [Proxy (Getting Started)](https://nextjs.org/docs/app/getting-started/proxy) — Next.js docs, 2026. Rank 1. Backs: what Proxy is, use cases, limitations, one file per project, the rename note. [^proxy-guide]
- [How to self-host your Next.js application (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/self-hosting.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: Proxy is not supported with a static export. [^self-hosting]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the rename, the `nodejs` runtime, `edge` staying on `middleware`. [^upgrade-16]
- [How to implement authentication in Next.js](https://nextjs.org/docs/app/guides/authentication) — Next.js docs, 2026. Rank 1. Backs: Data Access Layer, Proxy as an optional optimistic check, static routes, no database checks in Proxy. [^auth]
- [Authorization Bypass in Next.js Middleware (GHSA-f82v-jwr5-mffw)](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw) — Vercel / Next.js, 2025. Rank 1. Backs: CVE-2025-29927 impact, versions, severity, workaround. [^ghsa]
- [How to optimize your Next.js application for production](https://nextjs.org/docs/app/guides/production-checklist) — Next.js docs, 2026. Rank 1. Backs: authorization inside each Server Action. [^checklist]
- [Postmortem on Next.js Middleware bypass](https://nextjs.org/blog/cve-2025-29927) — Vercel, 2025. Rank 4. Backs: CVE mechanism and who was affected. [^postmortem]
- [`research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-11.js`](../../../research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-11.js) — `probe-11`, verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network), 2026-12-19; result in `verdicts/round-1.harness.json`. Backs: Worked example. [^probe-11]

## Related
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — the server that runs Proxy, and the output modes where it does not exist.
- `nextjs/versions-and-upgrade.md` — the `middleware` → `proxy` rename, its codemod and the renamed config flags.
- `nextjs/data-and-caching/` — Server Functions, where the real authorization check lives.
- `security/jwt-storage-and-revocation-deep-dive.md` — where session and authorization data lives.
