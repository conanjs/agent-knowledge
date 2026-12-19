# Phase-3 judge report: commits `61dc3c81` and `db35827f` (2026-12-19)

Independent `knowledge-judge` pass over every claim added or changed under `knowledge/` by commits `61dc3c81` (Claude Code: TypeORM `RETURNING` row, Next.js-rewrite `trustedOrigins` row, `server-and-client-components`) and `db35827f` (Claude Code: probe-backed claims from `research/judge-leftovers-2026-12-19/harness-probes/`), plus the unchanged prior `no_cache` sentence `S9` in `server-and-client-components.md:121` (since `app-labs-claude/README.md` noted it now has `[^flight-refs]` saved). `knowledge/nodejs/pnpm-dependency-build-approval.md` line 41 and Steps 2 (line 30) were skipped as instructed (another agent is patching them).

Nothing under `knowledge/`, `TRACKER.md`, or `TRACKER.done.md` was edited.

## Method

- **Judge prompt:** `frameworks/knowledge/agents/knowledge-judge/body.md` verbatim (`prompt_sha`: `8fdb9db`, `git hash-object`).
- **Judge model & isolation:** one fresh read-only `knowledge-judge` subagent per doc (`judge.model`: `gemini (Antigravity)`, `SCOPE: all`), reading strictly inside its `verdicts/round-1.input/` folder (saved `cache/` pages, `stage1.json`, `sources.json`, `claims.json`, cited `probes/probe-XX.js`, and filtered `harness.json`). No web fetches.
- **Excerpt inputs:** built with `scripts/excerpt.mjs` and `scripts/spec-*.json` (adapted from `research/judge-leftovers-2026-12-19/judge-claude/scripts/excerpt.mjs` to also index `research/judge-leftovers-2026-12-19/app-labs-claude/` and `research/nextjs/app-findings-judge-2026-12-19/`, and to attach only each doc's cited probe file(s) and filtered `harness.json` from `research/judge-leftovers-2026-12-19/harness-probes/`). Processed with `evaluate-research.mjs stage1 <group> 1`. `cache/` folders remain git-ignored.
- **Probes:** every cited probe (`probe-01`, `probe-02`, `probe-03`, `probe-04`) had its code read before trusting `harness.json` (`status: pass` for all four, no error swallowing, versions match the claims).
- **Post-checks:** `evaluate-research.mjs quotes` and `evaluate-research.mjs verdict --write` on every verdict. In `server-and-client-components/verdicts/round-1.json`, `D1-J2`'s `page_says` initially put `(parseTab not found)` before the quoted template, which tripped the quote-checker's `not found` split (`1 missing`); `page_says` in that verdict file (never the doc) was reordered to place the verbatim quote before `Not found: parseTab (searched cache/a907ee5a7924.txt)`, and re-running `quotes` reported `1 found, 0 missing`.

## Per doc

"Passed" counts `entails` and `observed`. `not_checkable` claims cite only `[^app]` (not a harness probe) and do not count toward `factual_grounding` or the doc verdict when checkable share stays ≥ 70%.

| Doc (under `knowledge/`) | Claims judged | Passed (`entails` / `observed`) | `not_checkable` | Other verdicts | Scores (C / R / G / D) | Judge / Final verdict | Quotes check |
|---|---:|---:|---:|---|---|---|---|
| `nestjs/data/typeorm-module.md` | 7 | 6 (5 / 1 `probe-01`) | 1 (`D1-J3`, `[^app]`) | none | 5 / 5 / 5 / 5 (5.0) | `PASS` / `PASS` (6/7, 86%) | 0 found, 0 missing |
| `nestjs/security-and-observability/authentication-and-authorization.md` | 5 | 4 (3 / 1 `probe-04`) | 1 (`D1-J4`, `[^app]`) | none | 5 / 5 / 5 / 5 (5.0) | `PASS` / `PASS` (4/5, 80%) | 0 found, 0 missing |
| `nextjs/rendering-and-routing/server-and-client-components.md` | 6 | 5 (2 / 3 `probe-03`) | 0 | 1 `overstates` (`D1-J2`, `SOFT_WARN`) | 5 / 5 / 4 / 4 (4.5) | `PASS` / `PASS` (6/6, 100%) | 1 found, 0 missing |
| `nodejs/pnpm-dependency-build-approval.md` *(Steps 1 only; line 41 & Steps 2 skipped)* | 1 | 1 (0 / 1 `probe-02`) | 0 | none | 5 / 5 / 5 / 5 (5.0) | `PASS` / `PASS` (1/1, 100%) | 0 found, 0 missing |
| **Total** | **19** | **16 (10 / 6)** | **2** | **1 `overstates` (`SOFT_WARN`)** | | | **1 found, 0 missing** |

Claim IDs are per group (`verdicts/round-1.input/claims.json` gives exact `doc_line` and `change`):
- `typeorm-module`: `D1-J1` (`D1-C1`), `D1-J2` (`probe-01`), `D1-J3` (`[^app]`, `not_checkable`), `D1-J4`–`D1-J7` (`D1-C3` parts 1–4) — all `typeorm-module.md:71`.
- `authentication-and-authorization`: `D1-J1`–`D1-J2` (`D3-C1` parts 1–2), `D1-J3` (`probe-04`), `D1-J4` (`[^app]`, `not_checkable`), `D1-J5` (`D3-C5`) — all `authentication-and-authorization.md:71`.
- `server-and-client-components`: `D1-J1` (`:77`, Worked example walkthrough label), `D1-J2` (`:121`, unchanged `S9` sentence, prior `no_cache`), `D1-J3` (`:121`, `S2`), `D1-J4` (`:121`, `S3`/`S10` probe), `D1-J5` (`:121`, `S5` mechanism), `D1-J6` (`:121`, `S5` lab + probe).
- `pnpm-dependency-build-approval`: `D1-J1` (`:29`, `probe-02`).

## Findings

### CRITICAL_FAIL
None.

### WARN
None.

### SOFT_WARN
- **`D1-J2` (`grounding`) · `knowledge/nextjs/rendering-and-routing/server-and-client-components.md:121`** *(unchanged sentence; prior `no_cache` `S9`)* — The claim quotes `"Attempted to call parseTab() from the server ..."` citing `[^flight-refs]` and `[^lab-client-fn]`, omitting the `named export` and `react-server-dom-webpack` qualifiers (though the row's Why cell states them) and quoting the literal `parseTab()` without citing `[^probe-03]`. In `ReactFlightWebpackReferences.js` v19.3.1 (`cache/a907ee5a7924.txt`), lines 302–310 hold `` `Attempted to call ${String(name)}() from the server...` `` for named exports, whereas `__esModule` default exports (lines 244–250) throw a different message and `then` exports (lines 256–292) are special-cased. **Patch instruction (from verdict):** On the claim for `D1-J2`, also cite `[^probe-03]` to ground the literal `parseTab()` error output in Next.js 16.5.2, and qualify the sentence (or its Case column) as applying to a named export function in `react-server-dom-webpack` 19.3.1 (default exports via `__esModule` throw `'Attempted to call the default export of <moduleId>…'` per `[^flight-refs]` lines 244–250, and `'then'` exports are special-cased at lines 256–292).
- **`structure` (no claim failure) · `knowledge/nextjs/rendering-and-routing/server-and-client-components.md:77`** *(Worked example, role 4)* — Labelling the Worked example as "a source walkthrough, not a recorded run" where "nothing was built or run for it, so it shows no output" is honest and grounded (`D1-J1` is `entails`), but leaves role 4 without an executed run and pointing to Edge cases (role 6) for the recorded runs on next 16.5.2. **Patch instruction (from verdict):** Include a concrete recorded run with real inputs and outputs in role 4 (either by building and running the `<Cart>`/`<Modal>` example from `[^sc]` or by placing a runnable reproduction such as `[^probe-03]` with its captured build/request output in Worked example) instead of relying solely on an unexecuted source walkthrough.

## Notes
- For `server-and-client-components` `D1-J3` and `D1-J6`, `[^probe-03]` backs the Linux probe results; `[^lab-client-fn]` (the Windows 11 lab) is a local non-probe artifact not present in `INPUT`, so those sentences received `observed` via `probe-03` while noting the lab half could not be independently checked in `INPUT`.
- `typeorm-module` `D1-J3` (`[^app]`) and `authentication-and-authorization` `D1-J4` (`[^app]`) stay `not_checkable` (local app reports, not harness probes), but both docs exceed the 70% checkable threshold (`86%` and `80%`).
- `pnpm-dependency-build-approval` line 41 and Steps 2 (line 30) were intentionally excluded from this pass.

## Files
- `scripts/excerpt.mjs`, `scripts/spec-*.json` — builds the four excerpt inputs (`cache/` stays git-ignored).
- `<group>/doc.md`, `<group>/sources.json`, `<group>/probes/`, `<group>/verdicts/round-1.harness.json`, `<group>/verdicts/round-1.input/` — the inputs passed to each judge.
- `<group>/verdicts/round-1.json` — judge verdict with `final` written by `evaluate-research.mjs verdict --write`.
