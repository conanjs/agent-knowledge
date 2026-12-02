# Phase 2: apply your verified findings (read fully before editing)

V asked for the docs to be made accurate. You now MAY edit, but ONLY the doc files of your own group
(the ones listed in your review brief). Other reviewers are editing other files in the same folders right now:
never touch a file outside your group, never edit research/ lab files, TRACKER.md, schemas or tools, never commit,
never run git commands that change state. A backup of the original files exists at /tmp/kb-backup-2026-12-01/.

## What to apply
- Every `error` and every `gap` from your report whose evidence you actually saw (source page or your own run).
- A `nit` only when the current text is wrong, misleading, or cites a source that does not say the claim.
- Do NOT apply pure additions that widen the doc's scope (a new feature, an alternative design) unless an existing
  sentence is wrong without it; list those under "Not applied (scope)" in your log.
- Main lead already re-checked these on its own and they hold: java-a A1/A2; java-b JB-1/JB-2 (08007 is declared by
  pgJDBC 42.7.8 but not raised in its core classes); pg-sql #1 (the OR keyset form is a Filter; adding `score <= s`
  makes it an Index Cond); pg-tx F2 (RELEASE leaves count=64 overflowed=t on 18.7); pg-ops F1; pg-locks F1
  (17.12 holds 101 object locks + 100 relation locks for 100 CREATE TABLE; 16.13 holds 1 object lock).

## How to edit (knowledge-base rules)
- Keep the doc's language: Vietnamese docs stay Vietnamese, English stays English. Keep its style and structure.
- KB-13: revisions do not erase. Replace only the wrong part; keep correct content. If you remove a unit, it must be
  wrong, unverifiable or a true duplicate.
- Every changed claim keeps a ✅ with a footnote to a source that really says it (official docs, source code at a
  tag), or to a lab run. Record your own re-runs where the doc records lab evidence: what you ran, image and version,
  date 2026-12-01, result — in the doc's References (a local-artifact entry) and where the claim is stated. Your
  scratch scripts live only in /tmp, so describe the run in the doc (the SQL or steps in a short form) instead of
  pointing to a /tmp path. Never cite a /tmp path.
- Reference entry format: `- [Title](url) — publisher, year or living. Backs: ... [^n]`; in a doc with
  `ranked-sources: true` also `Rank <1–6>.` and keep the rank ordering (frameworks/knowledge/schemas/_system.md §2, §4.1).
- knowledge-doc/v1 docs: update the Verification status counts to the real number of ✅ / ⚠️ claims.
  A `status: verified` doc may not keep ⚠️ claims in its body.
- Numbers that varied between runs: give the range you observed and say they vary; do not replace one run's
  number with another single run's number as if it were exact.
- `last-updated` / `last-verified` stay 2026-12-01 (today). Do not add front-matter keys.

## When done
1. Run from the repo root: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs 2>&1 | tail -20`
   and fix any FAIL or new warning in your files (KB-7, KB-8, KD-x).
2. Show your changes: `diff -u /tmp/kb-backup-2026-12-01/<path> <repo>/<path>` for each file you changed
   (the backup keeps the repo-relative paths: knowledge/java/... is at /tmp/kb-backup-2026-12-01/java/...,
   knowledge/postgresql/... at /tmp/kb-backup-2026-12-01/postgresql/..., batch-commands at
   /tmp/kb-backup-2026-12-01/knowledge/software-design/batch-commands/..., knowledge/index.md and
   knowledge/software-design/index.md under /tmp/kb-backup-2026-12-01/knowledge/).
3. Write /tmp/kb-review/<group>-fixes.md and return it as your final message, compact:
   - Applied: finding ID → file:line → one line on what changed.
   - Not applied: finding ID → reason (scope / evidence too weak / disagree after re-reading, with why).
   - Validator result line.
