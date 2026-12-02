# Fix round (third review): apply your verified findings

You may now edit, but ONLY the files you OWN (listed in your message), and ONLY in the worktree named there.
Other agents edit other files in the same worktree at the same time: never touch a file you do not own.
Never commit, never run git commands that change state (no add, commit, checkout, stash, reset). Do not edit
research/ files unless your message says so, and never TRACKER.md, schemas or tools.

## What to apply
- Every `error` and `gap` in your report whose evidence you saw, plus the cross-items listed in your message
  (findings other reviewers made about files you own; their reports are in /tmp/kb-review/<group>.md).
- A `nit` only when the text is wrong, misleading, or cites a source that does not say the claim.
- No pure scope additions (new topics, new alternatives) unless a sentence is wrong without them; list those as
  "Not applied (scope)".
- KB-2: remove personal names, user handles and anything that points at a company or its knowledge base.

## How to edit
- KB-13: revisions do not erase. Replace only the wrong part; keep correct content; a removed unit must be wrong,
  unverifiable or a true duplicate.
- Every changed claim keeps a ✅ with a footnote to a source that says it, or to a recorded run. Record your own
  re-runs in the doc's References as a local-artifact entry: what ran (commands or code in short form), image and
  version, date 2026-12-02, result. Never cite a /tmp path. Timings that vary: give the observed range and say they
  vary; never replace one run's number with another single run's number as if exact.
- Keep `ranked-sources` rules where a doc has them (rank order, section ranks). knowledge-doc/v1: update the
  Verification status counts to the real ✅/⚠️ numbers; a `verified` doc keeps no ⚠️. No new front-matter keys;
  `last-updated` may become 2026-12-02; add versions to `applies-to` only when you add evidence for them.
- If a catalog row and the lab deep dive state the same number, keep them equal (coordinate through the reports:
  the deep dive's owner decides the lab number; catalogs cite it).

## When done
1. From the worktree root: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs 2>&1 | tail -8`;
   fix any FAIL or new warning in your files.
2. Write /tmp/kb-review/<group>-fixes3.md and return it as your final message, compact:
   Applied: finding → file:line → what changed. Not applied: finding → reason. Validator result line.
