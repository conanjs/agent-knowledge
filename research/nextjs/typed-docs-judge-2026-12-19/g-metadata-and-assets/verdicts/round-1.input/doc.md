# Joined judge input: 3 typed docs of knowledge/nextjs/

This file joins 3 `knowledge-doc/v1` docs so that one judge can check them; each doc's current text is in `knowledge/`. Their text is unchanged except in four ways: each doc's `## ` headings start with its id ([D1], [D2], …); each footnote label starts with that id (`[^D1-…]`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one `## References` at the end, grouped by doc; and their `## Related` sections are left out. Each doc passed `validate-knowledge.mjs` on its own on 2026-12-19. `claims.json` lists the claims to ground, each with its doc.


## [D1] Images and fonts in Next.js: `next/image` and `next/font`
Doc D1: `knowledge/nextjs/metadata-and-assets/images-and-fonts.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]

## [D1] Summary
**TL;DR:** The `next/image` component extends the HTML `<img>` element for automatic image optimization ✅[^D1-img]: it points the browser at resized and re-encoded copies served from `/_next/image`, only for sources that `next.config.js` allows, and the `sizes` prop decides which widths the browser can pick from ✅[^D1-img]. `next/font` downloads Google fonts at build time and serves every font from your own domain, so the browser sends no requests to Google ✅[^D1-font]; a font is preloaded only on the routes tied to the file that loads it ✅[^D1-font].
**Use this when:** you set up `next/image` (`sizes`, `remotePatterns`, `qualities`, caching, a self-hosted optimizer) or `next/font` (Google or local fonts, variable fonts, where to load them); an image answers 400 Bad Request; a phone downloads a desktop-sized image; or a build fails while fetching a Google font.
**Not this doc:** the full option and default tables → `nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md`; which image defaults changed in Next.js 16 and how to restore the old ones → `nextjs/versions-and-upgrade.md`; OG (Open Graph) images and icons → `nextjs/metadata-and-assets/metadata-api-and-files.md`.

## [D1] Problem
A plain `<img>` sends every visitor the same file, so a phone can download the image made for a wide desktop screen, and a font loaded from a third-party host adds a request to another origin on every visit. `next/image` and `next/font` remove both costs, but only when they are configured to: without `sizes`, the browser assumes the image is as wide as the viewport, which can cause unnecessarily large downloads ✅[^D1-img]; a remote image whose host matches no allowed pattern gets 400 Bad Request instead of rendering ✅[^D1-img]; and because Google font files are downloaded at build time ✅[^D1-font], the build machine itself has to reach the font host (Edge cases).

## [D1] Mental model
**Analogy:** `next/image` is a print shop that keeps a price list of print widths. You hand it the original photo (`src`) and a floor plan of how wide the frame is on each screen (`sizes`); it offers the browser a menu of prints (`srcset`), the browser orders the smallest one that fills the frame, and the shop only accepts originals from suppliers on its approved list (`remotePatterns`, `localPatterns`). `next/font` is buying the typeface once at build time and shipping it in your own boxes, instead of asking the type foundry for it at every customer's door.

**Artifact:** what an image without `sizes` renders, from the Image Component reference ✅[^D1-img]:
```html
<!-- input: <Image src="/profile.jpg" /> -->
<img
  srcset="/_next/image?url=%2Fprofile.jpg&w=640&q=75 1x,
          /_next/image?url=%2Fprofile.jpg&w=828&q=75 2x"
  src="/_next/image?url=%2Fprofile.jpg&w=828&q=75"
/>
```
Two candidate widths, one per pixel density (1x and 2x), both at quality 75, all served by the optimizer at `/_next/image`.

Terms used below:
- **`srcset` and `sizes`:** HTML attributes. `srcset` lists the available image files with their widths or pixel densities; `sizes` defines the size of the image at different breakpoints, which the browser uses to choose the most appropriate entry of the generated `srcset` ✅[^D1-img]. Example: `sizes="(max-width: 768px) 100vw, 33vw"` means full viewport width on narrow screens, a third otherwise.
- **Image Optimization API:** the server endpoint that changes an image's quality, size or format, unless the image is `unoptimized`; the server always serves it at `/_next/image` ✅[^D1-img]. Like the shop's back room.
- **Loader:** a function that builds the image URL from `src`, `width` and `quality` ✅[^D1-img]. The default loader points at `/_next/image`; a custom one can point at another image service.
- **LCP (Largest Contentful Paint):** the time until the largest image or text block in the viewport is drawn; a hero image is often that element.
- **Variable font:** one font file that covers a range of weights instead of one file per weight, like a dimmer instead of a row of on/off switches. Example: `weight: '100 900'` declares the range from 100 to 900 for a variable font ✅[^D1-font].

## [D1] How it works
### `next/image`
Three actors take part:
- **The `<Image>` component** — its job: render an `<img>` with a `srcset`, via its props and the `images` config.
- **The browser** — its job: pick one candidate and request it, via `sizes` and its own viewport and pixel density.
- **The Image Optimization API** — its job: check, fetch, transform and cache the image, via the `images` config.

1. **The component needs a size.** `src` and `alt` are required ✅[^D1-img]. You must set both `width` and `height` unless the image is statically imported or uses `fill`; they give the intrinsic size used for the aspect ratio, while CSS (Cascading Style Sheets) controls the rendered size ✅[^D1-img]. When the size is unknown, the reference recommends `fill`, and the parent element must then have `position` set to `relative`, `fixed` or `absolute` ✅[^D1-img].
2. **`sizes` shapes the `srcset`.** Without `sizes`, an image with a `width` gets a limited `srcset` (for example 1x, 2x), and a `fill` image gets one built from `deviceSizes` only, as if it spanned the full viewport; with `sizes`, Next.js generates a full `srcset` (for example 640w, 750w) ✅[^D1-img]. The smaller `imageSizes` widths are used only for images that have `sizes` ✅[^D1-img].
3. **The browser picks a candidate.** It uses `sizes` to choose the most appropriate size from the `srcset`; when `sizes` is missing it assumes `100vw` ✅[^D1-img].
4. **The optimizer checks the request.** With `localPatterns` or `remotePatterns`, any other local path, or any other protocol, hostname, port or path for a remote image, gets 400 Bad Request ✅[^D1-img]. A `quality` prop outside `qualities` is coerced to the closest allowed entry (with `[50, 75, 100]`, 80 is served as 75), while a direct request with an unlisted quality gets 400 ✅[^D1-img].
5. **It fetches the source.** For security reasons the default loader does not forward headers when fetching `src`; for an image behind authentication the reference suggests `unoptimized` ✅[^D1-img]. An allowed remote image that redirects is followed without checking `remotePatterns` again on the new location, and `maximumRedirects` limits or disables redirects ✅[^D1-img].
6. **It chooses a format.** Next.js reads the request's `Accept` header; when it matches several configured formats, the first in the array wins, and with no match (or an animated source) the original format is kept ✅[^D1-img]. A proxy or CDN (content delivery network) in front of a self-hosted Next.js must forward the `Accept` header ✅[^D1-img].
7. **It caches the result.** The optimized image's max age is the larger of `minimumCacheTTL` and the upstream `Cache-Control` header; there is no mechanism to invalidate the cache at this time, so otherwise you may need to change the `src` prop or delete the cached file under `<distDir>/cache/images` ✅[^D1-img]. With several formats configured, each format is cached separately ✅[^D1-img].
8. **A custom loader takes over the checks.** Most `images` options, including the security options `remotePatterns`, `localPatterns` and `dangerouslyAllowLocalIP`, configure only the built-in optimizer and do not apply to a custom loader; the loader has to implement similar protections ✅[^D1-img].
9. **Self-hosting.** The optimizer works with zero configuration under `next start`; a separate service can be plugged in through an image loader; a static export can use Image Optimization through a custom loader, with images optimized at run time, not during the build; and on glibc-based Linux it may need extra configuration to avoid excessive memory use ✅[^D1-selfhost].

### `next/font`
Three actors take part:
- **The font loader call** — its job: declare a font, via `next/font/google` (one function per font) or `next/font/local` (a `src` path) and options.
- **`next build`** — its job: download and package the font files, via the build.
- **The browser** — its job: load the font from your own domain, via the `@font-face` rules, class names and preload links Next.js emits.

1. **The build downloads Google fonts.** CSS and font files are downloaded at build time and self-hosted with the rest of the static assets, and the browser sends no requests to Google ✅[^D1-font]; they are served from the same domain as the deployment ✅[^D1-guide-font].
2. **Each call is one instance.** Every call to a font function hosts that font as one instance, so a font used in several places should be loaded in one place, a font definitions file, and imported where needed ✅[^D1-font].
3. **Variable fonts first.** The Getting Started guide recommends variable fonts for the best performance and flexibility, and a `weight` when a variable font is not possible ✅[^D1-guide-font]; `weight` is required if the font is not variable ✅[^D1-font]. For a variable Google font only the weight axis is included by default, to keep the file size down; `axes` adds others ✅[^D1-font].
4. **Local files resolve next to the caller.** With `next/font/local`, `src` is resolved relative to the file that calls `localFont`, and the files can live anywhere in the project, including `public` or inside `app` ✅[^D1-guide-font].
5. **Preloading follows the file type.** A font is preloaded only on the routes related to where it is called: a page's own route, every route wrapped by a layout, or every route for the root layout ✅[^D1-font]. The `subsets` you list get a preload `<link>` in `<head>` when `preload` is `true`, the default ✅[^D1-font].
6. **Scope follows the component.** Fonts are scoped to the component they are used in; applying one to the whole app means adding it to the root layout ✅[^D1-guide-font]. A loaded font is applied through its `className`, its `style` object, or a CSS variable named with the `variable` option ✅[^D1-font].

## [D1] Worked example
A responsive gallery from the Vercel Academy images lesson (Rank 1) ✅[^D1-academy-img]:

| Step | Value | Effect |
|---|---|---|
| 1 | `next.config.ts`: `qualities: [75, 80, 85]`, one `remotePatterns` entry (`https` and the lesson's placeholder-image host), `formats: ['image/avif', 'image/webp']` | The qualities used below are allowed, and AVIF is offered first |
| 2 | Hero: `fill`, `preload`, `quality={85}`, `sizes="(max-width: 896px) 100vw, 896px"` inside an `aspect-video` wrapper | Preloaded as the page's LCP candidate |
| 3 | Two-column gallery: `fill`, `quality={80}`, `sizes="(max-width: 768px) 50vw, 400px"` | Half the viewport on narrow screens, 400 pixels otherwise |
| 4 | The lesson's checks | Page source holds a `<link rel="preload" ...>` for the hero; smaller images are fetched on mobile viewports; DevTools shows `image/webp` or `image/avif` responses from `/_next/image` |

The lesson's pattern names the host only; by the reference, an omitted `pathname` and `search` imply `**` (Edge cases).

A second run, for fonts, with the Font Module reference's CSS variable method ✅[^D1-font]: the root layout loads `Inter` with `variable: '--font-inter'` and `Roboto_Mono` with `variable: '--font-roboto-mono'`, and puts both `.variable` class names on `<html>`; the global CSS sets `html { font-family: var(--font-inter); }` and `h1 { font-family: var(--font-roboto-mono); }`. Result: Inter applies everywhere and every `<h1>` uses Roboto Mono. With Tailwind CSS 4, the Vercel Academy fonts lesson maps `--font-sans` to `var(--font-inter)` inside `@theme inline` in `globals.css`, so the `font-sans` utility class uses the custom font ✅[^D1-academy-font].

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
| A `fill` image without `sizes` | `srcset` from `deviceSizes` only ✅[^D1-img] | Next.js treats it as spanning the full viewport ✅[^D1-img]; a missing `sizes` can make the browser download a much larger image than needed, especially on mobile, while the page still looks right ✅[^D1-debugbear] |
| A remote host in no `remotePatterns` entry | 400 Bad Request ✅[^D1-img] | Only matching URLs are optimized |
| A pattern without `pathname` or `search` | `**` is implied for them, which the reference does not recommend because it may let malicious actors optimize URLs you did not intend ✅[^D1-img] | The Vercel Academy solution allows a host by `protocol` and `hostname` only ✅[^D1-academy-img]; the Getting Started page asks for patterns as specific as possible, with an example that sets `protocol`, `hostname`, `port`, `pathname` and `search` for one bucket path ✅[^D1-guide-img] |
| `images.domains` | Deprecated; use `images.remotePatterns` for improved security ✅[^D1-upgrade] | A Rank 4 blog post updated in April 2026 still shows `domains` ✅[^D1-debugbear]; the upgrade guide (Rank 1) governs |
| A local `src` with a query string (`/assets/photo?v=1`) on 16 | Needs a matching `images.localPatterns` entry with `search` ✅[^D1-upgrade] | To prevent enumeration attacks ✅[^D1-upgrade] |
| A server in a VPC (virtual private cloud) with split-horizon DNS (Domain Name System) | 400 Bad Request ✅[^D1-img] | Local IP optimization is blocked by default; `dangerouslyAllowLocalIP: true` only on private networks, once you understand the SSRF (server-side request forgery) risk ✅[^D1-img] |
| An SVG `src` | The reference recommends `unoptimized` over `dangerouslyAllowSVG`; it happens automatically when `src` ends with `.svg` ✅[^D1-img] | An untrusted SVG served from your origin can introduce vulnerabilities without the proper `Content-Disposition` and Content Security Policy headers ✅[^D1-img] |
| A source image that changed upstream | The cached optimized copy is not invalidated: there is no mechanism for it at this time ✅[^D1-img] | Change the `src` prop or delete the cached file under `<distDir>/cache/images` ✅[^D1-img] |
| `next/font/google` in a build without Internet access (Rank 6 report, Next.js 14.2.5) | `Failed to fetch font "Inter"` ✅[^D1-disc-68907] | The download happens in `next build` ✅[^D1-font]; use `next/font/local` with font files kept in the project ✅[^D1-guide-font] |
| The same font loaded in two files | Two instances of the font ✅[^D1-font] | Each call hosts one instance; load once in a font definitions file ✅[^D1-font] |
| A font loaded in one page | Preloaded only on that page's route ✅[^D1-font] | Preloading follows the file that calls the loader ✅[^D1-font] |
| No `subsets` while `preload` is `true` | A warning ✅[^D1-font] | Google Fonts are subset automatically and you choose which subsets to preload ✅[^D1-font] |
| "`qualities` is required in 16" (Rank 6 post) | A DEV Community post calls it a required config ✅[^D1-devto] | The reference (Rank 1) also says the field is required starting with Next.js 16, but documents `[75]` as the default used when no configuration is provided ✅[^D1-img] |
| `sharp` after `npm install next@16.5.2` (lab run, Windows 11, Node.js 24.22.1, npm 11.19.1) | `node_modules/sharp` 0.35.6 was present, with `@img/sharp-win32-x64` and `@img/colour`, although the install command did not name `sharp` ✅[^D1-lab] | `npm ls sharp` showed it under `next@16.5.2`, and `next`'s `optionalDependencies` list `"sharp":"^0.35.6"` ✅[^D1-lab] |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `preload` | Starts loading one known LCP image, such as a hero image, before the browser discovers its `<img>` ✅[^D1-img] | Not for several possible LCP images or together with `loading`, and sets no fetch priority on its own ✅[^D1-img] |
| `loading="eager"` plus `fetchPriority="high"` | The reference's choice in most cases for an above-the-fold image ✅[^D1-img] | No `<link>` in `<head>` from Next.js; React may still preload eagerly loaded images during server rendering ✅[^D1-img] |
| AVIF in `formats` | Compresses about 20% smaller than WebP ✅[^D1-img] | About 50% longer to encode and a separate cache per format; the reference still recommends WebP for most use cases ✅[^D1-img] |
| High `minimumCacheTTL` | Fewer revalidations and potentially lower cost ✅[^D1-img] | No way to invalidate; the reference says to keep it low, and a static image import, which hashes the file contents and gets a long-lived immutable `Cache-Control` header, is often better ✅[^D1-img] |
| `next/font/google` | Any Google Font, self-hosted automatically and served from the deployment's own domain ✅[^D1-guide-font] | The build needs Internet access ✅[^D1-disc-68907] |
| `next/font/local` | Builds without Internet access; files anywhere in the project ✅[^D1-guide-font] | Font files updated by hand when the upstream font changes ✅[^D1-disc-68907] |
| A custom loader | Images served by another service ✅[^D1-selfhost] | `remotePatterns`, `localPatterns` and `dangerouslyAllowLocalIP` no longer apply; the loader must protect itself ✅[^D1-img] |

## [D1] Takeaways
- Give every `fill` or CSS-responsive image a `sizes` value that matches its real width at each breakpoint. [rule-candidate]
- Allow remote images with `remotePatterns` entries that set `protocol`, `hostname`, `pathname` and `search`; never use `images.domains`. [rule-candidate]
- List every `quality` value the app uses in `images.qualities`.
- Load each font once in a font definitions file, in the root layout when the whole app uses it; prefer variable fonts. [rule-candidate]
- Use `next/font/local` with committed font files when builds run without Internet access.
- After upgrading to 16, re-check image behaviour against `nextjs/versions-and-upgrade.md`.

## [D1] Verification status
- Verified: 86 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D2] The Next.js Metadata API and metadata files
Doc D2: `knowledge/nextjs/metadata-and-assets/metadata-api-and-files.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]

