---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Rust and Cargo 1.100.0 (edition 2024), Clippy 0.1.100, rustfmt 1.11.0 (Windows 11 x64 native lab of 2026-12-11, rustfmt and Clippy re-runs on the same toolchain on 2026-12-12)", "The Rust Style Guide (style editions 2015–2024) and RFC 430", "RB-N11: the rustc-dev-guide and the Style Guide as read on 2026-12-14; Windows 11 x64 native lab of 2026-12-14 with rustc 1.100.1, Clippy 0.1.100 and rustfmt 1.11.0 (toolchain 1.100.0)"]
last-verified: 2026-12-12
last-updated: 2026-12-14
tags: [rust, best-practices, style-guide, naming, rfc-430, rustfmt, style-edition, clippy, imports, module-layout, visibility, let-else, let-chains, format-args, comments, todo, fixme]
ranked-sources: true
---

# Rust best practices: code style and naming

## Summary
**TL;DR:** Eleven practices for Rust style, naming, formatting, imports, module layout and visibility, paired with the rustc, Clippy and `rustfmt` checks that enforce them in Rust 1.100.0. Three defaults surprise teams in practice: `clippy::upper_case_acronyms` skips both public items (`avoid-breaking-exported-api = true`) and mixed-word acronyms such as `XMLHttp` (`upper-case-acronyms-aggressive = false`) until configured in `clippy.toml` ✅[^lab] ✅[^clippy-config]; four popular `rustfmt.toml` options (`imports_granularity`, `group_imports`, `wrap_comments`, `format_code_in_doc_comments`) are unstable on stable `rustfmt 1.11.0` and print warnings while silently doing nothing ✅[^lab] ✅[^rustfmt-config]; and enabling both rustc's `unreachable_pub` and Clippy's `redundant_pub_crate` creates a direct conflict on `pub(crate)` items inside private modules ✅[^lab]. For comments, the Rust project's own guidance is "why, not what"; no source makes a `// TODO` or `// FIXME` format official for all Rust code, and no rustc or Clippy lint reads such comments ✅[^dev-guide] ✅[^comments-lab].
**Use this when:** you set up a Rust repository's style conventions, write a `rustfmt.toml` or `clippy.toml`, choose a module file layout (`foo.rs` vs `foo/mod.rs`), organize imports, write comments or `TODO` notes, or review code for idiomatic Rust style.
**Not this doc:** conversion prefixes (`as_`/`to_`/`into_`), `get_` omission, `iter` naming, `#[must_use]` and API ergonomics → `rust/design-patterns/idioms-and-api-guidelines.md`; workspace `[lints]` tables, `priority = -1`, `#[expect]`, `cargo fmt --check` in CI and `CARGO_BUILD_WARNINGS=deny` → [lints-formatting-and-ci.md](lints-formatting-and-ci.md); doc comments (`///`, `//!`) and `missing_docs` → `code-documentation/doc-comments.md`.

## Scope
Eleven practices, `RB-N1` to `RB-N11`. `RB-N11` was added on 2026-12-14 from the rustc-dev-guide and the Style Guide read that day, with a lab run on rustc 1.100.1, and Clippy 0.1.100 and rustfmt 1.11.0 from the installed 1.100.0 toolchain ✅[^comments-lab]; the other ten were checked on 2026-12-11 (rustfmt and Clippy runs repeated on 2026-12-12 where the first capture had failed or was missing) with `rustc 1.100.0`, `cargo 1.100.0` (edition 2024), `clippy 0.1.100` and `rustfmt 1.11.0` on Windows 11 x64 (`x86_64-pc-windows-msvc`) ✅[^lab]. Conventions come from The Rust Style Guide, RFC 430 (Finalizing Naming Conventions), The Rust Programming Language, The rustc book, the Clippy lint catalog and `rustfmt`'s configuration reference.

