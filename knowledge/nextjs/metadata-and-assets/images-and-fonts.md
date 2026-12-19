---
schema: knowledge-doc/v1
type: concept
topic: nextjs/metadata-and-assets
status: verified
applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, next-image, image-optimization, srcset, sizes, remote-patterns, qualities, next-font, fonts, self-hosting]
derived-from: [nextjs/metadata-and-assets/metadata-and-assets-deep-dive.md]
ranked-sources: true
---

# Images and fonts in Next.js: `next/image` and `next/font`

## Summary
**TL;DR:** The `next/image` component extends the HTML `<img>` element for automatic image optimization ✅[^img]: with the default loader and optimization enabled, it points the browser at resized and re-encoded copies served from `/_next/image` (prefixed with `basePath` when configured), for sources that `next.config.js` allows; a custom `images.path` points the browser elsewhere and needs a proxy to route those requests to that server endpoint, and the `sizes` prop tells the browser which width to pick from the generated `srcset` and affects how `srcset` is generated ✅[^img]. `next/font` downloads Google fonts at build time and serves every font from your own domain, so the browser sends no requests to Google ✅[^font]; a font is preloaded only on the routes related to the type of file where it is used ✅[^font].
**Use this when:** you set up `next/image` (`sizes`, `remotePatterns`, `qualities`, caching, a self-hosted optimizer) or `next/font` (Google or local fonts, variable fonts, where to load them); an image answers 400 Bad Request; a phone downloads a desktop-sized image; or a build fails while fetching a Google font.
**Not this doc:** the full option and default tables → `nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md`; which image defaults changed in Next.js 16 and how to restore the old ones → `nextjs/versions-and-upgrade.md`; OG (Open Graph) images and icons → `nextjs/metadata-and-assets/metadata-api-and-files.md`.

## Problem
A plain `<img>` sends every visitor the same file, so a phone can download the image made for a wide desktop screen, and a font loaded from a third-party host adds a request to another origin on every visit. `next/image` and `next/font` remove both costs, but only when they are configured to: without `sizes`, the browser assumes the image is as wide as the viewport, which can cause unnecessarily large downloads ✅[^img]; a remote image whose host matches no allowed pattern gets 400 Bad Request instead of rendering ✅[^img]; and because Google font files are downloaded at build time ✅[^font], the build machine itself has to reach the font host (Edge cases).

## Mental model
**Analogy:** `next/image` is a print shop that keeps a price list of print widths. You hand it the original photo (`src`) and a floor plan of how wide the frame is on each screen (`sizes`); it offers the browser a menu of prints (`srcset`), the browser orders the smallest one that fills the frame, and the shop only accepts originals from suppliers on its approved list (`remotePatterns`, `localPatterns`). `next/font` is buying the typeface once at build time and shipping it in your own boxes, instead of asking the type foundry for it at every customer's door.

**Artifact:** what an image without `sizes` renders, from the Image Component reference ✅[^img]:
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
- **`srcset` and `sizes`:** HTML attributes. `srcset` lists the available image files with their widths or pixel densities; `sizes` defines the size of the image at different breakpoints, which the browser uses to choose the most appropriate entry of the generated `srcset` ✅[^img]. Example: `sizes="(max-width: 768px) 100vw, 33vw"` means full viewport width on narrow screens, a third otherwise.
- **Image Optimization API:** the server endpoint that changes an image's quality, size or format, unless the image is `unoptimized`; the server always serves it at `/_next/image`, prefixed with `basePath` when configured; `images.path` changes the browser URL, not that server endpoint ✅[^img]. Like the shop's back room.
- **Loader:** a function that builds the image URL from `src`, `width` and `quality` ✅[^img]. The default loader points at `/_next/image`; a custom one can point at another image service.
- **LCP (Largest Contentful Paint):** the time until the largest image or text block in the viewport is drawn; a hero image is often that element.
- **Variable font:** one font file that covers a range of weights instead of one file per weight, like a dimmer instead of a row of on/off switches. Example: `weight: '100 900'` declares the range from 100 to 900 for a variable font ✅[^font].

## How it works
### `next/image`
Three actors take part:
- **The `<Image>` component** — its job: render an `<img>` with a `srcset`, via its props and the `images` config.
- **The browser** — its job: pick one candidate and request it, via `sizes` and its own viewport and pixel density.
- **The Image Optimization API** — its job: check, fetch, transform and cache the image, via the `images` config.

