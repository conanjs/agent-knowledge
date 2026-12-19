# Plan: Next.js 16 metadata, images and fonts (run R9, T-33hcp5)

Written 2026-12-16 · Status: **awaiting V's approval** · Parent plan: `research/nextjs/research-plan.md` §9 (run R9)

## Question

How does a Next.js 16 App Router app declare metadata and serve images and fonts?

- **Metadata API:** the static `metadata` export, `generateMetadata`, how metadata is resolved and merged across layouts and the page, and streaming metadata (when metadata is and is not in the initial HTML `<head>`).
- **Metadata files:** `sitemap`, `robots`, `opengraph-image` / `twitter-image`, `icon`, `manifest`, and generated Open Graph (OG) images with `ImageResponse`.
- **`next/image`:** what it optimizes, `sizes`, `remotePatterns` / `localPatterns`, `qualities`, the defaults that changed in 16, and self-hosting the optimizer.
- **`next/font`:** Google and local fonts, self-hosting at build time, variable fonts, and where to load them.

Versions: Next.js 16.x is the Active LTS (long-term support) line; latest 16.5.2 (npm, 2026-12-15); React 19.3.1. Docs read at nextjs.org on 2026-12-16; the docs source at tag v16.5.2 in github.com/vercel/next.js carries the same text and is the fallback when a page saves little text.

## Sub-questions per profile

