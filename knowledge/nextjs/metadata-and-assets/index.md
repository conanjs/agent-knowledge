---
schema: topic-index/v1
kind: subtopic
topic: nextjs/metadata-and-assets
last-updated: 2026-12-16
---

# Next.js metadata and assets

How a Next.js 16 App Router app declares its `<head>` metadata and serves images and fonts: the `metadata` object and `generateMetadata` (evaluation order, shallow merging, `parent`, memoized data, streaming metadata and the HTML-limited bot list), the metadata files (app icons, Open Graph and Twitter images, `ImageResponse`, sitemaps), `next/image` (`sizes` and `srcset`, `remotePatterns` and `localPatterns`, `qualities`, the optimizer cache, self-hosting) and `next/font` (Google and local fonts, variable fonts, preloading, the CSS variable method). Written from research run `research/nextjs/metadata-and-assets-2026-12-16`. Not covered: `next/script`, the `robots` and `manifest` file references, `generateViewport` in detail, `generateImageMetadata`, and the Pages Router (`next/head`, `next/legacy/image`). The image defaults that changed in 16 are in `nextjs/versions-and-upgrade.md`.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [metadata-api-and-files.md](metadata-api-and-files.md) | concept | Static `metadata` versus `generateMetadata`, shallow merging across segments, `parent`, when tags are streamed into `<body>` and which bots get them in `<head>`, metadata files and OG image precedence, `ImageResponse`; the open conflict on static metadata streaming | verified |
| [images-and-fonts.md](images-and-fonts.md) | concept | How `next/image` builds `srcset` from `sizes`, checks patterns and qualities, picks a format and caches; self-hosting the optimizer; how `next/font` downloads, hosts and preloads fonts, variable and local fonts | verified |
| [metadata-images-and-fonts-reference.md](metadata-images-and-fonts-reference.md) | reference | Metadata exports, metadata file types, locations and limits, generated-file exports, sitemap fields, `ImageResponse` options, `next/image` props, `images` keys and defaults at 16.5.2, pattern wildcards, `next/font` options | verified |
| [metadata-and-assets-deep-dive.md](metadata-and-assets-deep-dive.md) | deep-dive | Metadata, images and fonts in Next.js 16 end to end, with four misconceptions and the losing sides of source conflicts; synthesized into the three docs above | verified |

## References
- [Next.js App Router documentation](https://nextjs.org/docs/app) — Vercel, living. Backs: subtopic scope.
- [generateMetadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata) — Vercel (Next.js docs), living. Backs: the Metadata API scope.
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Backs: the `next/image` scope.
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Backs: the `next/font` scope.
- `research/nextjs/metadata-and-assets-2026-12-16/` — the research run behind this subtopic: saved source pages, ledgers, verdicts and report.

## Related
- `nextjs/rendering-and-routing/` — how a route renders, which decides when metadata is resolved and whether it streams.
- `nextjs/data-and-caching/` — `use cache` in `generateMetadata` and sitemaps under Cache Components.
- `nextjs/build-and-deployment/` — self-hosting the image optimizer, static export with a custom loader, the Proxy `matcher`.
- `nextjs/versions-and-upgrade.md` — the image defaults changed in Next.js 16.
