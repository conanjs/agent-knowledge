---
schema: deep-dive/v1
topic: nextjs/metadata-and-assets
status: verified
applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: nextjs/metadata-and-assets/metadata-api-and-files.md, on: 2026-12-16 }
  - { path: nextjs/metadata-and-assets/images-and-fonts.md, on: 2026-12-16 }
  - { path: nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md, on: 2026-12-16 }
tags: [nextjs, metadata, generate-metadata, streaming-metadata, html-limited-bots, opengraph-image, app-icons, sitemap, image-response, next-image, image-optimization, next-font, fonts]
ranked-sources: true
---

# Metadata, images and fonts in Next.js 16 (App Router)

## Summary

**TL;DR:** A Next.js 16 App Router app declares its `<head>` metadata in two ways: a `metadata` object or a `generateMetadata` function exported from a layout or page, and special metadata files (`favicon`, `icon`, `opengraph-image`, `sitemap` and others) placed in route folders. `next/image` serves resized and re-encoded images through `/_next/image`, only for sources you allow in `next.config.js`. `next/font` downloads Google fonts at build time and serves every font from your own domain. On dynamically rendered pages, metadata can be streamed into `<body>` unless the request comes from a bot on the HTML-limited list.
**Use this when:** you add titles, Open Graph (OG, the link-preview protocol social sites read) images, icons or a sitemap to an App Router app; you set up `next/image` (`sizes`, `remotePatterns`, `qualities`, caching) or `next/font`; or you debug metadata that lands in `<body>`, images that answer 400, or a build that fails while fetching a Google font.
**Depth:** the Metadata API (evaluation order, shallow merging, `parent`, memoized fetches, streaming metadata and the default bot list), the metadata files (app icons, OG and Twitter images, `ImageResponse`, sitemaps), `next/image` (props, how `srcset` is generated, the `images` config defaults at 16.5.2, the optimizer cache, self-hosting), `next/font` (Google and local fonts, options, the CSS variable method, where a font is preloaded), and four common misconceptions with their harm. Not covered: the `robots` and `manifest` file references, `generateViewport` in detail, `next/script`, the Pages Router.

## 1. Mental model

**The problem.** Every page needs tags in `<head>` that machines read (title, description, social preview image, icons) and assets that load fast without shifting the layout (images, fonts). Writing these by hand per page drifts out of date and is easy to get wrong.

**The thesis.** In the App Router you declare what you want and Next.js produces the HTML:

- Next.js resolves the metadata a layout or page exports and creates the relevant `<head>` tags for the page ✅[^gm].
- The Image component extends the HTML `<img>` element for automatic image optimization ✅[^img].
- `next/font` optimizes fonts and removes external network requests, with built-in self-hosting for any font file ✅[^font].

**Analogy.** Think of a building's directory signs. The lobby (the root layout) posts the defaults, each floor (a route segment) may post its own sign, and a visitor reads the most specific sign for the room they are in. Images work like a photo lab that prints each photo at the size you order, but only from negatives on an approved list. Fonts are packed into your own delivery at build time instead of being fetched from Google at the customer's door.

**Scope.** Next.js 16.x, App Router only. The Pages Router (`next/head`, `next/legacy/image`), `next/script`, Vercel image pricing, and the Edge versus Node.js runtime choice are out of scope.

## 2. Concept architecture

| Part | What it is | Where it lives |
|---|---|---|
| `metadata` object | Static metadata: an exported object typed `Metadata` | `layout.js` or `page.js` |
| `generateMetadata` | Dynamic metadata: a function returning a `Metadata` object; its second argument `parent` is typed `ResolvingMetadata` | `layout.js` or `page.js` |
| `viewport` / `generateViewport` | The separate export for `themeColor`, `colorScheme` and viewport settings | `layout.js` or `page.js` |
| Metadata files | `favicon` / `icon` / `apple-icon`, `manifest.json`, `opengraph-image` / `twitter-image`, `robots.txt`, `sitemap.xml` | route folders under `app/` |
| `ImageResponse` | A constructor that turns JSX and CSS into an image response | imported from `next/og` |
| Image component | `Image` from `next/image`, configured by the `images` key of `next.config.js` | any component |
| Image Optimization API | The server endpoint that resizes and re-encodes images | `/_next/image` |
| Font loaders | `next/font/google` (one function per Google font) and `next/font/local` (a `src` path) | usually the root layout or a font definitions file |

