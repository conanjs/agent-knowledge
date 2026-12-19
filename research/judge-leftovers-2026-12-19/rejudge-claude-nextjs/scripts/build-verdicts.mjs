// build-verdicts.mjs: writes <group>/verdicts/round-1.json for each group of this re-judge (rejudge-claude-nextjs).
// The judgement (each claim's verdict, quote, note; scores; violations) is written below by hand. The script only
// fills what is mechanical: the judge field, the section map from the input's headings, the sources from stage1.json
// and harness.json (it checks each probe's block_sha against its code), each claim's text and heading from claims.json.
// Then run finish-verdict.mjs on each file for coverage and overall_score.
// usage: node build-verdicts.mjs <rejudge-claude-nextjs dir>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(process.argv[2] ?? '.');
const MODEL = 'claude-opus-5-5';
const PROMPT_SHA = 'c69dca7';
const tierB = {
  'https://docs.nestjs.com/security/authentication': { rank: 1, rank_scope: 'NestJS and its @nestjs/authentication package', rank_basis: 'tier B, rule 2: the project\'s own docs site (docs.nestjs.com), page about @nestjs/authentication (line 511)' },
  'https://github.com/unjs/httpxy': { rank: 1, rank_scope: 'httpxy', rank_basis: 'tier B, rule 2: the project\'s own repository (github.com/unjs/httpxy)' },
};

const V = (verdict, source, page_says, note = '', severity = 'none', probe) => ({ verdict, source, page_says, note, severity, ...(probe ? { probe } : {}) });
const versions = (p, line) => `${p} stdout: "${line}"`;
const NEXT_V = 'versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1';

