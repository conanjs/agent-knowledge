---
schema: knowledge-doc/v1
type: concept
topic: rust/async
status: verified
applies-to: ["Rust 1.100.1", "edition 2024"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [rust/async/async-traits-and-closures-deep-dive.md]
ranked-sources: true
tags: [rust, async, async-fn-in-trait, impl-trait, send, return-type-notation, dyn-compatibility, e0038, boxed-future, async-closures, asyncfn]
---

# Async fn in traits, dyn compatibility and async closures

## Summary
**TL;DR:** An `async fn` in a trait is shorthand for a method returning an anonymous `impl Future` type that each impl chooses. The trait therefore promises nothing about that future: generic code cannot spawn it on another thread (no `Send`), and the trait cannot be used as `dyn` (no single return type). Declare `-> impl Future<Output = T> + Send` when callers may spawn, and return `Pin<Box<dyn Future<Output = T> + Send + '_>>` when the trait must be `dyn`. For async callbacks, take `impl AsyncFn(..)` / `AsyncFnMut(..)` (Rust 1.85) instead of `Fn(..) -> Fut`: only the former lets the future borrow the closure's captures and its arguments.
**Use this when:** you design a trait with async methods for a library, see "future cannot be sent between threads safely" or E0038 on an async trait, or accept an async closure as a parameter.
**Not this doc:** what a future, `poll` and a waker are → `rust/async/futures-and-async-await.md`; vtables and dyn compatibility in general → `rust/traits-and-generics/trait-objects-and-dynamic-dispatch.md`; associated types, GATs and the other trait features, with a tokio run of the same `Send` problem → `rust/traits-and-generics/advanced-traits-and-type-system.md`; `tokio::spawn` → `rust/async/tokio-runtime-tasks-and-cancellation.md`; every program and raw output → `rust/async/async-traits-and-closures-deep-dive.md`.

## Problem
A trait such as `trait Store { async fn load(&self, key: u32) -> String; }` compiles and works through generics, so the gaps appear only later, in the caller's code: a function that spawns `s.load(7)` for any `S: Store + Send + Sync + 'static` fails with "future cannot be sent between threads safely"; `Vec<Box<dyn Store>>` fails with E0038; and a callback parameter `F: FnMut(u32) -> Fut` rejects `|x| async { log.push(x) }` because the future would borrow the closure's capture. The Async Book's own chapters on async traits and async closures are still outlines ✅[^abm], and it says some uses of async in traits are not yet well supported ✅[^ab].

## Mental model
**Analogy:** the trait is a job posting: "hand back a sealed parcel that will contain a `String`". Each worker packs its own parcel shape. A courier crossing a border (another thread) needs the posting to say "customs-cleared" (`+ Send`); a dispatcher who does not know the workers (`dyn`) needs every parcel in one standard box (`Pin<Box<dyn Future>>`).

**Artifact:** the three signatures and what each allows, all compiled on rustc 1.100.1 ✅[^lab]:

```rust
trait A { async fn load(&self, k: u32) -> String; }                                    // generic use only
trait B { fn load(&self, k: u32) -> impl Future<Output = String> + Send; }             // + spawnable
trait C { fn load<'a>(&'a self, k: u32) -> Pin<Box<dyn Future<Output = String> + Send + 'a>>; } // + dyn
```

## How it works
**5 actors:**
- **Trait author** — their job: fix what every impl promises, via the method's return type.
- **Implementer** — their job: supply the concrete future, via an `async fn` body checked against the trait's bounds ✅[^lab].
- **Generic caller** — their job: use any impl, via bounds on `S`; it can rely only on the trait's promises ✅[^b175].
- **Executor** — its job: poll futures; one that moves them between threads requires `Send + 'static` ✅[^lab].
- **Compiler** — its job: desugar and check, via the `Send` errors and E0038 ✅[^tr] ✅[^lab].

1. **Desugaring.** Each `impl Trait` in a trait method's return type is an anonymous associated type whose value each impl's signature decides ✅[^it]; `async fn` desugars to `-> impl Future` and has the same limits ✅[^b175]. Both are stable since 1.75 ✅[^b175]. Messages name the hidden type, e.g. `SendStore::load::{anon_assoc#0}` ✅[^lab].
2. **No `Send` by default.** Spawning `s.load(7)` from generic code failed: "the trait `Send` is not implemented for `impl Future<Output = String>`", with rustc suggesting the `-> impl std::future::Future<Output = String> + Send` rewrite ✅[^lab]. The release post shows the same failure with `tokio::spawn` ✅[^b175]. Writing `S: Send + Sync + 'static` does not help: the error appeared with those bounds already written ✅[^lab]; the reason, that the future is a different type from `S`, is analysis, ours ✅[^it] ✅[^lab].
3. **Declaring `+ Send` in the trait.** With `fn load(..) -> impl Future<Output = String> + Send`, impls can still be `async fn`, and the generic spawn ran (`from another thread: mem-7`) ✅[^lab]. The check moves to each impl: one holding an `Rc<u32>` across `.await` failed with "future returned by `load` is not `Send`" ✅[^lab]. `#[trait_variant::make(HttpService: Send)]` generates a `Send` and a non-`Send` variant ✅[^b175]; not run here (a crate download).
4. **Return type notation (RTN)** — `S: Store<load(..): Send>`, a bound at the use site — is E0658 "return type notation is experimental" on 1.100.1 ✅[^lab].
5. **Public-trait lint.** `pub trait` with `async fn` warns `async_fn_in_trait` ("auto trait bounds cannot be specified"), and rustc notes that added bounds "cannot be relaxed without a breaking API change" ✅[^lab] ✅[^b175].
6. **Refinement.** An impl returning `String` for a trait's `-> impl Debug` compiles with the warning `refining_impl_trait_reachable`, because it exposes more than the trait promised ✅[^lab] ✅[^b175].
7. **Not dyn compatible.** A dispatchable method may not be `async fn` or return `impl Trait` ✅[^tr]; `Box<dyn Store>` was E0038 "because method `load` is `async`" ✅[^lab]. `where Self: Sized` on that method makes it non-dispatchable and keeps the trait usable as `dyn` ✅[^tr]: `Box<dyn Store>` called the other method, and only `d.load(5)` was refused, "cannot be invoked on a trait object" ✅[^lab]. For dynamic dispatch the release post points to `#[async_trait]` ✅[^b175]; the lab wrote the boxed-future form by hand instead (crate not downloaded).
8. **Async closures.** `async |x| { .. }` returns a future and captures like a closure; the prelude has `AsyncFn`, `AsyncFnMut`, `AsyncFnOnce` (stable since 1.85) ✅[^r185]. A closure returning an `async` block cannot lend its captures to that future ✅[^r185], and `Fn(&str) -> Fut` cannot express a future that borrows the argument ✅[^r185]. Both failed on 1.100.1 (the first with two errors, E0373 and "captured variable cannot escape `FnMut` closure body"; the second with E0308 "one type is more general than the other"; corrected on 2026-12-04: the old text read "E0373 with "captured variable cannot escape …"", but the raw output shows two separate errors, and the second has no error code) and both compiled with `AsyncFnMut(u32)` and `AsyncFn(&str) -> usize` ✅[^lab]. The `AsyncFn*` traits are not dyn compatible ✅[^tr]: `Box<dyn AsyncFn(u32) -> u32>` was E0038 ✅[^lab].

## Worked example
A store trait used three ways, std-only, with `exec::spawn` running a future on a new OS thread (bound `Future + Send + 'static`) ✅[^lab]:

1. `trait Store { async fn load(..) -> String; }` plus `fn spawn_load<S: Store + Send + Sync + 'static>(s: Arc<S>)` → error, future not `Send` ✅[^lab].
2. Same with `S: Store<load(..): Send>` → E0658 ✅[^lab].
3. `trait SendStore { fn load(&self, key: u32) -> impl Future<Output = String> + Send; }`, impl `Mem` with `async fn` → `from another thread: mem-7` ✅[^lab].
4. For a heterogeneous list, `trait DynStore: Send + Sync` returning `Pin<Box<dyn Future<Output = String> + Send + 'a>>`, with a blanket `impl<T: SendStore> DynStore for T` that calls `Box::pin(SendStore::load(self, key))` ✅[^lab]:

```text
mem-3
disk-3
spawned through dyn: mem-9
size_of Box<dyn DynStore> = 16 bytes (data pointer + vtable pointer)
```

Every impl writes `async fn` once; the adapter turns it into the `dyn` form at the cost of one heap allocation per call ✅[^t203]: over 1,000 calls through the adapter, a counting global allocator saw one 16-byte allocation per call (the size of the future) in debug and `-O` builds, also when the adapter was called on the concrete type without `dyn`, and none when the impl's future was a zero-sized type (a type with no data, size 0) ✅[^t203]. Settled on 2026-12-04 by the T-203 re-run: this was marked unverified, "(analysis, ours; not measured)".

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Impl holds an `Rc` across `.await` under a `+ Send` trait | Error at the impl, not at callers | The trait's bound is checked against each impl's future ✅[^lab] |
| `async fn` in a private trait | No `async_fn_in_trait` warning | The warning is for public traits only ✅[^b175] |
| Calling a `where Self: Sized` async method on `dyn Trait` | "cannot be invoked on a trait object" | The method is explicitly non-dispatchable ✅[^tr] ✅[^lab] |
| `Box<dyn AsyncFn(u32) -> u32>` | E0038 | `AsyncFn*` are not dyn compatible ✅[^tr] ✅[^lab] |
| `async move` closure capturing `Arc<String>`, spawned | Runs: `worker #1 / worker #2` | Its futures hold only `Send` data ✅[^lab] |
| An `async fn` item passed to `impl AsyncFn(&str) -> usize` | Accepted (`5`) | Async fns implement the `AsyncFn` traits ✅[^lab] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `async fn` in the trait | Shortest; static dispatch | No `Send` promise, no `dyn` ✅[^b175] ✅[^lab] |
| `-> impl Future<Output = T> + Send` | Spawnable from generic code; impls still use `async fn` ✅[^lab] | Every impl must be `Send` forever ✅[^lab] |
| `-> Pin<Box<dyn Future + Send + '_>>` | `dyn` and spawnable ✅[^lab] | One allocation per invocation (none when the future is zero-sized); through `&dyn`, an indirect call to the method, one to the future's `poll` for each poll, and one to the future's drop function when it has one (rustc 1.100.1 `-O` assembly on `x86_64-pc-windows-msvc`, a future ready on its first poll) ✅[^t203]. Corrected on 2026-12-04 (T-203 re-run): this read "One allocation and an indirect call per invocation (analysis, ours)", marked unverified; the `-O` assembly of one call through `&dyn` shows two or three indirect calls, not one |
| `impl AsyncFnMut(..)` parameter | Future may borrow captures and arguments ✅[^r185] ✅[^lab] | Not usable as `dyn` ✅[^tr] |

## Takeaways
- In a public trait whose futures callers may spawn, declare `fn m(..) -> impl Future<Output = T> + Send` instead of `async fn`. [rule-candidate]
- When a trait must be stored as `dyn`, return `Pin<Box<dyn Future<Output = T> + Send + '_>>`, or move the async method behind `where Self: Sized`. [rule-candidate]
- Take async callbacks as `impl AsyncFn(..)` / `AsyncFnMut(..)`, not `F: Fn(..) -> Fut`. [rule-candidate]
- Do not rely on return type notation on stable Rust 1.100.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/rust/async-traits-2026-12-04/` — 16 std-only programs, the `exec.rs` executor, `run.sh` and raw outputs; Windows 11 x64 native, `rustc 1.100.1 (20ddd0171 2026-11-25)`, edition 2024, 2026-12-04. [^lab]
- `research/rust/async-traits-2026-12-04/t203-rerun/` — the T-203 re-run on the same machine and toolchain, 2026-12-04: `b01_alloc_per_call.rs` counts allocations with a `#[global_allocator]` over 1,000 calls (`out/b01_alloc_per_call.debug.txt:8–14`, `out/b01_alloc_per_call.release.txt:5–14`), and its `-O` assembly shows the allocation inside the adapter and the indirect calls of one call through `&dyn` (`out/b01_alloc_per_call.release.asm-extract.txt`; `.s` lines 1737–1762 and 2064–2098); the lab README explains each line. [^t203]
- `rust/async/async-traits-and-closures-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).
- [The Rust Reference: Traits, dyn compatibility](https://doc.rust-lang.org/reference/items/traits.html#dyn-compatibility) — Rust project, living, retrieved 2026-12-04. Rank 1. Backs: How it works 7–8, Edge cases, Trade-offs. [^tr]
- [The Rust Reference: Impl trait](https://doc.rust-lang.org/reference/types/impl-trait.html) — Rust project, living, retrieved 2026-12-04. Rank 1. Backs: How it works 1. [^it]
- [Announcing `async fn` and return-position `impl Trait` in traits](https://blog.rust-lang.org/2023/12/21/async-fn-rpit-in-traits/) — Tyler Mandry for the Async Working Group, 2023, retrieved 2026-12-04. Rank 1. Backs: How it works 1–3, 5–7, Edge cases, Trade-offs. [^b175]
- [Announcing Rust 1.85.0](https://blog.rust-lang.org/2025/02/20/Rust-1.85.0/) — The Rust Release Team, 2025, retrieved 2026-12-04. Rank 1. Backs: How it works 8, Trade-offs. [^r185]
- [Asynchronous Programming in Rust: Introduction](https://rust-lang.github.io/async-book/) — Rust Async Working Group, living, retrieved 2026-12-04. Rank 1. Backs: Problem. [^ab]
- [Asynchronous Programming in Rust: More async/await topics](https://rust-lang.github.io/async-book/part-guide/more-async-await.html) — Rust Async Working Group, living (draft outline), retrieved 2026-12-04. Rank 1. Backs: Problem. [^abm]

## Related
- `rust/async/async-traits-and-closures-deep-dive.md` — every program, message and misconception.
- `rust/traits-and-generics/advanced-traits-and-type-system.md` — the trait-system view, with a tokio 1.54.1 run.
- `rust/traits-and-generics/trait-objects-and-dynamic-dispatch.md` — vtables, E0038 in general.
- `rust/async/futures-and-async-await.md` — futures, wakers and `block_on`.
- `rust/async/tokio-runtime-tasks-and-cancellation.md` — `tokio::spawn` bounds.