## [D2] Summary
**TL;DR:** A layout or page declares its `<head>` tags with a static `metadata` object or a `generateMetadata` function, and Next.js resolves them into tags ✅[^D2-gm]. The objects of all segments on a route are merged shallowly from the root down, so a nested field such as `openGraph` that a page sets replaces the layout's whole object ✅[^D2-gm]. Special files (`icon`, `opengraph-image`, `sitemap` and others) add icons, social preview images and a sitemap, either as static files or generated by code ✅[^D2-meta-files]; on a page that cannot be prerendered, the tags can arrive late, at the end of `<body>`, except for bots that read only HTML ✅[^D2-gm].
**Use this when:** you add titles, descriptions, Open Graph (OG, the protocol that link previews on social sites read) images, icons or a sitemap to an App Router app; a page loses part of a layout's metadata; or metadata shows up in `<body>` instead of `<head>`.
**Not this doc:** `next/image` and `next/font` → `nextjs/metadata-and-assets/images-and-fonts.md`; the exact file types, size limits, options and defaults → `nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md`; the `use cache` fix for `generateMetadata` under Cache Components → `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`. Not covered anywhere yet: `generateViewport` in detail, the `robots` and `manifest` file references, `generateImageMetadata`.

## [D2] Problem
Search engines and link previews read a page's `<head>`: the title, the description, the preview image, the icons. In the App Router these declarations are spread over the root layout, nested layouts and the page, and two results surprise people. First, a page that sets only `openGraph: { title: 'Blog' }` loses the layout's `og:description`, because the page's `openGraph` object replaces the layout's instead of being merged into it ✅[^D2-gm]. Second, on a page that renders at request time, the metadata resolved by `generateMetadata` can be streamed after the visible content, with its tags appended to `<body>` ✅[^D2-gm], which some SEO (search engine optimization) checks do not expect (Edge cases).

