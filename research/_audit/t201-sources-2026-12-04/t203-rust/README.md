# T-203 Rust: source excerpt (2026-12-04)

**What.** One source read for T-203, the Rust lab re-runs: the Rust Reference's constant-evaluation page, pinned to a commit. The `.txt` file holds its URL, the commit, the date read, the lines quoted and the exact lines, numbered as in the fetched file.

**Why.** The coordinator asked to settle, without timing, the clause "heavy tables lengthen builds" in `knowledge/rust/traits-and-generics/const-evaluation-and-const-generics.md:81` (line at agent-knowledge `main` 7d42aa0). Build time cannot be measured while other labs run on this machine. The page does not state a build-time cost; it states that the work happens at compile time, which is what the corrected sentence keeps.

**How.** `rust-lang/reference`, file `src/const_eval.md` at commit `5fcb9cc673aff2248e799ee1cfb7826a3ea62f60` (2026-02-20), the last commit on `master` touching the file, from `gh api repos/rust-lang/reference/commits?path=src/const_eval.md&per_page=1`. The raw file was read with `gh api -H 'Accept: application/vnd.github.raw' repos/rust-lang/reference/contents/src/const_eval.md?ref=<sha>` (343 lines, 14,155 bytes) and the lines were copied with `awk`. doc.rust-lang.org was not fetched. No lab was run for this excerpt; the runs are in `research/rust/const-eval-2026-12-04/t203-rerun/`.

## Claims and results

| # | Doc and claim (before) | Result | Excerpt |
|---|---|---|---|
| R1 | `const-evaluation-and-const-generics.md:81`: "heavy tables lengthen builds (analysis, ours) ⚠️ unverified" | Narrowed, with a "Corrected on 2026-12-04" note keeping the old text: the table is computed by the compiler, so its cost is paid at build time. The page says constant evaluation computes expressions "during compilation" (line 5), that expressions in const contexts "are always evaluated at compile time" (line 17), that a static's initializer is a const context (lines 248–251), and that a const fn called there "is interpreted by the compiler at compile time" (line 277). The T-203 run `d04` adds that an unused static's initializer was evaluated too. How long that takes was not measured | `rust-reference-const-eval.txt` |
