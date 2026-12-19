# Judge input: Judge of commit dd669f91 (Antigravity), images-and-fonts.md: every claim the commit added, moved or changed (How it works step 6, the Worked example) and the probe-15 References entry (HEAD e7f66f6f)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Images and fonts in Next.js: `next/image` and `next/font`
Doc D1: `knowledge/nextjs/metadata-and-assets/images-and-fonts.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]

## [D1] How it works
…
6. **Scope follows the component.** Fonts are scoped to the component they are used in; applying one to the whole app means adding it to the root layout ✅[^D1-guide-font]. A loaded font is applied through its `className`, its `style` object, or a CSS variable named with the `variable` option ✅[^D1-font]. In the Font Module reference's CSS variable example, the root layout loads `Inter` (`variable: '--font-inter'`) and `Roboto_Mono` (`variable: '--font-roboto-mono'`), puts both `.variable` class names on `<html>`, and global CSS sets `html { font-family: var(--font-inter); }` and `h1 { font-family: var(--font-roboto-mono); }`, applying Inter globally and Roboto Mono to every `<h1>` ✅[^D1-font]. With Tailwind CSS 4, the Vercel Academy fonts lesson maps `--font-sans` to `var(--font-inter)` inside `@theme inline` in `globals.css`, so `font-sans` uses the custom font ✅[^D1-academy-font].

## [D1] Worked example
**Recorded run** (`probe-15`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, sharp 0.35.6, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The probe adapts the Vercel Academy images lesson's responsive-gallery values (`qualities: [75, 80, 85]`, `formats: ['image/avif', 'image/webp']`, `remotePatterns: [{ protocol: 'https', hostname: 'images.example.com' }]`, hero with `fill`, `preload`, `quality={85}`, `sizes="(max-width: 896px) 100vw, 896px"`, card with `fill`, `quality={80}`, `sizes="(max-width: 768px) 50vw, 400px"`) using two generated local PNGs (`public/hero.png` 1200×600, `public/card.png` 800×600) instead of a remote host because the sandbox has no network. For `next/font`, because `next/font/google` cannot fetch offline, it loads the image's own `geist-latin.woff2` and `geist-mono-latin.woff2` through `next/font/local` with `variable: '--font-geist'` and `'--font-geist-mono'`, applies both `.variable` classes to `<html>`, and references them in `app/globals.css`:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/worked-nextjs-antigravity 1

# output (probe-15, exit 0, 15.3 s):
versions: next 16.5.2, react 19.3.1, sharp 0.35.6, node v24.22.1
build exit: 0
preloadFont: true, html class sample: <html class="_3RN1a_variable SCeuCa_variable">
avif len=415, webp len=448
result: preloadLink=true heroSizes=true cardSizes=true avif=200:image/avif webp=200:image/webp badQ=400 badHost=400 fontVars=true
```

Observed in next 16.5.2 with sharp 0.35.6 in that run ✅[^probe-15].
- `GET /` emitted a `<link rel="preload" as="image">` containing `q=85` for the hero, a hero `<img>` with `sizes="(max-width: 896px) 100vw, 896px"` and a `srcset` entry `hero.png&amp;w=828&amp;q=85`, a card `<img>` with `sizes="(max-width: 768px) 50vw, 400px"` and `card.png&amp;w=640&amp;q=80`, and a `<link rel="preload" as="font">`.
- `GET /_next/image?url=%2Fhero.png&w=640&q=85` answered `200` with `content-type: image/avif` (415 bytes) for `Accept: image/avif,image/webp,*/*`, and `200` with `content-type: image/webp` (448 bytes) for `Accept: image/webp,*/*`.
- `GET /_next/image` answered `400` both for an unlisted quality (`q=90`) and for an unlisted remote host (`https://evil.example/a.jpg`).
- Built CSS chunks contained `@font-face`, `.woff2`, `--font-geist`, and `--font-geist-mono`.

Which `srcset` candidate a mobile browser chooses at runtime was not observed (no browser in the harness). The lesson's `remotePatterns` entry names the host only; by the reference, an omitted `pathname` and `search` imply `**` (Edge cases).

## References

### D1: `nextjs/metadata-and-assets/images-and-fonts.md`
- [`research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-15.js`](../../../research/judge-leftovers-2026-12-19/worked-nextjs-antigravity/probes/probe-15.js) — `probe-15`, verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, sharp 0.35.6, Node.js 24.22.1, no network), 2026-12-19; result in `verdicts/round-1.harness.json`. Backs: Worked example. [^probe-15]
- [Font Module](https://nextjs.org/docs/app/api-reference/components/font) — Vercel (Next.js docs), living. Rank 1. Backs: build-time download, instances, options, preloading, CSS variable method. [^D1-font]
- [Font Optimization (Getting Started)](https://nextjs.org/docs/app/getting-started/fonts) — Vercel (Next.js docs), living. Rank 1. Backs: same-domain serving, variable fonts, local fonts, scope. [^D1-guide-font]
- [Fonts (next/font)](https://vercel.com/academy/nextjs-foundations/fonts-with-next-font) — Vercel Academy, living. Rank 1. Backs: Worked example, Tailwind 4 font wiring. [^D1-academy-font]
