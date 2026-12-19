---
schema: knowledge-doc/v1
type: reference
topic: nextjs/metadata-and-assets
status: verified
applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, metadata, metadata-files, sitemap, image-response, next-image, images-config, next-font, defaults]
derived-from: [nextjs/metadata-and-assets/metadata-and-assets-deep-dive.md]
ranked-sources: true
---

# Next.js metadata, image and font options

## Summary
**TL;DR:** Lookup tables for the App Router's metadata exports and metadata files (file types, locations, size limits, config exports), the `ImageResponse` options, the sitemap entry fields, the `next/image` props, the `images` keys of `next.config.js` with their defaults at 16.5.2, and the `next/font` options ✅[^gm][^img][^font].
**Use this when:** you need an exact file name, file type, limit, prop, config key, default value or allowed value.
**Not this doc:** how metadata is resolved, merged and streamed → `nextjs/metadata-and-assets/metadata-api-and-files.md`; how `next/image` and `next/font` work → `nextjs/metadata-and-assets/images-and-fonts.md`; what changed in 16 → `nextjs/versions-and-upgrade.md`.

## Scope
Next.js 16.x with the App Router, read on 2026-12-16 from the living docs on nextjs.org and from the docs source at tag v16.5.2. Not covered: the `robots` and `manifest` file references, `generateViewport` options, `generateImageMetadata`, `generateSitemaps` options, `next/script`, the Pages Router (`next/head`, `next/legacy/image`). Terms used in the tables:
- **Segment**: one folder level under `app/`, like one floor on the way to a room. Example: `app/blog/` in `app/blog/[slug]/page.js`.
- **Static file versus generated file**: a metadata file can be a plain asset (`icon.png`) or a `.js`, `.ts` or `.tsx` route whose default export produces it (`icon.tsx`) ✅[^meta-files][^og][^icons], like a printed sign versus a sign printed on demand.
- **Wildcards in image patterns**: `*` and `**` work like a file-system glob. Example: `hostname: '**.example.com'` matches any subdomain of `example.com`.
- Abbreviations: OG = Open Graph (the link-preview protocol); MIME = Multipurpose Internet Mail Extensions (the `image/png` style type names); TTL = time to live; CSS = Cascading Style Sheets; JSX = the HTML-like syntax of React components.

## Catalog
### Metadata exports (`layout.js`, `page.js`)

| Export or field | Rule |
|---|---|
| `metadata` | An object typed `Metadata`; Server Components only; not together with `generateMetadata` in one segment ✅[^gm] |
| `generateMetadata(props, parent)` | Returns a `Metadata` object; `props.params` holds the dynamic params from the root down to the segment, `props.searchParams` is only available in `page.js`, and `parent` is a promise of the parents' resolved metadata ✅[^gm] |
| `redirect()`, `notFound()` | Can be used inside `generateMetadata` ✅[^gm] |
| `title.template` | Applies to child segments; no effect in `page.js` ✅[^gm] |
| `title.default` | Fallback title for child segments that set none; required when a template is added ✅[^gm] |
| `metadataBase` | Typically set in the root `app/layout.js`; ignored for a field that gives an absolute URL ✅[^gm] |
| `other` | Custom tags; merged across segments by name, the later value winning ✅[^gm] |
| `themeColor`, `colorScheme`, viewport | Set through `viewport` or `generateViewport`; the metadata fields are deprecated ✅[^gm] |
| Always-present tags | `<meta charset="utf-8" />` and `<meta name="viewport" content="width=device-width, initial-scale=1" />` ✅[^guide-meta] |
| `htmlLimitedBots` (`next.config`) | A regular expression of `User-Agent` values that get metadata in `<head>` without streaming; overrides the default list; `/.*/` disables streaming metadata ✅[^gm] |

### Metadata files

