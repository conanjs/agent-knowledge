# rs-lab fixes (round 3): `knowledge/rust/best-practices/best-practices-lab-deep-dive.md`

This round edited only the deep dive, at `<workspace>/agent-knowledge-rust-bp`. Nothing was committed. Line numbers below are in the edited file.

## Applied
- **RSL-1** (the rustdoc book does document the `compile_fail` error-code suffix):
  - Line 161 (§3 row): the suffix is "a nightly-only feature", cited to the new reference `[^rustdoc-unstable]`.
  - Line 1970: the sentence now says the rustdoc book documents the suffix only as a nightly feature and says stable treats such a block as "plain text"; it then gives the measured stable behaviour (`cargo test --doc -- Conn` passed all four blocks on stable, nightly failed `E0308`), cited to `[^lab]` and `[^rerun]`.
  - Lines 2309 (§5) and 2326 (§6): `[^rustdoc-unstable]` added.
- **RSL-2** (D3 manifest shown in its after-run state):
  - Line 1856: `deps/feat/Cargo.toml` is now shown as it is before the script runs, with no `[features]`, and a note says the script appends `fast-format` itself.
  - Re-run on 2026-12-02 of the files re-extracted from the edited doc, `run_deps.sh` unchanged, offline: the D1, D2 and D3 output is identical line for line to the doc's. D1 runs as written even without the `ryu` crate, because `--locked` fails first.
