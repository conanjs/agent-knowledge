<<<<<<< HEAD
# Windows review of PR #51 (Go best practices), 2026-12-02
=======
# Windows review of PR #44 (NestJS 12), 2026-12-02
>>>>>>> origin/main

Run on 2026-12-02 from the Windows machine: Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, Docker Desktop linux/amd64. The macOS labs ran on arm64. V asked for it in the Mac session and confirmed the downloads and the push in the Windows session.

It is the three-pass process of `research/_audit/copilot-docs-review-2026-12-01/third-pass/` (BRIEF3.md, FIX-BRIEF3.md), adapted to Windows (`BRIEF-W.md`, `FIX-BRIEF-W.md` here):
1. **Review.** One reviewer per group of docs read every line, opened every cited source, and re-ran the labs in linux/amd64 containers. They report findings with evidence and edit nothing. Findings about another group's files went to that group as cross-items.
2. **Fix.** Each group's fixer applied only its own group's findings and the cross-items, to its own files. KB-13 applies: correct content was not erased. Every changed claim has a ✅ with a source or a recorded run.
3. **Verify.** A fresh agent per group checked only the lines the fixes changed, against sources and re-runs, and fixed what it found.
<<<<<<< HEAD
4. **Follow-up.** Later the same day, with Smart App Control off, one agent took the 14 findings the fix pass had not applied, gathered the evidence with native Windows runs (Go 1.27.4) and Linux containers, and applied, extended or kept each one (`go-followup.md`, programs and outputs in `go-followup-lab/`).

Machine limits:
- **Timings:** the machine was shared and x86-64, so timings were not compared. Only their direction was checked.
- **Smart App Control:** it blocked binaries built on this machine during passes 1 to 3, so every lab there ran in containers. It was off for the follow-up, so the follow-up ran Go natively.
- **Personal data:** none appears in any report or doc. Paths are written as `%TEMP%`, `%LOCALAPPDATA%` or `D:\Company\labs-windows\review\...`.

Files: `<group>.md` holds the review, `<group>-fixes.md` the fix pass, `<group>-verify.md` the verify pass, and `go-followup.md` the follow-up of all groups.

## Result

| Group | Review: errors / gaps / nits | Fixes applied / not applied | Verify: problems found and fixed | Follow-up of the not-applied findings |
|---|---|---|---|---|
| go-sync | 7 / 4 / 10 | 21 / 0 | 9 | none to follow up |
| go-perf-errors-style | 3 / 6 / 11 | 21 / 1 | 2 | P6 extended |
| go-api-test-tooling | 5 / 8 / 8 | 21 / 4 | 4 | F14 and F19 applied, F15 extended, F10 unchanged |
| go-security-stdlib | 3 / 5 / 16 | 19 / 8 | 5 | N5, N8 and N12 applied; N13, N14 and N15 extended; G5 and N10 unchanged |
| go-indexes | 0 / 2 / 5 | 6 / 1 | 2 | F6 extended |
| **Total** | **18 / 25 / 50** | **88 / 14** | **22** | **5 applied, 6 extended, 3 unchanged** |

After the fixes the validator passes. `verify-before-commit` passes, except the 4 evaluate-research scenarios that fail on Windows because of the paths (T-105, fixed on branch kb/windows-tools-t105). The reasons each finding was not applied are in the `-fixes.md` files, and what became of them is in `go-followup.md`.
=======

Machine limits:
- **Timings:** the machine was shared and x86-64, so timings were not compared. Only their direction was checked.
- **Smart App Control:** it blocks binaries built on this machine, so every lab ran in containers.
- **Personal data:** none appears in any report or doc. Paths are written as `%TEMP%` or `D:\Company\labs-windows\review\...`.

Files: `<group>.md` holds the review, `<group>-fixes.md` the fix pass and `<group>-verify.md` the verify pass. `nest-followup.md` finishes the 10 findings the fix passes did not apply, with native Windows runs (Node.js 24.22.1, Smart App Control off); the probes and outputs of all passes are in `research/nestjs/review-lab-2026-12-02/`.

## Result

| Group | Review: errors / gaps / nits | Fixes applied / not applied | Verify: problems found and fixed | Follow-up of the not-applied ones |
|---|---|---|---|---|
| nest-sync | 2 / 4 / 9 | 14 / 4 | 3 | F2 follow-up extended, F6 applied (lab published), F9 applied, F11 extended |
| nest-concurrency | 2 / 5 / 10 | 17 / 1 | 3 | CG-7 applied |
| nest-fundamentals | 1 / 7 / 10 | 20 / 2 | 5 | NB-7 cross-item unchanged (already applied by nest-overview), lab-setup cross-item applied with F6 |
| nest-overview | 4 / 9 / 10 | 27 / 3 | 5 | cross-items 1, 3, 5 applied with F6, N8 applied and extended, `knowledge/index.md` unchanged (no finding) |
| **Total** | **9 / 25 / 39** | **78 / 10** | **16** | **6 applied, 2 extended, 2 unchanged** |

After the fixes the validator passes. `verify-before-commit` passes, except the 4 evaluate-research scenarios that fail on Windows because of the paths (T-105, fixed on branch kb/windows-tools-t105). The reasons each finding was not applied are in the `-fixes.md` files.
>>>>>>> origin/main
