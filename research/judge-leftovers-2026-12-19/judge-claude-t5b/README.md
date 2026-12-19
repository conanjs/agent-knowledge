# Independent judge of Antigravity's dd669f91 and Codex's eff797f4 / 8380ae32 (2026-12-19)

Branch `claude/judge-t5-nextjs-2026-12-19`, head `e7f66f6f`. Judge: Claude Opus 5.5 (`claude-opus-5-5`) in one Claude Code subagent session, following `frameworks/knowledge/agents/knowledge-judge/body.md` at that head by hand (the installed `knowledge-judge` agent has an older copy and was not used). `PROMPT_SHA` `fa08cae` is the first 7 characters of `git hash-object` of that file. I wrote none of the judged work.

- **Part A:** the nine `knowledge/nextjs/` Worked examples that Antigravity (a Gemini model) replaced with recorded `next16` probe runs in `dd669f91` (`probe-11` to `probe-19`, record in `../worked-nextjs-antigravity/README.md`). Scope: every claim in the lines `dd669f91` added or changed, the probe References entries included. The nine docs' text at `e7f66f6f` equals `dd669f91`.
- **Part B:** Codex's round-2 fixes: `wsl2-docker-disk-reclaim.md` lines 22, 84 and 114 (`eff797f4`), and `authentication-and-authorization.md` line 71 (`8380ae32`).
- **Part C:** a review of the `eff797f4` change to the judge's step 1, its new validator scenario, and the research orchestrator's runtime table (no verdict file).

Nothing under `knowledge/` or `frameworks/` was changed; the findings below are for the doc owners.

## Results

Scores: citations / ranks / grounding / structure (body.md step 9). "Final" is `evaluate-research.mjs verdict --write`.

| Group (INPUT is `<group>/verdicts/round-1.input`) | Doc | Verdict (final) | Scores, overall | Claims |
|---|---|---|---|---|
| `n-proxy` | `nextjs/build-and-deployment/proxy.md` | **PASS** (PASS, 6 of 6 checkable) | 5/5/5/5, 5.00 | 6 observed |
| `n-fetching` | `nextjs/data-and-caching/fetching-data-in-server-components.md` | **PASS** (PASS, 5 of 5) | 5/5/5/4, 4.75 | 4 observed, 1 entails |
| `n-revalidation` | `nextjs/data-and-caching/revalidation.md` | **PASS** (PASS, 9 of 9) | 5/5/4/4, 4.50 | 6 observed, 2 entails, 1 overstates |
| `n-server-functions` | `nextjs/data-and-caching/server-functions.md` | **PASS** (PASS, 6 of 6) | 5/5/5/5, 5.00 | 5 observed, 1 entails |
| `n-images-fonts` | `nextjs/metadata-and-assets/images-and-fonts.md` | **FAIL** (FAIL, 7 of 7) | 5/5/3/5, 4.50 | 4 observed, 2 entails, 1 invalid_probe |
| `n-metadata` | `nextjs/metadata-and-assets/metadata-api-and-files.md` | **FAIL** (FAIL, 6 of 6) | 5/5/3/5, 4.50 | 4 observed, 1 entails, 1 invalid_probe |
| `n-client-cache` | `nextjs/rendering-and-routing/client-cache-and-request-time-data.md` | **FAIL** (FAIL, 6 of 6) | 5/5/3/4, 4.25 | 4 observed, 1 entails, 1 invalid_probe |
| `n-rendering-modes` | `nextjs/rendering-and-routing/rendering-modes-and-streaming.md` | **PASS** (PASS, 6 of 6) | 5/5/4/5, 4.75 | 5 observed, 1 overstates |
| `n-server-client` | `nextjs/rendering-and-routing/server-and-client-components.md` | **PASS** (PASS, 6 of 6) | 5/5/5/5, 5.00 | 5 observed, 1 entails |
| `codex-r2-wsl` | `windows/storage/wsl2-docker-disk-reclaim.md` | **PASS** (PASS, 4 of 4) | 5/5/5/5, 5.00 | 4 entails |
| `codex-r2-auth` | `nestjs/security-and-observability/authentication-and-authorization.md` | **FAIL** (FAIL, 1 of 1) | 5/5/3/5, 4.50 | 1 invalid_probe |