1. **The component needs a size.** `src` and `alt` are required ✅[^img]. You must set both `width` and `height` unless the image is statically imported or uses `fill`; they give the intrinsic size used for the aspect ratio, while CSS (Cascading Style Sheets) controls the rendered size ✅[^img]. When the size is unknown, the reference recommends `fill`, and the parent element must then have `position` set to `relative`, `fixed` or `absolute` ✅[^img].
2. **`sizes` shapes the `srcset`.** Without `sizes`, an image with a `width` gets a limited `srcset` (for example 1x, 2x), and a `fill` image gets one built from `deviceSizes` only, as if it spanned the full viewport; with `sizes`, Next.js generates a full `srcset` (for example 640w, 750w) ✅[^img]. The smaller `imageSizes` widths are used only for images that have `sizes` ✅[^img].
3. **The browser picks a candidate.** It uses `sizes` to choose the most appropriate size from the `srcset`; when `sizes` is missing it assumes `100vw` ✅[^img].
4. **The optimizer checks the request.** With `localPatterns` or `remotePatterns`, any other local path, or any other protocol, hostname, port or path for a remote image, gets 400 Bad Request ✅[^img]. A `quality` prop outside `qualities` is coerced to the closest allowed entry (with `[50, 75, 100]`, 80 is served as 75), while a direct request with an unlisted quality gets 400 ✅[^img].
5. **It fetches the source.** For security reasons the default loader does not forward headers when fetching `src`; for an image behind authentication the reference suggests `unoptimized` ✅[^img]. An allowed remote image that redirects is followed without checking `remotePatterns` again on the new location, and `maximumRedirects` limits or disables redirects ✅[^img].
6. **It chooses a format.** Next.js reads the request's `Accept` header; when it matches several configured formats, the first in the array wins, and with no match (or an animated source) the original format is kept ✅[^img]. A proxy or CDN (content delivery network) in front of a self-hosted Next.js must forward the `Accept` header ✅[^img].
7. **It caches the result.** The optimized image's max age is the larger of `minimumCacheTTL` and the upstream `Cache-Control` header; there is no mechanism to invalidate the cache at this time, so otherwise you may need to change the `src` prop or delete the cached file under `<distDir>/cache/images` ✅[^img]. With several formats configured, each format is cached separately ✅[^img].
8. **A custom loader takes over the checks.** Most `images` options, including the security options `remotePatterns`, `localPatterns` and `dangerouslyAllowLocalIP`, configure only the built-in optimizer and do not apply to a custom loader; the loader has to implement similar protections ✅[^img].
9. **Self-hosting.** The optimizer works with zero configuration under `next start`; a separate service can be plugged in through an image loader; a static export can use Image Optimization through a custom loader, with images optimized at run time, not during the build; and on glibc-based Linux it may need extra configuration to avoid excessive memory use ✅[^selfhost].

### `next/font`
Three actors take part:
- **The font loader call** — its job: declare a font, via `next/font/google` (one function per font) or `next/font/local` (a `src` path) and options.
- **`next build`** — its job: download and package the font files, via the build.
- **The browser** — its job: load the font from your own domain, via the `@font-face` rules, class names and preload links Next.js emits.

1. **The build downloads Google fonts.** CSS and font files are downloaded at build time and self-hosted with the rest of the static assets, and the browser sends no requests to Google ✅[^font]; they are served from the same domain as the deployment ✅[^guide-font].
2. **Each call is one instance.** Every call to a font function hosts that font as one instance, so a font used in several places should be loaded in one place, a font definitions file, and imported where needed ✅[^font].
3. **Variable fonts first.** The Getting Started guide recommends variable fonts for the best performance and flexibility, and a `weight` when a variable font is not possible ✅[^guide-font]; `weight` is required if the font is not variable ✅[^font]. For a variable Google font only the weight axis is included by default, to keep the file size down; `axes` adds others ✅[^font].
4. **Local files resolve next to the caller.** With `next/font/local`, `src` is resolved relative to the file that calls `localFont`, and the files can live anywhere in the project, including `public` or inside `app` ✅[^guide-font].
5. **Preloading follows the file type.** A font is preloaded only on the routes related to where it is called: a page's own route, every route wrapped by a layout, or every route for the root layout ✅[^font]. The `subsets` you list get a preload `<link>` in `<head>` when `preload` is `true`, the default ✅[^font].
6. **Scope follows the component.** Fonts are scoped to the component they are used in; applying one to the whole app means adding it to the root layout ✅[^guide-font]. A loaded font is applied through its `className`, its `style` object, or a CSS variable named with the `variable` option ✅[^font]. In the Font Module reference's CSS variable example, the root layout loads `Inter` (`variable: '--font-inter'`) and `Roboto_Mono` (`variable: '--font-roboto-mono'`), puts both `.variable` class names on `<html>`, and global CSS sets `html { font-family: var(--font-inter); }` and `h1 { font-family: var(--font-roboto-mono); }`, applying Inter globally and Roboto Mono to every `<h1>` ✅[^font]. With Tailwind CSS 4, the Vercel Academy fonts lesson maps `--font-sans` to `var(--font-inter)` inside `@theme inline` in `globals.css`, so `font-sans` uses the custom font ✅[^academy-font].