## [D2] Mental model
**Analogy:** a stack of transparent overlay sheets. The root layout lays down the first sheet, each nested segment lays its own sheet on top, and the page's sheet goes last. Where a sheet writes a key, it covers that key and everything printed under it on the sheets below: writing `openGraph` hides the whole `openGraph` block underneath, not just the one line you rewrote. Keys a sheet leaves blank stay visible from below.

**Artifact:** the overwrite example from the `generateMetadata` reference ✅[^D2-gm]:
```ts
// app/layout.js
export const metadata = {
  title: 'Acme',
  openGraph: { title: 'Acme', description: 'Acme is a...' },
}

// app/blog/page.js
export const metadata = {
  title: 'Blog',
  openGraph: { title: 'Blog' },
}

// <head> of /blog:
// <title>Blog</title>
// <meta property="og:title" content="Blog" />   (no og:description)
```

Terms used below:
- **Route segment:** one folder level under `app/` on the way to a page, for example `app/blog/` and `app/blog/[slug]/` for the URL `/blog/hello`. Like the floors of a building on the way to one room.
- **Streaming metadata:** sending the initial UI (user interface) to the browser without waiting for `generateMetadata` to complete, then adding the tags when it resolves ✅[^D2-gm]. Like a restaurant serving the dishes before the printed receipt is ready.
- **HTML-limited bot:** a crawler that cannot execute JavaScript, such as `facebookexternalhit` ✅[^D2-gm]. It reads the HTML as sent, like a reader who only sees the first printed page.
- **Metadata file:** a file with a reserved name in a route folder, such as `opengraph-image.jpg`, `icon.tsx` or `sitemap.ts`, that Next.js turns into a served asset and the matching head tags ✅[^D2-meta-files].
- **`ImageResponse`:** a constructor imported from `next/og` that generates an image from JSX (the HTML-like syntax of React components) and CSS (Cascading Style Sheets) ✅[^D2-imgresp]. Example: an `opengraph-image.tsx` that returns `new ImageResponse(<div>About Acme</div>)`.

## [D2] How it works
Three actors take part:
- **The route's files** — their job: declare metadata, via `metadata` or `generateMetadata` exports in `layout.js` and `page.js`, and via metadata files in the route folders.
- **The Next.js server** — its job: resolve and merge the declarations and render the page, via the evaluation order below.
- **The client** — a browser, a JavaScript-executing crawler or an HTML-limited bot; its job: read the tags, via the HTML it receives.