Part A: 6 of 9 docs pass. Part B: the WSL fixes pass; the auth sentence fails.

## Findings

Line numbers are the doc's own lines at `e7f66f6f`.

| Severity | Doc:line | Finding | Fix |
|---|---|---|---|
| CRITICAL_FAIL | `client-cache-and-request-time-data.md:117` | `invalid_probe`. probe-17's `expect=` ends at `buildC exit=`, which matches any Build C exit code, so the probe cannot fail on the Build C row. The run recorded `buildC exit=1`, but nothing checks it. This answers the question in Antigravity's README: the expect no longer tests the claim. | End the expect with `buildC exit=1`; to tie the failure to `Math.random()`, also add a checked flag for the error text. Rerun once. |
| CRITICAL_FAIL | `images-and-fonts.md:91` | `invalid_probe` for "and a `<link rel="preload" as="font">`". probe-15 prints `preloadFont: true` on its own line, outside the result line that `expect=` checks. Also, `heroSizes` is a page-wide substring test, so it does not show that the hero `<img>` carries the `sizes` and `srcset` values: a preload link's `imagesizes`/`imagesrcset` would match too. | Add `preloadFont` to the result line and expect; test the hero `<img>` tag itself; rerun once. |
| CRITICAL_FAIL | `metadata-api-and-files.md:94` | `invalid_probe` for "outputs match the file-convention references". The values that comparison rests on are printed but not in expect: `og:image:type`, `og:image:width` and `og:image:height`, and the icon link's `type` and `sizes`. The recorded values do match the pages. | Put those values in the result line and expect; rerun once. |
| CRITICAL_FAIL | `authentication-and-authorization.md:71` | `invalid_probe` (role 6, but `invalid_probe` is `CRITICAL_FAIL` in every role). The sentence "reached the API with `Origin: http://localhost:3000` … under both cookie settings ✅[^probe-05]" rests on the `the API saw {"origin":…}` lines, and probe-05's expect checks only the `result:` line (statuses, cookie names, Proxy outcomes). The value is a real measurement: `seen` is set in the sign-in handler, and the checked "sign-in 200" shows that the handler ran in each run. But the run would pass with any Origin. | Add the Origin and Sec-Fetch-Site to each run's result entry and the expect; rerun once on `browser1`. |
| WARN | `revalidation.md:92` | `overstates`. The sentence says a Route Handler call "does not refresh an open page's Client Cache"; the revalidateTag page says "without immediately refreshing". The doc drops a qualifier. | Keep "immediately". |
| WARN | `rendering-modes-and-streaming.md:103` | `overstates`. The rule cell says "Unprovided `params` cannot be awaited at the top of the layout"; the caching page says such a param "is runtime data and the layout cannot be prerendered". | Say the layout cannot be prerendered, and that the build fails under Cache Components (observed). |
| WARN | `fetching-data-in-server-components.md:74` | Unmarked cause stated as fact: "(… because `/item/42` was the first request … and paid cold route-loading time)". The probe has no warm-up and does not time route loading. The waterfall route was cold too, and preload gained almost nothing end to end (795 vs 822 ms, where the overlap of two 400 ms calls predicts about 400 ms). | Drop the cause, mark it ⚠️, or add a warm-up and rerun. |
| SOFT_WARN | `fetching-data-in-server-components.md:62`, `revalidation.md:77` | The command block names a placeholder (`run <probe-12-13-run-dir> 1`). That scratch folder was deleted, and `verdicts/round-2.harness.json` merges its two rows into the round-1 rows by hand. | Give the repo command and say how round 2 was made. |
| SOFT_WARN | `revalidation.md:91`, `:92` | A ✅ closes a sentence whose assertion is "was not observed". The rule each page backs is only presupposed. | State the rule with ✅, then "not observed here". |
| SOFT_WARN | `server-functions.md:105`–`108` | The calls are written `completeItemUnsafe([{…}])` and `completeItem(['i8'])`, with the wire argument array. The functions take an object and a string. | `completeItem('i8')`, with the body shown apart. |
| SOFT_WARN | `images-and-fonts.md:76` | The intro attributes values to the Vercel Academy images lesson with no citation in the Worked example. | Cite `[^academy-img]` there. |
| SOFT_WARN | `metadata-api-and-files.md:90`, `:92` | Expect coverage, probe-16: the `og:image` type, width and height, the icon link's attributes, and the `/blog` title and og:title are recorded only, not in expect. | Add them to expect. |
| SOFT_WARN | `rendering-modes-and-streaming.md:101` | Expect coverage, probe-18: the stream order and times (fallback at 604 ms, theme at 836 ms) are printed outside expect. The row's point, a request-time render behind `<Suspense>`, is checked. | Add a checked `fallbackFirst` flag. |
| SOFT_WARN | `client-cache-and-request-time-data.md:119` | "no `browser1` image tag or `browser1` runtime entry was present in `run-code-harness.mjs`" was true at `dd669f91`, but is stale at `e7f66f6f`, where `RUNTIMES.browser1` exists (added in `36f22360`). Checked in the repository, not in the input's pages. | Date the statement, or run the walk-through on `browser1`. |