| Convention | Static file types | Generated (`.js`, `.ts`, `.tsx`) | Where | Limits and companions |
|---|---|---|---|---|
| `favicon` | `.ico` ✅[^icons] | No, per the app-icons reference ✅[^icons] | Top level of `app/` only ✅[^icons] | — |
| `icon` | `.ico`, `.jpg`, `.jpeg`, `.png`, `.svg` ✅[^icons] | Yes ✅[^icons] | `app/**/*` ✅[^icons] | Numbered files (`icon1.png`, `icon2.png`) sort lexically ✅[^icons] |
| `apple-icon` | `.jpg`, `.jpeg`, `.png` ✅[^icons] | Yes ✅[^icons] | `app/**/*` ✅[^icons] | — |
| `opengraph-image` | `.jpg`, `.jpeg`, `.png`, `.gif` ✅[^og] | Yes ✅[^og] | Not in `[...slug]` or `[[...slug]]` ✅[^og] | At most 8MB, or the build fails; alt text in `opengraph-image.alt.txt` ✅[^og] |
| `twitter-image` | `.jpg`, `.jpeg`, `.png`, `.gif` ✅[^og] | Yes ✅[^og] | Not in `[...slug]` or `[[...slug]]` ✅[^og] | At most 5MB, or the build fails; alt text in `twitter-image.alt.txt` ✅[^og] |
| `sitemap` | `sitemap.xml` ✅[^meta-files] | `sitemap.js`, `sitemap.ts` ✅[^sitemap] | Nested in several segments for several sitemaps, for example `app/sitemap.xml` and `app/products/sitemap.xml` ✅[^sitemap] | — |

### Exports of a generated metadata file

| File | Default export returns | Optional config exports | Built when |
|---|---|---|---|
| `icon`, `apple-icon` | `Blob`, `ArrayBuffer`, `TypedArray`, `DataView`, `ReadableStream` or `Response` ✅[^icons] | `size` (`{ width, height }`), `contentType` (an image MIME type) ✅[^icons] | By default at build time and cached, unless it uses request-time APIs or uncached data ✅[^icons] |
| `opengraph-image`, `twitter-image` | A `Response` ✅[^og] | `alt`, `size`, `contentType` ✅[^og] | By default at build time and cached, unless it uses request-time APIs or uncached data ✅[^og] |
| `sitemap` | An array of sitemap entries (next table) ✅[^sitemap] | — | — |

### Sitemap entry fields (`MetadataRoute.Sitemap`)

| Field | Required | Values |
|---|---|---|
| `url` | Yes | A string ✅[^sitemap] |
| `lastModified` | No | A string or a `Date` ✅[^sitemap] |
| `changeFrequency` | No | `'always'`, `'hourly'`, `'daily'`, `'weekly'`, `'monthly'`, `'yearly'`, `'never'` ✅[^sitemap] |
| `priority` | No | A number ✅[^sitemap] |
| `alternates.languages` | No | Language-specific URLs ✅[^sitemap] |
| `images`, `videos` | No | A list of image URLs; a list of video objects ✅[^sitemap] |

Output: one `<url>` element per entry, with `<loc>`, `<lastmod>`, `<changefreq>` and `<priority>` children, at `/sitemap.xml` ✅[^sitemap].

### `ImageResponse` (`next/og`)

| Option | Default | Allowed values or rule |
|---|---|---|
| `width`, `height` | `1200`, `630` ✅[^imgresp] | Numbers |
| `emoji` | `'twemoji'` ✅[^imgresp] | `'twemoji'`, `'blobmoji'`, `'noto'`, `'openmoji'` ✅[^imgresp] |
| `fonts` | — | `{ name, data: ArrayBuffer, weight, style: 'normal' \| 'italic' }[]`; only `ttf`, `otf` and `woff`, with `ttf` or `otf` preferred for parsing speed ✅[^imgresp] |
| `debug` | `false` ✅[^imgresp] | Boolean |
| `renderer` | `'resvg'` ✅[^imgresp] | `'sharp'` only in the Node.js runtime with the `sharp` package installed, falling back to `resvg` otherwise; the Edge runtime always uses `resvg`; not for user-controlled image sources ✅[^imgresp] |
| `status`, `statusText`, `headers` | `status` 200 ✅[^imgresp] | Passed to the HTTP response ✅[^imgresp] |
| Bundle size | — | At most 500KB, counting JSX, CSS, fonts, images and other assets ✅[^imgresp] |

### `next/image` props