1. **The files declare.** A segment exports either a `Metadata` object or a `generateMetadata` function that returns one; both are only supported in Server Components, and one segment cannot export both ✅[^D2-gm]. They are server-only because metadata must be resolved on the server before the page component renders, which lets Next.js put it in the initial HTML response ✅[^D2-gm]. When metadata does not depend on request information, the reference says it should be a static `metadata` object rather than `generateMetadata` ✅[^D2-gm].
2. **The server evaluates from the root down.** Segments are evaluated from the root segment down to the one closest to the final `page.js`, and their objects are shallowly merged in that order: a duplicate key is replaced, so nested fields such as `openGraph` and `robots` from an earlier segment are overwritten by the last segment that defines them ✅[^D2-gm]. The `other` field is the exception: its custom tag names are merged across segments, and the later value wins for a name defined twice ✅[^D2-gm].
3. **`generateMetadata` can read its parents.** Its second argument, `parent`, is a promise of the metadata resolved for the parent segments ✅[^D2-gm]. The reference's example awaits it and returns `openGraph.images` with the page's own image first and the parent's images after, extending the parent's list rather than replacing it ✅[^D2-gm].
4. **Two tags are always there.** `<meta charset="utf-8" />` and `<meta name="viewport" content="width=device-width, initial-scale=1" />` are added even when a route defines no metadata ✅[^D2-guide-meta].
5. **Data is shared, not fetched twice.** `fetch` requests in `generateMetadata` are memoized automatically for the same data across `generateMetadata`, `generateStaticParams`, layouts, pages and Server Components, and React `cache` can be used when `fetch` is unavailable ✅[^D2-gm]. The Getting Started guide shows the second case: a database query wrapped in `cache` and called by both `generateMetadata` and the page runs once ✅[^D2-guide-meta].
6. **The server decides when the tags are sent.** Resolving `generateMetadata` is part of rendering the page: if the page can be prerendered and `generateMetadata` adds no dynamic behaviour, the metadata is in the initial HTML; otherwise it can be streamed after the initial UI ✅[^D2-gm]. Prerendered pages do not use streaming, because their metadata is resolved at build time ✅[^D2-guide-meta]. Streaming support in `generateMetadata` was introduced in v15.2.0 ✅[^D2-gm].
7. **Streamed tags go to `<body>`.** When `generateMetadata` resolves, its tags are appended to `<body>`; the docs say the Next.js team verified that bots which execute JavaScript and inspect the full DOM (Document Object Model, the browser's tree of page elements), for example Googlebot, interpret them correctly ✅[^D2-gm].
8. **HTML-limited bots get the tags in `<head>`.** For a bot that cannot execute JavaScript, Next.js waits for `generateMetadata` before it starts the response, so the tags are in `<head>`; it recognizes these bots by the `User-Agent` header, the `htmlLimitedBots` config option overrides the default list, and `htmlLimitedBots: /.*/` disables streaming metadata completely ✅[^D2-gm]. At v16.5.2 the default list is the case-insensitive regular expression `HTML_LIMITED_BOT_UA_RE`, which includes, among others, `Chrome-Lighthouse`, `Bingbot`, `DuckDuckBot`, `facebookexternalhit`, `Twitterbot`, `LinkedInBot`, `Slackbot`, `Discordbot` and `WhatsApp` ✅[^D2-bots].
9. **Metadata files become assets and tags.** Each file convention can be a static file (for example `opengraph-image.jpg`) or a code variant that generates it (for example `opengraph-image.js`); Next.js serves the file, with hashes in production for caching, and updates the head elements with its URL, type and size ✅[^D2-meta-files]. Special Route Handlers such as `sitemap.ts`, `opengraph-image.tsx` and `icon.tsx`, like the other metadata files, are cached by default ✅[^D2-meta-files], and generated OG images are generated at build time unless they use request-time APIs or uncached data ✅[^D2-og].
10. **The server picks one OG image.** A page's explicit `openGraph.images` or `twitter.images` overrides the `opengraph-image` or `twitter-image` file, both in the same segment and inherited from parents; a page's colocated image file can replace images a layout configured, when the page omits the `images` property ✅[^D2-og]. Between files, the more specific one deeper in the folder structure takes precedence ✅[^D2-guide-meta].
11. **Generated images are drawn by `ImageResponse`.** It uses `@vercel/og`, Satori and Resvg to turn HTML and CSS into PNG; only flexbox and a subset of CSS properties are supported, so a layout such as `display: grid` will not work ✅[^D2-imgresp].

With Cache Components enabled, a `generateMetadata` that reads runtime data (`cookies()`, `headers()`, `params`, `searchParams`) or fetches uncached data defers to request time ✅[^D2-gm]; the fixes are in `nextjs/data-and-caching/migrate-fetch-cache-to-use-cache.md`.

## [D2] Worked example
A route `/about` with a root layout, a page that sets only a title, and a generated OG image file.

| Step | File and value | Result in the `<head>` of `/about` |
|---|---|---|
| 1 | `app/layout.js`: `title: 'Acme'`, `openGraph: { title: 'Acme', description: 'Acme is a...' }` | Base values for every route ✅[^D2-gm] |
| 2 | `app/about/page.js`: `title: 'About'` only | `<title>About</title>`; `og:title` = `Acme` and `og:description` = `Acme is a...` are inherited, because the page sets no `openGraph` ✅[^D2-gm] |
| 3 | `app/about/opengraph-image.tsx` exports `alt = 'About Acme'`, `size = { width: 1200, height: 630 }`, `contentType = 'image/png'`, and returns `new ImageResponse(<div style={{ display: 'flex', fontSize: 128 }}>About Acme</div>, { ...size, fonts: [...] })` with an Inter font file read from `assets/` | `og:image` = `<generated>`, `og:image:alt` = `About Acme`, `og:image:type` = `image/png`, `og:image:width` = `1200`, `og:image:height` = `630` ✅[^D2-og] |
| 4 | The page sets no `openGraph.images` | The file's image applies; an explicit `openGraph.images` in the page would override it ✅[^D2-og] |

The same mechanism draws app icons: an `app/icon.tsx` that returns an `ImageResponse` and exports `size = { width: 32, height: 32 }` and `contentType = 'image/png'` produces `<link rel="icon" href="/icon?<generated>" type="image/png" sizes="32x32" />` ✅[^D2-icons].

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
| A page sets `openGraph: { title }` under a layout that also set a description | `og:description` disappears ✅[^D2-gm] | Shallow merge: the page's `openGraph` replaces the whole object; the reference suggests a shared variable spread into each segment's `openGraph` to keep common fields ✅[^D2-gm] |
| `title.template` in `page.js` | No effect ✅[^D2-gm] | A page is always the terminating segment and has no children ✅[^D2-gm] |
| `title.template` without `title.default` | Not allowed: `title.default` is required when you add a template ✅[^D2-gm] | The template applies to child segments, not to the segment that defines it ✅[^D2-gm] |
| A field with an absolute URL while `metadataBase` is set | `metadataBase` is ignored for that field ✅[^D2-gm] | `metadataBase` is the base for URL-based fields and is typically set in the root `app/layout.js` ✅[^D2-gm] |
| `themeColor` or `colorScheme` in `metadata` | Deprecated; configure them through `viewport` or `generateViewport` ✅[^D2-gm] | Deprecated since v14.0.0 in favour of the viewport configuration ✅[^D2-gm] |
| An `opengraph-image` file inside `[...slug]` or `[[...slug]]` | Next.js reports an error ✅[^D2-og] | A catch-all segment must be the last segment, so the image route can never match; serve the image from a Route Handler outside the catch-all and reference it from `generateMetadata` ✅[^D2-og] |
| An `opengraph-image` over 8MB or a `twitter-image` over 5MB | The build fails ✅[^D2-og] | The two conventions set these size limits; exact file types are in the reference doc |
| `display: grid` in an `ImageResponse` element | Does not work ✅[^D2-imgresp] | Only flexbox and a subset of CSS properties are supported |
| Generating a favicon by code | The app-icons reference at v16.5.2 says you cannot generate a `favicon`; use `icon` or a `favicon.ico` file ✅[^D2-icons] | The metadata Getting Started guide says favicons can be generated by code and sends readers to the favicon docs ✅[^D2-guide-meta]; those docs are the reference, so follow it |
| Lighthouse and streamed metadata (Rank 6, issue thread on v15.3.1) | A Next.js contributor said Lighthouse explicitly checks for metadata in `head` and, running with the regular browser user agent, was not detected as a bot ✅[^D2-issue-79313] | At v16.5.2 the default list contains `Chrome-Lighthouse` ✅[^D2-bots], so the 2025 comment may not hold for 16.5.2; how Lighthouse identifies itself was not checked |
| Search tools and streamed metadata (Rank 6, user reports) | One user with `generateMetadata` and `loading.tsx` reported that a search console found no canonical tag and that impressions dropped; another reported that Chrome did not seem to detect a `manifest` link streamed into `<body>` and hard-coded it in `<head>` ✅[^D2-issue-79313] | User reports, not settled; the docs state that JavaScript-executing bots read streamed tags correctly ✅[^D2-gm] |
| Forcing metadata into `<head>` (Rank 6, user workarounds) | Users in the thread report `htmlLimitedBots: /.*/` in `next.config.ts`, and `export const dynamic = 'force-static'` when the data exists at build time ✅[^D2-issue-79313] | The first can lead to longer response times ✅[^D2-gm] |
| A page rendered per request whose `generateMetadata` waits 500 ms (lab run, next 16.5.2, `next start`) | The `<title>` arrived inside `<body>` (byte 5083 of the HTML, `</head>` at byte 590) for both a browser user agent and a Googlebot user agent; with `facebookexternalhit/1.1` it was inside `<head>` ✅[^D2-lab] | At 16.5.2 the default `HTML_LIMITED_BOT_UA_RE` lists `facebookexternalhit` and matches `Google-` only in the forms `[\w-]-Google` and `Google-[\w-]`, so plain `Googlebot` is not on it ✅[^D2-lab]; the docs name Googlebot among the bots that read streamed tags correctly ✅[^D2-gm] |

⚖️ open conflict: can a static `metadata` object (no `generateMetadata`) still be streamed into `<body>`? A Next.js team member wrote that, as far as they knew ("afaik"), metadata that resolves without network requests should not be ✅[^D2-issue-79313] (Rank 6). A user reported static metadata objects in `<body>` on a full reload in production on 15.5.3, and in `<head>` after a soft navigation ✅[^D2-issue-79313] (Rank 6). The Rank 1 docs tie streaming to whether the page can be prerendered, not to the form of the metadata, and do not settle the case. In the lab run (next 16.5.2, `next start`), a prerendered page (`○ (Static)`) with a static `metadata` object had its `<title>` inside `<head>` for both a browser and a Googlebot user agent ✅[^D2-lab]. That says nothing about 15.5.3, whose report stays as reported, and a static `metadata` object on a page rendered per request was not run, so the conflict stays open.

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Static `metadata` object | The form the reference asks for when metadata needs no request information ✅[^D2-gm] | Cannot read params, fetched data or `parent` |
| `generateMetadata` | Reads route params, data and the parent's resolved metadata ✅[^D2-gm] | On a page that cannot be prerendered, its tags can be streamed into `<body>` ✅[^D2-gm] |
| Default streaming metadata | Improves perceived performance by reducing TTFB (time to first byte) and can help lower LCP (Largest Contentful Paint) time ✅[^D2-gm] | Tags arrive in `<body>` for clients not on the bot list ✅[^D2-gm] |
| `htmlLimitedBots: /.*/` | Disables streaming metadata, so every client gets the tags in `<head>` ✅[^D2-gm] | Could lead to longer response times; the docs call the default sufficient for most cases ✅[^D2-gm] |
| Static `opengraph-image.jpg` | No code; alt text from an `opengraph-image.alt.txt` file ✅[^D2-og] | One image per segment, not per data item |
| Generated `opengraph-image.tsx` | One image per route parameter, for example per blog post ✅[^D2-guide-meta] | Bundle limit of 500KB and only `ttf`, `otf` and `woff` fonts ✅[^D2-imgresp] |

## [D2] Takeaways
- Export a static `metadata` object unless the metadata needs params, fetched data or the parent's values. [rule-candidate]
- When a page sets a nested field such as `openGraph`, repeat or spread in every sub-field of the layout's object that must survive. [rule-candidate]
- Keep pages whose tags must be in the initial `<head>` prerenderable; treat `htmlLimitedBots: /.*/` as a last resort because of response time.
- Wrap a non-`fetch` data loader shared by `generateMetadata` and the page in React `cache`.
- Prefer colocated `opengraph-image` files; set `openGraph.images` in a page only when it is meant to override them.

## [D2] Verification status
- Verified: 77 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16



## [D3] Next.js metadata, image and font options
Doc D3: `knowledge/nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md` · type: reference · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]