**Part B, earlier findings:** all three WSL findings from `../judge-claude-t5/README.md` are resolved.
- **Line 84, was CRITICAL_FAIL:** the sentence now keeps "or a group with similar permissions" (diskpart page line 83) and attributes "Command Prompt with admin privileges" to the disk-space page (line 132), which says it.
- **Line 22, was WARN, and line 114, was SOFT_WARN:** both now scope the detached/read-only requirement to DiskPart's `compact vdisk` and `Optimize-VHD`, as their pages say.
- **The `[^space]` References entry:** its new "admin Command Prompt for DiskPart" is accurate.

**Not in scope, same defect class:** line 71's earlier sentence about `Host: localhost:4000` and `x-forwarded-host: localhost:3000` cites probe-04. probe-04 prints those headers on a line outside its `expect=` (`harness-probes/verdicts/round-1.harness.json`), so the run would pass whatever the headers were. It was not changed by `8380ae32`, so it is not judged here.

## Method

**Inputs.** Each INPUT was built the way `../rejudge-claude/` built its inputs, by `scripts/excerpt.mjs` from one spec in `scripts/` (`spec-n-<doc>.json`, `spec-codex-r2-{wsl,auth}.json`):

```text
node research/judge-leftovers-2026-12-19/judge-claude-t5b/scripts/excerpt.mjs . research/judge-leftovers-2026-12-19/judge-claude-t5b/scripts/spec-n-proxy.json research/judge-leftovers-2026-12-19/judge-claude-t5b/n-proxy
```