How to read **Applies**: `always` (default choice in every crate), `workspace` (agree on one convention per repository), `library` (matters most for crates with a public API).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Style edition | A versioned snapshot of `rustfmt`'s default formatting rules (2015, 2018, 2021, 2024) | A house stylebook edition so a new printing does not reformat old books |
| Stuttering name | Repeating the containing module or enum name inside an item's own name (`http::HttpRequest`) | Labelling a jar in the "Spices" drawer "Spice Cinnamon" |
| Non-binding `let _` | A wildcard pattern that discards a value immediately instead of keeping it alive until the end of the scope | Handing a key straight back to the desk instead of holding it while in the room |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| `as_`/`to_`/`into_` conversion prefixes, `iter`/`iter_mut`/`into_iter`, no `get_` prefix | `rust/design-patterns/idioms-and-api-guidelines.md` |
| `[workspace.lints]`, `priority = -1`, `#[expect]`, `cargo fmt --all --check`, `style_edition` | [lints-formatting-and-ci.md](lints-formatting-and-ci.md) (`RB-L1`–`RB-L8`) |
| `///` and `//!` doc comments, `# Errors`, `# Panics`, `missing_docs` | `code-documentation/doc-comments.md`, [tests-and-documentation.md](tests-and-documentation.md) (`RB-T6`) |
| `// SAFETY:` comments on `unsafe` blocks, `undocumented_unsafe_blocks`, `missing_safety_doc` | `rust/unsafe/unsafe-rust-and-undefined-behavior.md` |
| `todo!()`, `unimplemented!()`, `dbg!` and reasons on `#[allow]` / `#[expect]` | [lints-formatting-and-ci.md](lints-formatting-and-ci.md) (`RB-L11`, `RB-L12`) |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-N1` | `struct bad_struct`, `const bad_const`, `fn BadFunc()`, `struct HTTPServer` | Follow RFC 430 casing (`UpperCamelCase` types/traits/variants/acronyms, `snake_case` modules/functions/locals, `SCREAMING_SNAKE_CASE` constants/statics); configure `clippy.toml` if enforcing acronyms on mixed-word or exported names | always | `rustc` warned on `bad_struct`, `bad_const` and `BadFunc` by default ✅[^lab] ✅[^rustc-warn]; Clippy's `upper_case_acronyms` caught only private `HTTP` with no `clippy.toml`, and caught `HTTPServer` and `XMLHttp` only with `upper-case-acronyms-aggressive = true` and `avoid-breaking-exported-api = false` ✅[^lab] ✅[^clippy-config] |
| `RB-N2` | `http::HttpRequest`, or `enum MyError { MyErrorIo, MyErrorUtf8, MyErrorEof }` | Drop the repeated module or enum prefix (`http::Request`, `MyError::Io`) | always | `clippy::enum_variant_names` warned by default on private `MyError` (skipped `pub enum ParseError` under `avoid-breaking-exported-api = true`); `clippy::module_name_repetitions` fired when enabled explicitly (`-W clippy::module_name_repetitions`) ✅[^lab] ✅[^clippy-lints] |
| `RB-N3` | Copying nightly `rustfmt.toml` keys (`imports_granularity`, `group_imports`, `wrap_comments`, `format_code_in_doc_comments`) into a stable project | Stick to official Rust Style Guide defaults (4 spaces, `max_width = 100`, `style_edition = "2024"`) and keep `rustfmt.toml` to stable options unless the team pins nightly `rustfmt` | workspace | Stable `rustfmt 1.11.0` printed `Warning: can't set …, unstable features are only available in nightly channel` for all four keys and ignored them ✅[^lab] ✅[^rustfmt-config]; `rustfmt 1.11.0` with `--style-edition 2024` sorted `use crate::{x10, x2, x1};` to `x1, x2, x10`, and with `--style-edition 2021` to `x1, x10, x2` ✅[^lab]; style edition 2024 switched to version sorting ✅[^style-editions] |
| `RB-N4` | `use foo::*;` outside tests/preludes; importing free functions bare (`use std::io::Result;`) | Name imported items explicitly (enable `clippy::wildcard_imports` from `pedantic`); import types directly and parent modules for functions or colliding names (`io::Result`, `fmt::Result`) | always | `clippy::wildcard_imports` suggested `super::helpers::{helper_a, helper_b}` ✅[^lab]; The Rust Book recommends importing types directly and parent modules for functions ✅[^book-use] |
| `RB-N5` | Mixing `foo/mod.rs` and `foo.rs` + `foo/bar.rs` in the same crate | Choose one layout per repository (Rust 2018+ prefers `foo.rs` + `foo/bar.rs`) and enforce it with `clippy::mod_module_files` (or `clippy::self_named_module_files` if using `mod.rs`) | workspace | `-W clippy::mod_module_files` reported `` `mod.rs` files are not allowed, found `src\layout_mod\mod.rs` `` and suggested moving it to `src\layout_mod.rs` ✅[^lab] ✅[^clippy-lints] |
| `RB-N6` | Trailing `return expr;`, nested `if { if { … } }`, deep `match`/`if let` pyramids | Omit trailing `return`; collapse nested `if`; flatten early exits with `let … else` and edition 2024 `let` chains | always | `clippy::needless_return` and `clippy::collapsible_if` warned by default ✅[^lab]; `let Some(v) = opt else { return 0; };` and `if let Some(doubled) = v.checked_mul(2) && doubled > 10` compiled and ran under edition 2024 ✅[^lab] ✅[^style-guide] |
| `RB-N7` | `match b { b'0'..=b'9' => true, _ => false }` | Use `matches!(b, b'0'..=b'9')` and `Option`/`Result` combinators instead of verbose `match` boilerplate | always | `clippy::match_like_matches_macro` warned by default and suggested `matches!(b, b'0'..=b'9')` ✅[^lab] ✅[^clippy-lints] |
| `RB-N8` | `format!("hello {}", user)` and `10000000u64` | Inline captured identifiers (`format!("hello {user}")`) and group digits with underscores (`10_000_000_u64`) | always | Under `-W clippy::pedantic`, `uninlined_format_args` suggested `format!("hello {user}")` and `unreadable_literal` suggested `10_000_000_u64` ✅[^lab] ✅[^clippy-lints] |
| `RB-N9` | `pub` items inside private modules; enabling both `unreachable_pub` and `clippy::redundant_pub_crate` | Use the narrowest visibility (`private` → `pub(super)` → `pub(crate)` → `pub`); pick `unreachable_pub` **or** `clippy::redundant_pub_crate`, never both | library | `unreachable_pub` asked to change `pub struct LeakedPub` in a private module to `pub(crate)`, while `clippy::redundant_pub_crate` asked to change `pub(crate) struct RedundantCrate` in the same module to `pub` ✅[^lab] ✅[^rustc-allow] |
| `RB-N10` | Disabling `rustfmt` file-wide; writing `let _ = guard` for an RAII or lock guard | Scope `#[rustfmt::skip]` to the single item (such as a matrix literal); bind guards to `_name` (`let _guard = …`), never `let _ = …` | always | `#[rustfmt::skip]` preserved an aligned 2×2 matrix literal while `rustfmt` collapsed the identical unskipped array and sorted the imports ✅[^lab]; `let _ = Guard("underscore")` dropped immediately before the body ran, whereas `let _g = Guard("named")` dropped at scope exit ✅[^lab]; `let _ = m.lock()` failed compilation via rustc's deny-by-default `let_underscore_lock` ✅[^lab] ✅[^rustc-deny] |
| `RB-N11` | Comments that repeat what the next line does; `// TODO` notes nobody tracks | Comment why the code does something; write `//` comments as sentences; for work left open, link an issue in the comment (a team convention), or use `todo!()` where the code cannot work yet, so Clippy's `todo` finds it | always | The rustc-dev-guide: comments that say why, not what ✅[^dev-guide]; no rustc or Clippy lint name contains `fixme`, the only one with `todo` checks the macro, and rustfmt 1.11.0 called `report_todo` an unknown option ✅[^comments-lab] |

