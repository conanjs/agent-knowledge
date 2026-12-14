---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Safety-Critical Rust Coding Guidelines 0.1 (site and repository as read on 2026-12-14)", "Ferrocene 26.11.0 and the development-branch qualification documents as read on 2026-12-14", "MISRA C:2025 Addendum 6 (March 2025)", "Rust 1.100.1 and Clippy 0.1.100 (toolchain 1.100.0), Windows 11 x64 native lab of 2026-12-14"]
last-verified: 2026-12-14
last-updated: 2026-12-14
tags: [rust, best-practices, safety-critical, functional-safety, coding-guidelines, scrc, ferrocene, misra, iso-26262, iec-61508, clippy, restriction, unwrap-used, arithmetic-side-effects, as-conversions, panics]
ranked-sources: true
---

# Rust best practices: a restriction profile for safety-critical and regulated code

## Summary
**TL;DR:** Five practices for Rust code that must follow a functional-safety standard or a strict customer rule set. Three publications exist, and none of them is a finished Rust coding standard: the Safety-Critical Rust Consortium's coding guidelines are at version "0.1" with draft guidelines and only pre-releases (0.1.0 to 0.1.27) ✅[^scrc-site] ✅[^scrc-repo]; MISRA's Rust publication, MISRA C:2025 Addendum 6 (March 2025), assesses which MISRA C:2025 guidelines apply to Rust ✅[^misra-add6]; and Ferrocene is an open-source Rust toolchain qualified for ISO 26262 (ASIL D), IEC 61508, IEC 62304 and, since 26.11.0, EN 50716 ✅[^ferrocene-site] ✅[^ferrocene-rn], whose qualification plan lists `rustc` as its only qualified tool ✅[^ferrocene-details]. A restriction profile of 16 Clippy lints found 17 problems in the first version of a small sensor module, none in its rewrite, and none in three functions that still panicked in tests ✅[^lab]. A lint profile is a coding-rule check: it qualifies no tool and certifies no product.
**Use this when:** you write Rust for a product under ISO 26262, IEC 61508, IEC 62304, EN 50716 or a similar standard, someone asks whether there is a "MISRA for Rust", or you want Clippy to reject panics, unchecked arithmetic and lossy casts in a crate.
**Not this doc:** picking `restriction` lints one by one and `#[expect]` → [lints-formatting-and-ci.md](lints-formatting-and-ci.md) `RB-L3`, `RB-L4`, `RB-L11`; `unwrap_used` and `indexing_slicing` on request paths → [error-handling-and-panics.md](error-handling-and-panics.md) `RB-E3`; `panic = "abort"` → `RB-E8` there; overflow checks in release builds → [untrusted-input-and-secrets.md](untrusted-input-and-secrets.md) `RB-S8`; `forbid(unsafe_code)` → `RB-S9` there; `// SAFETY:` comments, `undocumented_unsafe_blocks` and `missing_safety_doc` → `rust/unsafe/unsafe-rust-and-undefined-behavior.md`; `no_std` and `#[panic_handler]` → `rust/ecosystem/no-std-embedded-and-webassembly.md`.

## Scope
Five practices, `RB-R1` to `RB-R5`. `RB-R1` to `RB-R3` say what the consortium, Ferrocene and MISRA publish, as read on 2026-12-14; they are docs-only. `RB-R4` and `RB-R5` were run natively on Windows 11 x64 (`x86_64-pc-windows-msvc`): the Clippy runs with `cargo +1.100.0 clippy`, so with Cargo, rustc and Clippy 0.1.100 of the installed 1.100.0 toolchain (the stable 1.100.1 toolchain has no Clippy component), and the tests with rustc and Cargo 1.100.1 ✅[^lab]. The standards themselves (ISO 26262, IEC 61508, IEC 62304, EN 50716) were not read: what this doc says about them comes from Ferrocene's documents. Nothing here is legal or certification advice; an assessor decides what a project needs.

