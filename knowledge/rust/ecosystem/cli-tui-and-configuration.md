---
schema: knowledge-doc/v1
type: concept
topic: rust/ecosystem
status: verified
applies-to: ["Rust 1.100.0 (edition 2024)", "Lab versions (built and run, Windows 11 x64, 2026-12-12): clap 4.6.10, figment 0.10.19, config 0.15.27, ratatui 0.29.0", "Latest on docs.rs on 2026-12-12: clap 4.6.10, figment 0.10.19, config 0.15.27, ratatui 0.30.2, clap_complete 4.6.12 (docs only), crossterm 0.29.0 (docs only)"]
last-verified: 2026-12-12
last-updated: 2026-12-16
tags: [rust, ecosystem, cli, tui, configuration, clap, figment, config, ratatui, crossterm, serde]
ranked-sources: true
---

# Rust CLIs, layered configuration and terminal UIs

## Summary
**TL;DR:** Command-line tools and services in Rust pair three focused crates: `clap` parses flags, subcommands, typed `ValueEnum`s and `env` fallbacks into structs via `#[derive(Parser)]` (and validates its own definitions via `Command::debug_assert()` in tests) ✅[^clap] ✅[^lab]; `figment` or `config` merges layered configuration (defaults → file → environment variables → CLI overrides) through `serde` into validated domain structs ✅[^figment] ✅[^config]; and `ratatui` renders interactive terminal dashboards in immediate mode over `crossterm` ✅[^ratatui]. The lab ran `ratatui 0.29.0`; the current release on 2026-12-12 is `0.30.2`, which adds `ratatui::run` ✅[^ratatui].
**Use this when:** you build a CLI with subcommands or env fallbacks, merge multi-source service configuration, or build an interactive terminal UI (TUI).
**Not this doc:** building a zero-dependency grep CLI with exit codes and `BrokenPipe` handling → `rust/project-structure/build-a-command-line-tool.md`; `serde` derive attributes and data model → [serde-data-model.md](serde-data-model.md); desktop/web GUIs (`egui`, `tauri`) → [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md).

## Problem
Hand-parsing `std::env::args()` breaks down as soon as a tool gains subcommands, environment variable fallbacks, help text and validation. Configuration read ad hoc via scattered `std::env::var` calls makes precedence rules invisible and hides which source supplied a bad value. Terminal apps written with raw ANSI escapes leave the user's terminal stuck in raw mode or the alternate screen if a panic occurs mid-render.

## Mental model
**Analogy:** `clap` is a customs desk that inspects every flag and subcommand at the door and hands your program a sealed, typed passport struct. `figment` / `config` is a stack of transparent overhead sheets (defaults on the bottom, config file in the middle, env vars and CLI overrides on top) where `figment` also stamps which sheet each setting came from. `ratatui` is an arcade screen that clears and paints every widget from your current state on each tick, and restores the room lights on exit or panic.

**Artifact:** `clap 4.6.10` derive definition with `ValueEnum`, `env` fallback, `Subcommand`, and `debug_assert()` verified offline in `rust_ecosystem_lab` (`src/bin/cli_tracing.rs`, Rust 1.100.0) ✅[^lab]:
```rust
#[derive(Debug, Clone, Copy, ValueEnum)]
enum OutputFormat { Text, Json }

#[derive(Debug, Parser)]
#[command(name = "svcctl", version = "1.0")]
struct Cli {
    #[arg(long, value_enum, default_value_t = OutputFormat::Text)]
    format: OutputFormat,
    #[arg(long, env = "SVC_ENDPOINT", default_value = "http://127.0.0.1:8080")]
    endpoint: String,
    #[command(subcommand)]
    cmd: Cmd,
}
```
```console
clap debug_assert: OK
clap parsed: Cli { format: Json, endpoint: "http://127.0.0.1:8080", cmd: Deploy { tag: "v2.4.0", dry_run: true } }
clap invalid enum error kind: InvalidValue
```

## How it works

### 1. Argument parsing with `clap`
- **Derive vs Builder API:** enabling `features = ["derive"]` lets `#[derive(Parser)]`, `#[derive(Subcommand)]` and `#[derive(ValueEnum)]` generate the parser, `--help` text and error messages from struct/enum definitions and doc comments ✅[^clap]. The Builder API (`Command::new`) remains available when arguments are constructed dynamically at runtime or to avoid proc-macro compile time ✅[^clap].
- **Environment fallbacks & validation:** adding `features = ["env"]` supports `#[arg(long, env = "SVC_ENDPOINT")]`; the variable is read only when the argument is not present on the command line, so CLI flags override environment variables ✅[^clap] ✅[^lab]. The derive calls `value_parser!(T)` for each field (or uses an explicit `value_parser`), so invalid values fail during parsing before `main` runs business logic ✅[^clap].
- **Testing the CLI definition:** clap treats most definition errors (for example two arguments with the same short option `-t`) as programming mistakes checked by debug asserts, so a debug build panics when it parses with a broken `Command`; the docs recommend calling `Cli::command().debug_assert()` in a test so these defects fail CI ✅[^clap]. In the lab the call passed (`clap debug_assert: OK`) ✅[^lab].
- **Companion crates:** `clap_complete` (4.6.12, docs only) generates shell completion scripts (Bash, Elvish, Fish, PowerShell, Zsh) from the same `Command` definition ✅[^clap-complete].