- The metadata file conventions are favicon, icon and apple-icon; `manifest.json`; `opengraph-image` and `twitter-image`; `robots.txt`; and `sitemap.xml`. Each can be a static file or a dynamic variant that uses code to generate the file (the app icons reference makes one exception, `favicon`, which cannot be generated by code: §5.2), and once a file is defined Next.js serves it (with hashes in production for caching) and updates the relevant head elements ✅[^meta-files].
- `themeColor`, `colorScheme` and viewport settings are configured through `viewport` or `generateViewport`; the corresponding metadata fields are deprecated ✅[^gm].

**How the parts relate.** The metadata object and the metadata files both feed the same `<head>`; which one wins for an image is a precedence rule (§3.3). `generateMetadata` can read the metadata already resolved by parent segments through `parent`. A generated metadata file such as `opengraph-image.tsx` usually returns an `ImageResponse`. `next/image` and `next/font` are independent of metadata: one points the browser at `/_next/image` URLs, the other emits `@font-face` rules and a class name.

## 3. How it works

### 3.1 Resolving the metadata of a route

1. Metadata is evaluated from the root segment down to the segment closest to the final `page.js`, and the metadata objects of all segments are shallowly merged in that order: a duplicate key is replaced, so a nested field such as `openGraph` or `robots` from an earlier segment is overwritten as a whole by the last segment that defines it. The `other` field is the exception: its custom tag names are merged across segments, the later value replacing the earlier one for the same name ✅[^gm].
2. Inside `generateMetadata`, `parent` is a promise of the resolved metadata from parent route segments; awaiting it lets the function extend parent values (the docs prepend a page image to the parent's `openGraph.images`) rather than replace them ✅[^gm].
3. Two tags are always added, even when a route defines no metadata: `<meta charset="utf-8" />` and `<meta name="viewport" content="width=device-width, initial-scale=1" />` ✅[^guide-meta].
4. **Shared data.** `fetch` requests inside `generateMetadata` are memoized automatically for the same data across `generateMetadata`, `generateStaticParams`, layouts, pages and Server Components, and React `cache` can be used if `fetch` is unavailable ✅[^gm] (§6.6 compares the Getting Started guide's example).

### 3.2 When metadata is in `<head>`: streaming metadata

1. Resolving `generateMetadata` is part of rendering the page. If the page can be prerendered and `generateMetadata` adds no dynamic behaviour, the metadata is included in the page's initial HTML; otherwise it can be streamed after the initial UI is sent ✅[^gm].
2. When streamed metadata resolves, its tags are appended to `<body>`; the docs state the team verified that bots that execute JavaScript and inspect the full DOM (for example Googlebot) interpret it correctly ✅[^gm].
3. For HTML-limited bots that cannot execute JavaScript (for example `facebookexternalhit`), Next.js waits for `generateMetadata` before starting the response, so the metadata is in `<head>`. It detects these bots from the `User-Agent` header; the `htmlLimitedBots` config option overrides the default list, `htmlLimitedBots: /.*/` disables streaming metadata completely, and overriding it could lead to longer response times ✅[^gm].
4. At v16.5.2 the default list is the case-insensitive regular expression `HTML_LIMITED_BOT_UA_RE`, which the source comment describes as the bots that get a blocking render because they might check for metadata in the `head` tag; its alternatives include `[\w-]-Google`, `Google-[\w-]`, `Chrome-Lighthouse`, `Bingbot`, `DuckDuckBot`, `baiduspider`, `yandex`, `applebot`, `facebookexternalhit`, `Twitterbot`, `LinkedInBot`, `Slackbot`, `Discordbot` and `WhatsApp` ✅[^bots].

With Cache Components enabled, `generateMetadata` that reads runtime data or fetches uncached data defers to request time, and the `use cache` fix is in [migrate-fetch-cache-to-use-cache.md](../data-and-caching/migrate-fetch-cache-to-use-cache.md).

### 3.3 Metadata files

- Special Route Handlers such as `sitemap.ts`, `opengraph-image.tsx` and `icon.tsx`, and the other metadata files, are cached by default ✅[^meta-files].
- **Which OG or Twitter image wins.** A page's explicit `openGraph.images` or `twitter.images` overrides the `opengraph-image` or `twitter-image` file, both in the same segment and inherited from parent segments; a page's colocated image file can replace images configured by a layout in the same or a parent segment, which applies when the page omits the corresponding `images` property ✅[^og]. Between files, the more specific image deeper in the folder structure takes precedence over the ones above it ✅[^guide-meta].
- `ImageResponse` converts HTML and CSS into PNG using `@vercel/og`, Satori and Resvg; only flexbox and a subset of CSS properties are supported, and advanced layouts such as `display: grid` will not work ✅[^imgresp].

### 3.4 How `next/image` chooses and serves an image

1. **`srcset` generation** depends on `sizes`. If `sizes` is missing, the browser assumes the image is as wide as the viewport (`100vw`), which can cause unnecessarily large downloads. Without `sizes`, an image with a `width` gets a limited `srcset` (for example 1x, 2x) and a `fill` image gets one from `deviceSizes` only; with `sizes`, Next.js generates a full `srcset` (for example 640w, 750w) ✅[^img].
2. **Quality.** A `quality` prop outside the configured `qualities` is coerced to the closest allowed entry (with `[50, 75, 100]`, 80 is served as 75), and a direct request to the optimization endpoint with a quality not in the list gets 400 Bad Request ✅[^img].
3. **Fetching the source.** The default loader does not forward headers when fetching the `src` image; for a `src` that needs authentication, the reference suggests `unoptimized` ✅[^img].
4. **Cache.** The optimized image's max age is the larger of `minimumCacheTTL` and the upstream image's `Cache-Control`; there is no mechanism to invalidate the cache at this time, so the reference says it is best to keep `minimumCacheTTL` low; otherwise you may need to manually change the `src` prop or delete the cached file under `<distDir>/cache/images` ✅[^img].
5. **Custom loaders.** Most `images` options configure the built-in optimizer and do not apply to a custom loader, including the security options `remotePatterns`, `localPatterns` and `dangerouslyAllowLocalIP`; the loader has to implement similar protections ✅[^img].

### 3.5 How `next/font` loads a font

1. For Google Fonts, the CSS and font files are downloaded at build time and self-hosted with the rest of the static assets, and the browser sends no requests to Google ✅[^font].
2. Each call to a font function hosts one instance of that font, so a font used in several places should be loaded once (a font definitions file) and imported where needed ✅[^font].
3. A font is preloaded only on the routes tied to the file that calls it: a page's own route, every route wrapped by a layout, or every route for the root layout ✅[^font].
4. Fonts are scoped to the component they are used in, and applying one to the whole app means adding it to the root layout ✅[^guide-font].

## 4. Worked examples

### 4.1 Merging and inheriting metadata

`app/layout.js` sets `title: 'Acme'` and `openGraph: { title: 'Acme', description: 'Acme is a...' }`. If `app/blog/page.js` sets `title: 'Blog'` and `openGraph: { title: 'Blog' }`, the output is `<title>Blog</title>` and `og:title` = `Blog` with no `og:description`, because the page's `openGraph` replaced the layout's whole object; if `app/about/page.js` sets only `title: 'About'`, the output is `<title>About</title>` plus the layout's `og:title` = `Acme` and `og:description`, because the page set no `openGraph` ✅[^gm].

### 4.2 A generated OG image and the tags it produces

Input: `app/about/opengraph-image.tsx` exports `alt = 'About Acme'`, `size = { width: 1200, height: 630 }` and `contentType = 'image/png'`, reads `assets/Inter-SemiBold.ttf` with `readFile`, and its default export returns `new ImageResponse(<div style={{ display: 'flex', fontSize: 128, … }}>About Acme</div>, { ...size, fonts: [{ name: 'Inter', data: interSemiBold, style: 'normal', weight: 400 }] })`. Output in `<head>`: `og:image` = `<generated>`, `og:image:alt` = `About Acme`, `og:image:type` = `image/png`, `og:image:width` = `1200`, `og:image:height` = `630` ✅[^og].

### 4.3 What `<Image src="/profile.jpg" />` renders

With no `sizes`, the output `<img>` gets `srcset="/_next/image?url=%2Fprofile.jpg&w=640&q=75 1x, /_next/image?url=%2Fprofile.jpg&w=828&q=75 2x"` and `src="/_next/image?url=%2Fprofile.jpg&w=828&q=75"` ✅[^img]: two candidate widths for pixel densities 1 and 2, at the default quality 75.

### 4.4 A responsive gallery (Vercel Academy lesson)

The lesson's `next.config.ts` allows `qualities: [75, 80, 85]`, a `remotePatterns` entry for `https` and the lesson's placeholder-image host, and `formats: ['image/avif', 'image/webp']`; its hero image uses `fill`, `preload`, `quality={85}` and `sizes="(max-width: 896px) 100vw, 896px"` inside an `aspect-video` wrapper, and its two-column gallery images use `fill`, `quality={80}` and `sizes="(max-width: 768px) 50vw, 400px"`. The lesson's expected result: the page source holds a `<link rel="preload" ...>` for the hero image, smaller images are fetched on mobile viewports, and images are served as `image/webp` or `image/avif` from `/_next/image` ✅[^academy-img].

### 4.5 Fonts through CSS variables

The font reference's CSS variable method: give `Inter` `variable: '--font-inter'` and `Roboto_Mono` `variable: '--font-roboto-mono'`, put both `.variable` class names on `<html>` in the root layout, then write `html { font-family: var(--font-inter); }` and `h1 { font-family: var(--font-roboto-mono); }` in the global CSS. Result: Inter is applied globally, and any `<h1>` tags are styled with Roboto Mono ✅[^font]. The Vercel Academy lesson does the same with Tailwind 4: it maps `--font-sans` to `var(--font-inter)` inside an `@theme inline` block of `globals.css`, so the `font-sans` utility uses the custom font ✅[^academy-font].

### 4.6 A sitemap from code

`app/sitemap.ts` default-exports a function typed `MetadataRoute.Sitemap` that returns entries such as `{ url: 'https://acme.com', lastModified: new Date(), changeFrequency: 'yearly', priority: 1 }`; the output at `/sitemap.xml` has one `<url>` element (`<loc>`, `<lastmod>`, `<changefreq>`, `<priority>`) per entry ✅[^sitemap].

## 5. Reference & invariants

### 5.1 Metadata API rules

- The `metadata` object and `generateMetadata` are only supported in Server Components, and a route segment cannot export both ✅[^gm].
- `title.template` applies to child segments, not the segment that defines it; `title.default` is required when you add a template, and a template in `page.js` has no effect ✅[^gm].
- `metadataBase` is typically set in the root `app/layout.js`; when a field provides an absolute URL, `metadataBase` is ignored ✅[^gm].

### 5.2 Metadata files

- **App icons.** `favicon` is an `.ico` file and can only be in the top level of `app/`; `icon` accepts `.ico`, `.jpg`, `.jpeg`, `.png` and `.svg`, and `apple-icon` `.jpg`, `.jpeg` and `.png`, both anywhere in `app/**/*`; a favicon cannot be generated by code (use `icon` or a `favicon.ico` file) ✅[^icons].
- A generated `icon` or `apple-icon` (`.js`, `.ts`, `.tsx`) default-exports a function that should return a `Blob`, `ArrayBuffer`, `TypedArray`, `DataView`, `ReadableStream` or `Response` (`ImageResponse` satisfies this), and may export `size` and `contentType` ✅[^icons].
- **OG and Twitter images.** Static files are `.jpg`, `.jpeg`, `.png` or `.gif`, with alt text in `opengraph-image.alt.txt` / `twitter-image.alt.txt`; generated ones are `.js`, `.ts` or `.tsx` routes whose default export should return a `Response`, and they may export `alt`, `size` and `contentType` ✅[^og].
- The `twitter-image` file must not exceed 5MB and the `opengraph-image` file 8MB; if a file exceeds these limits, the build fails ✅[^og].
- `opengraph-image` and `twitter-image` files cannot be placed inside a catch-all (`[...slug]`) or optional catch-all (`[[...slug]]`) segment; Next.js reports an error ✅[^og].
- **Sitemap.** The default export should return an array of entries with a required `url` and optional `lastModified`, `changeFrequency` (`always` to `never`), `priority`, `alternates.languages`, `images` and `videos` ✅[^sitemap].

### 5.3 `ImageResponse`

- `new ImageResponse(element, options)` from `next/og`; options and defaults: `width` 1200, `height` 630, `emoji` `'twemoji'`, `fonts`, `debug` `false`, `renderer` `'resvg'`, and for the HTTP response `status` 200, `statusText` and `headers` ✅[^imgresp].
- The `sharp` renderer works only in the Node.js runtime with the `sharp` package installed and falls back to `resvg` otherwise; the Edge runtime always uses `resvg`; do not use `sharp` when image sources are user-controlled ✅[^imgresp].
- Maximum bundle size 500KB, counting JSX, CSS, fonts, images and other assets; only `ttf`, `otf` and `woff` fonts are supported, with `ttf` or `otf` preferred for parsing speed ✅[^imgresp].

### 5.4 `next/image` props

- `src` and `alt` are required ✅[^img].
- You must set both `width` and `height` unless the image is statically imported or has `fill`; they give the intrinsic size used for the aspect ratio, CSS controls the rendered size, and with `fill` the parent element must have `position` `relative`, `fixed` or `absolute` ✅[^img].
- `quality` is an integer from 1 to 100, default 75 ✅[^img].
- `preload` (default `false`) inserts a `<link>` in `<head>` and does not set a fetch priority; from Next.js 16, `priority` is deprecated in favour of `preload`, or `loading="eager"` when you only need to disable lazy loading; `loading` defaults to `lazy` ✅[^img].
- `placeholder="blur"` must be used with `blurDataURL`, which is added automatically for a static import of a jpg, png, webp or avif file that is not animated ✅[^img].

### 5.5 `images` config defaults (16.5.2)

| Key | Default | Notes |
|---|---|---|
| `deviceSizes` | `[640, 750, 828, 1080, 1200, 1920, 2048, 3840]` | used with `sizes`, or `fill` without `sizes` |
| `imageSizes` | `[32, 48, 64, 96, 128, 256, 384]` | concatenated with `deviceSizes`; only for images with `sizes` |
| `qualities` | `[75]` | the reference says the field is required starting with Next.js 16 |
| `formats` | `['image/webp']` | the first configured format matching the `Accept` header wins |
| `minimumCacheTTL` | `14400` (4 hours) | seconds |
| `maximumRedirects` | `3` | `0` disables following redirects |
| `maximumResponseBody` | 50 MB | largest source image fetched |
| `dangerouslyAllowLocalIP` | `false` | `true` only for private networks |
| `path` | `/_next/image` | the server always serves the API at `/_next/image`, prefixed with `basePath` if you set one |

- The defaults and notes in this table are the Image Component reference's ✅[^img]. Which of them changed in 16, and the upgrade steps, are in [versions-and-upgrade.md](../versions-and-upgrade.md).
- `localPatterns` and `remotePatterns` allow only matching local paths or external images; any other path, or any other protocol, hostname, port or path for a remote image, gets 400 Bad Request ✅[^img].
- In `hostname` and `pathname`, `*` matches one path segment or subdomain and `**` any number of trailing segments or leading subdomains (not in the middle); omitting `protocol`, `port`, `pathname` or `search` implies `**`, which is not recommended; and an allowed remote image that redirects is followed without checking `remotePatterns` again ✅[^img].
- If you self-host with a proxy or CDN (content delivery network) in front of Next.js, it must forward the `Accept` header ✅[^img].

### 5.6 `next/font` options

| Option | Loader | Default / rule |
|---|---|---|
| `src` | local | required; a path or an array of `{ path, weight?, style? }`, relative to the directory where the loader is called |
| `weight` | both | required if the font is not variable; a range such as `'100 900'` for a variable font |
| `subsets` | google | subsets to preload; they get a preload `<link>` in `<head>` when `preload` is `true` |
| `axes` | google | extra variable axes; only the weight axis by default |
| `display` | both | `'auto'`, `'block'`, `'swap'`, `'fallback'` or `'optional'`; default `'swap'` |
| `preload` | both | default `true` |
| `variable` | both | the CSS variable name for the CSS variable method |
| `adjustFontFallback` | both | google: `true`; local: `'Arial'` |

- The defaults and rules in this table are the Font Module reference's ✅[^font].
- Google Fonts are subset automatically, and failing to specify any subsets while `preload` is `true` results in a warning ✅[^font].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "metadata exported by a page is always in the initial HTML `<head>`"

**Wrong.** Metadata is included in the initial HTML if the page can be prerendered and `generateMetadata` adds no dynamic behaviour; otherwise it can be streamed after the initial UI, with its tags appended to `<body>`, except for HTML-limited bots, for which Next.js waits and puts it in `<head>` ✅[^gm].
**Harm.** In an issue opened against v15.3.1, a Next.js contributor said it seems that Lighthouse explicitly checks for metadata in `head` and, since it runs with the regular browser user agent, was not detected as a bot ✅[^issue-79313]. In the same thread, one user with `generateMetadata` plus `loading.tsx` reported that Google Search Console found no canonical tag and that impressions dropped, and another that Chrome did not seem to detect a `manifest` link streamed into `<body>`, so they hard-coded it in `<head>` ✅[^issue-79313]. These are user reports; the docs state that JavaScript-executing bots such as Googlebot read streamed metadata correctly (§3.2).
**Instead.** Keep pages that need head metadata prerenderable (§3.2). Users in the thread report two other fixes: `htmlLimitedBots: /.*/` in `next.config.ts`, and `export const dynamic = 'force-static'` when all the data the metadata needs exists at build time ✅[^issue-79313]; the first can lengthen response times (§3.2).

At v16.5.2 the default bot list contains `Chrome-Lighthouse` (§3.2), so the 2025 comment that Lighthouse is not detected may not describe 16.5.2; how Lighthouse identifies itself in its `User-Agent` was not checked here.

⚖️ open conflict: does a static `metadata` object (no `generateMetadata`) ever stream into `<body>`? A Next.js team member wrote that, as far as they knew ("afaik"), metadata resolving without network requests should not be streamed ✅[^issue-79313] (Rank 6). A user reported static metadata objects in `<body>` on full reload in production on 15.5.3, and in `<head>` after a soft navigation ✅[^issue-79313] (Rank 6). The Rank 1 docs tie streaming to whether the page can be prerendered, not to the metadata's form, and do not settle the case.

Lab observation since (next 16.5.2, `next start`: a static `metadata` page had its `<title>` in `<head>`; a 500 ms `generateMetadata` page had it in `<body>` for a browser and a Googlebot user agent, and in `<head>` for `facebookexternalhit`): see [metadata-api-and-files.md](metadata-api-and-files.md), Edge cases, and `research/nextjs/lab-gaps-2026-12-16/README.md`, run E.

### 6.2 Misconception: "`next/image` needs no `sizes` for responsive images"

**Wrong.** The reference says `sizes` should be used when the image uses `fill` or CSS makes it responsive; without it the browser assumes `100vw` and Next.js builds only a limited or `deviceSizes`-only `srcset` (§3.4) ✅[^img].
**Harm.** The browser can download a much larger image than needed, especially on mobile, while the image may still work visually ✅[^debugbear].
**Instead.** Give `sizes` the width the image takes at each breakpoint; the reference's example is a `fill` image with `sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"` ✅[^img]. §4.4 shows a two-column gallery.

### 6.3 Misconception: "`next/font/google` fetches the font from Google at run time"

**Wrong.** The CSS and font files are downloaded at build time and self-hosted with the other static assets; the browser sends no requests to Google (§3.5) ✅[^font].
**Harm.** The download happens in `next build`: a build environment without Internet access fails with `Failed to fetch font "Inter"` (reported on Next.js 14.2.5). The reporter's workaround is to add the font files to the project, at the cost of updating them by hand when the upstream font changes ✅[^disc-68907].
**Instead.** For builds without Internet access, load font files kept in the project with `next/font/local`, which resolves `src` relative to the file that calls it and accepts fonts stored anywhere in the project, including `public` or inside `app` ✅[^guide-font].

### 6.4 Misconception: "any remote image URL works in `next/image` by default"

**Wrong.** An absolute external `src` must be configured with `remotePatterns`, and the optimizer answers 400 Bad Request for any protocol, hostname, port or path that matches no pattern (§5.5); the opposite mistake, a pattern that leaves out `protocol`, `port`, `pathname` or `search`, implies `**` for them and may allow malicious actors to optimize URLs you did not intend ✅[^img].
**Harm.** Each remote image from an unlisted host fails with that 400 instead of rendering, and an over-broad pattern opens the optimizer to URLs you never meant to serve.
**Instead.** Define the allowed URL patterns as specifically as possible; the Getting Started example allows only one S3 bucket path, with `protocol`, `hostname`, `port`, `pathname` and `search` all set ✅[^guide-img].

### 6.5 What breaks after upgrading to 16 because an image default changed

The upgrade guide lists these as breaking changes. The new defaults of `qualities`, `minimumCacheTTL` and `maximumRedirects` and the local IP block, with their fixes, are in [versions-and-upgrade.md](../versions-and-upgrade.md); the other two, the `localPatterns` entry with `search` for a local `src` with a query string and `16` removed from `imageSizes`, are in the Lookup notes of [metadata-images-and-fonts-reference.md](metadata-images-and-fonts-reference.md), and the first is also an Edge cases row of [images-and-fonts.md](images-and-fonts.md):

- A local `src` with a query string (`/assets/photo?v=1`) now needs a matching `images.localPatterns` entry with `search`, to prevent enumeration attacks ✅[^upgrade].
- With `qualities` now `[75]`, direct `/_next/image` requests with an unsupported `q` return 400; and since local IP optimization is blocked by default, a server in a VPC (virtual private cloud) with split-horizon DNS can get 400 Bad Request, for which `dangerouslyAllowLocalIP: true` is meant only for private networks, once you understand the SSRF (server-side request forgery) risk ✅[^upgrade].
- The other changed defaults are `maximumRedirects` (unlimited to 3), `minimumCacheTTL` (60 seconds to 4 hours) and `imageSizes` (16 removed).

### 6.6 Losing sides of conflicts

- **`images.domains`.** A Rank 4 blog post (updated April 2026) shows allowing hosts with `images.domains` ✅[^debugbear]. The 16 upgrade guide (Rank 1) says `images.domains` is deprecated and to use `images.remotePatterns` instead for improved security ✅[^upgrade]. Use `remotePatterns`.
- **Host-only `remotePatterns`.** The Vercel Academy solution (Rank 1) allows its placeholder-image host by `protocol` and `hostname` only and shows a `**.example.com` subdomain wildcard ✅[^academy-img]. It works, but by the reference (Rank 1) the omitted `pathname` and `search` imply `**`, which is not recommended (§5.5), and the Getting Started page asks for patterns as specific as possible.
- **"`qualities` is required."** A post on DEV Community (Rank 6) calls `qualities` a required config in 16 ✅[^devto]. The reference (Rank 1) also says the field is required starting with Next.js 16, but gives `[75]` as the default used when no configuration is provided (§5.5), and the upgrade guide calls it a changed default.
- **Memoizing shared data.** The Getting Started guide wraps a fetcher in React `cache`, while the `generateMetadata` reference says `fetch` is memoized automatically and `cache` is for when `fetch` is unavailable (§3.1). Both are Rank 1 and consistent: the guide's example is a database query, not `fetch`.
- **Generating a favicon by code.** The metadata Getting Started guide (Rank 1) says you can also programmatically generate favicons using code, and sends readers to the favicon docs for more information ✅[^guide-meta]. The app-icons reference at v16.5.2 (Rank 1) says you cannot generate a `favicon` icon, and to use `icon` or a `favicon.ico` file instead ✅[^icons]. This doc follows the reference, the page the guide points to (§5.2).

### 6.7 Trade-offs

- **`preload` or `loading="eager"`.** `preload` suits one known LCP (Largest Contentful Paint) image such as a hero image, not several images that could each be the LCP element, nor an image that uses `loading`; in most cases the reference says to use `loading="eager"` for an above-the-fold image and add `fetchPriority="high"` to prioritize it over other images ✅[^img].
- **Long or short image TTL (time to live).** Raising `minimumCacheTTL` reduces revalidations and potentially cost, but since there is no way to invalidate the cache the reference says it is best kept low; in many cases a static image import is better, because it hashes the file contents and gets a long-lived immutable `Cache-Control` header ✅[^img].
- **AVIF or WebP.** AVIF generally takes 50% longer to encode but compresses 20% smaller than WebP, each format is cached separately, and the reference still recommends WebP for most use cases ✅[^img].
- **Self-hosting the optimizer.** Image Optimization works with zero configuration under `next start`, a separate service can be plugged in through an image loader, and Image Optimization can be used with a static export by defining a custom image loader; on glibc-based Linux it may need extra configuration to avoid excessive memory use ✅[^selfhost]. Container and cache-handler details are in [build-outputs-and-self-hosting.md](../build-and-deployment/build-outputs-and-self-hosting.md).
- **`sharp` on install.** Lab observation (`npm install next@16.5.2` put `sharp` 0.35.6 in `node_modules` as an optional dependency of `next`): see [images-and-fonts.md](images-and-fonts.md), Edge cases, and `research/nextjs/lab-gaps-2026-12-16/README.md`, run E.

## References

- [generateMetadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata) — Vercel (Next.js docs), living. Rank 1. Backs: §1–§6 Metadata API, merging, streaming metadata, `htmlLimitedBots`, Cache Components. [^gm]
- [Metadata and OG images](https://nextjs.org/docs/app/getting-started/metadata-and-og-images) — Vercel (Next.js docs), living. Rank 1. Backs: default tags, OG file precedence, §6.6 favicon by code. [^guide-meta]
- [Metadata Files API Reference](https://nextjs.org/docs/app/api-reference/file-conventions/metadata) — Vercel (Next.js docs), living. Rank 1. Backs: the list of metadata file conventions, static and dynamic forms, how files are served. [^meta-files]
- [opengraph-image and twitter-image (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/opengraph-image.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: image precedence, file types, size limits, config exports, catch-all rule, §4.2 example. [^og]
- [favicon, icon, and apple-icon (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/app-icons.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: app icon file types, locations, generated icons, caching. [^icons]
- [sitemap.xml](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap) — Vercel (Next.js docs), living. Rank 1. Backs: sitemap from code, entry fields, multiple sitemaps. [^sitemap]
- [ImageResponse](https://nextjs.org/docs/app/api-reference/functions/image-response) — Vercel (Next.js docs), living. Rank 1. Backs: options and defaults, renderers, CSS support, bundle and font limits. [^imgresp]
- [html-bots.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/shared/lib/router/utils/html-bots.ts) — Vercel / Next.js source, 2026. Rank 1. Backs: the default HTML-limited bot regex. [^bots]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Rank 1. Backs: `next/image` props, `srcset` generation, `images` config defaults, cache, custom loaders. [^img]
- [Image Optimization (Getting Started)](https://nextjs.org/docs/app/getting-started/images) — Vercel (Next.js docs), living. Rank 1. Backs: remote images and the narrow `remotePatterns` advice. [^guide-img]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: `next/font` options, build-time download, preloading, CSS variable method. [^font]
- [Font Optimization (Getting Started)](https://nextjs.org/docs/app/getting-started/fonts) — Vercel (Next.js docs), living. Rank 1. Backs: self-hosted Google fonts, local fonts, font scope. [^guide-font]
- [How to self-host your Next.js application](https://nextjs.org/docs/app/guides/self-hosting) — Vercel (Next.js docs), living. Rank 1. Backs: self-hosted Image Optimization. [^selfhost]
- [How to upgrade to version 16](https://nextjs.org/docs/app/guides/upgrading/version-16) — Vercel (Next.js docs), living. Rank 1. Backs: image defaults changed in 16, `images.domains` deprecation. [^upgrade]
- [Images (next/image)](https://vercel.com/academy/nextjs-foundations/images-next-image) — Vercel Academy, living. Rank 1. Backs: §4.4 gallery example, §6.6 host-only pattern. [^academy-img]
- [Fonts (next/font)](https://vercel.com/academy/nextjs-foundations/fonts-with-next-font) — Vercel Academy, living. Rank 1. Backs: §4.5 Tailwind 4 font wiring. [^academy-font]
- [Next.js Image Optimization: The next/image Component](https://www.debugbear.com/blog/nextjs-image-optimization) — DebugBear, 2026. Rank 4. Backs: §6.2 cost of a missing `sizes`, §6.6 `images.domains`. [^debugbear]
- [Metadata renders inside `<body>` instead of `<head>` after Next.js v15.3.1 (issue #79313)](https://github.com/vercel/next.js/issues/79313) — vercel/next.js issue thread, 2025. Rank 6. Backs: §6.1 reports and workarounds. [^issue-79313]
- [Next.js downloads from fonts.googleapis.com during build (discussion #68907)](https://github.com/vercel/next.js/discussions/68907) — vercel/next.js discussion, 2024. Rank 6. Backs: §6.3 offline build failure. [^disc-68907]
- [Serving AI-Generated Images at Scale on Next.js: Formats, Cache and the App Router Traps](https://dev.to/casanovalabs/serving-ai-generated-images-at-scale-on-nextjs-formats-cache-and-the-app-router-traps-19c6) — CasaNova Labs on DEV Community, 2026. Rank 6. Backs: §6.6 "`qualities` is required". [^devto]

## Related

- [versions-and-upgrade.md](../versions-and-upgrade.md) — the image defaults changed in 16 and what to do.
- [rendering-modes-and-streaming.md](../rendering-and-routing/rendering-modes-and-streaming.md) and [caching-layers.md](../data-and-caching/caching-layers.md) — dynamic rendering for bots that cannot handle streamed metadata.
- [file-conventions-reference.md](../rendering-and-routing/file-conventions-reference.md) — metadata files as special Route Handlers; who receives `params`.
- [migrate-fetch-cache-to-use-cache.md](../data-and-caching/migrate-fetch-cache-to-use-cache.md) — `use cache` in `generateMetadata` and in a sitemap.
- [proxy.md](../build-and-deployment/proxy.md) — excluding `_next/image` and metadata files from the Proxy `matcher`.
- [build-and-config-reference.md](../build-and-deployment/build-and-config-reference.md) and [build-outputs-and-self-hosting.md](../build-and-deployment/build-outputs-and-self-hosting.md) — Image Optimization under static export, `cacheHandler`, the writable `.next` directory.
- [learning-path.md](../learning-path.md) — where this topic sits in the Next.js path.
