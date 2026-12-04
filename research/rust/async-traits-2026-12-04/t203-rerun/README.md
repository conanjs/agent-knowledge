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
bash run.sh extract  # re-reads out/b01_alloc_per_call.release.s and writes the extract again (added after main run 2, see "Superseded")
```

## Files

| Path | What it is |
|---|---|
| `run.sh` | The stages; each build is logged as in `../run.sh`: the command, the compiler output, `[rustc exit code: N]`, then the program's output and exit code when it built |
| `src/b01_alloc_per_call.rs` … `src/b09_boxfuture_without_send_no_spawn.rs` | The nine programs; each includes `../../src/exec.rs` unchanged where it needs the executor |
| `out/00_smoke.txt` | `rustc -vV`, `cargo -V`, `CARGO_HOME`, `CARGO_NET_OFFLINE`; "a07 program output equals ../out/a07_dyn_boxed.txt" |
| `out/a07_dyn_boxed.debug.txt` | The original `a07` built and run again by the smoke stage |
| `out/b01_alloc_per_call.{debug,release}.txt` | Allocation counts for seven cases, 1,000 calls each |
| `out/b01_alloc_per_call.release.s`, `….release.emit-asm.txt` | The `-O` assembly (`--emit=asm`, AT&T syntax, v0 symbol mangling) and the exit code of that call |
| `out/b01_alloc_per_call.release.asm-extract.txt` | From the `.s` file: `drive_dyn`, the adapter methods `<Plus as DynNum>::get`, `<Zst as DynNum>::get`, `<Mem as DynStore>::load`, every indirect `call`/`jmp`, every allocator call; each line keeps its `.s` line number |
| `out/b02_…` to `out/b09_….debug.txt` | Claims 2–4: compiler output, and the program output where it built |
| `out/superseded/main-1-sized-bound/` | Main run 1 (see "Superseded") |
| `out/superseded/main-2-asm-extract-regex/` | The first extract of main run 2 (see "Superseded") |

## Results (main stage, run 2, 2026-12-04)

### Claim 1: allocations and indirect calls of the adapter (`b01`)

Allocations counted by the `#[global_allocator]` during 1,000 calls, each future polled once with `Waker::noop()` (`out/b01_alloc_per_call.debug.txt:8–14` and `out/b01_alloc_per_call.release.txt:8–14`; the debug and `-O` lines are identical):

