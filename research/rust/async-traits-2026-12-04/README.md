# Async fn in traits, dyn compatibility and async closures lab (2026-12-04)

Backs `knowledge/rust/async/async-traits-and-closures-deep-dive.md` and `async-traits-and-async-closures.md` (tracker item T-124). Compile and run checks only; nothing is timed.

## Machine and toolchain

- Windows 11 Pro 10.0.26300, x64, native (no container), Git Bash.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`; `cargo 1.100.1 (3acc79c0c 2026-11-05)`. Full output: `out/versions.txt`.
- std only. No crates were downloaded, so neither tokio nor the `async-trait` or `trait-variant` crates were used. `src/exec.rs` is a 40-line executor: `block_on` polls a future on the current thread and parks between polls; `spawn` runs a future on a new OS thread and therefore requires `Future + Send + 'static`, the same bound as a multi-threaded runtime's `spawn`. Every program includes it with `include!("exec.rs")`.

## How to re-run

```bash
bash run.sh          # from this folder; writes out/*.txt, builds into build/ (git-ignored)
```

`run.sh` compiles each `src/a*.rs` with `rustc --edition 2024` (debug), runs each binary that built, and records the compiler output, the program output and both exit codes in `out/<name>.txt`. `a08_public_lint.rs` is built as a library (`--crate-type lib`), because the lint only fires on public items. All runs took about 7 seconds.

## Programs and what they show

| File | Expected | Observed |
|---|---|---|
| `a01_async_fn_in_trait.rs` | runs | `mem-1 mem-2` |
| `a02_send_problem.rs` | compile error | "future cannot be sent between threads safely … the trait `Send` is not implemented for `impl Future<Output = String>`"; help suggests `fn load(..) -> impl std::future::Future<Output = String> + Send` |
| `a03_send_fixed.rs` | runs | `from another thread: mem-7` |
| `a04_send_impl_not_send.rs` | compile error | "future returned by `load` is not `Send`": `Rc<u32>` held across an `.await`, "required by a bound in `SendStore::load::{anon_assoc#0}`" |
| `a05_rtn.rs` | compile error | E0658 "return type notation is experimental" (issue #109417) |
| `a06_dyn_error.rs` | compile error | E0038 "the trait `Store` is not dyn compatible … because method `load` is `async`" |
| `a07_dyn_boxed.rs` | runs | `mem-3`, `disk-3`, `spawned through dyn: mem-9`, `Box<dyn DynStore>` is 16 bytes |
| `a08_public_lint.rs` (lib) | warning | `async_fn_in_trait`: "use of `async fn` in public traits is discouraged as auto trait bounds cannot be specified" |
| `a09_refine.rs` | warning | `refining_impl_trait_reachable`: "impl trait in impl method signature does not match trait method signature"; prints `"N(4)"` |
| `a10_async_closure.rs` | runs | `log after AsyncFnMut closure: [10, 20]`, `total_len with closure: 15`, `total_len with an async fn item: 5` |
| `a11_fn_returning_future_borrow.rs` | compile error | E0373 and "captured variable cannot escape `FnMut` closure body" |
| `a12_fn_returning_future_hrtb.rs` | compile error | E0308 "one type is more general than the other" and "implementation of `Fn` is not general enough" |
| `a13_asyncfn_dyn.rs` | compile error | E0038 "the trait `AsyncFn` is not dyn compatible … contains generic associated type `CallRefFuture`" |
| `a14_async_closure_send.rs` | runs | `worker #1 / worker #2` from a spawned thread |
| `a15_where_self_sized.rs` | runs | `through dyn: mem`, `through the concrete type: mem-5` |
| `a16_where_self_sized_dyn_call.rs` | compile error | "the `load` method cannot be invoked on a trait object … this has a `Sized` requirement" |

## Not run

- The `async-trait` crate (`#[async_trait]`) and the `trait-variant` crate (`#[trait_variant::make]`): both need a crates.io download. `a07_dyn_boxed.rs` writes the boxed-future shape by hand instead.
- tokio: `exec::spawn` stands in for `tokio::spawn` on the multi-threaded runtime; the bound checked (`Send + 'static`) is the same, but the tokio error text was not reproduced here.

## Sources (retrieved 2026-12-04)

| Page | URL | Used for |
|---|---|---|
| Asynchronous Programming in Rust: Introduction | https://rust-lang.github.io/async-book/ | "Some uses of async in traits are not yet well-supported" |
| Asynchronous Programming in Rust: More async/await topics | https://rust-lang.github.io/async-book/part-guide/more-async-await.html | the async traits and async closures sections are still outlines (Send + 'static, return type notation, async-trait history; async closures "coming soon") |
| The Rust Reference: Traits, dyn compatibility | https://doc.rust-lang.org/reference/items/traits.html#dyn-compatibility | dispatchable methods may not be `async fn` or return `impl Trait`; `where Self: Sized` escape; `AsyncFn*` are not dyn compatible |
| The Rust Reference: Impl trait | https://doc.rust-lang.org/reference/types/impl-trait.html | `impl Trait` in a trait method desugars to an anonymous associated type; captures; `use<..>` in traits |
| Announcing `async fn` and return-position `impl Trait` in traits | https://blog.rust-lang.org/2023/12/21/async-fn-rpit-in-traits/ | stable in 1.75, the Send problem, the public-trait warning and its rewrite, `trait_variant::make`, not object safe, `#[async_trait]` for dyn, refinement |
| Announcing Rust 1.85.0 | https://blog.rust-lang.org/2025/02/20/Rust-1.85.0/ | async closures, `AsyncFn`/`AsyncFnMut`/`AsyncFnOnce`, borrowing from captures, higher-ranked signatures |

## Re-run

- `t203-rerun/` (2026-12-04, tracker item T-203): allocations and indirect calls of the `a07` adapter (`b01`), the borrow of `self` by `load`'s future (`b02`–`b04`), `Send` of an async closure's future (`b05`–`b07`) and `BoxFuture` without `Send` (`b08`–`b09`). See its README.