How to read **Applies**: `regulated` (code under a functional-safety standard or a customer's coding standard), `CI` (the pipeline), `always` (any crate that opts into the profile).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Functional-safety standard | A standard for systems whose failure can hurt people; Ferrocene's plan names ISO 26262 (automotive), IEC 61508 (industrial), EN 50716 (railway) and IEC 62304 (medical software) | A building code for electrical wiring |
| ASIL, SIL | Automotive Safety Integrity Level (ISO 26262) and Safety Integrity Level (IEC 61508): how much risk reduction a part of the system must reach | The fire rating a door must have, which depends on the room behind it |
| Tool qualification, TCL | Evidence that a tool such as a compiler does what it claims, so its output can be trusted in a certified product; TCL is ISO 26262's tool confidence level | A calibrated torque wrench with its calibration certificate |
| Restriction profile | A chosen set of Clippy `restriction` lints (all allowed by default) that ban what the team's rules rule out | A list of tools not allowed on the factory floor |
| Deviation | A recorded, justified exception to one coding rule at one place | A signed waiver for one doorway |
| FLS | Ferrocene Language Specification, the description of the Rust language that the guidelines link to | A dictionary that a style manual cites for each word |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-R1` | A team needs written Rust coding rules for safety work | Start from the Safety-Critical Rust Coding Guidelines; record the pre-release tag or commit you read, since there is no full release; map each adopted guideline to a check (a rustc or Clippy lint, a review step or a test) | regulated | The site is "Safety-Critical Rust Coding Guidelines 0.1 documentation" and both guidelines read are `status: draft` ✅[^scrc-site] ✅[^scrc-as] ✅[^scrc-overflow]; the repository's 28 releases, 0.1.0 to 0.1.27, are all marked pre-release ✅[^scrc-repo]; neither guideline names a lint, while the lab's `as_conversions` flagged all 3 `as` casts ✅[^lab] |
| `RB-R2` | The standard requires a qualified compiler | Build the certified product with a qualified toolchain such as Ferrocene, at the release whose qualification documents the assessor accepts; check which tools in it are qualified | regulated | Qualified for ISO 26262 (ASIL D), IEC 61508 and IEC 62304, open source under MIT OR Apache-2.0 with its qualification documents ✅[^ferrocene-site]; 26.11.0 added EN 50716 and includes Rust 1.98.0 to 1.99.1 ✅[^ferrocene-rn]; the plan lists only `rustc` as qualified ✅[^ferrocene-details] |
| `RB-R3` | A MISRA C process meets Rust code | Use MISRA C:2025 Addendum 6 to see which MISRA C guidelines still apply, to Rust in general and to safe Rust; do not call Rust code "MISRA compliant" | regulated | ADD6 is an applicability assessment "to form the basis of future work" and uses the categories Required, Advisory, Disapplied and N/A ✅[^misra-add6]; the guidelines' cross reference with MISRA C 2025 names Addendum 6 as the origin of its assessment ✅[^scrc-misra] |
| `RB-R4` | Panics, unchecked arithmetic and lossy casts pass default Clippy | Put a restriction profile in `[lints.clippy]`, `unsafe_code = "forbid"` in `[lints.rust]`, deviations as `#[expect(lint, reason = "…")]`, test exemptions in `clippy.toml`, and deny warnings in CI | regulated, CI | 17 findings from 12 lints in the first version, 0 in the rewrite (one deviation kept), exit 101 with warnings denied; without `clippy.toml` an `unwrap()` in a test was flagged ✅[^lab] |
| `RB-R5` | A clean profile run read as "this code cannot panic" | Also turn on `overflow-checks` in release, use `try_borrow_mut` and capped allocation, and run the tests in both the `dev` and `release` profiles | regulated | Three functions with 0 findings panicked in tests (`Iterator::sum` overflow, `Vec::with_capacity`, `RefCell`); in release the sum wrapped and its `should_panic` test failed ✅[^lab]; std documents each panic ✅[^std-sum] ✅[^std-vec] ✅[^std-refcell] |

## Lookup notes
### `RB-R1` The Safety-Critical Rust Coding Guidelines are a draft to adopt with care
**Why:** the repository describes itself as "Coding Guidelines for Safety Critical Rust developed by the Safety Critical Rust Consortium"; it builds a website with Sphinx and Sphinx-Needs, validates the FLS references it cites against a committed `src/spec.lock`, and had 253 commits on 2026-12-14 and 28 GitHub releases, from 0.1.0 (2025-03-15) to 0.1.27 (2026-11-18), every one marked pre-release, so GitHub shows no latest release ✅[^scrc-repo]. The rendered site calls itself "Safety-Critical Rust Coding Guidelines 0.1 documentation" and groups the guidelines in 19 chapters, from "Types and Traits" to "Inline Assembly", followed by chapters on compliance and process, appendices and retired guidelines ✅[^scrc-site]. Each guideline carries a status, a category, a decidability, a scope, the release range it applies to, the FLS paragraph it relies on and tags ✅[^scrc-as]. Two examples from the expressions chapter ✅[^scrc-as] ✅[^scrc-overflow]:

| Guideline | Status, category | Decidability, scope | Release | Content |
|---|---|---|---|---|
| "The 'as' operator should not be used with numeric operands" (`gui_ADHABsmK9FXz`) | draft, advisory | decidable, module | `<TODO>` | Non-compliant and compliant examples; the rationale says `as` can lose data |
| "Ensure that integer operations do not result in arithmetic overflow" (`gui_dCquvqE1csI3`) | draft, required | decidable, system | 1.0 - latest | 2 non-compliant and 7 compliant examples: range checks, `checked_*`, `wrapping_*`, `Wrapping`, `saturating_*`, `Saturating`, and a division that checks both zero and `i64::MIN / -1` |

The overflow guideline's rationale matches the lab: it says overflow panics in debug builds and wraps in release builds ✅[^scrc-overflow] ✅[^lab]. Neither page names Clippy or any lint ✅[^scrc-as] ✅[^scrc-overflow], so mapping guidelines to checks is the adopting team's work: in the lab, `clippy::as_conversions` flagged the three `as` casts of the first version, and `clippy::arithmetic_side_effects` its two integer operations (`sum += …` and the division) ✅[^lab]. **Exceptions:** a guideline marked `release: <TODO>` does not yet say which Rust versions it covers ✅[^scrc-as].

### `RB-R2` Ferrocene: what is qualified, for which standards, at which Rust version
**Why:** Ferrocene's site describes it as qualified "for ISO 26262 (ASIL D), IEC 61508 (SIL 3 with support for customer certification toward SIL 4), and IEC 62304 (Class C)", with "a certified subset of the core library for ISO 26262 (ASIL B) and IEC 61508 (SIL 2)", and as "fully open source under the MIT OR Apache-2.0 license, including the full qualification documents" ✅[^ferrocene-site]. Its qualification plan, in the development-branch docs (marked "might be incomplete or inaccurate"), names ISO 26262:2018 (ASIL D/TCL 3), IEC 61508:2010 (class T3), EN 50716:2023 (class T3) and IEC 62304:2006 + AMD 1:2015 ✅[^ferrocene-qp]. The 26.11.0 release notes say "Ferrocene is now certified for railway usage, under the EN 50716 standard", list the upstream changes of Rust 1.98.0 to 1.99.1, qualify two new Armv8-M bare-metal targets, and expand the certified library subset to part of `alloc` ✅[^ferrocene-rn]. The plan's "Ferrocene Details" page lists the qualified tools, and the list holds only `rustc` (which runs the Rust front end, LLVM and LLD); Cargo, Clippy and rustfmt are not mentioned there ✅[^ferrocene-details]. **Lookup:** so a Clippy profile run in CI is an analysis step outside the qualified tool list, and a lab result on Rust 1.100 (as in this doc) can differ on a Ferrocene release based on Rust 1.99. **⚖️ open conflict** on the IEC 61508 level: the Ferrocene site says "SIL 3 with support for customer certification toward SIL 4" ✅[^ferrocene-site] (Rank 1), while the project's GitHub README lists IEC 61508 (SIL 4) ✅[^ferrocene-gh] (Rank 1); the qualification plan gives a tool class, not a SIL, and does not settle it ✅[^ferrocene-qp]. The same README still lists railway among the standards whose qualification is "planned" ✅[^ferrocene-gh], which the 26.11.0 release notes overtake ✅[^ferrocene-rn]. The site also points to "our latest Ferrocene 26.08.0 release" ✅[^ferrocene-site], while the release notes already include 26.11.0 ✅[^ferrocene-rn]; check the release notes for the current version.

### `RB-R3` MISRA and Rust: an applicability assessment, not a Rust standard
**Why:** "MISRA C:2025 Addendum 6: Applicability of MISRA C:2025 to the Rust Programming Language" was first published in March 2025 by The MISRA Consortium Limited (ISBN 978-1-911700-22-7) ✅[^misra-add6]. Its foreword says it was produced to assess the applicability of the MISRA C guidelines to Rust and "will form the basis of future work within MISRA" ✅[^misra-add6]. Its scope is the language, "not … the source code of any particular project"; each MISRA C guideline gets two applicability answers (Yes, No or Partial), one for Rust in general, including `unsafe` and foreign function interfaces, and one for safe Rust, plus a Rust category: Required, Advisory, Disapplied or N/A, with the MISRA C category "mandatory" not used ✅[^misra-add6]. Its disclaimer says adherence "does not in itself ensure error-free robust software" ✅[^misra-add6]. The consortium's guidelines carry cross-reference matrices to CERT C 2016, MISRA C 2025 and MISRA C++ 2023, and the MISRA C 2025 page links to Addendum 6 ✅[^scrc-misra]. **Lookup:** a team whose process is built on MISRA C can use the addendum to see which of its rules still need a Rust check, then take the checks from `RB-R1` and `RB-R4`.

### `RB-R4` A restriction profile in the manifest
**Prefer** (the lab's profile; every lint exists in Clippy 0.1.100, in the `restriction` group, allowed by default ✅[^lab]):
```toml
# Cargo.toml
[lints.rust]
unsafe_code = "forbid"

[lints.clippy]
# panics
unwrap_used = "warn"
expect_used = "warn"
panic = "warn"
unwrap_in_result = "warn"
panic_in_result_fn = "warn"
indexing_slicing = "warn"
string_slice = "warn"
todo = "warn"
unimplemented = "warn"
unreachable = "warn"
# arithmetic and conversions
arithmetic_side_effects = "warn"
integer_division = "warn"
as_conversions = "warn"
float_arithmetic = "warn"
# every deviation is an expect with a reason
allow_attributes = "warn"
allow_attributes_without_reason = "warn"
```
```toml
# clippy.toml: a failing test is the point of a test
allow-unwrap-in-tests = true
allow-expect-in-tests = true
allow-panic-in-tests = true
allow-indexing-slicing-in-tests = true
```
**Why:** each lint is a single `restriction` lint, the group as a whole is not meant to be enabled ([lints-formatting-and-ci.md](lints-formatting-and-ci.md) `RB-L3`), and `warn` plus `build.warnings = "deny"` in CI keeps local builds usable (`RB-L6` there). Clippy describes `arithmetic_side_effects` as checking "any kind of arithmetic operation of any type", `as_conversions` as checking usage of `as` conversions, and `float_arithmetic` as meant for, among others, some embedded systems ✅[^clippy-lints]. The `allow-*-in-tests` keys, `false` by default, exempt tests from `unwrap_used`, `expect_used`, `panic` and `indexing_slicing` ✅[^clippy-conf]. A deviation is an `#[expect(lint, reason = "…")]` on the one item, which reports itself once the code no longer needs it ([lints-formatting-and-ci.md](lints-formatting-and-ci.md) `RB-L4`, `RB-L11`). **Evidence** (`restriction/` crate, edition 2024) ✅[^lab]:

| File | What it holds | Findings |
|---|---|---|
| `naive.rs` | A first version: `as` casts and `/` in an average, `readings[0]`, `f32` volts, `parse().unwrap()`, `expect`, `panic!` on a range check, `unwrap()` and `assert!` in functions returning `Result`, `_ => unreachable!()`, `&frame[..3]` | 17: `as_conversions` 3, `unwrap_used` 3, `arithmetic_side_effects` 2, and 1 each of `expect_used`, `float_arithmetic`, `indexing_slicing`, `integer_division`, `panic`, `panic_in_result_fn`, `string_slice`, `unreachable`, `unwrap_in_result` |
| `checked.rs` | The same functions with `try_fold` and `checked_add`, `try_from`, `checked_div`, `first().copied()`, a slice pattern, integer millivolts, `Result` returns, `frame.get(..3)`, and `volts_for_display` under `#[expect(clippy::float_arithmetic, reason = "display only; control code uses millivolts")]` | 0 |
| `gaps.rs` | `iter().sum()`, `Vec::with_capacity(n)`, a `RefCell` borrowed while borrowed mutably (`RB-R5`) | 0 |

`indexing_slicing` flagged `readings[0]` but not `&frame[..3]` on a `&str`, which `string_slice` flagged ("indexing into a string may panic if the index is within a UTF-8 character"); Clippy's own text says `indexing_slicing` leaves strings to `string_slice` ✅[^lab]. `unwrap_in_result` flagged `.unwrap()` on a `Result` inside a function returning `Result`, not `.unwrap()` on an `Option` inside one, which only `unwrap_used` reported ✅[^lab]. `arithmetic_side_effects` did not flag the `f32` expression; `float_arithmetic` did ✅[^lab]. With `--config 'build.warnings="deny"'` the run failed with "warnings are denied by `build.warnings` configuration", exit 101 ✅[^lab]. Pointing `CLIPPY_CONF_DIR` at an empty folder outside the crate, so that `clippy.toml` was not read, added one finding: the `unwrap()` in `checked.rs`'s test ✅[^lab]. **Exceptions:** an older configuration that names `clippy::integer_arithmetic` gets "lint `clippy::integer_arithmetic` has been renamed to `clippy::arithmetic_side_effects`" (a `renamed_and_removed_lints` warning) ✅[^lab]; lint names and groups change between Clippy releases, so check them against the Clippy version the project uses (on Ferrocene, see `RB-R2`).

### `RB-R5` What the profile does not see
**Why:** the profile checks the operators and methods written in the crate, not what a called function does. `Iterator::sum` documents that it "will panic if the computation overflows and overflow checks are enabled" ✅[^std-sum]; `Vec::with_capacity` "Panics if the new capacity exceeds `isize::MAX` _bytes_" ✅[^std-vec]; `RefCell::borrow_mut` "Panics if the value is currently borrowed" and names `try_borrow_mut` as the non-panicking variant ✅[^std-refcell]. **Evidence** ✅[^lab]: the three functions of `gaps.rs` had no finding under all 16 lints, and their `#[should_panic]` tests passed in the `dev` profile, with "attempt to add with overflow" (70,000 times `u16::MAX` summed into a `u32`), "capacity overflow" (`buffer(usize::MAX)`) and "RefCell already borrowed". Under `cargo test --release` the sum wrapped instead of panicking: "test did not panic as expected", 3 passed and 1 failed, exit 101 ✅[^lab]. So the same code panics in one profile and returns a wrong total in the other, which is the case the consortium's overflow guideline describes ✅[^scrc-overflow]. **Prefer:** `overflow-checks = true` in `[profile.release]` or `checked_add` in a `try_fold` ([untrusted-input-and-secrets.md](untrusted-input-and-secrets.md) `RB-S8`); `try_borrow_mut` where a borrow may overlap ✅[^std-refcell]; a size limit before allocating (`RB-S1`, `RB-S2` there); and tests run in both profiles. Calls that panic inside a dependency are outside any lint of the caller, so review, tests and fuzzing ([fuzzing-and-sanitizers.md](fuzzing-and-sanitizers.md)) stay part of the process.

## Takeaways
- A clean Clippy restriction profile is evidence for one coding rule set, not a certification and not a qualified tool ✅[^ferrocene-details] ✅[^misra-add6]. [rule-candidate]
- Record which version of the Safety-Critical Rust Coding Guidelines (a pre-release tag or a commit) and of the toolchain the rules were checked against ✅[^scrc-repo] ✅[^ferrocene-rn]. [rule-candidate]
- A crate under the profile states every deviation as `#[expect(lint, reason = "…")]` on the item, and CI denies warnings ✅[^lab]. [rule-candidate]
- Tests of such a crate run under `dev` and `release` profiles, or `release` sets `overflow-checks = true` ✅[^lab]. [rule-candidate]

## Verification status
- Verified: 73 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-14

## References
- Lab: on 2026-12-14, Windows 11 x64 native (`x86_64-pc-windows-msvc`), rustc and Cargo 1.100.1 for the tests, `cargo +1.100.0 clippy` (Cargo, rustc and Clippy 0.1.100 of the installed 1.100.0 toolchain; stable has no Clippy component) for the lint runs: `scripts/restriction.sh` on the `restriction/` crate (outputs `out/restriction_1_clippy.txt` to `out/restriction_7_renamed_lint.txt`, counts in `out/restriction_2_counts.txt`), the lint inventory `out/lint_inventory.txt` and Clippy's own lint texts `out/clippy_explain.txt`. Programs and outputs: [`research/rust/rust-api-evolution-safety-2026-12-14/`](../../../research/rust/rust-api-evolution-safety-2026-12-14/README.md). [^lab]
- [rustfoundation/safety-critical-rust-coding-guidelines](https://github.com/rustfoundation/safety-critical-rust-coding-guidelines) — Safety-Critical Rust Consortium, living (read 2026-12-14: 253 commits; 28 releases, 0.1.0 to 0.1.27, all marked pre-release, listed with the GitHub releases API). Rank 1. Backs: Summary, Catalog `RB-R1`, Lookup notes `RB-R1`, Takeaways. [^scrc-repo]
- [Safety-Critical Rust Coding Guidelines](https://coding-guidelines.arewesafetycriticalyet.org/) — Contributors to the Coding Guidelines Subcommittee, version 0.1 (read 2026-12-14). Rank 1. Backs: Summary, Catalog `RB-R1`, Lookup notes `RB-R1` (title, chapters). [^scrc-site]
- [The 'as' operator should not be used with numeric operands](https://coding-guidelines.arewesafetycriticalyet.org/coding-guidelines/expressions/gui_ADHABsmK9FXz.html) — Safety-Critical Rust Coding Guidelines 0.1 (read 2026-12-14). Rank 1. Backs: Catalog `RB-R1`, Lookup notes `RB-R1`. [^scrc-as]
- [Ensure that integer operations do not result in arithmetic overflow](https://coding-guidelines.arewesafetycriticalyet.org/coding-guidelines/expressions/gui_dCquvqE1csI3.html) — Safety-Critical Rust Coding Guidelines 0.1 (read 2026-12-14). Rank 1. Backs: Catalog `RB-R1`, Lookup notes `RB-R1`, `RB-R5`. [^scrc-overflow]
- [Rust Cross Reference with MISRA C 2025](https://coding-guidelines.arewesafetycriticalyet.org/appendices/standards-matrices/misra-c-2025-mapping.html) — Safety-Critical Rust Coding Guidelines 0.1 (read 2026-12-14; with the matrices index). Rank 1. Backs: Catalog `RB-R3`, Lookup notes `RB-R3`. [^scrc-misra]
- [MISRA C:2025 Addendum 6: Applicability of MISRA C:2025 to the Rust Programming Language](https://misra.org.uk/app/uploads/2025/03/MISRA-C-2025-ADD6.pdf) — The MISRA Consortium Limited, 2025 (read 2026-12-14). Rank 1. Backs: Summary, Catalog `RB-R3`, Lookup notes `RB-R3`, Takeaways. [^misra-add6]
- [Ferrocene](https://ferrocene.dev/en/) — Ferrocene project, living (read 2026-12-14). Rank 1. Backs: Summary, Catalog `RB-R2`, Lookup notes `RB-R2` (standards and levels, certified core subset, licence, the 26.08.0 link). [^ferrocene-site]
- [ferrocene/ferrocene](https://github.com/ferrocene/ferrocene) — Ferrocene project, living (read 2026-12-14). Rank 1. Backs: Lookup notes `RB-R2` (IEC 61508 SIL 4 in the README; railway qualification "planned"). [^ferrocene-gh]
- [Ferrocene 26.11.0 release notes](https://public-docs.ferrocene.dev/main/release-notes/26.11.0.html) — Ferrocene project, development-branch docs (read 2026-12-14). Rank 1. Backs: Summary, Catalog `RB-R2`, Lookup notes `RB-R2`, Takeaways. [^ferrocene-rn]
- [Ferrocene Qualification Plan](https://public-docs.ferrocene.dev/main/qualification/plan/index.html) — Ferrocene project, development-branch docs, unsigned draft (read 2026-12-14; with its glossary page). Rank 1. Backs: Lookup notes `RB-R2` (standards with editions, ASIL D/TCL 3, class T3, library certification at ASIL B and SIL 2). [^ferrocene-qp]
- [Ferrocene Qualification Plan: Ferrocene Details](https://public-docs.ferrocene.dev/main/qualification/plan/details.html) — Ferrocene project, development-branch docs, unsigned draft (read 2026-12-14). Rank 1. Backs: Summary, Catalog `RB-R2`, Lookup notes `RB-R2`, Takeaways (only `rustc` listed as qualified). [^ferrocene-details]
- [Clippy Lints, Rust 1.100.0](https://clippy.rust-lang.org/rust-1.100.0/index.html) — Clippy project, 2026 (read 2026-12-14). Rank 1. Backs: Lookup notes `RB-R4`. [^clippy-lints]
- [Lint Configuration Options](https://doc.rust-lang.org/clippy/lint_configuration.html) — Clippy documentation, Rust project, living (read 2026-12-14). Rank 1. Backs: Lookup notes `RB-R4` (`allow-*-in-tests`, default `false`). [^clippy-conf]
- [Iterator::sum](https://doc.rust-lang.org/std/iter/trait.Iterator.html#method.sum) — The Rust Standard Library, living; the Panics text read in the Rust 1.100.0 source of `core::iter::Iterator` on 2026-12-14. Rank 1. Backs: Catalog `RB-R5`, Lookup notes `RB-R5`. [^std-sum]
- [Vec::with_capacity](https://doc.rust-lang.org/std/vec/struct.Vec.html#method.with_capacity) — The Rust Standard Library, living (read 2026-12-14). Rank 1. Backs: Catalog `RB-R5`, Lookup notes `RB-R5`. [^std-vec]
- [RefCell](https://doc.rust-lang.org/std/cell/struct.RefCell.html#method.borrow_mut) — The Rust Standard Library, living (read 2026-12-14). Rank 1. Backs: Catalog `RB-R5`, Lookup notes `RB-R5`. [^std-refcell]

## Related
- [lints-formatting-and-ci.md](lints-formatting-and-ci.md) — `[lints]` tables, single `restriction` lints, `#[expect]` with reasons, warnings denied in CI.
- [error-handling-and-panics.md](error-handling-and-panics.md) — `unwrap_used` and `indexing_slicing` on request paths, `panic = "abort"`.
- [untrusted-input-and-secrets.md](untrusted-input-and-secrets.md) — overflow checks in release, capped allocation, `forbid(unsafe_code)`.
- `rust/unsafe/unsafe-rust-and-undefined-behavior.md` — `// SAFETY:` comments, `undocumented_unsafe_blocks`, `missing_safety_doc`.
- `rust/ecosystem/no-std-embedded-and-webassembly.md` — `core` and `alloc` without `std`, `#[panic_handler]`.