| Prop | Default | Rule |
|---|---|---|
| `src` | Required ✅[^img] | An internal path, an absolute external URL (must match `remotePatterns`) or a static import ✅[^img] |
| `alt` | Required ✅[^img] | `alt=""` for a purely decorative image ✅[^img] |
| `width`, `height` | — | Intrinsic size in pixels; both required unless statically imported or `fill` ✅[^img] |
| `fill` | — | Expands to the parent, which must be positioned `relative`, `fixed` or `absolute` ✅[^img] |
| `sizes` | — | Should be used with `fill` or CSS-responsive images; without it the browser assumes `100vw` ✅[^img] |
| `quality` | `75` ✅[^img] | Integer 1 to 100; coerced to the closest entry of `qualities` ✅[^img] |
| `preload` | `false` ✅[^img] | `true` inserts a `<link>` in `<head>`; sets no fetch priority ✅[^img] |
| `priority` | — | Deprecated from Next.js 16; use `preload`, or `loading="eager"` to only disable lazy loading ✅[^img] |
| `loading` | `'lazy'` ✅[^img] | `'eager'` loads immediately, regardless of position ✅[^img] |
| `placeholder` | `'empty'` ✅[^img] | `'blur'` must be used with `blurDataURL`, or a `data:image/...` URL ✅[^img] |
| `blurDataURL` | — | Added automatically for a static import of a non-animated jpg, png, webp or avif; otherwise supplied by hand ✅[^img] |
| `unoptimized` | `false` ✅[^img] | `true` serves the source as-is; also settable for all images with `images.unoptimized` ✅[^img] |
| `loader` | — | A function `({ src, width, quality }) => url`; `images.loaderFile` sets one for every image ✅[^img] |

### `images` keys in `next.config.js` (defaults at 16.5.2)

| Key | Effect | Default |
|---|---|---|
| `remotePatterns` | Allowed external URLs; anything else gets 400 Bad Request ✅[^img] | — |
| `localPatterns` | Allowed local paths; anything else gets 400 Bad Request ✅[^img] | — |
| `qualities` | Allowed `quality` values; a direct request with another value gets 400 ✅[^img] | `[75]` ✅[^img] |
| `formats` | Output formats; the first one matching the `Accept` header is used ✅[^img] | `['image/webp']` ✅[^img] |
| `deviceSizes` | Widths used with `sizes`, or with `fill` without `sizes` ✅[^img] | `[640, 750, 828, 1080, 1200, 1920, 2048, 3840]` ✅[^img] |
| `imageSizes` | Widths added to `deviceSizes` for images with `sizes`; should all be smaller than the smallest device size ✅[^img] | `[32, 48, 64, 96, 128, 256, 384]` ✅[^img] |
| `minimumCacheTTL` | Lower bound, in seconds, of the optimized image's max age ✅[^img] | `14400` (4 hours) ✅[^img] |
| `maximumRedirects` | Redirects followed when fetching a source; `0` disables them ✅[^img] | `3` ✅[^img] |
| `maximumResponseBody` | Largest source image fetched ✅[^img] | 50 MB ✅[^img] |
| `dangerouslyAllowLocalIP` | Allows optimizing images from local IP addresses, for private networks only ✅[^img] | `false` ✅[^img] |
| `path` | URL prefix that `next/image` writes into `src`; does not move the endpoint ✅[^img] | `/_next/image` ✅[^img] |
| `loader`, `loaderFile` | A custom loader for every image; the security keys above do not apply to it ✅[^img] | The built-in optimizer |

### Pattern matching in `remotePatterns` and `localPatterns`

| Rule | Detail |
|---|---|
| `*` in `hostname` or `pathname` | One subdomain or one path segment ✅[^img] |
| `**` in `hostname` or `pathname` | Any number of leading subdomains or trailing path segments; not in the middle ✅[^img] |
| An omitted `protocol`, `port`, `pathname` or `search` | Implies `**`, which is not recommended ✅[^img] |
| `search` | Must match the query string exactly when set ✅[^img] |
| A redirect from an allowed remote image | Followed without checking `remotePatterns` again ✅[^img] |

### `next/font` options

| Option | `next/font/google` | `next/font/local` | Default or rule |
|---|---|---|---|
| `src` | — | Required ✅[^font] | A path, or an array of `{ path, weight?, style? }`, relative to the directory where the loader is called ✅[^font] |
| `weight` | Yes | Yes | Required if the font is not variable; a range such as `'100 900'` for a variable font ✅[^font] |
| `style` | Yes | Yes | `'normal'` by default ✅[^font] |
| `subsets` | Yes | — | Subsets to preload with a `<link>` when `preload` is `true` ✅[^font] |
| `axes` | Yes | — | Extra variable axes; only the weight axis by default ✅[^font] |
| `display` | Yes | Yes | `'auto'`, `'block'`, `'swap'`, `'fallback'`, `'optional'`; default `'swap'` ✅[^font] |
| `preload` | Yes | Yes | Default `true` ✅[^font] |
| `fallback` | Yes | Yes | Fallback fonts, no default ✅[^font] |
| `adjustFontFallback` | Boolean, default `true` ✅[^font] | `'Arial'`, `'Times New Roman'` or `false`, default `'Arial'` ✅[^font] | An automatic fallback font to reduce Cumulative Layout Shift ✅[^font] |
| `variable` | Yes | Yes | CSS variable name for the CSS variable method ✅[^font] |