| Profile | What it must find |
|---|---|
| `taxonomy` | The official names, from Rank 1 or 3 sources, for: the metadata object and function (`metadata`, `generateMetadata`, the `parent` / `ResolvingMetadata` argument, `Viewport` / `generateViewport` if the docs separate them), each metadata file convention and its file names (`favicon`, `icon`, `apple-icon`, `manifest`, `opengraph-image`, `twitter-image`, `robots`, `sitemap`, the `.alt.txt` companions), `ImageResponse` and the module it comes from, the name of the streaming-metadata behaviour and its bot option; the `next/image` props and `images` config keys (`sizes`, `fill`, `quality`, the preload prop as named in 16, `placeholder`, `loader`, `unoptimized`, `remotePatterns`, `localPatterns`, `qualities`, `deviceSizes`, `imageSizes`, `formats`, `minimumCacheTTL`); the `next/font` modules and options (`next/font/google`, `next/font/local`, `subsets`, `weight`, `variable`, `display`, `preload`). Each term checked against the names `knowledge/nextjs/` already uses. |
| `ground-truth` | What the official reference says each piece does: the metadata fields and how values are merged (order from the root layout to the page, shallow or deep merge, which fields inherit, file-based metadata versus the config object), memoization of data shared by `generateMetadata` and the page, streaming metadata and which user agents get blocking metadata; what each metadata file must export or return and its limits (sizes, content types, `ImageResponse`'s supported CSS and bundle limit); `next/image`'s generated `srcset` with and without `sizes`, `width`/`height`/`fill` rules, the `images` config defaults at 16.5.2; `next/font`'s build-time download and self-hosting, variable fonts, `subsets` and preloading, the CSS variable pattern, where the font is loaded and what that scopes. |
| `practitioner` | How the Next.js docs' Getting Started pages and engineering teams set this up in practice: the recommended file layout for metadata and OG images, responsive images with `sizes`, remote image allow-lists, self-hosting the image optimizer (the `sharp` dependency, cache location, a custom `loader` or a CDN, `unoptimized`), loading fonts once in the root layout and wiring them to CSS or Tailwind through the CSS variable. |
| `pitfall` | The false belief, the harm of acting on it and what to do instead, from a source, for each of: "metadata in a page is always in the initial HTML head"; "`next/image` needs no `sizes` for responsive images"; "`next/font/google` fetches fonts from Google at run time"; "any remote image URL works by default". Plus what breaks after the 16 upgrade because an image default changed (a `quality` outside `images.qualities`, local images with query strings, local IP sources, redirects, the cache TTL, time to live). |

## Scope

Out of scope: `next/script` and third-party scripts (named with this gap in `learning-path.md`; it stays a gap), the Pages Router (`next/head`, `next/legacy/image`), Vercel-only image pricing and limits, internationalized metadata beyond what the `alternates` field needs, CSS and Tailwind setup beyond hooking a font's CSS variable, and the Edge versus Node.js runtime choice for `ImageResponse` beyond what its reference says.

Already in `knowledge/`, linked from `## Related` and not repeated (at most a one-line pointer):

- `knowledge/nextjs/versions-and-upgrade.md`: the four image defaults changed in 16 (`minimumCacheTTL`, `qualities`, `maximumRedirects`, `dangerouslyAllowLocalIP`) with what to do. This doc states them only in `## 5.` as reference values and points there for the upgrade steps.
- `knowledge/nextjs/rendering-and-routing/rendering-modes-and-streaming.md` and `knowledge/nextjs/data-and-caching/caching-layers.md`: bots that cannot handle streamed metadata are detected by user agent and get the page rendered dynamically; async `params` in the image metadata files.
- `knowledge/nextjs/rendering-and-routing/file-conventions-reference.md`: metadata files are special Route Handlers, static by default unless they use Request-time APIs; who receives `params`.
- `knowledge/nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`: `use cache` in `generateMetadata` and in a `sitemap` with `lastModified`.
- `knowledge/nextjs/build-and-deployment/proxy.md`: excluding `_next/image` from the Proxy `matcher`.
- `knowledge/nextjs/build-and-deployment/build-and-config-reference.md` and `build-outputs-and-self-hosting.md`: Image Optimization under static export, `cacheHandler` covering image optimization, the writable `.next` directory for optimized images in a container.
- `knowledge/nextjs/learning-path.md`: lists Image Optimization, Font Optimization and Metadata and OG images as not covered yet; the synthesis after this run updates it.

## Run settings

| Setting | Value |
|---|---|
| Doc `topic:` | `nextjs/metadata-and-assets` (folder exists with an index stub) |
| `MODE` | `full-verified` |
| `CAP` | 4 for `taxonomy`, `practitioner`, `pitfall`. **Proposed: 6 for `ground-truth`** (needs V's yes): its four seeds already fill a cap of 4, leaving no room for the `opengraph-image` / `ImageResponse` and `sitemap` / `robots` reference pages the question needs. Runs R1 to R7 raised the ground-truth cap the same way (`research-plan.md` §8). If V says no, ground-truth keeps 4 and the doc covers the metadata files only from the taxonomy page. |
| Rate limits | Workers back off on a rate limit instead of retrying hard (other sessions fetch at the same time); on a failed nextjs.org fetch they use the docs source at tag v16.5.2. |
| Probes | None planned: no harness runtime (`node24`, `python3`, `c`, `tsc`) runs a Next.js build. Behaviours no page settles go to the quick lab after the run (`research-plan.md` §9), not into this doc. |

Seeds (workers confirm each):

| Profile | Seeds |
|---|---|
| `taxonomy` | https://nextjs.org/docs/app/api-reference/file-conventions/metadata |
| `ground-truth` | https://nextjs.org/docs/app/getting-started/metadata-and-og-images · https://nextjs.org/docs/app/api-reference/functions/generate-metadata · https://nextjs.org/docs/app/api-reference/components/image · https://nextjs.org/docs/app/api-reference/components/font |
| `practitioner` | https://nextjs.org/docs/app/getting-started/images · https://nextjs.org/docs/app/getting-started/fonts |
| `pitfall` | https://nextjs.org/docs/app/guides/upgrading/version-16 (the changed image defaults and what breaks) |

## Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| Workers | taxonomy, practitioner, pitfall 3 × 135k; ground-truth at cap 6 about 180k | about 585k |
| Judge | about 80 claims × 2,600 per round; 1 to 3 rounds (R1 to R7: 1 to 3, most 2) | 208k to 624k, expected about 416k |
| Orchestrator | reading passages, writing, Stage 1, patches | about 200k |
| **Total** | | **about 1.2M (range 1.0M to 1.4M)**; R1 to R7 measured 0.71M to 1.03M, and the parent plan budgets 0.9M for R9 |
