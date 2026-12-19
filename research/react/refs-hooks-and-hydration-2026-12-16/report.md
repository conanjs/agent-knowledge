# Run report: refs, custom Hooks, hydration and streaming in React 19

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdict:** round 1 PASS, 4.5 (citations 5, ranks 5, grounding 4, structure 4). 80 ✅ claims; the judge checked 70 (all 56 outside §6, plus 14 in §6: the 4 open-conflict claims and every second other claim); 69 entail, 1 says more than its page; 100% checkable.
- **Warnings left at PASS:** §2 says `bootstrapScripts` "is the way" to load the hydrating script where the page says "Use this to include…" and also offers `bootstrapModules`; §4 examples are docs code without run output.
- **Tokens:** taxonomy 60,701; ground-truth 94,610; practitioner 83,745; pitfall 56,930; judge 125,182; 421,168 for these agents (the orchestrator's own share not measured). Estimate was about 900k.
- **Sources:** 13, all react.dev pages, tier A, Rank 1; no rule proposed. Every worker exceeded "at most 2 sources from one site" because react.dev is the only Rank 1 publisher for these APIs; the pitfall worker found no issue or post-mortem and kept Rank 1 pages.
- **Terms:** none of 29 dropped or renamed; "Partial Pre-rendering" keeps React's hyphen (the Next.js docs say "Partial Prerendering").
- **Open conflicts (§6.10, both Rank 1):** a hydration mismatch is a development warning (`hydrateRoot` page) versus `Uncaught Error: Hydration failed…` (React 19 post); a ref callback's `null` call will be "removed" (common components page) versus "deprecated" (React 19 post), no version given. Closed as scope or version differences: ref object versus ref callback set to `null`; `prerender` in 19.0 versus 19.2; `forwardRef` filed as Legacy yet only planned for deprecation; the reach of `suppressHydrationWarning`.
- **Left out for want of a source:** the release that deprecates `forwardRef`; the release that added `browser()` / `use(browser())`, `onBrowserBailout`, Fragment refs; that string refs were removed in 19.
- **Cut for the 80-claim cap, though sourced:** `signal` and aborting a render, `nonce`; that 19 added ref callback cleanup and when the extra Strict Mode cycle runs; that Suspense does not detect data fetched in an Effect.
- **Not covered:** class component refs, `createRef`, string refs; `renderToString`, `renderToStaticMarkup`; Fragment refs; `onHeaders`, `progressiveChunkSize`, `onBrowserBailout`, `formState`; the Node stream twins of the resume and prerender APIs; 19.1–19.3 changes to these APIs. No probe: the probe containers have no network and no React.

## Caller's checks (2026-12-16)

- `verdicts/round-1.json`: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Post-PASS edits, made on promotion to `knowledge/react/core/refs-hooks-and-hydration-deep-dive.md`: §2 Bootstrap scripts row (judge warning C16) now says "one way", not "the way", names `bootstrapModules` (renderToReadableStream page line 377), and says the page advises omitting it if React should not run on the client; `synthesized-into` filled. No judge saw these edits.
- **Post-PASS edits (2026-12-16, after the lab run `research/nextjs/lab-gaps-2026-12-16/`, run B):** §6.10 of `knowledge/react/core/refs-hooks-and-hydration-deep-dive.md` gains a one-line pointer under the warning-or-error conflict to the lab observation (react-dom 19.3.1, development build, a text mismatch: an uncaught `Hydration failed…` error, no `console.error`; only `onRecoverableError` when passed), recorded in `hydration-and-streaming-ssr.md`, Edge cases. No other claim changed. No judge saw this edit.