const groups = {
  'n-client-cache': {
    scores: [5, 5, 5, 5],
    checks: {
      'D1-J1': V('observed', '[^probe-17]', versions('probe-17', NEXT_V), 'Status pass, exit 0, one run (runs 1) in kb-probe-next16:16.5.2; block_sha 6936f15c9611 matches probes/probe-17.js. The code runs the three builds the intro describes; expect= is the whole result line, so each build\'s exit code and each flag below is checked.', 'none', 'probe-17'),
      'D1-J2': V('observed', '[^probe-17] [^D1-conn]', 'probe-17 stdout: "buildA exit=0 routePartial=true shellHasFallback=true shellHasNumber=false"; conn: "The nearest boundary\'s fallback is prerendered into the static shell"', 'routePartial reads the build\'s route table for a "◐ /" line; shellHasFallback needs both <h1>Today</h1> and Drawing… in index.html; shellHasNumber=false checks the absence of "Your number:". The rule cell: conn lines 298 and 347.', 'none', 'probe-17'),
      'D1-J3': V('observed', '[^probe-17] [^D1-conn]', 'probe-17 stdout: "shellHasNumber=false reqsDiffer=true"; conn: "the code after connection() runs at request time"', 'reqsDiffer is true only when both responses carry a number after "Your number:" and the two numbers differ. The numbers themselves are no longer in the row (they stay in the output block).', 'none', 'probe-17'),
      'D1-J4': V('observed', '[^probe-17] [^D1-bpd]', 'probe-17 stdout: "buildB exit=1 blockingDynamic=true cacheFixNotForConnection=true"; bpd: "navigations to this route block instead of being instant" … "This fix does not apply to connection()"', 'blockingDynamic needs the blocking-prerender-dynamic link in the build output; cacheFixNotForConnection needs a [cache] line with "(does not apply to `connection()`)". bpd lines 758 and 912 (the "Cache the component or data" fix).', 'none', 'probe-17'),
      'D1-J5': V('observed', '[^probe-17] [^D1-mig]', 'probe-17 stdout: "buildC exit=1 blockingRandom=true mathRandom=true"; mig: "If a component must run at request time, call"', 'Earlier CRITICAL_FAIL fixed: expect= now ends "buildC exit=1 blockingRandom=true mathRandom=true", so the run fails on any other exit code or message. mathRandom needs the text "encountered the unstable value `Math.random()` while prerendering". The replacement: mig line 569 (connection() before the work, wrapped in <Suspense>).', 'none', 'probe-17'),
    },
  },
  'n-images-fonts': {
    scores: [5, 5, 5, 5],
    checks: {
      'D1-J1': V('entails', '[^D1-academy-img]', "academy-img: qualities: [75, 80, 85], … hostname: 'picsum.photos', … formats: ['image/avif', 'image/webp'] … fill preload quality={85} … fill quality={80}", 'Earlier SOFT_WARN fixed: the lesson values now carry [^D1-academy-img]. Saved page lines 202-260: next.config with qualities, remotePatterns (https, picsum.photos) and formats; the hero with fill, preload, quality={85}, sizes (max-width: 896px) 100vw, 896px; the gallery images with fill, quality={80}, sizes (max-width: 768px) 50vw, 400px; the images come from picsum.photos (lines 69, 224-238). The probe\'s own changes after the mark (two local PNGs, images.example.com) match probes/probe-15.js.'),
      'D1-J2': V('observed', '[^probe-15]', versions('probe-15', 'versions: next 16.5.2, react 19.3.1, sharp 0.35.6, node v24.22.1'), 'Status pass, exit 0, one run in kb-probe-next16:16.5.2; block_sha 91ec5b89b1fe matches probes/probe-15.js. A failed build exits 1. expect= is the whole result line.', 'none', 'probe-15'),
      'D1-J3': V('observed', '[^probe-15]', 'probe-15 stdout: "preloadLink=true preloadFont=true heroImgSizes=true heroImgSrcset=true cardImgSizes=true cardImgSrcset=true"', 'Earlier CRITICAL_FAIL fixed. preloadFont is now in the result line, read from <link> tags whose rel is preload and as is font. The sizes and srcset checks read the <img> tag whose alt is Hero or Card, so a preload link\'s imagesizes/imagesrcset can no longer match; preloadLink needs rel=preload, as=image, hero.png and q=85 in one <link>.', 'none', 'probe-15'),
      'D1-J4': V('observed', '[^probe-15]', 'probe-15 stdout: "avif=200:image/avif webp=200:image/webp"', 'Both Accept headers are the probe\'s own; status and content-type are in expect. The byte counts were dropped from the item (they stay in the output block).', 'none', 'probe-15'),
      'D1-J5': V('observed', '[^probe-15]', 'probe-15 stdout: "badQ=400 badHost=400"', 'The q=90 and https://evil.example/a.jpg requests are in the code; both statuses in expect.', 'none', 'probe-15'),
      'D1-J6': V('observed', '[^probe-15]', 'probe-15 stdout: "badHost=400 fontVars=true"', 'fontVars is true only when the built .css chunks contain all four strings.', 'none', 'probe-15'),
    },
  },
  'n-metadata': {
    scores: [5, 5, 5, 5],
    checks: {
      'D1-J1': V('observed', '[^probe-16]', versions('probe-16', NEXT_V), 'Status pass, exit 0, one run in kb-probe-next16:16.5.2; block_sha 0732c862d24b matches probes/probe-16.js. A failed build exits 1. The hash sentence is accurate: hashed() replaces only a trailing ?<8 or more hexadecimal characters> with ?<hash>, so any other URL form would print as is and fail expect=.', 'none', 'probe-16'),
      'D1-J2': V('observed', '[^probe-16]', 'probe-16 stdout: "ogImage=http://127.0.0.1:3128/about/opengraph-image?<hash> ogAlt=About Acme ogImgType=image/png ogImgWidth=1200 ogImgHeight=630" … "iconHref=/icon?<hash> iconType=image/png iconSizes=32x32"', 'Earlier SOFT_WARN fixed: every value the item gives (title, og:title, og:description, og:image URL form, alt, type, width, height, the icon link\'s href form, type and sizes) is in the result line, each read from its own tag. The item now gives each href as "followed by a hash", not the run\'s hash.', 'none', 'probe-16'),
      'D1-J3': V('observed', '[^probe-16]', 'probe-16 stdout: "ogImg=200:1200x630 iconHref" … "icon=200:32x32; blog title=Blog"', 'pngInfo checks the PNG signature 0x89504e47 and reads the IHDR width and height; both results in expect.', 'none', 'probe-16'),
      'D1-J4': V('observed', '[^probe-16]', 'probe-16 stdout: "blog title=Blog ogTitle=Blog ogDesc=false"', 'Earlier SOFT_WARN fixed: the /blog title and og:title are now in expect. The "because" rests on the run\'s own contrast, as in the earlier round: /about sets no openGraph and keeps the layout\'s description; /blog sets openGraph with a title only and has none.', 'none', 'probe-16'),
      'D1-J5': V('observed', '[^D1-og] [^D1-icons] [^probe-16]', 'og: `<meta property="og:image:type" content="image/png" />` and `<meta property="og:image:height" content="630" />`; icons: `<link rel="icon" href="/icon?<generated>" type="image/png" sizes="32x32" />`; probe-16 stdout: `ogImgType=image/png ogImgWidth=1200 ogImgHeight=630`', 'Earlier CRITICAL_FAIL fixed. The pages\' <head> outputs: opengraph-image lines 221-225 for the export at lines 116-122 (alt About Acme, 1200x630, image/png); app-icons line 168 for the icon export at lines 88-95 (32x32, image/png). The run\'s values for every tag the sentence lists are now in expect=, so a mismatch would fail the run.', 'none', 'probe-16'),
    },
  },
  'n-rendering-modes': {
    scores: [5, 5, 5, 5],
    checks: {
      'D1-J1': V('observed', '[^probe-18]', versions('probe-18', NEXT_V), 'Status pass, exit 0, one run in kb-probe-next16:16.5.2; block_sha d444fda76fef matches probes/probe-18.js. Build B failing exits 1; expect= is the whole result line. The intro\'s new wording (UserPreferences awaits cookies() and then waits 300 ms; the probe reads /blog chunk by chunk) matches the code.', 'none', 'probe-18'),
      'D1-J2': V('observed', '[^probe-18] [^D1-caching]', 'probe-18 stdout: "result: blogShell=ok"; caching: "During prerendering, the header (static) and blog posts (cached with use cache) become part of the static shell, along with the fallback UI for user preferences."', 'blogShell=ok needs all three strings in blog.html and no "Your theme:".', 'none', 'probe-18'),
      'D1-J3': V('observed', '[^probe-18] [^D1-caching]', 'probe-18 stdout: "blogNoCookie=light blogFallbackFirst=true"; caching: "The UI preferences stored in cookies stream in at request time."', 'Earlier SOFT_WARN fixed: the order is now checked. readStream notes the response chunk in which each text first appears, and blogFallbackFirst is true only when the theme first appears in a later chunk than the fallback. The times are no longer in the row.', 'none', 'probe-18'),
      'D1-J4': V('observed', '[^probe-18] [^D1-caching]', 'probe-18 stdout: "blogFallbackFirst=true blogDarkCookie=dark"; caching: "The UI preferences stored in cookies stream in at request time."', '', 'none', 'probe-18'),
      'D1-J5': V('observed', '[^probe-18] [^D1-caching]', 'probe-18 stdout: "shopTopAwaitExit=1 shopTopAwaitRuntimeData=true"; caching: "If this param is dynamic (not provided by generateStaticParams), it is runtime data and the layout cannot be prerendered."', 'Earlier WARN fixed: the rule cell now says what the page says (line 644, for the top-level await at lines 625-642), and the build failure is given as what this run did. The quoted error is checked (shopTopAwaitRuntimeData needs Route "/shop/[slug]": Next.js encountered uncached or runtime data during prerendering).', 'none', 'probe-18'),
      'D1-J6': V('observed', '[^probe-18] [^D1-caching]', 'probe-18 stdout: "shopSuspenseExit=0 shopShell=ok shopStream=boots"; caching: "Only SlugHeading streams in at request time. You can also pass the entire params promise and await it in the child component."', 'shopShell=ok needs Sidebar and Loading title... and no boots in [slug].html; shopStream needs <h1>boots</h1> in the response.', 'none', 'probe-18'),
    },
  },
  'n-revalidation': {
    scores: [5, 5, 5, 5],
    checks: {
      'D1-J1': V('observed', '[^probe-13]', versions('probe-13', NEXT_V), 'Status pass, exit 0, one run in kb-probe-next16:16.5.2; block_sha ef57949097c9 matches probes/probe-13.js. The command block now names this run folder (earlier SOFT_WARN fixed). A failed build exits 1; expect= is the whole result line.', 'none', 'probe-13'),
      'D1-J2': V('observed', '[^probe-13]', 'probe-13 stdout: "build exit=0 buildApiHits=1; initial=v1 cached=v1 apiHits=1"', 'The hit counts the item gives are now in expect.', 'none', 'probe-13'),
      'D1-J3': V('observed', '[^probe-13] [^D1-server-actions]', 'probe-13 stdout: "updateTag status=200 revalidatedHdr=1 actionBody=v2 nextGet=v2 apiHits=2"; server-actions: "The mutation, the cache invalidation, and the page re-render all complete in a single roundtrip."', 'Status, header, response label and hit count are all in expect now. The action returns \'updated\', so catalog-v2 in its response can only come from the re-rendered route.', 'none', 'probe-13'),
      'D1-J4': V('entails', '[^D1-cachelife]', 'cachelife: "Calling a revalidation function from a Server Action can clear client cache entries" … "clear prefetched routes and the pages kept for back/forward navigation"', 'Earlier SOFT_WARN fixed: the mark now closes the rule (cacheLife lines 261-263, which list updateTag), and "not observed here" follows it unmarked. The "can" of the list\'s lead-in sets which functions clear entries; the updateTag item itself is plain, and the doc keeps the Server Action condition.'),
      'D1-J5': V('observed', '[^probe-13] [^D1-revalidate-tag]', 'probe-13 stdout: "swr webhookOkTrue=true webhookHitsDelta=0"; revalidate-tag: "The next request for that data kicks off a revalidation and is served stale content while it runs"', 'webhookOkTrue checks that the body was exactly {"ok":true}; the doc\'s note under the output block says so.', 'none', 'probe-13'),
      'D1-J6': V('observed', '[^probe-13]', 'probe-13 stdout: "firstGet=v2 apiHitsAfterWait=3 laterGet=v3"', 'apiHitsAfterWait is now in expect and is read right after the 500 ms wait, as the item says. The revalidateTag page says the next request starts the revalidation (line 291), so "triggered" matches the docs.', 'none', 'probe-13'),
      'D1-J7': V('entails', '[^D1-revalidate-tag]', 'revalidate-tag: "Route Handler calls invalidate server-side cached data without immediately refreshing an open page\'s client cache."', 'Earlier WARN fixed: the sentence is the page\'s line 313, "immediately" kept; "not observed here" follows unmarked and is true of probe-13, which drives no browser.'),
      'D1-J8': V('observed', '[^probe-13] [^D1-revalidate-tag]', 'probe-13 stdout: "expire0 webhookOkTrue=true webhookHitsDelta=0 firstGet=v4 apiHits=4"; revalidate-tag: "Stale content is never served, so the next request is a blocking revalidate/cache miss."', 'The cache held v3 from the SWR stage, so v4 on the first GET means no stale content was served. apiHits=4 is the last value of expect=; the harness\'s stdout: check is a substring test, so it would also accept 40-49 (not a realistic count here).', 'none', 'probe-13'),
    },
  },
  'n-server-functions': {
    scores: [5, 5, 5, 5],
    checks: {
      'D1-J1': V('observed', '[^probe-14]', versions('probe-14', NEXT_V), 'Status pass, exit 0, one run in kb-probe-next16:16.5.2; block_sha 68a4bfe71002 matches probes/probe-14.js. A failed build exits 1; a missing action id throws. expect= is the whole result line.', 'none', 'probe-14'),
      'D1-J2': V('observed', '[^probe-14]', 'probe-14 stdout: "evilOrigin status=500 digest=true i7=false"', 'Earlier SOFT_WARN fixed: the call is written as the function receives it, with the body apart; the body matches JSON.stringify([arg]) in the code. The error digest is now in expect. The attribution to the Origin check rests on the run\'s own contrast: the next request differs only in Origin and succeeds.', 'none', 'probe-14'),
      'D1-J3': V('observed', '[^probe-14] [^D1-server-actions]', 'probe-14 stdout: "unsafeSameHost status=200 i7=true"; server-actions: "so anyone who can POST here can mark any item complete."', 'server-actions line 429 (the guide\'s unsafe example); "with a matching Origin" is the condition of its CSRF check (line 383).', 'none', 'probe-14'),
      'D1-J4': V('observed', '[^probe-14]', 'probe-14 stdout: "safeForeign status=200 reason=forbidden i8=false"', 'The refusal reason is now in expect; the regex needs {"ok":false,"reason":"…"}, so ok:false is checked too.', 'none', 'probe-14'),
      'D1-J5': V('observed', '[^probe-14]', 'probe-14 stdout: "safeOwner status=200 i1=true"', '', 'none', 'probe-14'),
    },
  },
  'n-fetching': {
    scores: [5, 5, 5, 5],
    checks: {
      'D1-J1': V('observed', '[^probe-12]', versions('probe-12', NEXT_V), 'Status pass in verdicts/round-2.harness.json of the Antigravity run; block_sha 578c98fd9cb6 matches probes/probe-12.js. That row was merged by hand from a scratch run, which the command block now says (earlier SOFT_WARN fixed).', 'none', 'probe-12'),
      'D1-J2': V('observed', '[^probe-12] [^D1-fetching]', 'probe-12 stdout: "preload hits=1 startedBeforeCheckDone=true"; fetching: "The item request continues while checkIsAvailable() runs."', 'The time ("1 ms before") was replaced by the relation expect= checks: startedBeforeCheckDone is the item request\'s start before the check\'s end, gated by hits=1 on both routes and both rendered bodies.', 'none', 'probe-12'),
      'D1-J3': V('observed', '[^probe-12] [^D1-fetching]', 'probe-12 stdout: "preload hits=1 startedBeforeCheckDone=true"; fetching: "the identical fetch call reuses the request that preload() started."', 'Earlier WARN fixed: the untested cause after the mark ("cold route-loading time") is gone.', 'none', 'probe-12'),
      'D1-J4': V('observed', '[^probe-12] [^D1-fetching]', 'probe-12 stdout: "waterfall hits=1 startedAfterCheckDone=true"; fetching: "Preloading starts the request earlier so it can run in parallel with that work and avoid a request waterfall."', 'The time ("402 ms after") was replaced by the checked relation: startedAfterCheckDone is the item request\'s start at or after the check\'s end.', 'none', 'probe-12'),
    },
  },
  'n-proxy': {
    scores: [5, 5, 5, 5],
    checks: {
      'D1-J1': V('observed', '[^probe-11]', versions('probe-11', NEXT_V), 'Status pass; block_sha 774e1670d02e matches probes/probe-11.js. expect= is the whole result line.', 'none', 'probe-11'),
      'D1-J2': V('observed', '[^probe-11] [^D1-proxy-ref]', 'probe-11 stdout: "/_next/static 200 proxy=false"; proxy-ref: "Without a `matcher`, Proxy runs on **every request**, including static files (`_next/static`)"', 'The row no longer names the run\'s chunk file. The code picks the first .js file the build wrote in .next/static/chunks (and throws if there is none) and requests it under /_next/static/chunks/, so the row\'s request is what the code sends; status and proxy=false are in expect, and row 1 (proxy=true) shows the log is captured.', 'none', 'probe-11'),
    },
  },
  auth: {
    scores: [5, 5, 5, 5],
    checks: {
      'D1-J1': V('observed', '[^probe-05]', 'probe-05 stdout: "cookie.secure false: sign-in 200, the API saw Origin http://localhost:3000 and Sec-Fetch-Site same-origin" … "default cookie settings: sign-in 200, the API saw Origin http://localhost:3000"', 'Earlier CRITICAL_FAIL fixed. Status pass, exit 0, one run in kb-probe-browser1:1.66.1; block_sha fd195ed99d21 matches probes/probe-05.js. The sign-in handler records the request\'s Origin; the record is cleared before each sign-in and prints "no request" if the handler did not run, and expect= now holds the Origin for both cookie settings. Versions printed: playwright 1.66.1, chromium 161.0.8219.4, @nestjs/authentication 1.0.0, @nestjs/core 12.6.3, next 16.5.2.', 'none', 'probe-05'),
      'D1-J2': V('observed', '[^probe-04]', 'probe-04 stdout: "through the rewrite the API saw Host localhost:4000, x-forwarded-host localhost:3000, Sec-Fetch-Site none; with the entry: sign-in 200, PATCH with no Origin 200"', 'Fixed (named out of scope in the earlier round): Host and x-forwarded-host are now in expect=, with every status the sentence gives. Status pass, one run in kb-probe-browser1:1.66.1 (block_sha d7718bca4eb9), which the References entry says, with the versions the run printed (@nestjs/authentication 1.0.0, @nestjs/core 12.6.3, next 16.5.2, node v24.22.1). Weak spot for "no Sec-Fetch-Site" (see violations): the probe prints none both when the header is absent and when its value is the valid value none, and it reads the headers of a separate GET, not of the writes.', 'none', 'probe-04'),
      'D1-J3': V('observed', '[^probe-05]', 'probe-05 stdout: "browser stored sid; Proxy accepting __Host-sid or sid: opened (200), only __Host-sid: redirected to /sign-in, only sid: opened (200)"', 'The stored cookie names and the three Proxy outcomes for both cookie settings are in expect= (the default-settings half: "browser stored __Host-sid (Secure); … only sid: redirected to /sign-in").', 'none', 'probe-05'),
    },
    violations: [
      { severity: 'SOFT_WARN', section: '## [D1] Edge cases', rule: 'structure', evidence: 'Expect coverage, probe-04, doc line 71 ("no `Sec-Fetch-Site`"): the code prints `req.headers[\'sec-fetch-site\'] ?? \'none\'`, so "Sec-Fetch-Site none" in expect= also matches a header whose value is none, a valid Sec-Fetch-Site value; and the header is read on a GET to /api/auth/headers, not on the sign-in and PATCH requests. The sentence\'s main points (Host, x-forwarded-host, every status) are checked.' },
    ],
    patches: [
      { section: '## [D1] Edge cases', action: 'probe-04: print a value that no header can have for a missing Sec-Fetch-Site (for example absent), or record the header in the sign-in handler as probe-05 does; rerun once. No doc text change needed if the run agrees.' },
    ],
  },
};

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);
for (const [g, def] of Object.entries(groups)) {
  const I = path.join(root, g, 'verdicts', 'round-1.input');
  const doc = fs.readFileSync(path.join(I, 'doc.md'), 'utf8').split('\n');
  const stage1 = JSON.parse(fs.readFileSync(path.join(I, 'stage1.json'), 'utf8'));
  const claims = JSON.parse(fs.readFileSync(path.join(I, 'claims.json'), 'utf8')).claims;
  const harness = fs.existsSync(path.join(I, 'harness.json')) ? JSON.parse(fs.readFileSync(path.join(I, 'harness.json'), 'utf8')) : { probes: [] };
  const roleOf = (h) => (/^# Judge input/.test(h) ? 'envelope' : /^## References$/.test(h) ? 'envelope' : /Worked example$/.test(h) ? 4 : /Edge cases$/.test(h) ? 6 : 'envelope');
  const seen = new Set(); const section_map = [];
  let fence = false;
  for (const l of doc) {
    if (l.startsWith('```')) fence = !fence;
    if (fence || !/^#{1,2} /.test(l) || seen.has(l)) continue;
    seen.add(l);
    const role = roleOf(l);
    const note = /^# Judge input/.test(l) ? 'excerpt wrapper' : role === 'envelope' && l !== '## References' ? 'document-metadata heading; metadata line gives type: concept' : role === 'envelope' ? undefined : (/^## \[D1\]/.test(l) ? 'knowledge-doc map' : 'the doc\'s own heading line, kept in the excerpt; knowledge-doc map');
    section_map.push({ heading: /^# Judge input/.test(l) ? '# Judge input: …' : l, role, ...(note ? { note } : {}) });
  }
  const sources = stage1.sources.map((s) => {
    const b = s.tier === 'A' ? { rank: s.rank, rank_basis: `tier A: ${s.rule}` } : tierB[s.url];
    if (!b) throw new Error(`${g}: no rating for tier B ${s.url}`);
    return { ref: s.labels.join(' '), url: s.url, cache: s.cache, tier: s.tier, ...b };
  });
  for (const p of harness.probes) {
    const code = fs.readFileSync(path.join(I, 'probes', p.file), 'utf8');
    if (sha(code) !== p.block_sha) throw new Error(`${g}: ${p.probe_id} block_sha ${p.block_sha} != ${sha(code)}`);
    const rt = harness.runtimes?.[p.runtime]?.image;
    sources.push({ ref: `[^${p.probe_id}]`, url: `probes/${p.file}`, cache: 'harness.json', tier: 'B', rank: 'local', rank_basis: `probe: code in probes/ (block_sha ${p.block_sha} matches), result in harness.json (status ${p.status}, ${p.runs} run, image ${rt})` });
  }
  const claim_checks = claims.map((c) => {
    const k = def.checks[c.id];
    if (!k) throw new Error(`${g}: no check for ${c.id}`);
    const role = roleOf(c.heading);
    return { id: c.id, section: c.heading, role, claim: c.claim, ...k };
  });
  for (const id of Object.keys(def.checks)) if (!claims.some((c) => c.id === id)) throw new Error(`${g}: ${id} not in claims.json`);
  const [ci, rc, fg, dr] = def.scores;
  const v = {
    verdict: 'PASS', overall_score: 0,
    judge: { model: MODEL, prompt_sha: PROMPT_SHA, scope: 'all' },
    section_map, sources,
    deterministic_checks: { checked_by: 'judge', sections_present: true, zero_orphan_citations: true, rank_quarantine_intact: true, core_claims_cited: true },
    rubric_scores: { citation_integrity: ci, rank_compliance: rc, factual_grounding: fg, diataxis_rigor: dr },
    coverage: { sampled: true },
    claim_checks, conflicts: [], criteria_checks: [],
    violations: def.violations ?? [],
    patch_instructions: def.patches ?? [],
  };
  const crit = [...claim_checks.map((c) => c.severity), ...v.violations.map((x) => x.severity)].includes('CRITICAL_FAIL');
  if (crit || def.scores.some((x) => x < 4)) v.verdict = 'FAIL';
  fs.writeFileSync(path.join(root, g, 'verdicts', 'round-1.json'), JSON.stringify(v, null, 2) + '\n');
  console.log(`${g}: ${v.verdict}, ${claim_checks.length} claims`);
}
