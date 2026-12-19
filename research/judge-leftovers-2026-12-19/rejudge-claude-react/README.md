# Independent re-judge of Antigravity's fix `37d3e97f` (five React worked examples, 2026-12-19)

Branch `claude/rejudge-t5-react-2026-12-19`, head `37d3e97f`. Judge: Claude Opus 5.5 (`claude-opus-5-5`), one Claude Code subagent session, following `frameworks/knowledge/agents/knowledge-judge/body.md` at that head by hand (the installed `knowledge-judge` agent has an older copy and was not used). `PROMPT_SHA` `c69dca7` is the first 7 characters of `git hash-object` of that file. I wrote none of the judged work.

**Scope:** every claim on the lines `37d3e97f` added or changed in five docs under `knowledge/react/`, every passage the earlier judge (`../judge-antigravity-t5/README.md`) rated CRITICAL_FAIL or WARN, and the unchanged claims whose `[^probe-nn]` the commit re-pointed to the rerun probes in `../fix-t5-react-antigravity/`. Nothing under `knowledge/` or `frameworks/` was changed; the findings are for the doc owners.

## Results

Scores: citations / ranks / grounding / structure (body.md step 9). "Final" is `evaluate-research.mjs verdict --write`.

| INPUT (`<folder>/verdicts/round-1.input`) | Doc (`knowledge/react/…`) | Verdict (final) | Scores, overall | Claims |
|---|---|---|---|---|
| `r-compiler` | `core/react-compiler.md` | **PASS** (PASS, 9 of 9 checkable) | 5/5/5/5, 5.00 | 4 observed, 5 entails |
| `r-client-cache` | `data-fetching/client-cache-with-nextjs-app-router.md` | **FAIL** (FAIL, 11 of 11) | 5/5/3/5, 4.50 | 8 observed, 1 entails, 1 overstates, 1 invalid_probe |
| `r-rtk-query` | `data-fetching/rtk-query-with-nextjs-app-router.md` | **PASS** (PASS, 12 of 12) | 5/5/5/5, 5.00 | 9 observed, 3 entails (1 SOFT_WARN) |
| `r-primitives` | `ui-libraries/primitives-in-server-components.md` | **FAIL** (FAIL, 16 of 16) | 5/5/3/5, 4.50 | 8 observed, 6 entails, 1 invalid_probe, 1 unsupported |
| `r-styling` | `ui-libraries/styling-and-server-components.md` | **PASS** (PASS, 11 of 11) | 5/5/5/5, 5.00 | 6 observed, 5 entails |

Three of five docs pass. All 9 earlier CRITICAL_FAILs and all 9 earlier WARNs are fixed. The two failing docs fail on four new findings, each fixed by a short edit or one footnote.

## New findings

Line numbers are the doc's own lines at `37d3e97f`.

| Severity | Doc:line | Claim | Finding | Fix |
|---|---|---|---|---|
| CRITICAL_FAIL | `client-cache-with-nextjs-app-router.md:67` | D1-J3 | `overstates`, a name gap. "Chromium **headless shell** 161.0.8219.4" sits inside ✅[^probe-23]. probe-23 prints and checks only `chromium 161.0.8219.4`; nothing in its stdout, code (`chromium.launch()` with defaults) or `harness.json` names the headless shell. Same class as the "on Linux" and "Turbopack" findings this commit moved out of the marks. | Write "Chromium 161.0.8219.4", or have probe-23 print and check the browser build it launched, and rerun once. |
| CRITICAL_FAIL | `client-cache-with-nextjs-app-router.md:92` | D1-J11 | `invalid_probe`. The `probe-02` sentence reports "the class `useQuery` passes to `useBaseQuery` in 5.108.9". probe-02's expect checks only the counts; the version and the `useQuery.js: return useBaseQuery(options, QueryObserver, queryClient);` line print outside it. probe-02 was not rerun, so the commit's statement that every probe-backed value on touched lines is checked does not hold here. | Take that parenthetical out of the ✅[^probe-02] claim (keep "`hydrate()` and a `QueryObserver`" as a description of the code), or add the versions and the source check to probe-02's expect and rerun once. |
| CRITICAL_FAIL | `primitives-in-server-components.md:122` | D1-J4 | `invalid_probe`. Row A says "caused by a `createContext is not a function` `TypeError`". The expect checks the exit code, the collect-configuration text, the `createContext is not a function` text anywhere in the output, and no `client-only`. The error class (`TypeError`) and the cause link (`[cause]:`) are printed only. | Write "with a `createContext is not a function` error", as row A2 does, or add the class and the cause line to the expect and rerun once. |
| CRITICAL_FAIL | `primitives-in-server-components.md:129` | D1-J9 | `unsupported`. "The `./dialog` subpath resolves to a file without the directive ✅[^baseui-dialog-index]": `dialog/index.mjs` shows no directive, but not which subpath maps to it. That mapping is in the package's `exports` (`[^baseui-pkg]`, cited in How it works step 3), not cited here. The "(How it works, step 3)" pointer later in the sentence is not a citation. | Cite `[^baseui-pkg][^baseui-dialog-index]` at that mark. |
| SOFT_WARN | `rtk-query-with-nextjs-app-router.md:70` | D1-J4 | Citation placement. "In `probe-03.js`, no React component renders, so the script subscribes with `rtk.endpoints.getPosts.initiate()` (its slice is named `rtk`, reducer path `api`)" sits inside a ✅ that cites only `[^rtkq-refetch]`. The clause is right (probe-03.js lines 73, 84, 86, 90) and names the probe inline, so I judged it `observed`; a stricter reading of the claim span (body.md step 4) would make it `unsupported`. | End the probe clause with `[^probe-03]`, so ✅[^rtkq-refetch] closes only the `useGetPostsQuery()` clause. |