## Lookup notes

### `RB-N1` RFC 430 casing and acronym rules
**Prefer:** `HttpClient`, `XmlParser`, `Uuid`, `user_id`, `MAX_RETRIES`, `mod net_utils`.
**Avoid:** `bad_struct`, `BadFunc`, `bad_const`, `HTTPClient`, `XMLParser`, `UUID`.
**Why:** RFC 430 sets the casing table rustc enforces via the warn-by-default `nonstandard_style` group (`non_camel_case_types`, `non_snake_case`, `non_upper_case_globals`) ✅[^rfc-430] ✅[^rustc-warn], and treats acronyms as single words in `UpperCamelCase` (`Uuid`, not `UUID`) ✅[^api-naming]. `rustc` does not flag uppercase acronyms, leaving that to Clippy's warn-by-default `clippy::upper_case_acronyms` ✅[^clippy-lints].
**Evidence:** `rustc 1.100.0` warned on `bad_struct` (`non_camel_case_types`), `bad_const` (`non_upper_case_globals`) and `BadFunc` (`non_snake_case`) ✅[^lab]. With no `clippy.toml`, `clippy 0.1.100` warned on private `struct HTTP` (`help: ... Http`), did **not** warn on `pub struct HTTPServer` (suppressed by `avoid-breaking-exported-api = true`), and did **not** warn on private `struct XMLHttp` (suppressed by `upper-case-acronyms-aggressive = false`). Setting both keys in `clippy.toml` produced warnings on all three: `HTTP` → `Http`, `HTTPServer` → `HttpServer`, `XMLHttp` → `XmlHttp` ✅[^lab]. Clippy documents both keys: `avoid-breaking-exported-api` (default `true`) suppresses lints whose fix would break other crates, and `upper-case-acronyms-aggressive` (default `false`) makes `upper_case_acronyms` fire on any run of capitals ✅[^clippy-config].
**Exceptions:** FFI types and constants matching C headers keep C casing under `#[expect(non_camel_case_types, reason = "matches C ABI header")]`.

