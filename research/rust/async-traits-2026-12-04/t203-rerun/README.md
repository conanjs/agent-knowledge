# T-203 re-run: allocation, borrow and `Send` cases of the async-traits lab (2026-12-04)

**What.** Nine small programs built with `rustc --edition 2024`, like `../run.sh` does, using the lab's own executor (`include!("../../src/exec.rs")`):

- `b01`: a counting `#[global_allocator]` around 1,000 calls through `../src/a07_dyn_boxed.rs`'s blanket adapter, debug and `-O`, plus the `-O` assembly (`--emit=asm`) of one call through `&dyn`;
- `b02`–`b04`: keep the future of `load(&self, ..)` after dropping `self` (body reads `self`; body does not, caller generic), and the contrast that drops `self` after the future finished;
- `b05`–`b07`: an `async move` closure that holds an `Rc` across `.await`, passed to `exec::spawn`; the contrast that drops the `Rc` before the `.await`; and `../src/a14_async_closure_send.rs` with its `Arc` replaced by an `Rc` (the capture side);
- `b08`–`b09`: `a07` with `BoxFuture` declared without `+ Send`, with and without the `exec::spawn` lines.

**Why.** Tracker item T-203: the R rows of `research/_audit/t202-markers-2026-12-04/README.md` for `knowledge/rust/async/`. Claims (line numbers at agent-knowledge `main` 7d42aa0):

| # | Doc:line | Claim (⚠️ unverified before this run) | Programs |
|---|---|---|---|
| 1 | `async-traits-and-async-closures.md:67`, `:84`; `async-traits-and-closures-deep-dive.md:121`, `:176` | The `dyn` adapter costs one heap allocation, and an indirect call, per invocation | `b01` |
| 2 | `async-traits-and-closures-deep-dive.md:73` | The future of `load(&self, ..)` borrows `self` | `b02`–`b04` |
| 3 | `async-traits-and-closures-deep-dive.md:132` | Whether a closure's future is `Send` depends on what it captures and what it holds across `.await` | `b05`–`b07` |
| 4 | `async-traits-and-closures-deep-dive.md:145` | The `Send` in `BoxFuture` is what made the spawn legal | `b08`–`b09` |

## Machine and toolchain

- Windows 11 Pro 10.0.26300, x64, native (no container), Git Bash; the same machine as the original lab.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`, LLVM 23.1.5; `cargo 1.100.1 (3acc79c0c 2026-11-05)`: the versions of `../out/versions.txt` (the default `stable` toolchain; full output in `out/00_smoke.txt`).
- Private `CARGO_HOME` (`build/cargo-home`, empty) and `CARGO_NET_OFFLINE=true`, as in `research/rust/const-eval-2026-12-04/t200-rerun/run.sh`; `rustc` alone does not read them. Nothing was downloaded.

## Estimate (written before the main run)

Smoke step under 5 seconds (versions, then `a07` built and run again and its output compared with `../out/a07_dyn_boxed.txt`). Main stage about 20 seconds: 11 `rustc` calls on small programs (the original lab's 16 builds took about 7 seconds). Durations are not findings here.

## How to re-run

```bash
bash run.sh smoke    # versions; fails fast unless rustc is 1.100.1 and a07 prints what ../out/a07_dyn_boxed.txt holds
bash run.sh main     # b01-b09; writes out/<program>.<mode>.txt, the b01 .s file and its extract
```
