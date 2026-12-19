---
schema: knowledge-doc/v1
type: reference
topic: nextjs
status: verified
applies-to: ["Next.js 16.x (docs read at tag v16.5.2)", "Next.js 15 to 16 upgrade", "sources read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nextjs, versions, lts, support-policy, upgrade, nextjs-16, codemod, turbopack, proxy, breaking-changes]
derived-from: [nextjs/build-and-deployment/build-and-deployment-deep-dive.md]
ranked-sources: true
---

# Next.js versions, support policy and the 15 to 16 upgrade

## Summary
**TL;DR:** On 2026-12-16, Next.js 16.x is the Active LTS (long-term support) line and 15.x is in Maintenance LTS, with security releases for 15 published through Jan. 31, 2027 ✅[^support-policy]. Next.js 16 needs Node.js 20.9.0 and TypeScript 5.1.0 at least ✅[^upgrade-16]. The upgrade from 15 has a codemod; four of its changes fail a build or change behaviour without one: Turbopack as the default bundler, the `middleware` → `proxy` rename with its `nodejs`-only runtime, the removal of synchronous request APIs, and the removal of `next lint` ✅[^upgrade-16].
**Use this when:** you decide which Next.js major to run in production, check whether a Node.js or TypeScript version is enough, plan or review a 15 → 16 upgrade, or a 16 build fails on a project that worked on 15.
**Not this doc:** the bundler flags and the `reactCompiler` option in full → `nextjs/build-and-deployment/build-and-config-reference.md`; what `proxy.ts` does → `nextjs/build-and-deployment/proxy.md`.

## Scope
The Next.js release channels and support phases as the support policy page stated them on 2026-12-16, the minimum versions of Next.js 16, and the 15 → 16 changes that this knowledge base's build-and-deployment research recorded from the official upgrade guide at tag v16.5.2, each with what to do. The upgrade guide lists more changes than this (for example to caching APIs, `sitemap` and image generation parameters); they are outside this catalog. Terms:
- **LTS (long-term support)**: a release line the publisher keeps patching, like a car model that is no longer redesigned but still gets recalls fixed. Example: 15.x gets security releases while 16.x gets the new features.
- **Canary**: the daily pre-release channel, like a test kitchen whose dishes are not yet on the menu. Example: the codemod package is run as `@next/codemod@canary`.
- **Codemod**: a script that rewrites source code mechanically, like find-and-replace that understands the code. Example: renaming `middleware.ts` to `proxy.ts` and its exported function.
- **Version skew**, **bundler** and the config options named below are explained in the docs under Related.

## Catalog
### Release channels and support phases

| Channel or phase | What it gets | Rule |
|---|---|---|
| Canary | New versions published daily | Not recommended for production traffic ✅[^support-policy] |
| Active LTS | New features, regular bug fixes, performance improvements and security patches | A major stays here until the next major is released ✅[^support-policy] |
| Maintenance LTS | Only critical bug fixes and essential security updates | Starts when a new major is released; lasts for two years following the major's initial release ✅[^support-policy] |
| Outside the policy | Patches only in rare circumstances, depending on the severity of the bug | — ✅[^support-policy] |

The support policy "highly encourage[s]" serving production applications with either the latest Active or Maintenance LTS release, and does not recommend serving production traffic from canary versions ✅[^support-policy].

### Supported versions on 2026-12-16

| Major | Phase | Released | Note |
|---|---|---|---|
| 16.x | Active LTS | Oct. 21, 2025 | ✅[^support-policy] |
| 15.x | Maintenance LTS | Oct. 21, 2024 | Extended beyond its original end date of Oct. 21, 2026: security releases continue through Jan. 31, 2027 ✅[^support-policy] |
| 14.x and older | Unsupported | 14.x: Oct. 26, 2023 | ✅[^support-policy] |

### Minimum versions for Next.js 16

| Requirement | Minimum | Note |
|---|---|---|
| Node.js | `20.9.0` (LTS) | Node.js 18 is no longer supported ✅[^upgrade-16] |
| TypeScript | `5.1.0` | ✅[^upgrade-16] |
| Browsers | Chrome 111+, Edge 111+, Firefox 111+, Safari 16.4+ | ✅[^upgrade-16] |

### Upgrade commands

| Command | What it does |
|---|---|
| `npx @next/codemod@canary upgrade latest` | Updates `next.config.js` to the new `turbopack` configuration, migrates `next lint` to the ESLint CLI (command-line interface), migrates `middleware` to `proxy`, removes the `unstable_` prefix from stabilized APIs and removes the `experimental_ppr` Route Segment Config ✅[^upgrade-16] |
| `npx @next/codemod@canary next-async-request-api .` | Migrates synchronous `params`, `searchParams`, `cookies()`, `headers()` and `draftMode()` access; needed in addition, because the `upgrade` codemod does not run every migration codemod ✅[^upgrade-16] |
| `npx @next/codemod@canary middleware-to-proxy .` | Renames the file and the function from `middleware` to `proxy` ✅[^proxy-ref] |
| `npx @next/codemod@canary next-lint-to-eslint-cli .` | Migrates from `next lint` to the ESLint CLI ✅[^upgrade-16] |

### Changes from 15 to 16

| Area | Change | What to do |
|---|---|---|
| Bundler | Turbopack is stable and used by default with `next dev` and `next build` ✅[^upgrade-16] | Remove `--turbopack` from the scripts ✅[^upgrade-16] |
| Bundler | With a custom `webpack` configuration, `next build` fails ✅[^upgrade-16] | Migrate the config to Turbopack-compatible options, build with `--turbopack` to ignore it, or keep Webpack with `--webpack` ✅[^upgrade-16] |
| Bundler config | `experimental.turbopack` moves to the top-level `turbopack` key ✅[^upgrade-16] | Move the block; the `upgrade` codemod does it ✅[^upgrade-16] |
| React Compiler | `reactCompiler` is promoted from `experimental` to stable; it is not enabled by default ✅[^upgrade-16] | Optional: nothing changes unless the option is set |
| Proxy | The `middleware` filename is deprecated and renamed to `proxy`; the named export `middleware` is deprecated too ✅[^upgrade-16] | Rename the file to `proxy.ts` and the function to `proxy`, by hand or with the codemod ✅[^upgrade-16] |
| Proxy runtime | The `proxy` runtime is `nodejs` and cannot be configured; `edge` is not supported in `proxy` ✅[^upgrade-16] | To keep the `edge` runtime, keep using `middleware` ✅[^upgrade-16] |
| Config flags | Flags that contained `middleware` are renamed, for example `skipMiddlewareUrlNormalize` → `skipProxyUrlNormalize` ✅[^upgrade-16] | Rename them; the version 16 codemod updates these flags too ✅[^upgrade-16] |
| Request APIs | Synchronous access to `cookies`, `headers`, `draftMode`, `params` and `searchParams` is fully removed; version 15 had allowed it as temporary compatibility ✅[^upgrade-16] | `await` them; run the `next-async-request-api` codemod ✅[^upgrade-16] |
| Parallel routes | All parallel route slots require an explicit `default.js`; builds fail without them ✅[^upgrade-16] | Add a `default.js` that calls `notFound()` or returns `null` to keep the previous behaviour ✅[^upgrade-16] |
| Linting | The `next lint` command is removed, and `next build` no longer runs linting ✅[^upgrade-16] | Use Biome or ESLint directly ✅[^upgrade-16] |
| Runtime config | `serverRuntimeConfig` and `publicRuntimeConfig` are removed ✅[^upgrade-16] | Use environment variables instead ✅[^upgrade-16] |
| AMP | All AMP (Accelerated Mobile Pages) APIs and configuration are removed ✅[^upgrade-16] | Remove the `amp` configuration and `next/amp` usage ✅[^upgrade-16] |
| Images | `images.minimumCacheTTL` default: 60 seconds → 4 hours (14400 seconds) ✅[^upgrade-16] | Set a lower value, for example `60`, to get the previous behaviour ✅[^upgrade-16] |
| Images | `images.qualities` default: all qualities → only `[75]` ✅[^upgrade-16] | List every quality level the app uses in `images.qualities` ✅[^upgrade-16] |
| Images | `images.maximumRedirects` default: unlimited → 3 ✅[^upgrade-16] | Set the option if the image sources need another limit |
| Images | Optimizing images from local IP addresses is blocked by default ✅[^upgrade-16] | Set `images.dangerouslyAllowLocalIP` to `true` only for private networks ✅[^upgrade-16] |

## Lookup notes
- **"Automated" does not mean complete.** The Next.js 16 release post presents `npx @next/codemod@canary upgrade latest` as the automated upgrade CLI, and sends readers to the upgrade guide for cases where the codemod cannot fully migrate the code ✅[^blog-16]. The guide names one such case: the `upgrade` codemod does not run every migration codemod, so code with synchronous request API access also needs `next-async-request-api` ✅[^upgrade-16].
- **Maintenance LTS updates can break.** For Maintenance LTS versions, updates land as semver-minor releases even if they are breaking changes ✅[^support-policy]; "semver" is semantic versioning, the major.minor.patch numbering scheme.
- **Node.js "20+" versus 20.9.0.** The official Docker example's README lists Node.js 20+ as a prerequisite ✅[^docker-readme]; the upgrade guide's minimum, 20.9.0, governs ✅[^upgrade-16].
- **"The functionality remains the same."** The Proxy guide says this of the rename ✅[^proxy-guide]. It holds for the logic, not for the runtime row above.
- **Security floor on the old lines.** An app that stays on 15 for now should be at 15.2.3 or later, the release that fixes the middleware authorization bypass CVE-2025-29927 (CVE = Common Vulnerabilities and Exposures, the public catalog that numbers security flaws) ✅[^ghsa]; details in `nextjs/build-and-deployment/proxy.md`.
- **Where one team's upgrade hurt (Rank 4, one write-up).** A `webpack()` function in `next.config` is the main migration risk: common needs such as SVG loaders and aliases have Turbopack equivalents under the `turbopack` key, but plugins that hook into webpack internals do not ✅[^intersol]. With `next lint` gone, CI (continuous integration) has to call ESLint as a separate step, otherwise linting silently stops happening ✅[^intersol]. A `quality` prop that is not in `images.qualities` is coerced to the nearest allowed value ✅[^intersol].
- **React Compiler and build time.** Enabling `reactCompiler` raises compile times; the two official wordings are compared in `nextjs/build-and-deployment/build-and-config-reference.md`.

## Takeaways
- Run production on the latest Active or Maintenance LTS release, as the support policy encourages, and not on canary. [rule-candidate]
- Before upgrading to 16, raise Node.js to 20.9.0 or later in local, CI and container images, and TypeScript to 5.1.0 or later. [rule-candidate]
- Run the `upgrade` codemod, then the `next-async-request-api` codemod; the first does not include the second.
- After the upgrade, add an explicit lint step to CI and decide between porting the `webpack` config and pinning `--webpack`. [rule-candidate]
- Re-check image behaviour (cache lifetime, allowed qualities, redirects, local sources): four defaults changed without a compile error.

## Verification status
- Verified: 58 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/build-and-deployment/build-and-deployment-deep-dive.md` — the deep dive this doc was synthesized from.
- [proxy.js (file convention, v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: the `middleware-to-proxy` codemod. [^proxy-ref]
- [Proxy (Getting Started)](https://nextjs.org/docs/app/getting-started/proxy) — Next.js docs, 2026. Rank 1. Backs: the rename note. [^proxy-guide]
- [How to upgrade to version 16 (v16.5.2 docs source)](https://github.com/vercel/next.js/blob/v16.5.2/docs/01-app/02-guides/upgrading/version-16.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: requirements, Turbopack, React Compiler, proxy rename, removals, image defaults, codemods. [^upgrade-16]
- [Next.js 16](https://nextjs.org/blog/next-16) — Vercel (Next.js team), 2025. Rank 1. Backs: Lookup notes, the upgrade codemod as the automated path. [^blog-16]
- [Support Policy](https://nextjs.org/support-policy) — Next.js, 2026. Rank 1. Backs: canary, Active and Maintenance LTS, supported versions. [^support-policy]
- [Authorization Bypass in Next.js Middleware (GHSA-f82v-jwr5-mffw)](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw) — Vercel / Next.js, 2025. Rank 1. Backs: the fixed version on the 15.x line. [^ghsa]
- [with-docker README (v16.5.2)](https://github.com/vercel/next.js/blob/v16.5.2/examples/with-docker/README.md) — Vercel / Next.js, 2026. Rank 1. Backs: Node.js prerequisite of the example. [^docker-readme]
- [Next.js 16 in Production: What Actually Changed and How to Upgrade](https://www.intersol.si/articles/nextjs-16-in-production) — Intersol, 2026. Rank 4. Backs: upgrade risks seen in practice. [^intersol]

## Related
- `nextjs/build-and-deployment/build-and-config-reference.md` — bundler flags, the `reactCompiler` option, output modes and environment-variable rules.
- `nextjs/build-and-deployment/proxy.md` — what the renamed file does and why authorization must not rest on it.
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — running the upgraded app on one or several instances.
- `versioning/semantic-versioning.md` — major, minor and patch releases.
- `react/` — React itself.