- **RSL-3** (`inefficient_to_string` is gated on the crate's minimum supported Rust version):
  - Line 187: the lint follows `rust-version`. Clippy describes the slow path as "before Rust 1.82.0" (`[^clippy-lints]`), and the re-run warned with 1.81 and stayed silent with 1.82 (`[^rerun]`).
  - Line 2319 (§6 row): rewritten to say this.
  - Line 22 (TL;DR): now reads "since Rust 1.82".
  - The `[^clippy-lints]` "Backs:" line is updated.
- **RSL-4** (`cargo install` and its lock file): lines 155 (§3) and 2325 (§6) now say "since Cargo 1.100.0, … `--locked` is a no-op; on Cargo 1.99 and earlier keep `--locked`", cited to the new reference `[^rel-notes]`.
- **RSL-5** (overflow-check timings):
  - Line 993 (S7 row): the final run is labelled with its host load (9.5) and the quiet re-run range is added beside it: host load 4.5 to 5.2, four passes of three rounds, 3.7 to 4.1 ms without checks against 16.0 to 19.0 ms with them, after one slow first round in each (24.1 and 90.3 ms). The row says these times vary with load.
  - Line 2329 (§6 row): "1.3× to 3.3× in the lab's two loaded runs" and "3.9× to 4.9× in a quieter re-run (ten rounds, two slow first rounds left out)", plus the reason the loaded ratios understate the cost.
- **RSL-6** (the 256 MiB container kill does not come from overcommit):
  - Line 22 (TL;DR): "in a memory-limited container".
  - Line 998 (S2 text): split into two causes. The 1 TiB results come from overcommit mode 1, cited to `[^overcommit]`. The 256 MiB kill comes from the container's memory limit acting on usage, cited to `[^cgroup-v2]`, with the measured `/proc/meminfo` values.
  - Line 2306 (§5 row) and line 2323 (§6 row): rewritten to match.
- **RSL-7** (`build.warnings` evidence), line 1506 (L6 row): the denied warning was Cargo's own `missing_lints_inheritance`. `RUSTFLAGS="-D warnings"` built `lib_b` with exit 0, and on a crate with an unused variable `build.warnings="deny"` also failed without recompiling (`[^rerun]`).
- **RSL-8** (versions of the `ToString` specialization): line 128 (§3 row) says `str` has been specialized since 1.9 and `String`/`Cow<str>` since 1.17 (`[^rel-notes]`); line 2318 (§6 row) adds "since Rust 1.9" for `str` and "since 1.82" for `&&str`.
- **RSL-9** (stdout is a `LineWriter` in the source): lines 132 (§3), 681 (§4.2) and 2303 (§5) now cite the 1.100.0 source, a `LineWriter` for every target under a FIXME (`[^stdio-src]`). The §5 "would change if" column is now "a std version that resolves the FIXME".
- **RSL-10** (missing lab files and the D4 set-up):
  - Line 58: cargo-deny is not part of `rustlab-bp:1`.
  - Line 685: `io/` also holds a copy of `count_alloc.rs`.
  - Line 1514: the lint files that are not listed are named, `lib_b/src/lib.rs` is stated to be a copy of `lib_a`'s, and the re-run reproduced the output with them.
  - Line 1836: the `deps` projects' `src/lib.rs` files are mentioned, and the D4 command (`cargo deny check advisories` in `vuln/`) is given with a note that cargo-deny is not in the image.
  - The `docker run` command of the re-run is recorded in the new `[^rerun]` reference. I did not invent the original run's commands.
- **RSL-11** (unused-macro warnings missing from the output), line 474: a note before the memory output says that m1, m2, m3, m4 and m6 also print the unused-macro warnings, which the output omits.
- **RSL-12** (build-directory layout called "stable"): lines 164 (§3), 1968 (T8) and 2310 (§5) now say the layout "became the default" and that the release notes call it "not a stable interface" (`[^rel-notes]`).
- **RSL-13** (sort-buffer formula): lines 127 (§3) and 2327 (§6) now give the 20-element insertion-sort path and the 48-element floor, cited to the new reference `[^smallsort-src]`.
- **RSL-14** (`String::from` not measured), line 183: the M9 question now lists only what the program measures.
- **RSL-15** (serde_json feature), line 142: "(behind the `unbounded_depth` feature)" added.
- **RSL-16** (`#[non_exhaustive]` scope), line 159: now "an existing enum, variant, or struct with no private fields".
- **RSL-17** (`unused_crate_dependencies` attribute), line 1510 (L10 row): the source attribute adds nothing of its own, because Cargo passes rustc `--force-warn=unused_crate_dependencies` with `unused-externs-silent` and reports the result as its own lint (`[^rerun]`).
- **RSL-18** (times and loads): line 59 now says "00:58" and "5.9 to 11.7"; line 183 says "20 to 21 against 9.7 to 14 ns".
- **RSL-19** (KB-2), line 1937: the credit line with the personal name and handle is replaced by `[credit line omitted]`. The advisory ID and URL are kept.
- **References:**
  - New local artifact `[^rerun]` (line 2358): the scripts, image and versions, the `docker run` command, date 2026-12-02, the result and the extra runs.
  - Six new Rank 1 entries, placed before the Rank 3 entries: `[^rustdoc-unstable]`, `[^rel-notes]` (RELEASES.md at 1.100.0), `[^stdio-src]`, `[^smallsort-src]`, `[^overcommit]` and `[^cgroup-v2]`. All six URLs return 200.
- **Front matter:** `last-updated` and `last-verified` are now 2026-12-02.

## Not applied
- **DD-4 warnings (6):** the doc was updated after the catalogs' `synthesized-into … on: 2026-12-01`. The warnings correctly flag the catalogs for re-synthesis. I left the `on:` dates alone, because changing them would claim a re-synthesis I cannot confirm. Set them to 2026-12-02 once the catalog owner confirms the catalogs are synced.
- **Number to sync with the catalog owner:** `untrusted-input-and-secrets.md:42` now says "about 4× (3.6× to 4.9× per round)" from its own re-run. The lab number in the deep dive is "1.3× to 3.3× (loaded) and 3.9× to 4.9× (quiet re-run, ten rounds)". By the keep-equal rule the catalog should cite the deep dive's figure.

## Validator
- Command: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`.
- `best-practices-lab-deep-dive.md`: no FAIL; only the 6 DD-4 warnings above.
- Overall run: `FAIL (6)`. All 6 are KD-9 failures in the catalogs, which their owner is editing.
