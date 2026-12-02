# Fix pass: apply the verified findings (Windows review of PR #51 and PR #44, 2026-12-02)

You may now edit, but ONLY the files you OWN (listed in your task), and ONLY in the worktree named there. Other agents
edit other files in the same worktree at the same time, so never touch a file you do not own. Never commit, and run no
git command that changes state. Never edit TRACKER.md, schemas, tools or research/ files.

## What to apply
- Every `error` and `gap` in your group's report whose evidence you saw (`D:\Company\labs-windows\review\reports\<group>.md`),
  plus the cross-items other groups raised about your files (listed in your task). Check each cross-item yourself
  before applying it.
- A `nit` only when the text is wrong, misleading, or cites a source that does not say the claim.
- No pure scope additions. List them as "Not applied (scope)".
- KB-2: remove personal names, user handles, and anything that points at a company.

## How to edit
- **KB-13: revisions do not erase.** Replace only the wrong part and keep correct content. Remove a unit only if it is
  wrong, unverifiable, or a true duplicate.
- **Claims and sources:**
  - Every changed claim keeps a ✅ with a footnote to a source that says it, or to a recorded run.
  - Record your own re-runs in the doc's References as a local-artifact entry: what ran, the image and its digest, the
    machine ("Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H"), the date 2026-12-02, and the result.
  - Never cite a local temp path.
  - Timings measured on this shared machine are not evidence for a number. Keep the doc's macOS numbers, and add an
    x86-64 number only when the doc's claim is about direction and you say the machine was shared.
- **Front matter and counts:**
  - Keep `ranked-sources` rules.
  - Update the Verification status counts to the real ✅ and ⚠️ numbers; a `verified` doc keeps no ⚠️.
  - Add no new front-matter keys. `last-updated` and `last-verified` may become 2026-12-02. Add to `applies-to` only
    what you add evidence for.
- **Shared numbers:** when a catalog row and a deep dive state the same number, keep them equal. The deep dive's
  owner decides the number.

## When done
1. From the worktree root, run `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`, and fix
   any FAIL or new warning in your files. On Windows the validator needs a local fix that is already applied in both
   worktrees; never revert it.
2. Write `D:\Company\labs-windows\review\reports\<group>-fixes.md` and return the same text, compactly:
   - Applied: finding → file:line → what changed.
   - Not applied: finding → reason.
   - The validator result line.
