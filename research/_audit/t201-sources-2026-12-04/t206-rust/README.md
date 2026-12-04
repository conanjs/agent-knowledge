# T-206 Rust: source excerpts (2026-12-04)

**What.** The source passages read for T-206 parts 2 and 6, the Rust follow-ups of T-203. Each `.txt` file holds its URL, the tag or commit, the date read, the command used, the licence, and the exact lines, numbered as in the fetched file.

**How.** Every file was read on 2026-12-04 with `gh api -H 'Accept: application/vnd.github.raw' repos/<owner>/<repo>/contents/<path>?ref=<tag or sha>`; the compare file with `gh api repos/rust-lang/rust/compare/1.100.0...1.100.1`. `rust-lang/rust` is pinned to tag `1.100.1`, whose commit `20ddd01716a87c0fcf06ae4752d85a4abc15bcdf` is the one `rustc -vV` reports for the lab compiler. The Rust Reference has no release tags; its file is pinned to the last commit on `master` touching it. doc.rust-lang.org was not fetched. Lab runs for the same claims are in `research/rust/async-traits-2026-12-04/t206-rerun/` and `research/rust/const-eval-2026-12-04/t206-rerun/`.

## Claims and results

| # | Doc and claim (before) | Result | Excerpt |
|---|---|---|---|
| S1 | `rust/async/pin-and-unpin.md:170`: `Box::pin(fut)` costs "One heap allocation per future"; `rust/async/futures-and-async-await.md:228`: `Box::pin` a large child future costs "One heap allocation per call". No exception for zero-sized futures | Exception added (both docs stay verified). `Box::new` docs: "This doesn't actually allocate if `T` is zero-sized" (`boxed.rs:284`), and `Box::pin(x)` is `Box::new(x).into()` (`boxed.rs:372–373`); `Box::new` asks `Global.allocate`, whose run-time path returns a dangling pointer for size 0 and calls `alloc` only for a non-zero size (`alloc.rs:330–339`). The T-203 run `b01` (row 7: zero-sized future through `Box::pin`, 0 allocations over 1,000 calls) is the lab evidence | `rust-alloc-box-zst.txt` |
| S2 | `rust/traits-and-generics/const-evaluation-deep-dive.md:79`: "`for` desugars to `IntoIterator` and `Iterator::next` calls, and those trait methods are not const functions" (analysis, ours) ⚠️ | Settled for rustc 1.100.1, with a version scope. The Reference gives the desugaring (`loop-expr.md:193–224`); the rustc 1.100.1 const checker reports a non-const trait-method call as `FnCallNonConst` and words it "cannot use `for` loop on …" when the call comes from a `for` desugaring (`check.rs:756–785`, `ops.rs:248–253`, `diagnostics.rs:366–368`). The compare 1.100.0 → 1.100.1 shows that 1.100.0 had an unstable const `Iterator` impl for `Range`, reverted in 1.100.1, which changed the error from E0658 to E0015 | `rust-reference-for-loop-desugar.txt`, `rustc-const-check-for-loop.txt`, `rust-1.100.0-to-1.100.1-compare.txt` |
| S3 | `const-evaluation-deep-dive.md:124`: `assert!(usize::BITS == 32)` would pass on wasm32 and fails on the 64-bit host ⚠️ | Settled by the lab run (no new source): host E0080, wasm32 builds, and the `== 64` counter-case fails on wasm32. The Reference sentence on target-environment evaluation was already saved by T-203: `../t203-rust/rust-reference-const-eval.txt` line 277 | — |

## Files

| File | Content |
|---|---|
| `rust-alloc-box-zst.txt` | `library/alloc/src/boxed.rs` (Memory layout section, `box_new_uninit`, `Box::new`, `Box::pin`) and `library/alloc/src/alloc.rs` (`alloc_impl_runtime`, `alloc_impl`, `allocate`) at tag 1.100.1 |
| `rust-reference-for-loop-desugar.txt` | `src/expressions/loop-expr.md` at `a7fa544c62e5b1be5dbf2bb62eaa7628228b2626`: `expr.loop.for.intro` and `expr.loop.for.desugar` |
| `rustc-const-check-for-loop.txt` | `compiler/rustc_const_eval/src/check_consts/check.rs`, `check_consts/ops.rs` and `diagnostics.rs` at tag 1.100.1 |
| `rust-1.100.0-to-1.100.1-compare.txt` | The commits and changed files from 1.100.0 to 1.100.1, the 1.100.1 entry of `RELEASES.md`, and the change to the expected compiler output of `tests/ui/consts/const-for-feature-gate.stderr` |
| `out-validate-docs-urls.txt` | URL check for the changed docs: `pnpm run validate-docs-urls` over the whole knowledge base did not finish within 600 s (killed, exit 143, no output), so the validator was run on `knowledge/rust` alone with `--urls`, 760 URLs probed. Its 102 FAILs are the cost of that narrower root (`topic` against folder, and `derived-from`/`synthesized-into` paths resolved from `knowledge/rust`), not URL failures. None of its 24 KB-3 warnings is in a doc this change touches. The four new GitHub URLs also answered HTTP 200 to `curl -L` |
