# Judge input: Re-judge of commit fe92d939 (Claude), images-and-fonts.md: the Worked example and the probe-15 References entry (HEAD fcb9d8e5)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Images and fonts in Next.js: `next/image` and `next/font`
Doc D1: `knowledge/nextjs/metadata-and-assets/images-and-fonts.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]

## [D1] Worked example
## Worked example
**Recorded run** (`probe-15`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, sharp 0.35.6, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The probe takes the Vercel Academy images lesson's gallery setup: in `next.config`, `qualities: [75, 80, 85]`, `formats: ['image/avif', 'image/webp']` and a `remotePatterns` entry for `https` and the host `picsum.photos`, where the lesson's images come from; a hero image with `fill`, `preload`, `quality={85}` and `sizes="(max-width: 896px) 100vw, 896px"`; and gallery images with `fill`, `quality={80}` and `sizes="(max-width: 768px) 50vw, 400px"` ✅[^D1-academy-img]. Because the sandbox has no network, the probe changes two of these: its images are two generated local PNGs, a hero (`public/hero.png`, 1200×600) and one card (`public/card.png`, 800×600), and its `remotePatterns` entry names the host `images.example.com` instead (`{ protocol: 'https', hostname: 'images.example.com' }`). For `next/font`, because `next/font/google` cannot fetch offline, it loads the image's own `geist-latin.woff2` and `geist-mono-latin.woff2` through `next/font/local` with `variable: '--font-geist'` and `'--font-geist-mono'`, applies both `.variable` classes to `<html>`, and references them in `app/globals.css`. The output below leaves out the line that prints the hero `<img>` tag (it is in the harness result):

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

## References

### D1: `nextjs/metadata-and-assets/images-and-fonts.md`
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15/probes/probe-15.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15/probes/probe-15.js) — the `probe-15` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, sharp 0.35.6, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries the image and font preload links, the `sizes` and `srcset` of the hero's and the card's own `<img>` tags, the optimizer's statuses and content types, and the font CSS check; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-15/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-15]
- [Images (next/image)](https://vercel.com/academy/nextjs-foundations/images-next-image) — Vercel Academy, living. Rank 1. Backs: Worked example, host-only pattern. [^D1-academy-img]