## [D3] Summary
**TL;DR:** Lookup tables for the App Router's metadata exports and metadata files (file types, locations, size limits, config exports), the `ImageResponse` options, the sitemap entry fields, the `next/image` props, the `images` keys of `next.config.js` with their defaults at 16.5.2, and the `next/font` options ✅[^D3-gm][^D3-img][^D3-font].
**Use this when:** you need an exact file name, file type, limit, prop, config key, default value or allowed value.
**Not this doc:** how metadata is resolved, merged and streamed → `nextjs/metadata-and-assets/metadata-api-and-files.md`; how `next/image` and `next/font` work → `nextjs/metadata-and-assets/images-and-fonts.md`; what changed in 16 → `nextjs/versions-and-upgrade.md`.

## [D3] Scope
Next.js 16.x with the App Router, read on 2026-12-16 from the living docs on nextjs.org and from the docs source at tag v16.5.2. Not covered: the `robots` and `manifest` file references, `generateViewport` options, `generateImageMetadata`, `generateSitemaps` options, `next/script`, the Pages Router (`next/head`, `next/legacy/image`). Terms used in the tables:
- **Segment**: one folder level under `app/`, like one floor on the way to a room. Example: `app/blog/` in `app/blog/[slug]/page.js`.
- **Static file versus generated file**: a metadata file can be a plain asset (`icon.png`) or a `.js`, `.ts` or `.tsx` route whose default export produces it (`icon.tsx`) ✅[^D3-meta-files], like a printed sign versus a sign printed on demand.
- **Wildcards in image patterns**: `*` and `**` work like a file-system glob. Example: `hostname: '**.example.com'` matches any subdomain of `example.com`.
- Abbreviations: OG = Open Graph (the link-preview protocol); MIME = Multipurpose Internet Mail Extensions (the `image/png` style type names); TTL = time to live; CSS = Cascading Style Sheets; JSX = the HTML-like syntax of React components.

