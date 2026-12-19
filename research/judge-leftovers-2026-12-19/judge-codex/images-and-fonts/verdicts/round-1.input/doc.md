# Changed passages: knowledge/nextjs/metadata-and-assets/images-and-fonts.md
Commit: bb25b9d3. Only claims.json is in scope; unchanged rows are context. Source walkthrough labels are provenance disclosures, not evidence of execution.


## Worked example
**Source walkthrough, not a recorded run.** The responsive gallery of the Vercel Academy images lesson (Rank 1), with the values its code sets and the checks it tells the reader to make; nothing below was run for this doc ✅[^academy-img]:

| Step | Value | Effect |
|---|---|---|
| 1 | `next.config.ts`: `qualities: [75, 80, 85]`, one `remotePatterns` entry (`https` and the lesson's placeholder-image host), `formats: ['image/avif', 'image/webp']` | The qualities used below are allowed, and AVIF is offered first |
| 2 | Hero: `fill`, `preload`, `quality={85}`, `sizes="(max-width: 896px) 100vw, 896px"` inside an `aspect-video` wrapper | Preloaded as the page's LCP candidate |
| 3 | Two-column gallery: `fill`, `quality={80}`, `sizes="(max-width: 768px) 50vw, 400px"` | Half the viewport on narrow screens, 400 pixels otherwise |
| 4 | The checks the lesson lists (not run here) | Page source holds a `<link rel="preload" ...>` for the hero; smaller images are fetched on mobile viewports; DevTools shows `image/webp` or `image/avif` responses from `/_next/image` |

The lesson's pattern names the host only; by the reference, an omitted `pathname` and `search` imply `**` (Edge cases).

A second source walkthrough, for fonts, follows the Font Module reference's CSS variable example ✅[^font]: the root layout loads `Inter` with `variable: '--font-inter'` and `Roboto_Mono` with `variable: '--font-roboto-mono'`, and puts both `.variable` class names on `<html>`; the global CSS sets `html { font-family: var(--font-inter); }` and `h1 { font-family: var(--font-roboto-mono); }`. The reference gives the result: Inter is applied globally and every `<h1>` is styled with Roboto Mono. With Tailwind CSS 4, the Vercel Academy fonts lesson maps `--font-sans` to `var(--font-inter)` inside `@theme inline` in `globals.css`, so the `font-sans` utility class uses the custom font ✅[^academy-font].


## References
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: build-time download, instances, options, preloading, CSS variable method. [^font]
- [Images (next/image)](https://vercel.com/academy/nextjs-foundations/images-next-image) — Vercel Academy, living. Rank 1. Backs: Worked example, host-only pattern. [^academy-img]
- [Fonts (next/font)](https://vercel.com/academy/nextjs-foundations/fonts-with-next-font) — Vercel Academy, living. Rank 1. Backs: Worked example, Tailwind 4 font wiring. [^academy-font]