Same defect class as the first finding, outside this scope (lines `37d3e97f` did not touch): "Chromium headless shell" also appears in `client-cache-with-nextjs-app-router.md:6` (`applies-to`), `rtk-query-with-nextjs-app-router.md:6` and `:96` (probe-24), and `styling-and-server-components.md:6` and `:132` (probe-25). Fix them with line 67.

## Earlier findings (`../judge-antigravity-t5/README.md`)

Earlier line numbers are at `aa5a49e0`; "now" is at `37d3e97f`.

| Earlier | Doc:line then → now | Finding | Status | Evidence (this round's claim) |
|---|---|---|---|---|
| CRITICAL_FAIL | `react-compiler.md:58` → `:58` | Date, Linux and network inside ✅[^probe-01]; `[^compiler-install]` missing | **Fixed** | Metadata moved to an unmarked sentence (kernel and `--network none` are in `harness.json`); versions in expect (J2); page cited (J1). |
| CRITICAL_FAIL | `react-compiler.md:70` → `:70` | Uncited "plugin README's flat-config form" | **Fixed** | Attribution dropped; the page names `recommended-latest` (J4). |
| CRITICAL_FAIL | `rtk-query-with-nextjs-app-router.md:70` → `:70` | `initiate()` credited to the page; slice named `api` | **Fixed** | Name is `rtk` (reducer path `api`), and the page is credited only with `useGetPostsQuery()` (J4). Leftover: SOFT_WARN above. |
| CRITICAL_FAIL | `rtk-query-with-nextjs-app-router.md:94` → `:94` | Redux guide's call cited to probe-03 | **Fixed** | Split: probe-03 backs the observations (J11), `[^rdx-next]` backs "says you should" (J12), matching the guide's "should". |
| CRITICAL_FAIL | `primitives-in-server-components.md:96` → `:96` | Date, Turbopack, Linux and network inside ✅[^probe-04] | **Fixed** | Versions only, all in expect (J3). |
| CRITICAL_FAIL | `primitives-in-server-components.md:129` → `:133` | `invalid_probe`: no test of a `'use client'` render function; Dialog and Button not separated | **Fixed** | Builds A2 (Button alone) and D (render function in `'use client'` `header-accordion.js`) added and checked; summary narrowed to the tested parts (J16, J14, J5, J8). |
| CRITICAL_FAIL | `styling-and-server-components.md:109` → `:109` | Date and Turbopack inside ✅[^probe-05] | **Fixed** | Versions only, all in expect (J3). |
| CRITICAL_FAIL | `styling-and-server-components.md:171` → `:172` | Takeaways: unconditional rule for both libraries (grounding) | **Fixed** | Keeps Material UI's condition and gives Mantine's direct `Link` from its own page (J10, J11). |
| CRITICAL_FAIL | `styling-and-server-components.md:171` → `:172` | Takeaways (role 1) resting on a probe and a lab (KB-15) | **Fixed** | Only Rank 1 pages cited; the probe and lab results are pointed to, not used. |
| WARN | `client-cache-with-nextjs-app-router.md:80` → `:87` | "fresh for 60 s" not tested | **Fixed** | "No request from the browser with `staleTime: 60 * 1000` configured (the 60 s boundary itself was not tested …)" (J5). |
| WARN | `rtk-query-with-nextjs-app-router.md:66` → `:66` | "a /posts screen whose list comes from RTK Query" | **Fixed** | Now RTK Query run headlessly in Node.js next to the Server Component page (J1). |
| WARN | `primitives-in-server-components.md:22` → `:22` | "needs" for react.dev's "may need"; scope and `[^rac-index]` missing | **Fixed** | "may need", "from a Server Component", `[^rac-index]` cited, page C's `Button` named (J1, J2). |
| WARN | `primitives-in-server-components.md:125` → `:129` | Every Dialog part file generalized to `'use client'` | **Fixed** | Narrowed to `DialogRoot.mjs` with its page (J11). The same sentence now has the new J9 finding. |
| WARN | `primitives-in-server-components.md:127` → `:131` | Serializable-props rule without exemptions or "to a Client Component" | **Fixed** | Both exemptions and the direction stated (J15). |
| WARN | `primitives-in-server-components.md:35-36` → `:34-36` | Artifact named `page.tsx`; comment generalized | **Fixed** | `page.js` in a `jsx` fence; comment narrowed to `DialogRoot.mjs`. |
| WARN | `primitives-in-server-components.md:115,120,122` → `:115-126` | Build A mixed Dialog and Button; page B not printed; "(Static)" quoted though stripped | **Fixed** | A2 isolates Button; page B printed; "`○ /settings` (static)" is checked. Stack traces are still filtered, as `[^probe-04]` now says. |
| WARN | `styling-and-server-components.md:131` → `:131` | Trailing space in both `<a>` tags; "(Static)" | **Fixed** | No trailing space, regex-checked (J6); "all 5 listed routes marked `○`" (see the note in J6). |
| WARN | `styling-and-server-components.md:180` → `:181` | `[^probe-05]` entry listed unprinted packages and wrong outputs | **Fixed** | The entry now lists what probe-05 imports and prints, and says the two other packages are only in the image. |

The earlier SOFT_WARNs inside this scope that I checked are fixed too: the exact commands and the omitted output lines in `react-compiler.md:73` and `:111`, "among the steps run" in `client-cache-with-nextjs-app-router.md:92`, and `href="/mantine-target"`, the scoped open-conflict lead-in and `[^probe-05]` on `styling-and-server-components.md:125`, `:149` and `:81`.

## Method

**Inputs.** One INPUT per doc, built the way `../judge-claude-t5b/` built its inputs, with an unchanged copy of its `scripts/excerpt.mjs` and one spec per doc (`scripts/spec-r-*.json`):

```text
node research/judge-leftovers-2026-12-19/rejudge-claude-react/scripts/excerpt.mjs . research/judge-leftovers-2026-12-19/rejudge-claude-react/scripts/spec-r-primitives.json research/judge-leftovers-2026-12-19/rejudge-claude-react/r-primitives
```

Each spec keeps the changed passages as ranges, lists every changed claim plus the unchanged claims the commit re-pointed to a rerun probe, and names the probe folders: `../fix-t5-react-antigravity/verdicts/round-1.harness.json` for probes 01, 03, 04, 05 and 23; `../worked-react-claude/verdicts/round-1.harness.json` for probe-02 (not rerun); `../browser-round-claude/verdicts/round-2.harness.json` for probe-25 (cited in the styling excerpt's range; its claims are out of scope). Every cited page was saved and is tier A, Rank 1. Each verdict rests on its INPUT folder. I read the commit's diff and the full docs only to choose the claims.

**Probe reruns, checked before trusting `pass`.**
- **A real harness run in its own folder:** `run-code-harness.mjs extract` of `../fix-t5-react-antigravity/doc.md` reproduces `probes/` and `manifest.json` byte for byte, so every `block_sha` matches. `verdicts/round-1.harness.json` has the exact shape `run()` writes (`round`, `doc`, `engine` 29.9.2, `kernel`, `runtimes` with image ids and the `--network none` sandbox, then the five rows in manifest order with status, exit code, stdout, stderr, duration and runs). All five rows are `pass`, with exit 0 and stdout under the 4000-character cap. It is one round, not merged by hand.
- **The code:** every `result:` field is computed from what the run saw: versions from each package's `package.json` and `process.version`, exit codes, regexes on build output and served HTML, and API request counters. None is a constant, and none swallows an error. A crash before the result line fails the expect.
- **Weak spots:** the four findings above. Values the docs report but the expect does not check: probe-04's error class and cause link, and probe-02's version and source line. A name the probe never prints: "headless shell".

**Post-checks.** `node scripts/finish-verdict.mjs` fills the coverage counts and the mean. `evaluate-research.mjs quotes` found every quote (client-cache 4 found, primitives 3 found, the other three have no non-entails claims). `evaluate-research.mjs verdict --write` added `final`. No quote needed fixing.

## Files

- `scripts/excerpt.mjs`, `scripts/finish-verdict.mjs`: unchanged copies from `../judge-claude-t5b/scripts/` (only the header comment names this folder).
- `scripts/spec-r-*.json`: one spec per doc.
- `r-<doc>/doc.md`, `sources.json`, `probes/`, `verdicts/round-1.harness.json`, `verdicts/round-1.input/`: the inputs (`cache/` folders are git-ignored).
- `r-<doc>/verdicts/round-1.json`: the verdict, with `final`.