### `RB-N2` No module or enum name stuttering
**Prefer:** `http::Request`, `ParseError::Io`, `ParseError::Utf8`.
**Avoid:** `http::HttpRequest`, `ParseError::ParseErrorIo`.
**Why:** Rust callers usually qualify items with the module or enum name (`http::Request`, `ParseError::Io`), so repeating the prefix adds noise.
**Evidence:** `clippy::enum_variant_names` (warn by default) flagged all three variants of private `enum MyError { MyErrorIo, MyErrorUtf8, MyErrorEof }`, while skipping `pub enum ParseError` because `avoid-breaking-exported-api` defaults to `true` ✅[^lab] ✅[^clippy-lints]. `clippy::module_name_repetitions` did not fire under `-W clippy::pedantic` alone in Clippy 0.1.100, because it belongs to the `restriction` group there, and flagged `pub mod http { pub struct HttpRequest; }` when enabled directly with `-W clippy::module_name_repetitions` ✅[^lab].
**Exceptions:** Types re-exported at the crate root (`pub use http::HttpRequest;`) legitimately carry the qualifier when callers do not write the module name.

### `RB-N3` Official Style Guide defaults and stable `rustfmt.toml`
**Prefer:**
```toml
# rustfmt.toml (works on stable rustfmt without warnings)
style_edition = "2024"
max_width = 100
```
**Why:** The Rust Style Guide defines the community layout: 4-space indentation, 100-character `max_width`, block indentation, trailing commas on multi-line lists and version-sorted imports/modules in style edition 2024 ✅[^style-guide] ✅[^style-editions]. Leaving defaults intact avoids fighting editors and contributors.
**Evidence:** Passing `imports_granularity = "Crate"`, `group_imports = "StdExternalCrate"`, `wrap_comments = true` and `format_code_in_doc_comments = true` to stable `rustfmt 1.11.0` emitted four `Warning: can't set …, unstable features are only available in nightly channel.` lines, and `--check` on an already formatted file exited `0`, the same as with a stable-only `rustfmt.toml`, although that file keeps two separate `use std::…;` lines that `imports_granularity = "Crate"` would merge ✅[^lab]; Configurations.md lists all four keys as unstable ✅[^rustfmt-config]. On `use crate::{x10, x2, x1};`, `--style-edition 2021` wrote `use crate::{x1, x10, x2};` while `--style-edition 2024` wrote `use crate::{x1, x2, x10};` ✅[^lab], matching the style guide's switch to version sorting in style edition 2024 ✅[^style-editions].
**Exceptions:** Teams that intentionally run `cargo +nightly fmt` in CI (separate from the stable build toolchain) may use unstable import-grouping keys with `unstable_features = true` documented for contributors.