### 2. Layered configuration: `figment` versus `config`
- **`figment`** layers `Provider`s via `.merge(…)` (higher-priority overwrites) and `.join(…)` (lower-priority fills gaps), has two built-in profiles (`default` and `global`) plus any custom profile name such as `debug` or `release`, deserializes via `serde`, and retains **value provenance metadata** so error messages name the exact file or env var that supplied an invalid field ✅[^figment].
- **`config`** uses `Config::builder().add_source(File::with_name(…)).add_source(Environment::with_prefix("APP").separator("__")).build()?.try_deserialize::<AppConfig>()` to merge files (TOML, JSON, YAML, INI, RON, JSON5 and Corn, each behind a Cargo feature) and environment variables into one `serde::Deserialize` struct ✅[^config]. With `separator("__")` set and no `prefix_separator`, the separator between the prefix and the rest of the name is `__` as well, because `prefix_separator` defaults to the separator when one is set and to `_` otherwise ✅[^config-env]; a service lab on the same `config` 0.15.27 added `.prefix_separator("_")`, and the variable `APP_ORDERS__MAX_QUANTITY` then reached the key `orders.max_quantity` ✅[^svc-lab].
- In both crates, a disciplined precedence order keeps operations predictable: **code defaults → config file → environment variables → explicit CLI flags**.

