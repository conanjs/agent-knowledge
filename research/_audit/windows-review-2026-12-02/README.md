# Windows review of PR #51 (Go best practices) and PR #44 (NestJS 12), 2026-12-02

The review ran on 2026-12-02 on the Windows machine, with the follow-up passes on 2026-12-03:
- Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H.
- Docker Desktop with linux/amd64 containers. The macOS labs ran on arm64.

V asked for the review in the Mac session, and confirmed the downloads and the push in the Windows session.

It is the three-pass process of `research/_audit/copilot-docs-review-2026-12-01/third-pass/` (BRIEF3.md, FIX-BRIEF3.md), adapted to Windows in `BRIEF-W.md` and `FIX-BRIEF-W.md` here:
1. **Review.** One reviewer per group of docs read every line, opened every cited source, and re-ran the labs in linux/amd64 containers. They reported findings with evidence and edited nothing. A finding about another group's files went to that group as a cross-item.
2. **Fix.** Each group's fixer applied only its own group's findings and the cross-items, to its own files. KB-13 applies: correct content was not erased. Every changed claim has a ✅ with a source or a recorded run.
3. **Verify.** A fresh agent per group checked only the lines the fixes changed, against sources and re-runs, and fixed what it found.
4. **Follow-up.** With Smart App Control off, one agent per pull request took the findings the fix pass had not applied. It gathered the evidence with native Windows runs and Linux containers, and applied, extended or kept each finding.
   - Go 1.27.4: `go-followup.md`, with programs and outputs in `go-followup-lab/`.
   - Node.js 24.22.1: `nest-followup.md`, with probes and outputs in `research/nestjs/review-lab-2026-12-02/`.

   A fresh agent then verified each follow-up commit.

Machine limits:
- **Timings:** the machine was shared and x86-64, so timings were not compared. Only their direction was checked.
- **Smart App Control:** during passes 1 to 3 it blocked binaries built on this machine, so every lab there ran in containers. It was off for the follow-ups, so those ran natively.
- **Personal data:** none appears in any report or doc. Paths are written as `%TEMP%`, `%LOCALAPPDATA%` or `D:\Company\labs-windows\review\...`.

Files:
- `<group>.md`: the review.
- `<group>-fixes.md`: the fix pass. It also holds the reasons a finding was not applied.
- `<group>-verify.md`: the verify pass.
- `go-followup.md` and `nest-followup.md`: the follow-ups.

## Result: PR #51 (Go)

| Group | Review: errors / gaps / nits | Fixes applied / not applied | Verify: problems found and fixed | Follow-up of the not-applied findings |
|---|---|---|---|---|
| go-sync | 7 / 4 / 10 | 21 / 0 | 9 | none to follow up |
| go-perf-errors-style | 3 / 6 / 11 | 21 / 1 | 2 | P6 extended |
| go-api-test-tooling | 5 / 8 / 8 | 21 / 4 | 4 | F14 and F19 applied, F15 extended, F10 unchanged |
| go-security-stdlib | 3 / 5 / 16 | 19 / 8 | 5 | N5, N8 and N12 applied; N13, N14 and N15 extended; G5 and N10 unchanged |
| go-indexes | 0 / 2 / 5 | 6 / 1 | 2 | F6 extended |
| **Total** | **18 / 25 / 50** | **88 / 14** | **22** | **5 applied, 6 extended, 3 unchanged** |

## Result: PR #44 (NestJS)

| Group | Review: errors / gaps / nits | Fixes applied / not applied | Verify: problems found and fixed | Follow-up of the not-applied findings |
|---|---|---|---|---|
| nest-sync | 2 / 4 / 9 | 14 / 4 | 3 | F2 follow-up extended, F6 applied (lab published), F9 applied, F11 extended |
| nest-concurrency | 2 / 5 / 10 | 17 / 1 | 3 | CG-7 applied |
| nest-fundamentals | 1 / 7 / 10 | 20 / 2 | 5 | NB-7 cross-item unchanged (already applied by nest-overview); lab-setup cross-item applied with F6 |
| nest-overview | 4 / 9 / 10 | 27 / 3 | 5 | cross-items 1, 3 and 5 applied with F6; N8 applied and extended; `knowledge/index.md` unchanged (no finding) |
| **Total** | **9 / 25 / 39** | **78 / 10** | **16** | **6 applied, 2 extended, 2 unchanged** |

## Checks

After the fixes the validator passes. `verify-before-commit` also passes, except the 4 evaluate-research scenarios that fail on Windows because of their path handling. That is T-105, fixed in PR #52.