## [D3] Catalog
### Metadata exports (`layout.js`, `page.js`)

| Export or field | Rule |
|---|---|
| `metadata` | An object typed `Metadata`; Server Components only; not together with `generateMetadata` in one segment ✅[^D3-gm] |
| `generateMetadata(props, parent)` | Returns a `Metadata` object; `props.params` holds the dynamic params from the root down to the segment, `props.searchParams` is only available in `page.js`, and `parent` is a promise of the parents' resolved metadata ✅[^D3-gm] |
| `redirect()`, `notFound()` | Can be used inside `generateMetadata` ✅[^D3-gm] |
| `title.template` | Applies to child segments; no effect in `page.js` ✅[^D3-gm] |
| `title.default` | Fallback title for child segments that set none; required when a template is added ✅[^D3-gm] |
| `metadataBase` | Typically set in the root `app/layout.js`; ignored for a field that gives an absolute URL ✅[^D3-gm] |
| `other` | Custom tags; merged across segments by name, the later value winning ✅[^D3-gm] |
| `themeColor`, `colorScheme`, viewport | Set through `viewport` or `generateViewport`; the metadata fields are deprecated ✅[^D3-gm] |
| Always-present tags | `<meta charset="utf-8" />` and `<meta name="viewport" content="width=device-width, initial-scale=1" />` ✅[^D3-guide-meta] |
| `htmlLimitedBots` (`next.config`) | A regular expression of `User-Agent` values that get metadata in `<head>` without streaming; overrides the default list; `/.*/` disables streaming metadata ✅[^D3-gm] |

### Metadata files

| Convention | Static file types | Generated (`.js`, `.ts`, `.tsx`) | Where | Limits and companions |
|---|---|---|---|---|
| `favicon` | `.ico` ✅[^D3-icons] | No, per the app-icons reference ✅[^D3-icons] | Top level of `app/` only ✅[^D3-icons] | — |
| `icon` | `.ico`, `.jpg`, `.jpeg`, `.png`, `.svg` ✅[^D3-icons] | Yes ✅[^D3-icons] | `app/**/*` ✅[^D3-icons] | Numbered files (`icon1.png`, `icon2.png`) sort lexically ✅[^D3-icons] |
| `apple-icon` | `.jpg`, `.jpeg`, `.png` ✅[^D3-icons] | Yes ✅[^D3-icons] | `app/**/*` ✅[^D3-icons] | — |
| `opengraph-image` | `.jpg`, `.jpeg`, `.png`, `.gif` ✅[^D3-og] | Yes ✅[^D3-og] | Not in `[...slug]` or `[[...slug]]` ✅[^D3-og] | At most 8MB, or the build fails; alt text in `opengraph-image.alt.txt` ✅[^D3-og] |
| `twitter-image` | `.jpg`, `.jpeg`, `.png`, `.gif` ✅[^D3-og] | Yes ✅[^D3-og] | Not in `[...slug]` or `[[...slug]]` ✅[^D3-og] | At most 5MB, or the build fails; alt text in `twitter-image.alt.txt` ✅[^D3-og] |
| `sitemap` | `sitemap.xml` ✅[^D3-meta-files] | `sitemap.js`, `sitemap.ts` ✅[^D3-sitemap] | Nested in several segments for several sitemaps, for example `app/sitemap.xml` and `app/products/sitemap.xml` ✅[^D3-sitemap] | — |

### Exports of a generated metadata file

| File | Default export returns | Optional config exports | Built when |
|---|---|---|---|
| `icon`, `apple-icon` | `Blob`, `ArrayBuffer`, `TypedArray`, `DataView`, `ReadableStream` or `Response` ✅[^D3-icons] | `size` (`{ width, height }`), `contentType` (an image MIME type) ✅[^D3-icons] | At build time and cached, unless it uses request-time APIs or uncached data ✅[^D3-icons] |
| `opengraph-image`, `twitter-image` | A `Response` ✅[^D3-og] | `alt`, `size`, `contentType` ✅[^D3-og] | At build time and cached, unless it uses request-time APIs or uncached data ✅[^D3-og] |
| `sitemap` | An array of sitemap entries (next table) ✅[^D3-sitemap] | — | — |

### Sitemap entry fields (`MetadataRoute.Sitemap`)

| Field | Required | Values |
|---|---|---|
| `url` | Yes | A string ✅[^D3-sitemap] |
| `lastModified` | No | A string or a `Date` ✅[^D3-sitemap] |
| `changeFrequency` | No | `'always'`, `'hourly'`, `'daily'`, `'weekly'`, `'monthly'`, `'yearly'`, `'never'` ✅[^D3-sitemap] |
| `priority` | No | A number ✅[^D3-sitemap] |
| `alternates.languages` | No | Language-specific URLs ✅[^D3-sitemap] |
| `images`, `videos` | No | A list of image URLs; a list of video objects ✅[^D3-sitemap] |

Output: one `<url>` element per entry, with `<loc>`, `<lastmod>`, `<changefreq>` and `<priority>` children, at `/sitemap.xml` ✅[^D3-sitemap].

### `ImageResponse` (`next/og`)

| Option | Default | Allowed values or rule |
|---|---|---|
| `width`, `height` | `1200`, `630` ✅[^D3-imgresp] | Numbers |
| `emoji` | `'twemoji'` ✅[^D3-imgresp] | `'twemoji'`, `'blobmoji'`, `'noto'`, `'openmoji'` ✅[^D3-imgresp] |
| `fonts` | — | `{ name, data: ArrayBuffer, weight, style: 'normal' \| 'italic' }[]`; only `ttf`, `otf` and `woff`, with `ttf` or `otf` preferred for parsing speed ✅[^D3-imgresp] |
| `debug` | `false` ✅[^D3-imgresp] | Boolean |
| `renderer` | `'resvg'` ✅[^D3-imgresp] | `'sharp'` only in the Node.js runtime with the `sharp` package installed, falling back to `resvg` otherwise; the Edge runtime always uses `resvg`; not for user-controlled image sources ✅[^D3-imgresp] |
| `status`, `statusText`, `headers` | `status` 200 ✅[^D3-imgresp] | Passed to the HTTP response ✅[^D3-imgresp] |
| Bundle size | — | At most 500KB, counting JSX, CSS, fonts, images and other assets ✅[^D3-imgresp] |

### `next/image` props