A loaded font object exposes `className`, a `style` object and, with `variable`, a `.variable` class name that declares the CSS variable ✅[^font].

## Lookup notes
- **"`qualities` is required" versus a default.** A DEV Community post (Rank 6) calls `qualities` a required config in 16 ✅[^devto]. The Image Component reference (Rank 1) says the field is required starting with Next.js 16 and also gives `[75]` as the default used when no configuration is provided ✅[^img]; read "required" as "list every value you use".
- **`images.domains`.** Deprecated; use `images.remotePatterns` ✅[^upgrade]. A Rank 4 blog post updated in April 2026 still shows it ✅[^debugbear].
- **`path` does not move the endpoint.** The server always serves the Image Optimization API at `/_next/image`, prefixed with `basePath` if one is set; with a custom `path`, something in front of Next.js must route that path there, or the requests return 404 ✅[^img].
- **Favicon by code.** The app-icons reference says a `favicon` cannot be generated by code ✅[^icons]; the metadata Getting Started guide says favicons can be, and links to that reference ✅[^guide-meta]. The table follows the reference.
- **Changed in 16.** The new defaults of `qualities`, `minimumCacheTTL` and `maximumRedirects`, and the local IP block, are in `nextjs/versions-and-upgrade.md`. Two more: a local `src` with a query string needs a `localPatterns` entry with `search`, and `16` was removed from the default `imageSizes` ✅[^upgrade].

## Takeaways
- Check a new metadata file's type and location against the Metadata files table before relying on it.
- Set `images.qualities`, `remotePatterns` and `localPatterns` explicitly in every app that uses `next/image`. [rule-candidate]
- Keep OG image files under 8MB and Twitter image files under 5MB; the build fails above that.

## Verification status
- Verified: 125 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/metadata-and-assets/metadata-and-assets-deep-dive.md` — the deep dive this doc was synthesized from.
- [generateMetadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata) — Vercel (Next.js docs), living. Rank 1. Backs: metadata exports, `htmlLimitedBots`. [^gm]
- [Metadata and OG images](https://nextjs.org/docs/app/getting-started/metadata-and-og-images) — Vercel (Next.js docs), living. Rank 1. Backs: always-present tags, favicon by code. [^guide-meta]
- [Metadata Files API Reference](https://nextjs.org/docs/app/api-reference/file-conventions/metadata) — Vercel (Next.js docs), living. Rank 1. Backs: static and generated files, `sitemap.xml`. [^meta-files]
- [opengraph-image and twitter-image (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/opengraph-image.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: OG and Twitter file types, limits, exports, catch-all rule. [^og]
- [favicon, icon, and apple-icon (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/app-icons.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: icon file types, locations, generated icons. [^icons]
- [sitemap.xml](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap) — Vercel (Next.js docs), living. Rank 1. Backs: sitemap fields, output, multiple sitemaps. [^sitemap]
- [ImageResponse](https://nextjs.org/docs/app/api-reference/functions/image-response) — Vercel (Next.js docs), living. Rank 1. Backs: options, defaults, renderers, limits. [^imgresp]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Rank 1. Backs: props, `images` keys and defaults, pattern rules. [^img]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: `next/font` options and defaults. [^font]
- [How to upgrade to version 16](https://nextjs.org/docs/app/guides/upgrading/version-16) — Vercel (Next.js docs), living. Rank 1. Backs: `images.domains`, local query strings, `imageSizes`. [^upgrade]
- [Next.js Image Optimization: The next/image Component](https://www.debugbear.com/blog/nextjs-image-optimization) — DebugBear, 2026. Rank 4. Backs: Lookup notes, `images.domains` still shown. [^debugbear]
- [Serving AI-Generated Images at Scale on Next.js: Formats, Cache and the App Router Traps](https://dev.to/casanovalabs/serving-ai-generated-images-at-scale-on-nextjs-formats-cache-and-the-app-router-traps-19c6) — CasaNova Labs on DEV Community, 2026. Rank 6. Backs: Lookup notes, "`qualities` is required". [^devto]

## Related
- `nextjs/metadata-and-assets/metadata-api-and-files.md` — how these exports and files are resolved and when the tags are sent.
- `nextjs/metadata-and-assets/images-and-fonts.md` — how the optimizer and the font loaders use these options.
- `nextjs/versions-and-upgrade.md` — the image defaults changed in 16.
- `nextjs/build-and-deployment/build-and-config-reference.md` — other `next.config` options.
