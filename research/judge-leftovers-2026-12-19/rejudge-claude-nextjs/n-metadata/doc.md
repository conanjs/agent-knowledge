# Judge input: Re-judge of commit fe92d939 (Claude), metadata-api-and-files.md: the Worked example and the probe-16 References entry (HEAD fcb9d8e5)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] The Next.js Metadata API and metadata files
Doc D1: `knowledge/nextjs/metadata-and-assets/metadata-api-and-files.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs read on nextjs.org and at tag v16.5.2)", "App Router", "sources read 2026-12-16"]

## [D1] Worked example
## Worked example
**Recorded run** (`probe-16`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The root layout sets `metadataBase: new URL('http://127.0.0.1:3128')`, `title: 'Acme'`, and `openGraph: { title: 'Acme', description: 'Acme is a...' }`. `app/about/page.js` sets `title: 'About'` only, with `app/about/opengraph-image.js` (`alt = 'About Acme'`, `size = { width: 1200, height: 630 }`, `contentType = 'image/png'`, returning an `ImageResponse` with the image's `Geist-Regular.ttf` font). `app/blog/page.js` sets `title: 'Blog'` and `openGraph: { title: 'Blog' }` (shallow overwrite). `app/icon.js` exports `size = { width: 32, height: 32 }` and `contentType = 'image/png'`, returning an `ImageResponse`:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-16 1

# output (probe-16, exit 0, 9.9 s):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
build exit: 0
about og:image=http://127.0.0.1:3128/about/opengraph-image?06d4209a713f7572 type=image/png size=1200x630
about icon link=<link rel="icon" href="/icon?835b59330fd488c9" type="image/png" sizes="32x32"/>
result: about title=About ogTitle=Acme ogDesc=Acme is a... ogImage=http://127.0.0.1:3128/about/opengraph-image?<hash> ogAlt=About Acme ogImgType=image/png ogImgWidth=1200 ogImgHeight=630 ogImg=200:1200x630 iconHref=/icon?<hash> iconType=image/png iconSizes=32x32 icon=200:32x32; blog title=Blog ogTitle=Blog ogDesc=false
```

The probe prints each generated URL's hexadecimal hash as `<hash>` in the `result:` line, after checking its form. Observed in next 16.5.2 in that run ✅[^probe-16].
- `/about` rendered `<title>About</title>`, inherited `og:title="Acme"` and `og:description="Acme is a..."`, and emitted `og:image` with the URL `http://127.0.0.1:3128/about/opengraph-image?` followed by a hash, `og:image:alt="About Acme"`, `og:image:type="image/png"`, `og:image:width="1200"` and `og:image:height="630"`, plus a `<link rel="icon">` with `href` `/icon?` followed by a hash, `type="image/png"` and `sizes="32x32"`.
- Fetching the generated `og:image` URL returned `200` with a PNG (`89 50 4e 47`) of `1200×630` pixels; fetching the icon URL returned `200` with a PNG of `32×32` pixels.
- `/blog` rendered `<title>Blog</title>` and `og:title="Blog"`, and omitted `og:description` because its `openGraph` object replaced the layout's.

By the reference, an explicit `openGraph.images` on `/about` would override the colocated `opengraph-image` file ✅[^D1-og]. These tags match the `<head>` output that the file-convention references show for the same exports: `og:image`, `og:image:alt`, `og:image:type="image/png"`, `og:image:width="1200"` and `og:image:height="630"` for an `opengraph-image` with `alt = 'About Acme'`, `size = { width: 1200, height: 630 }` and `contentType = 'image/png'`, and `<link rel="icon" href="/icon?<generated>" type="image/png" sizes="32x32" />` for an `icon` with `size = { width: 32, height: 32 }` and `contentType = 'image/png'` ✅[^D1-og][^D1-icons][^probe-16].

## References

### D1: `nextjs/metadata-and-assets/metadata-api-and-files.md`
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-16/probes/probe-16.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-16/probes/probe-16.js) — the `probe-16` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-16/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries the `/about` title and Open Graph tags (the `og:image` URL with its hash shown as `<hash>`, its alt, type, width and height), the icon link's `href`, `type` and `sizes`, the status and PNG size of both fetched images, and the `/blog` title, `og:title` and missing `og:description`; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-16/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-16]
- [opengraph-image and twitter-image (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/opengraph-image.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: image precedence, size limits, catch-all rule, generated image output. [^D1-og]
- [favicon, icon, and apple-icon (v16.5.2 docs source)](https://raw.githubusercontent.com/vercel/next.js/v16.5.2/docs/01-app/03-api-reference/03-file-conventions/01-metadata/app-icons.mdx) — Vercel / Next.js, 2026. Rank 1. Backs: generated icon output, favicon not generated by code. [^D1-icons]