## Worked example
**Recorded run** (`probe-15`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, sharp 0.35.6, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The probe takes the Vercel Academy images lesson's gallery setup: in `next.config`, `qualities: [75, 80, 85]`, `formats: ['image/avif', 'image/webp']` and a `remotePatterns` entry for `https` and the host `picsum.photos`, where the lesson's images come from; a hero image with `fill`, `preload`, `quality={85}` and `sizes="(max-width: 896px) 100vw, 896px"`; and gallery images with `fill`, `quality={80}` and `sizes="(max-width: 768px) 50vw, 400px"` ✅[^academy-img]. Because the sandbox has no network, the probe changes two of these: its images are two generated local PNGs, a hero (`public/hero.png`, 1200×600) and one card (`public/card.png`, 800×600), and its `remotePatterns` entry names the host `images.example.com` instead (`{ protocol: 'https', hostname: 'images.example.com' }`). For `next/font`, because `next/font/google` cannot fetch offline, it loads the image's own `geist-latin.woff2` and `geist-mono-latin.woff2` through `next/font/local` with `variable: '--font-geist'` and `'--font-geist-mono'`, applies both `.variable` classes to `<html>`, and references them in `app/globals.css`. The output below leaves out the line that prints the hero `<img>` tag (it is in the harness result):

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15 1

# output (probe-15, exit 0, 8.2 s, trimmed):
versions: next 16.5.2, react 19.3.1, sharp 0.35.6, node v24.22.1
build exit: 0
html class sample: <html class="_3RN1a_variable SCeuCa_variable">
font preload links: <link rel="preload" href="/_next/static/media/geist_latin-s.p.3rd3ws2mg35i0.woff2" as="font" crossorigin="" type="font/woff2"/> <link rel="preload" href="/_next/static/media/geist_mono_latin-s.p.3f30ggp2vw8zj.woff2" as="font" crossorigin="" type="font/woff2"/>
avif len=415, webp len=448
result: preloadLink=true preloadFont=true heroImgSizes=true heroImgSrcset=true cardImgSizes=true cardImgSrcset=true avif=200:image/avif webp=200:image/webp badQ=400 badHost=400 fontVars=true
```

Observed in next 16.5.2 with sharp 0.35.6 in that run ✅[^probe-15].
- `GET /` emitted a `<link rel="preload" as="image">` containing `hero.png` and `q=85`, a hero `<img>` with `sizes="(max-width: 896px) 100vw, 896px"` and a `srcset` entry `hero.png&amp;w=828&amp;q=85`, a card `<img>` with `sizes="(max-width: 768px) 50vw, 400px"` and a `srcset` entry `card.png&amp;w=640&amp;q=80`, and a `<link rel="preload" as="font">`.
- `GET /_next/image?url=%2Fhero.png&w=640&q=85` answered `200` with `content-type: image/avif` for `Accept: image/avif,image/webp,*/*`, and `200` with `content-type: image/webp` for `Accept: image/webp,*/*`.
- `GET /_next/image` answered `400` both for an unlisted quality (`q=90`) and for an unlisted remote host (`https://evil.example/a.jpg`).
- Built CSS chunks contained `@font-face`, `.woff2`, `--font-geist`, and `--font-geist-mono`.

Which `srcset` candidate a mobile browser chooses at runtime was not observed (the probe runs no browser). The lesson's `remotePatterns` entry names the host only; by the reference, an omitted `pathname` and `search` imply `**` (Edge cases).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A `fill` image without `sizes` | `srcset` from `deviceSizes` only ✅[^img] | Next.js treats it as spanning the full viewport ✅[^img]; a missing `sizes` can make the browser download a much larger image than needed, especially on mobile, while the page still looks right ✅[^debugbear] |
| A remote host in no `remotePatterns` entry | 400 Bad Request ✅[^img] | Only matching URLs are optimized |
| A pattern without `pathname` or `search` | `**` is implied for them, which the reference does not recommend because it may let malicious actors optimize URLs you did not intend ✅[^img] | The Vercel Academy solution allows a host by `protocol` and `hostname` only ✅[^academy-img]; the Getting Started page asks for patterns as specific as possible, with an example that sets `protocol`, `hostname`, `port`, `pathname` and `search` for one bucket path ✅[^guide-img] |
| `images.domains` | Deprecated; use `images.remotePatterns` for improved security ✅[^upgrade] | A Rank 4 blog post updated in April 2026 still shows `domains` ✅[^debugbear]; the upgrade guide (Rank 1) governs |
| A local `src` with a query string (`/assets/photo?v=1`) on 16 | Needs a matching `images.localPatterns` entry with `search` ✅[^upgrade] | To prevent enumeration attacks ✅[^upgrade] |
| A server in a VPC (virtual private cloud) with split-horizon DNS (Domain Name System) | 400 Bad Request ✅[^img] | Local IP optimization is blocked by default; `dangerouslyAllowLocalIP: true` only on private networks, once you understand the SSRF (server-side request forgery) risk ✅[^img] |
| An SVG `src` | The reference recommends `unoptimized` over `dangerouslyAllowSVG`; it happens automatically when `src` ends with `.svg` ✅[^img] | An untrusted SVG served from your origin can introduce vulnerabilities without the proper `Content-Disposition` and Content Security Policy headers ✅[^img] |
| A source image that changed upstream | The cached optimized copy is not invalidated: there is no mechanism for it at this time ✅[^img] | Change the `src` prop or delete the cached file under `<distDir>/cache/images` ✅[^img] |
| `next/font/google` in a build without Internet access (Rank 6 report, Next.js 14.2.5) | `Failed to fetch font "Inter"` ✅[^disc-68907] | The download happens in `next build` ✅[^font]; use `next/font/local` with font files kept in the project ✅[^guide-font] |
| The same font loaded in two files | Two instances of the font ✅[^font] | Each call hosts one instance; load once in a font definitions file ✅[^font] |
| A font loaded in one page | Preloaded only on that page's route ✅[^font] | Preloading follows the type of file where the font is used: page, layout or root layout ✅[^font]; a font exported from a font definitions file and imported where needed is preloaded only where it is rendered ✅[^font] |
| No `subsets` while `preload` is `true` | A warning ✅[^font] | Google Fonts are subset automatically and you choose which subsets to preload ✅[^font] |
| "`qualities` is required in 16" (Rank 6 post) | A DEV Community post calls it a required config ✅[^devto] | The reference (Rank 1) also says the field is required starting with Next.js 16, but documents `[75]` as the default used when no configuration is provided ✅[^img] |
| `sharp` after `npm install next@16.5.2` (lab run, Windows 11, Node.js 24.22.1, npm 11.19.1) | `node_modules/sharp` 0.35.6 was present, with `@img/sharp-win32-x64` and `@img/colour`, although the install command did not name `sharp` ✅[^lab] | `npm ls sharp` showed it under `next@16.5.2`, and `next`'s `optionalDependencies` list `"sharp":"^0.35.6"` ✅[^lab] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `preload` | Starts loading one known LCP image, such as a hero image, before the browser discovers its `<img>` ✅[^img] | Not for several possible LCP images or together with `loading`, and sets no fetch priority on its own ✅[^img] |
| `loading="eager"` plus `fetchPriority="high"` | The reference's choice in most cases for an above-the-fold image ✅[^img] | No `<link>` in `<head>` from Next.js; React may still preload eagerly loaded images during server rendering ✅[^img] |
| AVIF in `formats` | Compresses about 20% smaller than WebP ✅[^img] | About 50% longer to encode and a separate cache per format; the reference still recommends WebP for most use cases ✅[^img] |
| High `minimumCacheTTL` | Fewer revalidations and potentially lower cost ✅[^img] | No way to invalidate; the reference says to keep it low, and a static image import, which hashes the file contents and gets a long-lived immutable `Cache-Control` header, is often better ✅[^img] |
| `next/font/google` | Any Google Font, self-hosted automatically and served from the deployment's own domain ✅[^guide-font] | The build needs Internet access ✅[^disc-68907] |
| `next/font/local` | Builds without Internet access; files anywhere in the project ✅[^guide-font] | Font files updated by hand when the upstream font changes ✅[^disc-68907] |
| A custom loader | Images served by another service ✅[^selfhost] | `remotePatterns`, `localPatterns` and `dangerouslyAllowLocalIP` no longer apply; the loader must protect itself ✅[^img] |

## Takeaways
- Give every `fill` or CSS-responsive image a `sizes` value that matches its real width at each breakpoint. [rule-candidate]
- Allow remote images with `remotePatterns` entries that set `protocol`, `hostname`, `pathname` and `search`; never use `images.domains`. [rule-candidate]
- List every `quality` value the app uses in `images.qualities`.
- Load each font once in a font definitions file, in the root layout when the whole app uses it; prefer variable fonts. [rule-candidate]
- Use `next/font/local` with committed font files when builds run without Internet access.
- After upgrading to 16, re-check image behaviour against `nextjs/versions-and-upgrade.md`.

## Verification status
- Verified: 88 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/metadata-and-assets/metadata-and-assets-deep-dive.md` — the deep dive this doc was synthesized from.
- `research/nextjs/lab-gaps-2026-12-16/` — lab run on 2026-12-16 (commands and results in its `README.md`, run E; raw output in `out/E-sharp.txt`): `npm install --save-exact next@16.5.2` with react and react-dom 19.3.1 and four UI libraries, npm 11.19.1, Node.js 24.22.1 on Windows 11. It showed that `sharp` 0.35.6 was installed as an optional dependency of `next`. Whether the image optimizer used it was not checked. Backs: Edge cases (`sharp`). [^lab]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15/probes/probe-15.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15/probes/probe-15.js) — the `probe-15` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, sharp 0.35.6, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries the image and font preload links, the `sizes` and `srcset` of the hero's and the card's own `<img>` tags, the optimizer's statuses and content types, and the font CSS check; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-15]
- [Image Component](https://nextjs.org/docs/app/api-reference/components/image) — Vercel (Next.js docs), living. Rank 1. Backs: props, `srcset` generation, patterns, qualities, formats, cache, custom loaders, SVG, local IP. [^img]
- [Image Optimization (Getting Started)](https://nextjs.org/docs/app/getting-started/images) — Vercel (Next.js docs), living. Rank 1. Backs: narrow `remotePatterns` example. [^guide-img]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: build-time download, instances, options, preloading, CSS variable method. [^font]
- [Font Optimization (Getting Started)](https://nextjs.org/docs/app/getting-started/fonts) — Vercel (Next.js docs), living. Rank 1. Backs: same-domain serving, variable fonts, local fonts, scope. [^guide-font]
- [How to self-host your Next.js application](https://nextjs.org/docs/app/guides/self-hosting) — Vercel (Next.js docs), living. Rank 1. Backs: self-hosted Image Optimization. [^selfhost]
- [How to upgrade to version 16](https://nextjs.org/docs/app/guides/upgrading/version-16) — Vercel (Next.js docs), living. Rank 1. Backs: local images with query strings, `images.domains` deprecation. [^upgrade]
- [Images (next/image)](https://vercel.com/academy/nextjs-foundations/images-next-image) — Vercel Academy, living. Rank 1. Backs: Worked example, host-only pattern. [^academy-img]
- [Fonts (next/font)](https://vercel.com/academy/nextjs-foundations/fonts-with-next-font) — Vercel Academy, living. Rank 1. Backs: Worked example, Tailwind 4 font wiring. [^academy-font]
- [Next.js Image Optimization: The next/image Component](https://www.debugbear.com/blog/nextjs-image-optimization) — DebugBear, 2026. Rank 4. Backs: Edge cases, cost of a missing `sizes`, `images.domains`. [^debugbear]
- [Next.js downloads from fonts.googleapis.com during build (discussion #68907)](https://github.com/vercel/next.js/discussions/68907) — vercel/next.js discussion, 2024. Rank 6. Backs: offline build failure, local-files workaround. [^disc-68907]
- [Serving AI-Generated Images at Scale on Next.js: Formats, Cache and the App Router Traps](https://dev.to/casanovalabs/serving-ai-generated-images-at-scale-on-nextjs-formats-cache-and-the-app-router-traps-19c6) — CasaNova Labs on DEV Community, 2026. Rank 6. Backs: Edge cases, "`qualities` is required". [^devto]

## Related
- `nextjs/metadata-and-assets/metadata-images-and-fonts-reference.md` — every `next/image` prop, `images` key and `next/font` option with its default.
- `nextjs/metadata-and-assets/metadata-api-and-files.md` — OG images and icons generated with `ImageResponse`.
- `nextjs/versions-and-upgrade.md` — the image defaults changed in 16 and how to restore the old values.
- `nextjs/build-and-deployment/build-and-config-reference.md` — Image Optimization under a static export.
- `nextjs/build-and-deployment/build-outputs-and-self-hosting.md` — containers, cache handlers and the writable `.next` directory for a self-hosted optimizer.
- `nextjs/build-and-deployment/proxy.md` — keeping `_next/image` out of the Proxy `matcher`.
