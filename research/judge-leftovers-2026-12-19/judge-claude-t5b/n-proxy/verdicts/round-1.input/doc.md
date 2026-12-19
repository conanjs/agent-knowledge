# Judge input: Judge of commit dd669f91 (Antigravity), proxy.md: every claim the commit added or changed in the Worked example and the probe-11 References entry (HEAD e7f66f6f)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Next.js Proxy (`proxy.ts`)
Doc D1: `knowledge/nextjs/build-and-deployment/proxy.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]

## [D1] Mental model
…
**Artifact:** the file from the official convention page; it redirects every request under `/about/` to `/home` ✅[^D1-proxy-ref]:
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

## [D1] Worked example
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
| `GET /about/a/b/c` | Yes | `307` redirect to `/home`, with `x-cfg-header: from-config` present | `*` means zero or more segments; `headers` from `next.config.js` runs before Proxy ✅[^D1-proxy-ref] |
| `GET /blog/about` | No | `200`, no `PROXY_HIT` logged | Patterns are anchored to the start of the path ✅[^D1-proxy-ref] |
| `GET /_next/static/chunks/0cz1d0mv5g_q7.js` | No | `200`, no `PROXY_HIT` logged | A `matcher` is set and this path is outside it; with no `matcher`, Proxy would run here too ✅[^D1-proxy-ref] |
| `POST /about/a` (`Next-Action` for `aboutAction`) | Yes | `307` redirect to `/home`; `aboutAction` did not log | A Server Function is a POST to the route where it is used ✅[^D1-proxy-ref] |
| `POST /dashboard` (`Next-Action` for `dashAction`) | No | `200`; `dashAction` ran and logged | A matcher that excludes a path skips its Server Function calls ✅[^D1-proxy-ref] |

The last row is the reason for step 7: the only check that always runs for that function is the one inside it. The probe did not test a `next.config.js` `redirects` rule or a project with no `matcher`.

## References

### D1: `nextjs/build-and-deployment/proxy.md`
- [proxy.js (file convention, v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the file and its exports, execution order, matcher rules, Server Functions as POST requests, the `runtime` option, `waitUntil`, the example file. [^D1-proxy-ref]
- [`research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-11.js`](../../../research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-11.js) — `probe-11`, verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network), 2026-12-19; result in `verdicts/round-1.harness.json`. Backs: Worked example. [^probe-11]
