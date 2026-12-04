# T-206 re-run: a boxed async callback, `Box<dyn Fn(..) -> BoxFuture<..>>` (2026-12-04)

**What.** One program, `src/g01_boxed_dyn_fn_callback.rs`, built with `rustc --edition 2024` in debug and with `-O` and run, using the lab's own executor (`include!("../../src/exec.rs")`):

- `type Callback = Box<dyn Fn(u32) -> BoxFuture<'static, String> + Send + Sync>`, with `BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>` as in `../src/a07_dyn_boxed.rs`;
- three callbacks of different types in one `Vec<Callback>`: an `async fn` item boxed by a closure, a closure capturing an `Arc<String>` whose future returns `Pending` once before it finishes, and a closure returning an `async move` block; each called and driven by `exec::block_on`;
- one of them called inside `exec::spawn` (bound `Send + 'static`) through an `Arc<Vec<Callback>>`;
- `type StrCallback = Box<dyn for<'a> Fn(&'a str) -> BoxFuture<'a, usize> + Send + Sync>`, holding a function whose future borrows its `&str` argument.

The smoke stage builds the original `../src/a13_asyncfn_dyn.rs` again: `Box<dyn AsyncFn(u32) -> u32>` must still be E0038, the reason the deep dive points to the boxed form.

**Why.** Tracker item T-206, part 3 (T-202 "Left open 5" in `research/_audit/t202-markers-2026-12-04/README.md`). Claims, line numbers at agent-knowledge `main` 8fa7f3b:

| # | Doc:line | Claim (no marker, "(analysis, ours; not run)") | Program |
|---|---|---|---|
| 1 | `async-traits-and-closures-deep-dive.md:130` | For a stored, type-erased async callback, use a `Box<dyn Fn(..) -> BoxFuture<..>>` | `g01` |
| 2 | `async-traits-and-closures-deep-dive.md:161` | §5 callback table, `dyn` column of the `F: FnMut(A) -> Fut` row: "as `dyn Fn` with a boxed future" | `g01` |

## Machine and toolchain

- Windows 11 Pro 10.0.26300, x64, native (no container), Git Bash; the machine of the original lab.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`; `cargo 1.100.1 (3acc79c0c 2026-11-05)` (`out/00_smoke.txt`), as in `../out/versions.txt`.
- Private `CARGO_HOME` (`build/cargo-home`, empty) and `CARGO_NET_OFFLINE=true`, as in `../t203-rerun/run.sh`; `rustc` alone does not read them. Nothing was downloaded.

## Estimate

Not written down before the main run (a slip in this re-run): the main stage is two `rustc` calls on one small program. Durations are not findings here.

## How to re-run

```bash
bash run.sh smoke    # versions; a13 must give E0038
bash run.sh main     # g01, debug and -O
```

## Files

| Path | What it is |
|---|---|
| `run.sh` | The two stages, logging as `../t203-rerun/run.sh` does: the command, the compiler output, `[rustc exit code: N]`, then the program's output and exit code |
| `src/g01_boxed_dyn_fn_callback.rs` | The program |
| `out/00_smoke.txt` | `rustc -vV`, `cargo -V`, `CARGO_HOME`, `CARGO_NET_OFFLINE`, "smoke ok" |
| `out/a13_asyncfn_dyn.debug.txt` | `a13` again: E0038 |
| `out/g01_boxed_dyn_fn_callback.{debug,release}.txt` | The build and the program output |

## Results (2026-12-04)

- `a13`: `` error[E0038]: the trait `AsyncFn` is not dyn compatible ``, "contains generic associated type `CallRefFuture`" (`out/a13_asyncfn_dyn.debug.txt:2–12`), as in the original lab.
- `g01` built with no warning and ran, the same output in debug (`out/g01_boxed_dyn_fn_callback.debug.txt:2–10`) and `-O` (`out/g01_boxed_dyn_fn_callback.release.txt:12–20`):

```text
callback 0: double: 6
callback 1: worker #3
callback 2: plus one: 4
spawned through Arc<Vec<Callback>>: worker #9
StrCallback(&text) = 17
size_of Callback = 16 bytes
```

So the boxed form stored three callbacks of different types behind one type, each future was awaited to the end (callback 1 after one `Pending`), a callback was called on another thread through `exec::spawn`, and a callback whose future borrows its argument was accepted as `dyn for<'a> Fn(&'a str) -> BoxFuture<'a, usize>`, the case that `F: Fn(&str) -> Fut` refused with E0308 in the original lab (`../out/a12_fn_returning_future_hrtb.txt`).

## What this does not show

- `dyn FnMut` was not built; the callbacks are `dyn Fn`, which the deep dive's sentence and table name.
- A callback whose future borrows the closure's own captures (the E0373 case of `a11`) was not tried: the capturing callback here clones its `Arc` into the future.
- No allocation counts: each call boxes its future, as in `../t203-rerun/` (`b01`), but this run did not count it.
