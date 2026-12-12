# Rust Ecosystem Lab (2026-12-12)

Reproducible Rust 1.100.0 (edition 2024) experiments backing the Rust ecosystem expansion docs added on 2026-12-12:

- `src/bin/cli_tracing.rs` → `knowledge/rust/ecosystem/cli-tui-and-configuration.md` (`clap 4.6.10`) and `knowledge/rust/ecosystem/tracing-and-observability.md` (`tracing 0.1.44`, `tracing-subscriber 0.3.23`)
- `src/bin/parsing_time_data.rs` → `knowledge/rust/ecosystem/parsing-text-time-and-data.md` (`regex 1.13.2`, `winnow 1.0.5`, `jiff 0.2.46`, `chrono 0.4.45`, `bytes 1.12.2`, `uuid 1.29.3`, `url 2.5.9`, `itertools 0.15.0`)
- `src/bin/reqwest_client.rs` → `knowledge/rust/ecosystem/web-http-and-grpc.md` (`reqwest 0.13.5`, `http 1.6.0`)
- `src/bin/extra_ecosystem.rs` → `cli-tui-and-configuration.md` (`figment 0.10.19`, `config 0.15.27`, `ratatui 0.29.0`), `databases-orms-and-pools.md` (`rusqlite 0.34.0` bundled + WAL, `deadpool 0.12.3`), and `parsing-text-time-and-data.md` (`rkyv 0.8.18` + `bytecheck 0.8.3`, `nom 8.0.0`, `time 0.3.55`)

All binaries ran natively on Windows 11 x64 (`x86_64-pc-windows-msvc`) with `cargo +1.100.0 run --offline --bin <name>`. Raw outputs live in `out/`.

`Cargo.lock` is the lock file the 2026-12-12 run produced and used, committed so the exact versions are reproducible: build with `cargo +1.100.0 run --offline --locked --bin <name>`. `Cargo.toml` uses version ranges; the lock pins every crate listed above.

Added on 2026-12-12 after review: `src/bin/regex_syntax_check.rs` → `out/regex_syntax_check.txt` (`rustc 1.100.1`, same lock file), which shows `Regex::new` rejecting look-around and backreferences (for `parsing-text-time-and-data.md`).
