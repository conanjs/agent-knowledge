# Windows review of PR #51 (Go best practices), 2026-12-02

Run on 2026-12-02 from the Windows machine: Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, Docker Desktop linux/amd64. The macOS labs ran on arm64. V asked for it in the Mac session and confirmed the downloads and the push in the Windows session.

It is the three-pass process of `research/_audit/copilot-docs-review-2026-12-01/third-pass/` (BRIEF3.md, FIX-BRIEF3.md), adapted to Windows (`BRIEF-W.md`, `FIX-BRIEF-W.md` here):
1. **Review.** One reviewer per group of docs read every line, opened every cited source, and re-ran the labs in linux/amd64 containers. They report findings with evidence and edit nothing. Findings about another group's files went to that group as cross-items.
2. **Fix.** Each group's fixer applied only its own group's findings and the cross-items, to its own files. KB-13 applies: correct content was not erased. Every changed claim has a ✅ with a source or a recorded run.
3. **Verify.** A fresh agent per group checked only the lines the fixes changed, against sources and re-runs, and fixed what it found.

Machine limits:
- **Timings:** the machine was shared and x86-64, so timings were not compared. Only their direction was checked.
- **Smart App Control:** it blocks binaries built on this machine, so every lab ran in containers.
- **Personal data:** none appears in any report or doc. Paths are written as `%TEMP%` or `D:\Company\labs-windows\review\...`.

Files: `<group>.md` holds the review, `<group>-fixes.md` the fix pass and `<group>-verify.md` the verify pass.

## Result

| Group | Review: errors / gaps / nits | Fixes applied / not applied | Verify: problems found and fixed |
|---|---|---|---|
| go-sync | 7 / 4 / 10 | 21 / 0 | 9 |
| go-perf-errors-style | 3 / 6 / 11 | 21 / 1 | 2 |
| go-api-test-tooling | 5 / 8 / 8 | 21 / 4 | 4 |
| go-security-stdlib | 3 / 5 / 16 | 19 / 8 | 5 |
| go-indexes | 0 / 2 / 5 | 6 / 1 | 2 |
| **Total** | **18 / 25 / 50** | **88 / 14** | **22** |

After the fixes the validator passes. erify-before-commit passes, except the 4 evaluate-research scenarios that fail on Windows because of the paths (T-105, fixed on branch kb/windows-tools-t105). The reasons each finding was not applied are in the `-fixes.md` files.