### `RB-N4` Import style: explicit items, parent modules for functions
**Prefer:**
```rust
use std::collections::HashMap;
use std::{fmt, io};

fn load() -> io::Result<()> { Ok(()) }
fn render(f: &mut fmt::Formatter<'_>) -> fmt::Result { Ok(()) }
```
**Avoid:** `use super::helpers::*;` in library/application modules; `use std::io::Result;` next to `std::fmt::Result`.
**Why:** Wildcard imports hide where a symbol came from and can silently break or shadow names when an upstream module adds an item; importing the parent module for free functions or colliding names (`io::Result`, `fmt::Result`) makes call sites self-documenting ✅[^book-use].
**Evidence:** Under `-W clippy::pedantic`, `use super::helpers::*;` triggered `clippy::wildcard_imports` with `help: try: super::helpers::{helper_a, helper_b}` ✅[^lab].
**Exceptions:** `use super::*;` inside `#[cfg(test)] mod tests`, and explicit prelude modules (`use crate::prelude::*;`).

### `RB-N5` One consistent module file layout
**Prefer:** `src/net.rs` with submodules in `src/net/http.rs` (modern Rust 2018+ layout), enforced in `Cargo.toml`:
```toml
[lints.clippy]
mod_module_files = "warn"
```
**Why:** Rust 2018 allowed `foo.rs` alongside `foo/` so editors do not fill tabs with identically named `mod.rs` files ✅[^book-modules]. Mixing `mod.rs` and self-named module files in one repository makes finding a module's root unpredictable (having both `foo.rs` and `foo/mod.rs` is compile error E0761, covered in `rust/project-structure/packages-crates-and-modules.md`).
**Evidence:** `-W clippy::mod_module_files` flagged `src\layout_mod\mod.rs` with ``help: move `src\layout_mod\mod.rs` to `src\layout_mod.rs` `` ✅[^lab] ✅[^clippy-lints]. Repositories that standardize on `mod.rs` instead can enable the opposite restriction lint, `clippy::self_named_module_files` ✅[^clippy-lints].

### `RB-N6` Expression-oriented flow, `let … else` and `let` chains
**Prefer:**
```rust
pub fn modern_flow(opt: Option<i32>) -> i32 {
    let Some(v) = opt else {
        return 0;
    };
    if let Some(doubled) = v.checked_mul(2) && doubled > 10 {
        doubled
    } else {
        v
    }
}
```
**Why:** Returning the final expression without `return` and exiting early with `let … else` (or `?`) keeps the main path at one indentation level. Edition 2024 `let` chains let `if let` combine with boolean conditions without nesting another `if` ✅[^lab].
**Evidence:** Default Clippy warned on `return x + 1;` (`clippy::needless_return`) and nested `if a { if b { … } }` (`clippy::collapsible_if`); `modern_flow` compiled cleanly under edition 2024 and returned `0`, `4` and `16` for `None`, `Some(4)` and `Some(8)` ✅[^lab].

### `RB-N7` `matches!` for boolean pattern checks
**Prefer:** `matches!(b, b'0'..=b'9')`.
**Avoid:** `match b { b'0'..=b'9' => true, _ => false }`.
**Why:** `matches!` states intent in one expression and supports match guards (`matches!(x, Ok(n) if n > 0)`).
**Evidence:** Default Clippy flagged the 4-line `match` with `clippy::match_like_matches_macro` and offered `matches!(b, b'0'..=b'9')` as a machine-applicable fix ✅[^lab].

### `RB-N8` Inline format arguments and underscore-grouped literals
**Prefer:** `format!("hello {user}")`, `const LIMIT: u64 = 10_000_000_u64;`, `0xFF_00_AA_u32`.
**Avoid:** `format!("hello {}", user)`, `10000000u64`.
**Why:** Inlining plain identifiers removes positional index tracking; underscore separators make magnitude and byte boundaries readable at a glance.
**Evidence:** `-W clippy::pedantic` flagged `format!("hello {}", user)` (`clippy::uninlined_format_args`) and `10000000u64` (`clippy::unreadable_literal`) with exact fixes ✅[^lab].
**Exceptions:** Expressions (`format!("next={}", x + 1)`) cannot be inlined in format strings and stay as arguments.

