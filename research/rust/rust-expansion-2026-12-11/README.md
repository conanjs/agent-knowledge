# Rust Knowledge Expansion Lab (2026-12-11)

Reproducible Rust 1.100.0 (edition 2024), Clippy 0.1.100, and rustfmt 1.11.0 experiments backing four docs added on 2026-12-11:

- `lab_style/` → `knowledge/rust/best-practices/code-style-and-naming.md` (`RB-N1`–`RB-N10`)
- `lab_errors/` → `knowledge/rust/best-practices/error-handling-and-panics.md` (`RB-E1`–`RB-E9`)
- `lab_cfg_build/` → `knowledge/rust/project-structure/conditional-compilation-and-build-scripts.md`
- `lab_fmt_parse/` → `knowledge/rust/data-modeling/formatting-and-parsing.md`

All programs use only the Rust standard library (offline, no crates.io dependencies) and ran natively on Windows 11 x64 (`x86_64-pc-windows-msvc`) with toolchain `1.100.0` (`rustc 1.100.0`, `cargo 1.100.0`, `clippy 0.1.100`, `rustfmt 1.11.0`). Raw captured outputs live in `out/`.
