# Rust Knowledge Expansion Lab (2026-12-11)

Reproducible Rust 1.100.0 (edition 2024), Clippy 0.1.100, and rustfmt 1.11.0 experiments backing four docs added on 2026-12-11:

- `lab_style/` → `knowledge/rust/best-practices/code-style-and-naming.md` (`RB-N1`–`RB-N10`)
- `lab_errors/` → `knowledge/rust/best-practices/error-handling-and-panics.md` (`RB-E1`–`RB-E9`)
- `lab_cfg_build/` → `knowledge/rust/project-structure/conditional-compilation-and-build-scripts.md`
- `lab_fmt_parse/` → `knowledge/rust/data-modeling/formatting-and-parsing.md`

All programs use only the Rust standard library (offline, no crates.io dependencies) and ran natively on Windows 11 x64 (`x86_64-pc-windows-msvc`) with toolchain `1.100.0` (`rustc 1.100.0`, `cargo 1.100.0`, `clippy 0.1.100`, `rustfmt 1.11.0`). Raw captured outputs live in `out/`.

## Follow-up of 2026-12-12

- `out/lab_followup_2026-12-12.txt` holds runs repeated or added after review:
  - F1–F4: `rustc 1.100.1` compiles of `out/fmt_io_write_ok.rs`, `out/fmt_io_write_ambiguous.rs` (error E0034), `out/fromstr_borrow.rs` (lifetime error) and `out/display_err_panics.rs` (for `formatting-and-parsing.md`).
  - S1–S4: rustfmt 1.11.0 and Clippy 0.1.100 from the installed 1.100.0 toolchain: style-edition 2021 vs 2024 import sorting on `out/fmt_sample_sorting.rs` (section 6 of `out/lab_style.txt` had failed with "failed to resolve mod `x10`"), `#[rustfmt::skip]`, `--check` exit status, the default-config acronym run and a pedantic-only run (for `code-style-and-naming.md`).
- `out/clippy_groups_1.100.0.txt`: the lint group and default level of every lint the docs name, from `clippy-driver +1.100.0 -W help`.
- `out/acronyms_aggressive.txt`, `out/lab_cfg_clean.txt` and `out/lab_cfg_followup.txt` were re-encoded from UTF-16LE to UTF-8 (LF line ends). In all `out/*.txt` files, the local user directory is replaced with `<HOME>` and dumped `PATH` values with `<redacted>`.
- The heading of section 2b in `out/lab_cfg_followup.txt` was corrected: it shows the rebuild after `LAB_CUSTOM_TAG` changed, not after touching `src/main.rs` (that is section 2c of `out/lab_cfg_clean.txt`).