### `RB-N9` Narrow visibility, and the `unreachable_pub` vs `redundant_pub_crate` conflict
**Prefer:** Private by default, `pub(super)` for parent-only helpers, `pub(crate)` for crate-internal APIs, and `pub` only for items intentionally reachable from outside the crate. In library crates, enable rustc's allow-by-default `unreachable_pub` lint (`[lints.rust] unreachable_pub = "warn"`) and do **not** also enable Clippy's `redundant_pub_crate`.
**Why:** `unreachable_pub` catches items marked `pub` inside private modules that external users cannot actually reach ✅[^rustc-allow]. However, `clippy::redundant_pub_crate` (nursery) takes the opposite position—preferring `pub` inside private modules because the module already limits reachability ✅[^clippy-lints].
**Evidence:** On the same private `mod internal`, `-W unreachable_pub` warned on `pub struct LeakedPub;` (`help: consider restricting its visibility: pub(crate)`), while `-W clippy::redundant_pub_crate` warned on `pub(crate) struct RedundantCrate;` (`help: consider using: pub`) ✅[^lab]. Enabling both forces contradictory changes.

### `RB-N10` Surgical `#[rustfmt::skip]` and `_name` vs `_` drop timing
**Prefer:** `#[rustfmt::skip]` on a single matrix or lookup table; `let _guard = mutex.lock()?;` when a guard must stay alive until the end of the scope; `drop(val);` when an immediate drop is intentional.
**Why:** `let _ = expr;` does not bind a variable, so temporary values drop at the semicolon, whereas `let _name = expr;` binds a variable that drops at the end of the enclosing block ✅[^lab]. For synchronization locks, rustc enforces this via the deny-by-default `let_underscore_lock` lint ✅[^rustc-deny].
**Evidence:** `#[rustfmt::skip]` left `MATRIX`'s column alignment untouched, while `rustfmt` collapsed the identical unskipped `OTHER` array to `[1, 0, 0, 1]` and sorted the `use` lines above it ✅[^lab]. At runtime, `let _ = Guard("underscore");` printed `dropped underscore` **before** `body running`, while `let _g = Guard("named");` printed `dropped named` at the end of `main` ✅[^lab]. Compiling `let _ = m.lock();` failed with `error: non-binding let on a synchronization lock` (`#[deny(let_underscore_lock)]`) ✅[^lab].

### `RB-N11` Comments say why; open work is tracked outside the comment
**Prefer:**
```rust
// The vendor's API returns 0 for "unknown"; treat it as missing, not as port 0.
let port = NonZeroU16::new(raw);

// FIXME(#123): retry once the upstream timeout bug is fixed.
```
**Avoid:** `// increment i` above `i += 1;`, and a bare `// TODO: fix` with no owner, issue or condition.
**Why:** the rustc-dev-guide, under "Coding for correctness", says: "Write comments that say _why_ you have done a thing, not _what_ you have done." ✅[^dev-guide]. The same page lets contributors to the compiler write `// TODO` for something to finish before the pull request lands, says that the repository's tidy script reports an error for a `// TODO` comment so it cannot land, and says "If you want to leave a note in the codebase, use `// FIXME` instead"; it gives no format with an issue number ✅[^dev-guide]. That is the convention of the `rust-lang/rust` repository, not a rule for Rust code in general. The Style Guide's comment rules, which it calls recommendations only, are: prefer `//` to `/* … */`, one space after the sigil, a comment on its own line where possible, usually complete sentences that start with a capital letter and end with a period, and comment-only lines within 80 characters (or the maximum width, if smaller); it does not mention TODO or FIXME ✅[^style-guide]. The Rust API Guidelines have no guideline on code comments ✅[^api-checklist]. The `issue-number` form above (`FIXME(#123)`) is therefore a team convention: it ties the note to something a tracker lists. **Evidence** (2026-12-14): of all lint names that rustc 1.100.1 and Clippy 0.1.100 list, none contains `fixme`, and the only one containing `todo` is `clippy::todo`, which checks the `todo!` macro; the lab's `// TODO:` and `// FIXME(#123):` comments produced no finding under the profile of `RB-L12`, while `todo!()` did ✅[^comments-lab]. rustfmt 1.11.0 printed "Unknown configuration option `report_todo`" and the same for `report_fixme` from a `rustfmt.toml` (exit 0), and rejected `--config report_todo=Always` as an "invalid key=val pair" ✅[^comments-lab]; the current `Configurations.md` does not list either option ✅[^rustfmt-config]. So nothing in the stable toolchain reports a TODO comment: use `todo!()` for code that cannot run yet, an issue for work the code survives without, and a CI search (`grep`) if the team wants TODO comments to fail a build. **Exceptions:** `// SAFETY:` comments on `unsafe` blocks are a required form with their own lint; see `rust/unsafe/unsafe-rust-and-undefined-behavior.md`.