| # | Case | Allocations | Bytes |
|---|---|---|---|
| 1 | `Mem` (a07's impl, `format!` in the body), `SendStore::load`, static call, no adapter | 1,000 | 8,000 |
| 2 | `Mem` through the adapter, `&dyn DynStore` | 2,000 | 24,000 |
| 3 | `Plus` (`u32` output, nothing allocates in the body), static call, no adapter | 0 | 0 |
| 4 | `Plus` through the adapter, `&dyn DynNum` | 1,000 | 16,000 |
| 5 | the same, through the out-of-line `drive_dyn` | 1,000 | 16,000 |
| 6 | the adapter called on the concrete type, `DynNum::get(&plus, k)` (no `dyn`) | 1,000 | 16,000 |
| 7 | `Zst`, whose future (`Seven`) is a zero-sized type, through `&dyn DynNum` | 0 | 0 |

`size_of_val` of the boxed future: 16 bytes for `Mem` and `Plus`, 0 bytes for `Zst` (`out/b01_alloc_per_call.release.txt:5–7`). So the adapter added exactly one allocation of the future's size per call (rows 2 − 1 and 4 − 3), in debug and `-O` alike, also when the adapter was called without `dyn` (row 6: the `-O` build did not remove the box). The counter-case, row 7: with a zero-sized future the adapter made no allocation.

The `-O` assembly (`out/b01_alloc_per_call.release.asm-extract.txt`, which keeps the `.s` line numbers):

- **The allocation is in the adapter.** `<Plus as DynNum>::get` (`.s:2064–2098`) increments `ALLOCS` and adds 16 to `BYTES` (the counting allocator, inlined), calls `std::sys::alloc::windows::alloc` with size 16 and alignment 8 (`.s:2076–2080`), and stores `self` and `key` into the new block. `<Mem as DynStore>::load` is the same (`.s:2167–2201`). `<Zst as DynNum>::get` (`.s:2053–2056`) has no allocator call: it returns the constant `1` as the data pointer, with the future's vtable.
- **Indirect calls in one call through `&dyn` (`drive_dyn`, `.s:1721–1803`).** `main` loads slot 3 (offset 24) of the `DynNum` vtable once, before its loop (`.s:890`), and passes it in `%rdx`; `drive_dyn` calls it, `callq *%rax` (`.s:1737–1739`): the call to `get`. It then loads offset 24 of the vtable returned with the boxed future and calls it with the box and the `Context`, `callq *%r8` (`.s:1741, 1750`): `poll`. It then loads offset 0 of that vtable and, when it is not null, calls it with the box, `callq *%rax` (`.s:1757–1762`): the future's drop function. Last, it reads the size at offset 8 and the alignment at offset 16 and frees the block with `HeapFree` (`.s:1766–1781`), an import-table call (`callq *__imp_HeapFree`), not a dispatch.
- **The vtable layout read above** is the one the `.s` file's data shows: the `Plus` future's vtable is the drop function, then size 16 and alignment 8 (`"\020…\b…"`), then the `poll` function, the async body `<Plus as SendNum>::get::{closure}` (`.s:2297–2300`); the zero-sized `Seven`'s vtable has a null drop slot, size 0, alignment 1, then `Seven::poll` (`.s:2357–2359`). Reading the offsets as drop, size, alignment and `poll` is ours, from this data and from the arguments each call receives.

So one call through `&dyn` made one allocation and two indirect calls (`get`, `poll`), plus a third (the future's drop function) when the future type has drop glue.

### Claim 2: the future borrows `self` (`b02`–`b04`)

- `b02`: `let fut = s.load(1); drop(s);` then awaiting `fut` failed with E0505 "cannot move out of `s` because it is borrowed": "borrow of `s` occurs here" at `s.load(1)`, "borrow later used here" at `exec::block_on(fut)` (`out/b02_future_borrows_self.debug.txt:2–12`, `[rustc exit code: 1]` at `:26`).
- `b03`: the impl's body never reads `self`, and the caller is generic (`fn keep_future<S: Store>(s: S)`): the same E0505 (`out/b03_future_borrows_self_unused.debug.txt:2–12`). The borrow comes from the method's signature, not from what the body uses.
- `b04`: dropping `s` after the future finished built and printed `mem-1` (`out/b04_future_self_kept.debug.txt:2–5`).

### Claim 3: `Send` of an async closure's future (`b05`–`b07`)

- `b05`, an `Rc` held across `.await` in the closure's body: "future cannot be sent between threads safely", "the trait `Send` is not implemented for `Rc<u32>`", note "future is not `Send` as this value is used across an await" pointing at `let r = Rc::new(n)` and `yield_once().await`, "required by a bound in `exec::spawn`" (`out/b05_closure_rc_across_await.debug.txt:2–22`).
- `b06`, the same closure with the `Rc` dropped at the end of a block before the `.await`: built, and the spawned thread printed `worker #1` (`out/b06_closure_rc_dropped_before_await.debug.txt:2–5`).
- `b07`, `a14` with its `Arc<String>` capture replaced by an `Rc<String>` (nothing else held across an `.await`): E0277 "`Rc<String>` cannot be sent between threads safely … required because it's used within this closure", and a second E0277 "`Rc<String>` cannot be shared between threads safely … required for `&Rc<String>` to implement `Send` … used within this `async` closure body" (`out/b07_closure_captures_rc.debug.txt:2–12, 30–38`).

### Claim 4: `Send` in `BoxFuture` (`b08`–`b09`)

- `b08`, `a07` with `type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + 'a>>` (no `Send`): one error, at the `exec::spawn` line: "future cannot be sent between threads safely", "the trait `Send` is not implemented for `dyn Future<Output = String>`", "await occurs here on type `Pin<Box<dyn Future<Output = String>>>`, which is not `Send`", "required by a bound in `exec::spawn`" (`out/b08_boxfuture_without_send.debug.txt:2–20`). The adapter, the `Vec<Box<dyn DynStore>>` and the `Arc<dyn DynStore>` gave no error.
- `b09`, the same program without the spawn: built and printed `mem-3`, `disk-3` (`out/b09_boxfuture_without_send_no_spawn.debug.txt:2–6`).
- With `+ Send`, the same program is `a07`, which built and printed `spawned through dyn: mem-9` (`out/a07_dyn_boxed.debug.txt:6`, smoke stage).

## Superseded

- `out/superseded/main-1-sized-bound/`: main run 1. `b01` failed to build (E0277, `dyn Future<Output = u32> + Send` has no known size): its helper `ready<F: Future>` lacked `?Sized`, a bug in the program, not a finding. The helper became `ready<F: Future + ?Sized>`, and the run was repeated. The `b02`–`b09` files of run 1 are byte-identical to run 2's (checked with `cmp`).
- `out/superseded/main-2-asm-extract-regex/`: the first extract of run 2 had no function bodies, because its label patterns assumed legacy `_ZN` symbol names and rustc 1.100.1 writes v0 names (`_R…`). The patterns were fixed and the extraction moved to its own stage, `bash run.sh extract`, which only re-reads the unchanged `.s` file.

## What this does not show

- No timing: the cost of an allocation or of an indirect call was not measured, only counted.
- Only `exec::block_on`-free polling with `Waker::noop()` and one poll per future; a future that returns `Pending` would make more indirect `poll` calls.
- The assembly is for the `-O` build of this program on `x86_64-pc-windows-msvc`; another optimization level, target or program may inline or devirtualize differently.