`excerpt.mjs` is a copy of `../rejudge-claude/scripts/excerpt.mjs`. It writes `doc.md` (the excerpt), `sources.json`, the cited saved pages, `claims.json` and `stage1.json`. Its changes are marked "t5b" in the file:
- **(a) `sourceDirs`:** run folders searched first for saved pages.
- **(b) `probes`:** only the cited probes are copied, with their rows of the named `harness.json`; a list of folders is allowed (for the auth doc's probe-04 and probe-05).
- **(c) Next.js folders:** `knowledge/nextjs/` docs take pages only from `research/nextjs/typed-docs-judge-2026-12-19/<slug>/`.
- **(d) `range` items:** an item can keep a range of doc lines as context, such as a whole recorded-output block.

Every cited page was saved. In the Part A and WSL inputs, every source is tier A, Rank 1; the auth input's only cited source is probe-05. The Part A inputs take probe rows from `../worked-nextjs-antigravity/verdicts/round-2.harness.json`; its rows for probes 11 and 14–19 are identical to round 1's (same `block_sha` and stdout). Each verdict was written from its INPUT folder only.

**Probes, read before trusting `pass`.**
- **Extraction and block SHAs:** for `../worked-nextjs-antigravity`, `run-code-harness.mjs extract` reproduces `probes/` byte for byte. Every `block_sha` matches its file, and probe-05's `df9eb10db599` matches too.
- **Versions:** each probe prints its package versions. They match the doc (next 16.5.2, react 19.3.1, Node.js 24.22.1; sharp 0.35.6 for probe-15; Chromium 161.0.8219.4 and Playwright 1.66.1 for probe-05).
- **Errors:** no probe swallows a build failure. Each prints the exit status, and a failed build either exits the probe with 1 or changes the checked result line.
- **Quoted output:** every output block the docs quote is a trimmed copy of the recorded stdout, with no line changed.
- **Weak spots:** what was left is how much each `expect=` covers, as listed under Findings.

**The rule applied to values printed outside `expect=`.** body.md step 4 defines `invalid_probe` ("does not test the claim … prints the expected result whatever happens"). It does not say what to do with a value the probe measures and prints but that `expect=` does not check. Probes 15, 16, 17, 18 and 05 all have such values. I applied this:
- **Main point checked:** the claim is `observed` only when its main point is checked by `expect=`, which means the run would fail if the claim were false.
- **Incidental values:** measured values printed beside a checked conclusion are accepted as recorded output. Examples are timings, sizes, hashes, and error text beside a checked exit code.
- **Main point unchecked:** when a sentence or clause rests on a value the run cannot fail on, the verdict is `invalid_probe`.
- **Secondary details unchecked:** this gets one structure `SOFT_WARN` per probe ("expect coverage").

**After each verdict:**
- `scripts/finish-verdict.mjs` fills `coverage` and `overall_score` and checks that a PASS has no CRITICAL_FAIL and every score at least 4.
- `evaluate-research.mjs quotes <verdict> <INPUT>` ran on each verdict, and also on a copy with every verdict forced to `overstates`, so that every quote was checked, not only non-entails ones.
- Then `evaluate-research.mjs verdict <verdict> --write`.
- **Quoting slips:** two, both fixed before `--write`. Revalidation D1-J4 had an ellipsis inside a quote. Metadata D1-J6 had HTML with inner double quotes, now in backticks.
- **Own wording corrected:** apart from quotes, I corrected two of my own notes that said more than the evidence shows. Images D1-J4 had said that the hero preload link carries `imagesizes`; the recording does not show that. Fetching's WARN had said "no gain" where the gain is 27 ms. Neither changed a verdict.
- **Final check:** every final run reports 0 missing.

## Part C: instruction review

Read first: `knowledge/ai-agents/instruction-wording-findings.md` (IW-16 to IW-18 are earlier tested wordings of this judge).

**1. `knowledge-judge/body.md` step 1 (`eff797f4`).** Sound. I followed it on 11 inputs without having to guess.
- **Type values:** `type: concept|how-to|reference|case-study` matches `knowledge-doc.schema.md` line 28 exactly. The excerpt's metadata line (`Doc D1: … · type: concept · …`) shows the trigger in the input itself, which is the kind of visible trigger the findings doc says works (Lookup notes, "The pattern behind the findings"). "even when `stage1.json` reports schema `none`" covers the case that made excerpts ambiguous before: every input here reports `validator: skipped (no v1 schema)`.
- **Unmapped headings:** "mapped by what its content does" is a sensible fallback. No heading in these inputs needed it.
- **`"envelope"`:** clear, and the JSON example now shows it. "excerpt wrapper and document-metadata headings" names both kinds of non-body heading an excerpt has. `evaluate-research verdict` accepted the string role.
- **Prefix rule:** "any added document-identifier prefix" is more general than the old "such as `[D1]`" and worked. The concrete form helps the agent see it, so consider keeping it in parentheses. It is the excerpt tool's format, not a test item, so IW-16's caution about examples does not apply.
- **Not recorded:** this wording has no row in the findings doc. This run is one uncontrolled use (Claude Opus 5.5, 11 inputs, all mapped as the map says); it is not a test of the wording against the old one.

**2. The KB-15 sync scenario** ("the judge and schema knowledge-doc section maps stay in sync", `validate-knowledge/tests/tool.mjs`). **It does fail on a difference.** A scratch script ran the step's body, copied verbatim from `tool.mjs` at run time, against mutated copies of the two files. Nothing in `frameworks/` was edited.
- **Unchanged files:** pass.
- **CRLF line endings:** pass.
- **Each of these 8 changes fails** with "judge and schema knowledge-doc section maps differ":
  - a heading renamed in body.md;
  - a body.md row deleted;
  - a role number changed;
  - a schema rank range changed;
  - a heading added to the schema;
  - a schema role renamed (it maps to `undefined`);
  - the schema's "(Rank 6 warns)" reworded;
  - two body.md rows swapped.

Limits:
- **Order:** it compares rows in order, so a pure reorder fails, which is stricter than needed but harmless.
- **Hard-coded mappings:** it hard-codes the role names and two rank-text rewrites ("Rank 6 warns", "not checked"), so rewording either in `_system.md` fails until the step is updated.
- **Research table not covered:** it covers only the knowledge-doc map. body.md's research-heading table (step 1, second table) is not synced with `_system.md`'s deep-dive column.

**3. `research-orchestrator/body.md` runtime table against `RUNTIMES` in `run-code-harness.mjs` at `e7f66f6f`.** Images and per-probe time limits agree for node24, python3, c, tsc, next16, typeorm1, pnpm12, nestauth1 and browser1. Mismatches:
- **`reactlibs1` is missing:** `RUNTIMES.reactlibs1` (`kb-probe-reactlibs1:1.0.0`, timeout 180 s, 2g memory, 1024 pids, 1g tmpfs) and `images/reactlibs1.Dockerfile` exist, but the table has no row.
- **Build-order note:** the note "Build `next16` before `nestauth1`, whose Dockerfile uses it as its base" leaves out `reactlibs1`, whose Dockerfile is also `FROM kb-probe-next16:16.5.2`.
- **`tsc7`:** it is its own `RUNTIMES` key, so `runtime=tsc7` can be tagged. The table shows only `tsc`, with both images, as one runtime that is "also checked on 7.0.2" through `compat`. A probe can name `tsc7` directly, and the table does not say so.
- **Stale `browser1` note:** "Its Dockerfile and harness support are on another branch; bring those changes into the checkout before using it." At `e7f66f6f`, both `images/browser1.Dockerfile` and `RUNTIMES.browser1` are present.

**4. A gap these verdicts exposed.** Neither body.md nor the orchestrator's probe instructions say that a value a doc reports from a probe must be checked by that probe's `expect=`. All four CRITICAL_FAILs here come from values the run cannot fail on: three are printed beside the expect line, and one is cut off by a truncated expect (probe-17). Suggested additions:
- **body.md step 4:** a sentence such as "A probe tests only what its `expect=` checks; a value it prints outside `expect=` is recorded, but the run cannot fail on it."
- **Orchestrator probe paragraph:** "Put every value the doc reports from a probe in the line its `expect=` matches."
- **Testing:** test the wording on a probe that is not one of these, as IW-16 advises.

## Other notes

- **Hand-merged round 2:** `verdicts/round-2.harness.json` was merged by hand from a deleted scratch run (Antigravity's README, line 20). The probe-12 and probe-13 rows cannot be traced to a run folder in the repo. Their code matches `probes/`, and the rows are plausible.
- **References entries:** the entries for probes 11 and 14–19 name `verdicts/round-1.harness.json`, and those for 12–13 name `round-2`. All are accurate, and the link paths resolve.
- **Verification status:** the ✅ counts in every Verification status line match the body counts in all nine docs.

## Checks

- `pnpm install --frozen-lockfile --prefer-offline`: done.
- `pnpm run verify-before-commit`: exit 0. The validator gives PASS with 35 warnings, all in docs this run did not touch (1237 docs). Cucumber: 147 scenarios passed, the KB-15 sync scenario included.

## Files

- **`<group>/verdicts/round-1.json`:** the verdicts.
- **`<group>/verdicts/round-1.input/`:** the inputs; `cache/` is git-ignored.
- **`<group>/doc.md`, `<group>/sources.json`:** written by `excerpt.mjs` beside the input.
- **`scripts/`:** `excerpt.mjs`, `finish-verdict.mjs` and the specs.
