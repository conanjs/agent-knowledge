---
schema: knowledge-doc/v1
type: how-to
topic: nextjs/rendering-and-routing
status: verified
applies-to: ["Next.js 16.x App Router (docs at v16.5.2)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [nextjs, app-router, i18n, internationalization, locale, proxy, accept-language, dictionaries, root-params, generatestaticparams]
derived-from: [nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md]
ranked-sources: true
---

# Internationalizing App Router routes with a `[lang]` segment

## Summary
**TL;DR:** The App Router has no built-in internationalization (i18n) routing: `useRouter` no longer returns `locale`, `locales`, `defaultLocale` or `domainLocales` ✅[^arm]. The Next.js guide builds it from ordinary parts: Proxy redirects a request without a supported locale in its path to a prefixed path, every special file sits under `app/[lang]`, and pages load per-locale dictionaries on the server ✅[^i18n]. The guide's `hasLocale` check uses the `in` operator, which a probe showed also accepts inherited names such as `toString` ✅[^probe-02].
**Use this when:** you add locale prefixes such as `/nl/products` to an App Router app, move a Pages Router app with an `i18n` config to the App Router, or a locale check, a Proxy redirect or a static build of locales misbehaves.
**Not this doc:** Proxy in general, its execution order and authorization → `nextjs/build-and-deployment/proxy.md`; dynamic segments and `generateStaticParams` rules → `nextjs/rendering-and-routing/file-conventions-reference.md`; the full investigation → `nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md`.

## Goal & prerequisites
**End state:** a request for `/products` is redirected to `/<locale>/products`; every page and layout receives `lang` from the URL; pages render text from a server-side dictionary for that locale; the listed locales are generated as static routes.

**Terms.**
- A *locale* is an identifier for a set of language and formatting preferences, usually the user's preferred language and possibly their region; `en-US` is English as spoken in the United States, `nl` is Dutch with no specific region ✅[^i18n].
- *Proxy* is the code in `proxy.js` that runs on the server before a request is completed and can, among other things, redirect it ✅[^proxy]; the guide uses it to redirect by locale ✅[^i18n]. Like a receptionist who reads the visitor's language badge and sends them to the right floor before they reach any office.
- A *dictionary* is an object that maps a key to a localized string, like a phrase book: `{ "products": { "cart": "Add to Cart" } }` in `dictionaries/en.json` ✅[^i18n].
- *Sub-path routing* puts the locale in the path (`/fr/products`); *domain routing* puts it in the host name (`my-site.fr/products`); the guide says routing can be internationalized either way ✅[^i18n]. The steps below use sub-paths.

**Prerequisites:**
- A Next.js 16 App Router app with no `i18n` key in `next.config.js`: built-in i18n features are no longer necessary in the app directory ✅[^arm]. Troubleshooting lists a build error that one report tied to that key.
- The two detection libraries the guide imports, `@formatjs/intl-localematcher` and `negotiator`, and the `server-only` package that its dictionary module imports ✅[^i18n]. For example: `npm install @formatjs/intl-localematcher negotiator server-only`.
- One list of locales. The guide's snippets use three different lists: `['en-US', 'nl-NL', 'nl']` in Proxy, `en` and `nl` dictionaries, and `en-US` and `de` in `generateStaticParams` ✅[^i18n]. The steps below use `en` and `nl` in every file, so the files agree with each other; that choice is this doc's, not the guide's.

## Steps
1. **Learn how the locale is chosen.** The browser sends the user's language preferences as the `Accept-Language` header, and the guide recommends choosing the locale from it ✅[^i18n]. Its example, with the guide's own values ✅[^i18n]:
   ```js
   import { match } from '@formatjs/intl-localematcher'
   import Negotiator from 'negotiator'

   const languages = new Negotiator({ headers: { 'accept-language': 'en-US,en;q=0.5' } }).languages()
   match(languages, ['en-US', 'nl-NL', 'nl'], 'en-US') // -> 'en-US'
   ```
2. **Create `proxy.js`** in the project root, or inside `src` if the app uses it, at the same level as `app` ✅[^proxy]. The guide's Proxy checks whether the pathname already holds a supported locale; if not, it prefixes the path with the chosen locale and returns `NextResponse.redirect` ✅[^i18n]. Adapted to this doc's list:
   ```js
   // proxy.js
   import { NextResponse } from 'next/server'

   const locales = ['en', 'nl']

   // The guide leaves this body to you: pick a locale from the request,
   // for example with match() as in step 1.
   function getLocale(request) { /* ... */ }

   export function proxy(request) {
     const { pathname } = request.nextUrl
     const pathnameHasLocale = locales.some(
       (locale) => pathname.startsWith(`/${locale}/`) || pathname === `/${locale}`
     )
     if (pathnameHasLocale) return

     request.nextUrl.pathname = `/${getLocale(request)}${pathname}`
     return NextResponse.redirect(request.nextUrl) // /products -> /<locale>/products
   }

   export const config = {
     matcher: ['/((?!_next).*)'], // the guide's matcher: skips internal _next paths
   }
   ```
   The guide's matcher skips `_next` paths only ✅[^i18n]; Troubleshooting has the stricter matcher of the Proxy reference page.
3. **Move every special file under `app/[lang]`.** The router then handles the locale as a dynamic segment and forwards `lang` to every layout and page; the root layout can move too, to `app/[lang]/layout.tsx` ✅[^i18n]. A page reads it from `params`, typed with the global `PageProps` helper ✅[^i18n]:
   ```tsx
   // app/[lang]/page.tsx  (/nl/products -> lang is "nl")
   export default async function Page({ params }: PageProps<'/[lang]'>) {
     const { lang } = await params
     // ...
   }
   ```
4. **Add one dictionary file per locale.** The guide's two files ✅[^i18n]: `dictionaries/en.json` with `{ "products": { "cart": "Add to Cart" } }` and `dictionaries/nl.json` with `{ "products": { "cart": "Toevoegen aan Winkelwagen" } }`.
5. **Add the loader `app/[lang]/dictionaries.ts`.** It imports `'server-only'`, loads each locale's JSON (JavaScript Object Notation) file with a dynamic `import()`, and exports `hasLocale` and `getDictionary` ✅[^i18n]:
   ```ts
   import 'server-only'

   const dictionaries = {
     en: () => import('./dictionaries/en.json').then((m) => m.default),
     nl: () => import('./dictionaries/nl.json').then((m) => m.default),
   }

   export type Locale = keyof typeof dictionaries
   export const hasLocale = (locale: string): locale is Locale => locale in dictionaries // see Troubleshooting
   export const getDictionary = async (locale: Locale) => dictionaries[locale]()
   ```
6. **Use the dictionary in a page.** `lang` is typed as `string`, so `hasLocale` narrows it to the supported locales, and `notFound()` renders the not-found UI (user interface) for an unsupported one ✅[^i18n]:
   ```tsx
   // app/[lang]/page.tsx
   import { notFound } from 'next/navigation'
   import { getDictionary, hasLocale } from './dictionaries'

   export default async function Page({ params }: PageProps<'/[lang]'>) {
     const { lang } = await params
     if (!hasLocale(lang)) notFound()
     const dict = await getDictionary(lang)
     return <button>{dict.products.cart}</button>
   }
   ```
   Layouts and pages are Server Components by default, so the translation files do not add to the client-side JavaScript bundle; only the resulting HTML is sent to the browser ✅[^i18n].
7. **Optional: read the locale anywhere on the server with `next/root-params`.** It exports a getter for each dynamic segment above the root layout, so with every route under `app/[lang]`, `lang` is a root parameter; the guide moves the lookup into `getDictionary`, which then takes no argument and calls `notFound()` itself ✅[^i18n]. A file that imports `next/root-params` needs no `import 'server-only'`, because the import already fails at build time in a Client Component ✅[^i18n].
8. **Generate the locales as static routes.** Add `generateStaticParams` to a page or layout; in the root layout it covers the whole app, and the layout sets `<html lang>` from `params` ✅[^i18n]:
   ```tsx
   // app/[lang]/layout.tsx
   export async function generateStaticParams() {
     return [{ lang: 'en' }, { lang: 'nl' }]
   }

   export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
     return <html lang={(await params).lang}><body>{children}</body></html>
   }
   ```

## Verify
The first two checks were run by the research run of 2026-12-16, each once, on Node.js 24.22.1 (image `node:24.22.1-alpine`, kernel 6.18.58.1-microsoft-standard-WSL2); they test the guide's code with the guide's values, outside Next.js. The other checks were not run.

- **Run:** the guide's pathname check on five paths, `node research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-01.js` from the knowledge-base repository. Expected and observed: `/products->/en-US/products; /nl-NL/products->keep; /nl->keep; /nlx/products->/en-US/nlx/products; /->/en-US/` ✅[^probe-01]. So `/nl` and `/nl-NL/products` pass through, and `/nlx/products` is not mistaken for a `nl` path.
- **Run:** the guide's `hasLocale` on five names, `node research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-02.js`. Observed: `en=true nl=true de=false toString=true constructor=true | hasOwn toString=false` ✅[^probe-02]. A `true` for `toString` means the `in` pitfall of Troubleshooting applies to your loader too.
- **Not run:** with `next dev` running, `curl -i http://localhost:3000/products`. Expected: a redirect to `/<locale>/products`, where `<locale>` is what `getLocale` returned; the guide's comment gives `/products` becoming `/en-US/products` ✅[^i18n].
- **Not run:** `curl -i http://localhost:3000/nl`. Expected: no redirect, because the pathname equals a supported locale and Proxy returns early ✅[^i18n].
- **Not run:** open `/en` and `/nl`. Expected: the button reads `Add to Cart` and `Toevoegen aan Winkelwagen`, and the page source contains `<html lang="en">` and `<html lang="nl">` ✅[^i18n].
- **Not run:** request a CSS (Cascading Style Sheets) file under `/_next/static/` and a file from `public/` that your matcher excludes. Expected: the file itself, not a redirect, because the matcher sets the paths Proxy runs on ✅[^proxy].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `hasLocale('toString')` and `hasLocale('constructor')` return `true` ✅[^probe-02] | The guide's `hasLocale` uses `locale in dictionaries` ✅[^i18n]; `in` also finds names the object inherits ✅[^probe-02] | Check own keys, for example `Object.hasOwn(dictionaries, locale)`, which returned `false` for `toString` in the same run ✅[^probe-02] |
| A locale that Proxy accepts renders the not-found UI | The guide's snippets use three locale lists ✅[^i18n]; on Node.js 24.22.1 the probe's copy of the guide's `hasLocale` returned `false` for `de`, a code that is not a dictionary key, and `true` for inherited names such as `toString` (row above) ✅[^probe-02], and the page then calls `notFound()` ✅[^i18n] | Use the same list in `proxy.js`, the dictionary keys and `generateStaticParams` |
| CSS, JavaScript or images stop loading once Proxy redirects | Proxy runs on every request its matcher does not exclude, including `_next/static`, `_next/image` and `public/` assets, and redirects there can block those files ✅[^proxy]; the guide's matcher skips `_next` paths only ✅[^i18n] | Exclude those paths with a negative matcher, as the Proxy reference page advises; its documented matcher excludes `api`, `_next/static`, `_next/image`, `favicon.ico`, `sitemap.xml` and `robots.txt` ✅[^proxy], and another of its examples also excludes files ending in `.png` ✅[^proxy]. Add your own `public/` files the same way |
| After a matcher change, some paths, and the Server Function calls on them, no longer pass through Proxy | A matcher that excludes a path also skips Server Function calls on that path, so a matcher change can silently remove Proxy coverage ✅[^proxy] | After every matcher change, re-check which routes and Server Functions it still covers |
| `next build` fails with "The provided export path '/' doesn't match the '/[lang]/page' page." | One report (a GitHub issue, Rank 6): an `i18n` key in `next.config.js` together with `generateStaticParams` in an App Router page; a contributor still reproduced it on 16.4.0-canary.8 and closed it as a duplicate of #46622, with no fix version stated ✅[^iss] | Remove the `i18n` key: the reporter's build worked once that section was commented out ✅[^iss], and the App Router does not need built-in i18n ✅[^arm] |
| `useRouter()` has no `locale`, `locales`, `defaultLocale` or `domainLocales` | They were removed from the App Router's `useRouter` ✅[^arm] | Read `lang` from `params` (step 3) or from `next/root-params` (step 7) |
| The `lang` getter from `next/root-params` fails in a Client Component, a Server Action or a Route Handler | Root parameter getters run in Server Components and server-side utilities only ✅[^i18n] | Read the locale in a Server Component and pass it down, or read `params` |

## Takeaways
- Put every special file under `app/[lang]` and read the locale from `params` or `next/root-params`, never from a `next.config` `i18n` key. [rule-candidate]
- Validate a locale against the dictionary's own keys (`Object.hasOwn`), not with `in`. [rule-candidate]
- Keep one locale list for Proxy, the dictionaries and `generateStaticParams`. [rule-candidate]
- Give a redirecting Proxy a matcher that excludes `_next/static`, `_next/image` and public files. [rule-candidate]
- Load dictionaries in Server Components behind `'server-only'`, so translations never reach the client bundle.

## Verification status
- Verified: 48 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md` — the deep dive this doc was synthesized from.
- [Internationalization](https://nextjs.org/docs/app/guides/internationalization) — Vercel (Next.js docs), 2026. Rank 1. Backs: locale detection, Proxy redirect, `[lang]` routing, dictionaries, `next/root-params`, static params. [^i18n]
- [How to migrate from Pages to the App Router](https://nextjs.org/docs/app/guides/migrating/app-router-migration) — Vercel (Next.js docs), 2026. Rank 1. Backs: built-in i18n not needed in the app directory, `useRouter` values removed. [^arm]
- [proxy.js](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) — Vercel (Next.js docs), 2026. Rank 1. Backs: file location, matcher pitfalls, the documented matcher, Server Function coverage. [^proxy]
- [generateStaticParams breaks build when i18n is defined in next.config.js (issue #55331)](https://github.com/vercel/next.js/issues/55331) — GitHub issue, 2023. Rank 6. Backs: Troubleshooting, the `i18n` build error, one report. [^iss]
- `research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-01.js` — verify probe of the research run of 2026-12-16, run once on Node.js 24.22.1 (`node:24.22.1-alpine`); prints the guide's pathname check for five paths (result in `verdicts/round-2.harness.json` of the same run). [^probe-01]
- `research/nextjs/client-cache-connection-and-i18n-2026-12-16/probes/probe-02.js` — verify probe of the same run, run once on Node.js 24.22.1 (`node:24.22.1-alpine`); prints the guide's `hasLocale` for five names and `Object.hasOwn` for `toString`. [^probe-02]

## Related
- `nextjs/build-and-deployment/proxy.md` — Proxy, its matcher and execution order, and why authorization does not belong only there.
- `nextjs/rendering-and-routing/file-conventions-reference.md` — dynamic segments, `generateStaticParams` and `dynamicParams`.
- `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` — what makes a route static or dynamic, and `params` as a promise.
- `nextjs/rendering-and-routing/client-cache-and-request-time-data.md` — runtime data such as `params` under Cache Components.
- `nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md` — the full investigation.