## Takeaways
- Let `rustfmt` with official Rust Style Guide defaults own layout; do not put unstable keys (`imports_granularity`, `group_imports`, `wrap_comments`) in `rustfmt.toml` unless CI runs nightly `rustfmt` ✅[^lab] ✅[^rustfmt-config]. [rule-candidate]
- Enforce one module layout (`mod_module_files` or `self_named_module_files`) and explicit imports (`wildcard_imports`) across a repository ✅[^lab]. [rule-candidate]
- Never enable both `unreachable_pub` and `clippy::redundant_pub_crate` — they give opposite advice on private modules ✅[^lab]. [rule-candidate]
- Never discard an RAII or lock guard with `let _ = …`; bind `let _guard = …` so it lives to the end of the scope ✅[^lab] ✅[^rustc-deny]. [rule-candidate]
- If you want Clippy to catch `HTTPServer` or `XMLHttp`, set `upper-case-acronyms-aggressive = true` (and `avoid-breaking-exported-api = false` before 1.0) in `clippy.toml` ✅[^lab].
- A comment states the reason, not the action; work left open is an issue or a `todo!()`, not only a `// TODO` that no tool reads ✅[^dev-guide] ✅[^comments-lab]. [rule-candidate]

## Verification status
- Verified: 88 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `lab_style/` and captured outputs (`out/lab_style.txt`, `out/acronyms_aggressive.txt`), run on 2026-12-11 natively on Windows 11 x64 (`x86_64-pc-windows-msvc`) with `rustc 1.100.0`, `cargo 1.100.0`, `clippy 0.1.100` and `rustfmt 1.11.0`; section 6 of `lab_style.txt` (style-edition sorting) failed, so the sorting, `#[rustfmt::skip]`, `--check` exit-status, default-config acronym and pedantic-only runs were repeated on 2026-12-12 with the same 1.100.0 toolchain (`out/lab_followup_2026-12-12.txt` sections S1–S4, sample `out/fmt_sample_sorting.rs`), and the lint groups were listed with `clippy-driver +1.100.0 -W help` (`out/clippy_groups_1.100.0.txt`). Programs and outputs: [`research/rust/rust-expansion-2026-12-11/`](../../../research/rust/rust-expansion-2026-12-11/README.md). [^lab]
- Lab for `RB-N11`: on 2026-12-14, Windows 11 x64 native, rustc 1.100.1 and Clippy 0.1.100 and rustfmt 1.11.0 from the installed 1.100.0 toolchain: the lint name inventory (`out/lint_inventory.txt`), the `suppressions/` crate with `// TODO:` and `// FIXME(#123):` comments (`out/suppressions_2_counts.txt`) and the rustfmt options (`out/suppressions_6_rustfmt_todo.txt`). Programs and outputs: [`research/rust/rust-api-evolution-safety-2026-12-14/`](../../../research/rust/rust-api-evolution-safety-2026-12-14/README.md). [^comments-lab]
- [Conventions: Coding for correctness](https://rustc-dev-guide.rust-lang.org/conventions.html#write-useful-comments) — Rust Compiler Development Guide, Rust project, living (read 2026-12-14). Rank 1. Backs: Summary, Catalog `RB-N11`, Lookup notes `RB-N11`, Takeaways ("why, not what"; `// TODO` rejected by tidy, `// FIXME` for notes that stay). [^dev-guide]
- [API Guidelines checklist](https://rust-lang.github.io/api-guidelines/checklist.html) — Rust API Guidelines, Rust project, living (read 2026-12-14). Rank 1. Backs: Lookup notes `RB-N11` (no guideline on code comments). [^api-checklist]
- [Introduction](https://doc.rust-lang.org/style-guide/) — The Rust Style Guide, Rust project, living. Rank 1. Backs: Catalog `RB-N6`, Lookup notes `RB-N3` (4 spaces, 100-column width, formatting rules); Lookup notes `RB-N11` (the Comments section; read 2026-12-14). [^style-guide]
- [Rust style editions](https://doc.rust-lang.org/style-guide/editions.html) — The Rust Style Guide, Rust project, living. Rank 1. Backs: Catalog `RB-N3`, Lookup notes `RB-N3` (style edition 2024 switches to version sorting, `x8, x16, x32, x64, x128`). [^style-editions]
- [RFC 0430: Finalizing Naming Conventions](https://rust-lang.github.io/rfcs/0430-finalizing-naming-conventions.html) — Rust project, 2014. Rank 1. Backs: Lookup notes `RB-N1` (casing rules). [^rfc-430]
- [Naming (C-CASE)](https://rust-lang.github.io/api-guidelines/naming.html) — Rust API Guidelines, Rust project, living. Rank 1. Backs: Lookup notes `RB-N1` (acronyms as single words). [^api-naming]
- [Warn-by-default lints](https://doc.rust-lang.org/rustc/lints/listing/warn-by-default.html) — The rustc book, Rust project, living. Rank 1. Backs: Catalog `RB-N1`, Lookup notes `RB-N1` (`nonstandard_style`, `non_camel_case_types`, `non_snake_case`, `non_upper_case_globals`). [^rustc-warn]
- [Allowed-by-default lints: unreachable_pub](https://doc.rust-lang.org/rustc/lints/listing/allowed-by-default.html#unreachable-pub) — The rustc book, Rust project, living. Rank 1. Backs: Catalog `RB-N9`, Lookup notes `RB-N9`. [^rustc-allow]
- [Deny-by-default lints: let_underscore_lock](https://doc.rust-lang.org/rustc/lints/listing/deny-by-default.html#let-underscore-lock) — The rustc book, Rust project, living. Rank 1. Backs: Catalog `RB-N10`, Lookup notes `RB-N10`, Takeaways. [^rustc-deny]
- [Clippy Lints, Rust 1.100.0](https://clippy.rust-lang.org/rust-1.100.0/index.html) — Clippy project, 2026. Rank 1. Backs: Catalog `RB-N2`, `RB-N5`, `RB-N7`, `RB-N8`, Lookup notes (`upper_case_acronyms`, `enum_variant_names`, `module_name_repetitions`, `mod_module_files`, `self_named_module_files`, `redundant_pub_crate`). [^clippy-lints]
- [Lint Configuration](https://doc.rust-lang.org/clippy/lint_configuration.html) — Clippy Documentation, Rust project, living. Rank 1. Backs: Summary, Catalog `RB-N1`, Lookup notes `RB-N1` (`avoid-breaking-exported-api` default `true`, `upper-case-acronyms-aggressive` default `false`). [^clippy-config]
- [rustfmt Configurations.md](https://github.com/rust-lang/rustfmt/blob/master/Configurations.md) — rustfmt project, living. Rank 1. Backs: Summary, Catalog `RB-N3`, Lookup notes `RB-N3`, Takeaways (stable vs unstable configuration options); Lookup notes `RB-N11` (no `report_todo` or `report_fixme`; read 2026-12-14). [^rustfmt-config]
- [Bringing Paths into Scope with the use Keyword](https://doc.rust-lang.org/book/ch07-04-bringing-paths-into-scope-with-the-use-keyword.html) — The Rust Programming Language, Rust project, living. Rank 1. Backs: Catalog `RB-N4`, Lookup notes `RB-N4` (idiomatic import paths). [^book-use]
- [Separating Modules into Different Files](https://doc.rust-lang.org/book/ch07-05-separating-modules-into-different-files.html) — The Rust Programming Language, Rust project, living. Rank 1. Backs: Lookup notes `RB-N5` (self-named module files vs `mod.rs`). [^book-modules]

## Related
- [lints-formatting-and-ci.md](lints-formatting-and-ci.md) — configuring `[workspace.lints]`, `#[expect]`, `cargo fmt --check` and CI warning policies.
- `rust/design-patterns/idioms-and-api-guidelines.md` — API naming prefixes (`as_`/`to_`/`into_`), traits, RAII guards and `DropGuard`.
- `rust/project-structure/packages-crates-and-modules.md` — module tree resolution, privacy rules and E0761.
- `code-documentation/doc-comments.md` — doc comment conventions and `missing_docs`.
- `go/best-practices/code-style-and-naming.md` — the equivalent catalog for Go.
