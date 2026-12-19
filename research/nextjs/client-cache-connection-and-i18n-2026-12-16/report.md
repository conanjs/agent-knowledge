# Run report: Client Cache settings, connection() and internationalization in Next.js 16

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdicts:** round 1 FAIL, 4.25 (citations 5, ranks 5, grounding 3, structure 4): two critical failures (the Summary named `proxy.ts` where the i18n guide shows `proxy.js`; a Client Cache bullet cited the cacheLife page for "page segments", a phrase only on the staleTimes page) and two warnings ("navigations block" cited only to the uncached-data page). Only those points were patched. Round 2 PASS, 4.75 (5, 5, 5, 4): 78 claims, 76 backed by pages and 2 by probe observations; 100% checkable; quotes check found no made-up quote.
- **Probes:** both passed on Node.js 24.22.1 (kernel 6.18.58.1-microsoft-standard-WSL2). Probe-02 found that the guide's `hasLocale` uses the `in` operator and so returns `true` for `toString` and `constructor` (an observation, §6.8).
- **Warning left (minor):** worked examples 4.1, 4.2, 4.5 repeat docs code without run output.
- **Tokens:** ground-truth 91,869; pitfall 95,893; judge round 1 167,959; judge round 2 163,703; 519,424 for these agents (the orchestrator's own share not measured).
- **Tier B:** `https://nextjs.org/blog/next-15`, rated Rank 1 by the orchestrator and the judge. **Proposed rule (not added; V decides):** Rank 1 for `nextjs.org/blog/`. (The data-and-caching run of the same day advised against it, because the blog mixes release notes and essays.)
- **Terms:** "Client Cache" kept; the blocking-route page and the Next.js 15 post still say "client router cache" / "Router Cache" (§6.5). New names on the 16.3 message pages not yet used in the knowledge base: "runtime data" versus "uncached data", "instant navigation validation", `io()`.
- **Open conflict (§6.4, both Rank 1):** `cookies()`, `headers()` or `searchParams` read outside `<Suspense>`: an "insight" in development with a 200 response (migration guide) versus an "error" that may also show in `next build` (message pages). No saved page says whether `next build` exits with a failure.
- **Left out for want of a source:** a minimum for `staleTimes`; `staleTimes.dynamic` with Partial Prefetching; whether `next build` fails for runtime data outside `<Suspense>`; an asset harm specific to the guide's matcher; fix versions for issues #55331 and #46622.
- **Not covered:** `io()` beyond the connection page's note; `next/root-params` caching; navigation with Activity; third-party i18n libraries beyond their names.
- **sources.json:** the race happened once; the ground-truth worker re-recorded the lost entry, and all 13 cited cache files are listed.

## Caller's checks (2026-12-16)

- `verdicts/round-2.json`: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- **Post-PASS edits (2026-12-16, after the lab run `research/nextjs/lab-gaps-2026-12-16/`, run A):** §6.4 of `knowledge/nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md` gains a one-line pointer to the lab observation (next 16.5.2: `await cookies()` without `<Suspense>` made `next build` exit with code 1; `next dev` answered HTTP 200 and logged the error), recorded in `client-cache-and-request-time-data.md`, Edge cases. No other claim changed. No judge saw this edit.