| Prop | Default | Rule |
|---|---|---|
| `src` | Required ✅[^D3-img] | An internal path, an absolute external URL (must match `remotePatterns`) or a static import ✅[^D3-img] |
| `alt` | Required ✅[^D3-img] | `alt=""` for a purely decorative image ✅[^D3-img] |
| `width`, `height` | — | Intrinsic size in pixels; both required unless statically imported or `fill` ✅[^D3-img] |
| `fill` | — | Expands to the parent, which must be positioned `relative`, `fixed` or `absolute` ✅[^D3-img] |
| `sizes` | — | Should be used with `fill` or CSS-responsive images; without it the browser assumes `100vw` ✅[^D3-img] |
| `quality` | `75` ✅[^D3-img] | Integer 1 to 100; coerced to the closest entry of `qualities` ✅[^D3-img] |
| `preload` | `false` ✅[^D3-img] | `true` inserts a `<link>` in `<head>`; sets no fetch priority ✅[^D3-img] |
| `priority` | — | Deprecated from Next.js 16; use `preload`, or `loading="eager"` to only disable lazy loading ✅[^D3-img] |
| `loading` | `'lazy'` ✅[^D3-img] | `'eager'` loads immediately, regardless of position ✅[^D3-img] |
| `placeholder` | `'empty'` ✅[^D3-img] | `'blur'` must be used with `blurDataURL`, or a `data:image/...` URL ✅[^D3-img] |
| `blurDataURL` | — | Added automatically for a static import of a non-animated jpg, png, webp or avif; otherwise supplied by hand ✅[^D3-img] |
| `unoptimized` | `false` ✅[^D3-img] | `true` serves the source as-is; also settable for all images with `images.unoptimized` ✅[^D3-img] |
| `loader` | — | A function `({ src, width, quality }) => url`; `images.loaderFile` sets one for every image ✅[^D3-img] |

### `images` keys in `next.config.js` (defaults at 16.5.2)

| Key | Effect | Default |
|---|---|---|
| `remotePatterns` | Allowed external URLs; anything else gets 400 Bad Request ✅[^D3-img] | — |
| `localPatterns` | Allowed local paths; anything else gets 400 Bad Request ✅[^D3-img] | — |
| `qualities` | Allowed `quality` values; a direct request with another value gets 400 ✅[^D3-img] | `[75]` ✅[^D3-img] |
| `formats` | Output formats; the first one matching the `Accept` header is used ✅[^D3-img] | `['image/webp']` ✅[^D3-img] |
| `deviceSizes` | Widths used with `sizes`, or with `fill` without `sizes` ✅[^D3-img] | `[640, 750, 828, 1080, 1200, 1920, 2048, 3840]` ✅[^D3-img] |
| `imageSizes` | Widths added to `deviceSizes` for images with `sizes`; should all be smaller than the smallest device size ✅[^D3-img] | `[32, 48, 64, 96, 128, 256, 384]` ✅[^D3-img] |
| `minimumCacheTTL` | Lower bound, in seconds, of the optimized image's max age ✅[^D3-img] | `14400` (4 hours) ✅[^D3-img] |
| `maximumRedirects` | Redirects followed when fetching a source; `0` disables them ✅[^D3-img] | `3` ✅[^D3-img] |
| `maximumResponseBody` | Largest source image fetched ✅[^D3-img] | 50 MB ✅[^D3-img] |
| `dangerouslyAllowLocalIP` | Allows optimizing images from local IP addresses, for private networks only ✅[^D3-img] | `false` ✅[^D3-img] |
| `path` | URL prefix that `next/image` writes into `src`; does not move the endpoint ✅[^D3-img] | `/_next/image` ✅[^D3-img] |
| `loader`, `loaderFile` | A custom loader for every image; the security keys above do not apply to it ✅[^D3-img] | The built-in optimizer |

### Pattern matching in `remotePatterns` and `localPatterns`

| Rule | Detail |
|---|---|
| `*` in `hostname` or `pathname` | One subdomain or one path segment ✅[^D3-img] |
| `**` in `hostname` or `pathname` | Any number of leading subdomains or trailing path segments; not in the middle ✅[^D3-img] |
| An omitted `protocol`, `port`, `pathname` or `search` | Implies `**`, which is not recommended ✅[^D3-img] |
| `search` | Must match the query string exactly when set ✅[^D3-img] |
| A redirect from an allowed remote image | Followed without checking `remotePatterns` again ✅[^D3-img] |

### `next/font` options

| Option | `next/font/google` | `next/font/local` | Default or rule |
|---|---|---|---|
| `src` | — | Required ✅[^D3-font] | A path, or an array of `{ path, weight?, style? }`, relative to the directory where the loader is called ✅[^D3-font] |
| `weight` | Yes | Yes | Required if the font is not variable; a range such as `'100 900'` for a variable font ✅[^D3-font] |
| `style` | Yes | Yes | `'normal'` by default ✅[^D3-font] |
| `subsets` | Yes | — | Subsets to preload with a `<link>` when `preload` is `true` ✅[^D3-font] |
| `axes` | Yes | — | Extra variable axes; only the weight axis by default ✅[^D3-font] |
| `display` | Yes | Yes | `'auto'`, `'block'`, `'swap'`, `'fallback'`, `'optional'`; default `'swap'` ✅[^D3-font] |
| `preload` | Yes | Yes | Default `true` ✅[^D3-font] |
| `fallback` | Yes | Yes | Fallback fonts, no default ✅[^D3-font] |
| `adjustFontFallback` | Boolean, default `true` ✅[^D3-font] | `'Arial'`, `'Times New Roman'` or `false`, default `'Arial'` ✅[^D3-font] | An automatic fallback font to reduce Cumulative Layout Shift ✅[^D3-font] |
| `variable` | Yes | Yes | CSS variable name for the CSS variable method ✅[^D3-font] |

A loaded font object exposes `className`, a `style` object and, with `variable`, a `.variable` class name that declares the CSS variable ✅[^D3-font].

## [D3] Lookup notes
- **"`qualities` is required" versus a default.** A DEV Community post (Rank 6) calls `qualities` a required config in 16 ✅[^D3-devto]. The Image Component reference (Rank 1) says the field is required starting with Next.js 16 and also gives `[75]` as the default used when no configuration is provided ✅[^D3-img]; read "required" as "list every value you use".
- **`images.domains`.** Deprecated; use `images.remotePatterns` ✅[^D3-upgrade]. A Rank 4 blog post updated in April 2026 still shows it ✅[^D3-debugbear].
- **`path` does not move the endpoint.** The server always serves the Image Optimization API at `/_next/image`, prefixed with `basePath` if one is set; with a custom `path`, something in front of Next.js must route that path there, or the requests return 404 ✅[^D3-img].
- **Favicon by code.** The app-icons reference says a `favicon` cannot be generated by code ✅[^D3-icons]; the metadata Getting Started guide says favicons can be, and links to that reference ✅[^D3-guide-meta]. The table follows the reference.
- **Changed in 16.** The new defaults of `qualities`, `minimumCacheTTL` and `maximumRedirects`, and the local IP block, are in `nextjs/versions-and-upgrade.md`. Two more: a local `src` with a query string needs a `localPatterns` entry with `search`, and `16` was removed from the default `imageSizes` ✅[^D3-upgrade].

## [D3] Takeaways
- Check a new metadata file's type and location against the Metadata files table before relying on it.
- Set `images.qualities`, `remotePatterns` and `localPatterns` explicitly in every app that uses `next/image`. [rule-candidate]
- Keep OG image files under 8MB and Twitter image files under 5MB; the build fails above that.

## [D3] Verification status
- Verified: 125 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16


## References