### 3. Terminal UIs with `ratatui`
- **Immediate-mode loop:** `ratatui` renders each frame into an in-memory `Buffer`, compares it with the previous one, and draws only the changes to the terminal backend (`crossterm` by default) ✅[^ratatui].
- **Layout & widgets:** each iteration calls `terminal.draw(|frame| { … })`, splitting `frame.area()` with `Layout` constraints (`Length`, `Percentage`, `Ratio`, `Min`, `Max`, `Fill`) and rendering stateless `Widget`s (`Paragraph`, `Block`, `Gauge`) or `StatefulWidget`s (`List`, `Table`, `Scrollbar`) ✅[^ratatui].
- **Terminal restoration:** entering raw mode and the alternate screen must always be paired with restoration on exit and panic, so crashes never leave the shell unusable. `ratatui::init()` (since 0.28.1, so also in the lab's 0.29.0) enters raw mode and the alternate screen and installs a panic hook that restores the terminal, and `ratatui::restore()` undoes it on normal exit; `ratatui::run` (added in 0.30.0, not in 0.29.0) wraps initialization, restoration and the panic hook in one call ✅[^ratatui].

## Worked example
Parsing valid and invalid CLI invocations in `src/bin/cli_tracing.rs` (`clap 4.6.10`, Rust 1.100.0, offline) ✅[^lab]:

| Invocation | Result ✅[^lab] |
|---|---|
| `Cli::command().debug_assert()` | Passed (`clap debug_assert: OK`) — no colliding short flags or invalid attributes |
| `["svcctl", "--format", "json", "deploy", "--tag", "v2.4.0", "--dry-run"]` | `Ok(Cli { format: Json, endpoint: "http://127.0.0.1:8080", cmd: Deploy { tag: "v2.4.0", dry_run: true } })` |
| `["svcctl", "--format", "xml", "health"]` | `Err` with `ErrorKind::InvalidValue` listing allowed enum variants |

Layered config and immediate-mode TUI rendering verified in `src/bin/extra_ecosystem.rs` (`figment 0.10.19`, `config 0.15.27`, `ratatui 0.29.0`):
- **`figment`:** merging `Toml::string("port = 9090\n")` over `Serialized::defaults(AppCfg { host: "127.0.0.1", port: 8080 })` extracted `AppCfg { host: "127.0.0.1", port: 9090 }` and reported provenance `host_source = Some("extra_ecosystem::AppCfg")` vs `port_source = Some("TOML source string")` ✅[^lab].
- **`config`:** `Config::builder()` layering defaults + TOML override extracted `AppCfg { host: "127.0.0.1", port: 7070 }` ✅[^lab].
- **`ratatui`:** `Terminal::new(TestBackend::new(24, 3))` rendered a bordered `Paragraph` whose middle row read `│status: ok            │` ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Two args on one `Parser` struct both use `#[arg(short)]` with the same initial letter | Panic in a debug build when the `Command` is used for parsing | Definition errors are debug asserts, not compile errors; add `Cli::command().debug_assert()` to your unit tests ✅[^clap] |
| Using `#[arg(env = "…")]` without enabling clap's `env` Cargo feature | Compile error: the derive calls `Arg::env`, which does not exist without the feature | `Arg::env` is available on crate feature `env` only ✅[^clap] |
| Forgetting to restore terminal raw mode on panic in a `ratatui` app | Shell loses echo/line wrapping until the user runs `reset` | Raw mode disables terminal line discipline; use `ratatui::init()`/`restore()` (or `ratatui::run` on 0.30+), whose panic hook restores the terminal ✅[^ratatui] |
| Using `#[serde(deny_unknown_fields)]` with `Environment::with_prefix("APP")` in `config`/`figment` | Unrelated `APP_*` variables in CI or Kubernetes fail deserialization | Strict structs reject extra keys matched by the prefix; use a dedicated prefix or filter keys ✅[^figment] ✅[^config] |
| Heavy `clap` derive compile times in tiny tools | Adds `clap_derive` (`syn`/`quote`) proc-macro compilation | Use the Builder API or lightweight alternatives if compile time and binary size dominate ✅[^clap] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `clap` Derive API | Declarative struct = CLI spec; doc comments become `--help` ✅[^clap] | Adds proc-macro compile time (`clap_derive`) |
| `clap` Builder API | Dynamic runtime arg construction; no proc-macro compile step ✅[^clap] | More manual string-key extraction (`ArgMatches`) |
| `figment` vs `config` | `figment` tracks value provenance and profiles ✅[^figment]; `config` has a simpler builder API for common formats ✅[^config] | Both add `serde` format crate dependencies (`toml`, `serde_json`, etc.) |
| `ratatui` | Flicker-free diffed rendering, rich built-in widgets, cross-platform via `crossterm` ✅[^ratatui] | Requires an event loop and careful raw-mode teardown on exit/panic |

## Takeaways
- Always add a unit test running `Cli::command().debug_assert()` for every `clap` CLI so flag collisions fail CI, not users ✅[^clap] ✅[^lab]. [rule-candidate]
- Layer service configuration in one explicit place (`defaults → file → env → CLI`) using `figment` or `config`, and deserialize into validated types at startup ✅[^figment] ✅[^config]. [rule-candidate]
- In `ratatui` apps, always ensure terminal raw mode and the alternate screen are restored on both normal exit and panic ✅[^ratatui]. [rule-candidate]

## Verification status
- Verified: 43 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `src/bin/cli_tracing.rs`, `src/bin/extra_ecosystem.rs` and captured outputs (`out/cli_tracing.txt`, `out/extra_ecosystem.txt`), run on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.0, `clap 4.6.10`, `figment 0.10.19`, `config 0.15.27` and `ratatui 0.29.0`. Programs and outputs: [`research/rust/rust-ecosystem-2026-12-12/`](../../../research/rust/rust-ecosystem-2026-12-12/README.md). [^lab]
- Service lab: [`research/rust/rust-service-structure-2026-12-15/`](../../../research/rust/rust-service-structure-2026-12-15/README.md), run on 2026-12-15 natively on Windows 11 x64 with Rust 1.100.1 and `config 0.15.27`: `configlab/src/bin/loaders.rs` and its output `out/s6-config.txt` (the `config` loader built with `.prefix_separator("_").separator("__")`). [^svc-lab]
- [clap](https://docs.rs/clap/) — docs.rs (4.6.10 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §1, Edge cases, Trade-offs, Takeaways (`Parser`, `Subcommand`, `ValueEnum`, `Arg::env`, `value_parser!`, `debug_assert`). [^clap]
- [clap_complete](https://docs.rs/clap_complete/) — docs.rs (4.6.12 on 2026-12-12), living. Rank 1. Backs: How it works §1 (supported shells). [^clap-complete]
- [figment](https://docs.rs/figment/) — docs.rs (0.10.19 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §2, Edge cases, Trade-offs, Takeaways (`Provider`, `merge`/`join`, profiles, provenance). [^figment]
- [config](https://docs.rs/config/) — docs.rs (0.15.27 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §2, Edge cases, Trade-offs, Takeaways (`Config::builder`, multi-format merging). [^config]
- [Environment in config](https://docs.rs/config/0.15.27/config/struct.Environment.html) — docs.rs, config 0.15.27 (read 2026-12-16). Rank 1. Backs: How it works §2 (`prefix_separator` and its default). [^config-env]
- [ratatui](https://docs.rs/ratatui/) — docs.rs (0.30.2 on 2026-12-12; the lab built 0.29.0, whose docs are at <https://docs.rs/ratatui/0.29.0/ratatui/>), living. Rank 1. Backs: Summary, How it works §3, Edge cases, Trade-offs, Takeaways (immediate-mode diffed rendering, widgets, `crossterm`, `init`/`restore` since 0.28.1, `run` since 0.30.0). [^ratatui]

## Related
- `rust/project-structure/build-a-command-line-tool.md` — CLI exit codes, stderr discipline and `BrokenPipe` handling.
- [serde-data-model.md](serde-data-model.md) — `serde` deserialization attributes used by `figment` and `config`.
- [crate-landscape-reference.md](crate-landscape-reference.md) — full Rust crate selection table.
- [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md) — graphical UIs (`egui`, `tauri`) beyond the terminal.