### D1: `nextjs/metadata-and-assets/images-and-fonts.md`
- `nextjs/metadata-and-assets/metadata-and-assets-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run E; raw output in `out/E-sharp.txt`): `npm install --save-exact next@16.5.2` with react and react-dom 19.3.1 and four UI libraries, npm 11.19.1, Node.js 24.22.1 on Windows 11. It showed that `sharp` 0.35.6 was installed as an optional dependency of `next`. Whether the image optimizer used it was not checked. Backs: Edge cases (`sharp`). [^D1-lab]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Rank 1. Backs: props, `srcset` generation, patterns, qualities, formats, cache, custom loaders, SVG, local IP. [^D1-img]
- [Image Optimization (Getting Started)](https://nextjs.org/docs/app/getting-started/images) — Vercel (Next.js docs), living. Rank 1. Backs: narrow `remotePatterns` example. [^D1-guide-img]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: build-time download, instances, options, preloading, CSS variable method. [^D1-font]
- [Font Optimization (Getting Started)](https://nextjs.org/docs/app/getting-started/fonts) — Vercel (Next.js docs), living. Rank 1. Backs: same-domain serving, variable fonts, local fonts, scope. [^D1-guide-font]
- [How to self-host your Next.js application](https://nextjs.org/docs/app/guides/self-hosting) — Vercel (Next.js docs), living. Rank 1. Backs: self-hosted Image Optimization. [^D1-selfhost]
- [How to upgrade to version 16](https://nextjs.org/docs/app/guides/upgrading/version-16) — Vercel (Next.js docs), living. Rank 1. Backs: local images with query strings, `images.domains` deprecation. [^D1-upgrade]
- [Images (next/image)](https://vercel.com/academy/nextjs-foundations/images-next-image) — Vercel Academy, living. Rank 1. Backs: Worked example, host-only pattern. [^D1-academy-img]
- [Fonts (next/font)](https://vercel.com/academy/nextjs-foundations/fonts-with-next-font) — Vercel Academy, living. Rank 1. Backs: Worked example, Tailwind 4 font wiring. [^D1-academy-font]
- [Next.js Image Optimization: The next/image Component](https://www.debugbear.com/blog/nextjs-image-optimization) — DebugBear, 2026. Rank 4. Backs: Edge cases, cost of a missing `sizes`, `images.domains`. [^D1-debugbear]
- [Next.js downloads from fonts.googleapis.com during build (discussion #68907)](https://github.com/vercel/next.js/discussions/68907) — vercel/next.js discussion, 2024. Rank 6. Backs: offline build failure, local-files workaround. [^D1-disc-68907]
- [Serving AI-Generated Images at Scale on Next.js: Formats, Cache and the App Router Traps](https://dev.to/casanovalabs/serving-ai-generated-images-at-scale-on-nextjs-formats-cache-and-the-app-router-traps-19c6) — CasaNova Labs on DEV Community, 2026. Rank 6. Backs: Edge cases, "`qualities` is required". [^D1-devto]

### D2: `nextjs/metadata-and-assets/metadata-api-and-files.md`
- `nextjs/metadata-and-assets/metadata-and-assets-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run E; raw output in `out/E-title-position.txt`, `out/E-title-position-limited-bot.txt` and `out/D-E-build-2.txt`): next 16.5.2 (Turbopack build), react and react-dom 19.3.1, Node.js 24.22.1 on Windows 11, `next build`, `next start`, curl with a browser, a Googlebot and a `facebookexternalhit` user agent, and a script that says whether each `<title>` sits in `<head>` or `<body>`. It showed where the `<title>` of a static `metadata` page and of a 500 ms `generateMetadata` page landed, and the default HTML-limited bot regex in the installed `next`. `next dev` was not run. Backs: Edge cases, open conflict. [^D2-lab]
- [generateMetadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata) — Vercel (Next.js docs), living. Rank 1. Backs: exports, evaluation order, merging, `parent`, memoization, streaming metadata, `htmlLimitedBots`, title and `metadataBase` rules, Cache Components. [^D2-gm]
- [Metadata and OG images](https://nextjs.org/docs/app/getting-started/metadata-and-og-images) — Vercel (Next.js docs), living. Rank 1. Backs: default tags, `cache` example, prerendered pages, OG file precedence, favicon by code. [^D2-guide-meta]
- [Metadata Files API Reference](https://nextjs.org/docs/app/api-reference/file-conventions/metadata) — Vercel (Next.js docs), living. Rank 1. Backs: static and generated files, how files are served and cached. [^D2-meta-files]
- [opengraph-image and twitter-image (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/opengraph-image.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: image precedence, size limits, catch-all rule, generated image output. [^D2-og]
- [favicon, icon, and apple-icon (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/app-icons.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: generated icon output, favicon not generated by code. [^D2-icons]
- [ImageResponse](https://nextjs.org/docs/app/api-reference/functions/image-response) — Vercel (Next.js docs), living. Rank 1. Backs: PNG conversion, CSS support, bundle and font limits. [^D2-imgresp]
- [html-bots.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/shared/lib/router/utils/html-bots.ts) — Vercel / Next.js source, 2026. Rank 1. Backs: the default HTML-limited bot regex. [^D2-bots]
- [Metadata renders inside `<body>` instead of `<head>` after Next.js v15.3.1 (issue #79313)](https://github.com/vercel/next.js/issues/79313) — vercel/next.js issue thread, 2025. Rank 6. Backs: Edge cases, reports, workarounds and the open conflict. [^D2-issue-79313]

### D3: `nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md`
- `nextjs/metadata-and-assets/metadata-and-assets-deep-dive.md` — the deep dive this doc was synthesized from.
- [generateMetadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata) — Vercel (Next.js docs), living. Rank 1. Backs: metadata exports, `htmlLimitedBots`. [^D3-gm]
- [Metadata and OG images](https://nextjs.org/docs/app/getting-started/metadata-and-og-images) — Vercel (Next.js docs), living. Rank 1. Backs: always-present tags, favicon by code. [^D3-guide-meta]
- [Metadata Files API Reference](https://nextjs.org/docs/app/api-reference/file-conventions/metadata) — Vercel (Next.js docs), living. Rank 1. Backs: static and generated files, `sitemap.xml`. [^D3-meta-files]
- [opengraph-image and twitter-image (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/opengraph-image.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: OG and Twitter file types, limits, exports, catch-all rule. [^D3-og]
- [favicon, icon, and apple-icon (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/app-icons.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: icon file types, locations, generated icons. [^D3-icons]
- [sitemap.xml](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap) — Vercel (Next.js docs), living. Rank 1. Backs: sitemap fields, output, multiple sitemaps. [^D3-sitemap]
- [ImageResponse](https://nextjs.org/docs/app/api-reference/functions/image-response) — Vercel (Next.js docs), living. Rank 1. Backs: options, defaults, renderers, limits. [^D3-imgresp]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Rank 1. Backs: props, `images` keys and defaults, pattern rules. [^D3-img]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: `next/font` options and defaults. [^D3-font]
- [How to upgrade to version 16](https://nextjs.org/docs/app/guides/upgrading/version-16) — Vercel (Next.js docs), living. Rank 1. Backs: `images.domains`, local query strings, `imageSizes`. [^D3-upgrade]
- [Next.js Image Optimization: The next/image Component](https://www.debugbear.com/blog/nextjs-image-optimization) — DebugBear, 2026. Rank 4. Backs: Lookup notes, `images.domains` still shown. [^D3-debugbear]
- [Serving AI-Generated Images at Scale on Next.js: Formats, Cache and the App Router Traps](https://dev.to/casanovalabs/serving-ai-generated-images-at-scale-on-nextjs-formats-cache-and-the-app-router-traps-19c6) — CasaNova Labs on DEV Community, 2026. Rank 6. Backs: Lookup notes, "`qualities` is required". [^D3-devto]
