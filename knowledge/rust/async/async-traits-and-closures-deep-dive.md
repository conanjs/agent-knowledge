---
schema: deep-dive/v1
topic: rust/async
status: verified
applies-to: ["Rust 1.100.1, edition 2024", "x86_64-pc-windows-msvc host, Windows 11 x64 native", "std only: no tokio, async-trait or trait-variant", "async-trait README at tag 0.1.92 (read 2026-12-04, crate not compiled)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: rust/async/async-traits-and-async-closures.md, on: 2026-12-04 }
ranked-sources: true
tags: [rust, async, async-fn-in-trait, rpitit, impl-trait, send, return-type-notation, dyn-compatibility, e0038, boxed-future, async-trait, async-closures, asyncfn, hrtb]
---

# Async fn in traits, dyn compatibility and async closures: a lab deep dive

## Summary
**TL;DR:** Since Rust 1.75 a trait may declare `async fn` and `-> impl Trait` methods; each becomes an anonymous associated type that every impl fills with its own future type. Two gaps follow. First, the trait promises nothing about that future being `Send`, so generic code cannot spawn it on another thread; the stable fix is to declare `-> impl Future<Output = T> + Send` in the trait (return type notation, the use-site fix, is still experimental in 1.100.1). Second, such methods are not dispatchable, so the trait cannot be used as `dyn`; the workaround is a method returning `Pin<Box<dyn Future + Send + '_>>`. Async closures (Rust 1.85) close a third gap: the future they return may borrow from the closure's captures and from its arguments, which `Fn(..) -> Fut` bounds cannot express. Sixteen std-only programs on rustc 1.100.1 show each case with the compiler's own messages.
**Use this when:** you design a library trait with async methods, hit "future cannot be sent between threads safely" or E0038 on an async trait, choose between `async fn`, `-> impl Future + Send` and boxed futures, or take an async callback as a parameter.
**Depth:** how `async fn` in a trait desugars; the `Send` problem from the caller's and the implementer's side; the public-trait lint; refinement; return type notation's status; dyn compatibility rules and a hand-written boxed-future adapter (the shape the `async-trait` crate is used for); async closures, `AsyncFn*` bounds, and the two errors they replace; the `AsyncFn` traits as `dyn`; what was not run and why.

## 1. Mental model

**Analogy:** a trait method declared `async fn` is a job posting that says "you will hand back a sealed parcel that eventually contains a `String`". Each implementer packs a parcel of its own shape. A courier who must carry parcels across a border (to another thread) needs the posting to say "parcels are customs-cleared" (`Send`); a plain `async fn` posting never says that. And a dispatcher who handles workers without knowing who they are (`dyn`) needs every parcel to come in one standard box size, which is what `Pin<Box<dyn Future>>` is.

**Artifact:** the smallest trait with an async method, used through a generic parameter ✅[^lab]:

```rust
trait Store { async fn load(&self, key: u32) -> String; }
struct Mem;
impl Store for Mem { async fn load(&self, key: u32) -> String { format!("mem-{key}") } }
async fn twice<S: Store>(s: &S) -> String { format!("{} {}", s.load(1).await, s.load(2).await) }
```
```text
mem-1 mem-2
```

The Async Book itself says that some uses of async in traits are not yet well supported ✅[^ab], and its "Async traits" and "Async closures" sections are still outlines (the Send and `'static` issue, return type notation, the history and the `async-trait` crate; async closures "coming soon") ✅[^abm]. So the language pages and release posts below are the primary sources.

## 2. Concept architecture

```text
                          trait Store { async fn load(&self) -> String; }
                                         │ desugars to
                trait Store { fn load(&self) -> impl Future<Output = String>; }   ← anonymous associated type
                                         │
        ┌────────────────────────────────┼──────────────────────────────────┐
  generic use (S: Store)          spawn on another thread             dyn Store
  works ✅                        needs the future to be Send          needs one known return type
                                  ├ trait declares `+ Send`  (stable)  ├ not dispatchable → E0038
                                  └ S: Store<load(..): Send> (RTN,     └ workaround: return
                                    E0658 experimental)                  Pin<Box<dyn Future + Send + '_>>

  callbacks:  F: FnMut(u32) -> Fut       vs      F: AsyncFnMut(u32)    (async closures, 1.85)
              future cannot borrow captures       future may borrow captures and arguments
```

**Actors:**

- **Trait author** — their job: fix the contract every impl must meet, via the method signature (`async fn`, `-> impl Future + Send`, or a boxed future).
- **Implementer** — their job: supply the concrete future, via an `async fn` body; the compiler checks it against any bound the trait declared ✅[^lab].
- **Generic caller** — their job: use the trait without knowing the impl, via bounds on `S`; it can rely only on what the trait promised ✅[^b175].
- **Executor** — its job: poll futures; a multi-threaded one moves them between threads and so requires `Send + 'static`. Here `exec::spawn` (a new OS thread per future) stands in for it ✅[^lab].
- **Compiler** — its job: desugar, check bounds, and reject non-dispatchable methods behind `dyn`, via E0038 and the `Send` errors ✅[^tr] ✅[^lab].

**The lab.** `research/rust/async-traits-2026-12-04/`: Windows 11 x64 native, `rustc 1.100.1 (20ddd0171 2026-11-25)`, edition 2024, std only. `src/exec.rs` provides `block_on` (poll, park on `Pending`, unpark from the waker) and `spawn` (a thread running `block_on`, bound `F: Future + Send + 'static`). `run.sh` builds and runs `src/a*.rs` and stores every message in `out/` ✅[^lab].

## 3. How it works

### 3.1 Desugaring

Every `impl Trait` in the return type of a trait's associated function is desugared to an anonymous associated type, and the type in each impl's signature decides its value ✅[^it]. `async fn` has the same limits because it desugars to `-> impl Future` ✅[^b175]. Both have been stable since Rust 1.75 ✅[^b175]. The compiler names the hidden type in messages: `SendStore::load::{anon_assoc#0}` ✅[^lab].

Return-position `impl Trait` captures all in-scope generic parameters, lifetimes included ✅[^it]; that holds for trait methods in every edition and for all functions in edition 2024, while before edition 2024 free functions and inherent methods do not capture lifetimes that are absent from the bounds ✅[^it] (scope added on 2026-12-04); a `use<..>` bound in a trait method must list all of the trait's generic parameters, including the implicit `Self` ✅[^it]. In practice the future of `load(&self, ..)` borrows `self` ✅[^t203]: keeping that future and then dropping `self` was E0505 "cannot move out of `s` because it is borrowed", with "borrow of `s` occurs here" at `s.load(1)`; the same error appeared when the impl's body never read `self` and the caller was generic (`fn keep_future<S: Store>(s: S)`), and dropping `self` after the future finished built and printed `mem-1` ✅[^t203]. Settled on 2026-12-04 by the T-203 re-run: this was marked unverified, "(analysis, ours, from the capture rule)".

### 3.2 The `Send` problem

A generic function that spawns `s.load(7)` for `S: Store + Send + Sync + 'static` failed on 1.100.1 ✅[^lab]:

```text
error: future cannot be sent between threads safely
   = help: within `{async block@…}`, the trait `Send` is not implemented for `impl Future<Output = String>`
note: future is not `Send` as it awaits another future which is not `Send`
help: `Send` can be made part of the associated future's guarantees for all implementations of `Store::load`
 5 + trait Store { fn load(&self, key: u32) -> impl std::future::Future<Output = String> + Send; }
```

The release post shows the same failure with `tokio::spawn` and recommends giving the trait a variant with `Send` bounds ✅[^b175]. Bounds on `S` cannot help: `S: Send` says nothing about the anonymous future type (analysis, ours; the error appears with `S: Send + Sync + 'static` already written) ✅[^it] ✅[^lab].

**Fix 1 (stable): declare the bound in the trait.** `fn load(&self, key: u32) -> impl Future<Output = String> + Send;` ✅[^b175]. Implementations may still write `async fn` ✅[^lab]; the program spawned it and printed `from another thread: mem-7` ✅[^lab]. The bound is now checked on the implementer's side: an impl holding an `Rc<u32>` across an `.await` failed with "future returned by `load` is not `Send` … required by a bound in `SendStore::load::{anon_assoc#0}`" ✅[^lab]. Cost: no impl may ever return a non-`Send` future (analysis, ours; the lint text below says the bound "cannot be relaxed without a breaking API change") ✅[^lab].

**Fix 2 (not stable): return type notation (RTN).** `S: Store<load(..): Send>` puts the bound at the use site. On 1.100.1 it is E0658 "return type notation is experimental" (tracking issue #109417) ✅[^lab]. The Async Book's outline lists it among the async-trait topics ✅[^abm].

**Fix 3 (crate, not run): `trait_variant::make`.** The post recommends `#[trait_variant::make(HttpService: Send)]` on a `LocalHttpService` trait, which generates two traits, one with `Send` futures ✅[^b175]. Not run here: it needs a crates.io download.

### 3.3 The public-trait lint and refinement

A public trait with `async fn` warns `async_fn_in_trait`: "use of `async fn` in public traits is discouraged as auto trait bounds cannot be specified", suggesting the `-> impl Future + Send` form and noting such bounds "cannot be relaxed without a breaking API change" ✅[^lab]. The release post describes the same warning, shown only for public traits ✅[^b175].

An impl may return a more specific type than the trait's `impl Trait` (refinement), but the compiler warns, because the impl may leak more than intended; `#[allow(refining_impl_trait)]` confirms the intent ✅[^b175]. On 1.100.1 an impl returning `String` for `-> impl Debug` warned "impl trait in impl method signature does not match trait method signature" under `refining_impl_trait_reachable` and ran, printing `"N(4)"` ✅[^lab].

### 3.4 Dyn compatibility

A dispatchable method must not have an opaque return type: not an `async fn` and not `-> impl Trait` ✅[^tr]. Methods that would break this can be made explicitly non-dispatchable with `where Self: Sized`, keeping the rest of the trait usable as `dyn` ✅[^tr]; an `async fn load(..) where Self: Sized` beside a plain `fn name(&self)` let `Box<dyn Store>` call `name`, and only `load` was refused on the trait object ✅[^lab]. The release post says plainly that traits using `-> impl Trait` and `async fn` are not object safe ("dyn compatible" is the newer name ✅[^tr]) ✅[^b175]. On 1.100.1, `Vec<Box<dyn Store>>` was E0038 "the trait `Store` is not dyn compatible … because method `load` is `async`" ✅[^lab].

**Workaround: a boxed future.** A method that returns `Pin<Box<dyn Future<Output = T> + Send + 'a>>` has one nameable return type, so it is dispatchable (analysis, ours, from the dispatchability rules ✅[^tr]). The lab adds a blanket adapter so every static-dispatch impl is also usable as `dyn` ✅[^lab]:

```rust
type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;
trait DynStore: Send + Sync { fn load<'a>(&'a self, key: u32) -> BoxFuture<'a, String>; }
impl<T: SendStore> DynStore for T {
    fn load<'a>(&'a self, key: u32) -> BoxFuture<'a, String> { Box::pin(SendStore::load(self, key)) }
}
```
```text
mem-3
disk-3
spawned through dyn: mem-9
size_of Box<dyn DynStore> = 16 bytes (data pointer + vtable pointer)
```

Each call now allocates one box for the future ✅[^t203]: over 1,000 calls a counting `#[global_allocator]` saw one allocation of the future's size (16 bytes) per call in debug and `-O`, and none when the impl's future was a zero-sized type; one call through `&dyn` in the `-O` assembly, with a future ready on its first poll, made two indirect calls, the method and `poll`, plus a call to the future's drop function through its vtable when it has one ✅[^t203]. Settled on 2026-12-04 by the T-203 re-run: this was marked unverified, "(analysis, ours; not measured)". The release post names `#[async_trait]` as the choice when dynamic dispatch is wanted ✅[^b175]; the crate's README (0.1.92) shows the same shape: each `async fn` becomes a method returning `Pin<Box<dyn Future<Output = T> + Send + 'async_trait>>` whose body is `Box::pin(async move { … })`, with a `where Self: Sync + 'async_trait` bound on a `&self` method in its example, and `#[async_trait(?Send)]` drops the `Send` bound ✅[^asynctrait]. This is the README's expansion, not one produced here: the crate was still not downloaded or compiled. (Updated on 2026-12-04, T-201: "that the crate expands to this same boxed-future signature" was marked unverified, "the crate was not downloaded, and none of the cited pages shows its expansion".)

### 3.5 Async closures

Rust 1.85 added `async || {}` closures, which return futures and capture their environment like closures, plus the `AsyncFn`, `AsyncFnMut` and `AsyncFnOnce` traits in the prelude ✅[^r185]. They solve two problems the post names ✅[^r185]:

1. **Borrowing captures.** With a regular closure returning an `async` block, the future cannot borrow from the closure's captures ✅[^r185]. On 1.100.1, `run_twice(|x| async { log.push(x * 10); })` against `F: FnMut(u32) -> Fut` failed with E0373 and "captured variable cannot escape `FnMut` closure body … returns an `async` block that contains a reference to a captured variable" ✅[^lab]. With `impl AsyncFnMut(u32)` and `async |x| { log.push(x * 10); }` it ran: `log after AsyncFnMut closure: [10, 20]` ✅[^lab].
2. **Higher-ranked signatures.** `F: Fn(&str) -> Fut` cannot accept a function whose future borrows its argument, because one `Fut` type would have to serve every lifetime ✅[^r185]. The lab's `total_len(len_of)` failed with E0308 "one type is more general than the other" and "implementation of `Fn` is not general enough" ✅[^lab]. With `impl AsyncFn(&str) -> usize`, both an async closure (`15`) and the `async fn` item `len_of` (`5`) were accepted ✅[^lab].

**`AsyncFn*` as `dyn`.** The three traits are not dyn compatible ✅[^tr]; `Box<dyn AsyncFn(u32) -> u32>` was E0038, "contains generic associated type `CallRefFuture`" ✅[^lab]. For a stored, type-erased async callback, use a `Box<dyn Fn(..) -> BoxFuture<..>>` ✅[^t206]: three callbacks of different types (an `async fn` item boxed by a closure, a closure capturing an `Arc<String>` whose future returns `Pending` once, a closure returning an `async move` block) stored as `Box<dyn Fn(u32) -> BoxFuture<'static, String> + Send + Sync>` in one `Vec` each ran to the end under `block_on`, one was also called inside `exec::spawn`, and `Box<dyn for<'a> Fn(&'a str) -> BoxFuture<'a, usize> + Send + Sync>` accepted a function whose future borrows its argument, in debug and `-O` alike ✅[^t206]. Settled on 2026-12-04 by the T-206 re-run: this was "(analysis, ours; not run)", with no marker.

**Send.** An `async move` closure capturing an `Arc<String>` produced futures that `exec::spawn` accepted: `worker #1 / worker #2` ✅[^lab]. Whether a closure's future is `Send` depends on what it captures and holds across `.await` ✅[^t203], as for any future (an impl's `Rc` across `.await` in §3.2 ✅[^lab]): an `async move` closure holding an `Rc<u32>` across `.await` was refused by `exec::spawn` with "future is not `Send` as this value is used across an await"; the same closure with the `Rc` dropped before the `.await` ran (`worker #1`); and the `Arc` program above with an `Rc<String>` capture in its place was E0277 "`Rc<String>` cannot be sent between threads safely" ✅[^t203]. Settled on 2026-12-04 by the T-203 re-run: this was marked unverified, "(analysis, ours)".

## 4. Worked examples

### 4.1 From a failing spawn to a working one, step by step

1. `trait Store { async fn load(&self, key: u32) -> String; }` and `fn spawn_load<S: Store + Send + Sync + 'static>(s: Arc<S>)` calling `exec::spawn(async move { s.load(7).await })` → compile error, future not `Send` ✅[^lab].
2. Try the use-site bound `S: Store<load(..): Send>` → E0658 on stable ✅[^lab].
3. Rewrite the trait method as `fn load(&self, key: u32) -> impl Future<Output = String> + Send;`, keep `async fn` in the impl → builds; output `from another thread: mem-7` ✅[^lab].
4. Add an impl whose body keeps an `Rc` across `.await` → now the **impl** fails, at `SendStore::load::{anon_assoc#0}` ✅[^lab]. The error moved from every caller to the one bad implementer.

### 4.2 One collection of different stores

`vec![Box::new(Mem), Box::new(Prefixed("disk".into()))]` as `Vec<Box<dyn DynStore>>`, each `load(3)` driven by `block_on`, printed `mem-3` and `disk-3`; an `Arc<dyn DynStore>` moved into `exec::spawn` printed `spawned through dyn: mem-9` ✅[^lab]. The `Send` in `BoxFuture` is what made the spawn legal ✅[^t203]: the same program with `BoxFuture` declared without `+ Send` failed only at the `exec::spawn` line, "the trait `Send` is not implemented for `dyn Future<Output = String>`", and without the spawn lines it built and printed `mem-3`, `disk-3` ✅[^t203]. Settled on 2026-12-04 by the T-203 re-run: this was marked unverified, "(analysis, ours)".

## 5. Reference & invariants

| Signature in the trait | Generic use | Spawn from generic code | `dyn Trait` | Since |
|---|---|---|---|---|
| `async fn m(&self) -> T` | ✅[^lab] | No: future not `Send` ✅[^lab] | No: E0038 ✅[^tr] ✅[^lab] | 1.75 ✅[^b175] |
| `fn m(&self) -> impl Future<Output = T> + Send` | ✅[^lab] | Yes ✅[^lab] | No: opaque return type ✅[^tr] | 1.75 ✅[^b175] |
| `fn m(&self) -> Pin<Box<dyn Future<Output = T> + Send + '_>>` | ✅[^lab] | Yes ✅[^lab] | Yes ✅[^lab] | any |
| `async fn m(&self) where Self: Sized` | Yes, on concrete types ✅[^lab] | — | Trait stays dyn compatible; `m` not callable on `dyn` ✅[^tr] ✅[^lab] | — |
| `S: Trait<m(..): Send>` (RTN) | — | E0658 on 1.100.1 ✅[^lab] | — | not stable |

In the `where Self: Sized` row, `Box<dyn Store>` called the other method (`through dyn: mem`), `Mem.load(5)` ran (`mem-5`), and `d.load(5)` on the trait object failed: "the `load` method cannot be invoked on a trait object … this has a `Sized` requirement" ✅[^lab].

| Callback bound | Future may borrow captures | Future may borrow arguments | `dyn` | Since |
|---|---|---|---|---|
| `F: FnMut(A) -> Fut, Fut: Future` | No (E0373) ✅[^lab] | No for `&A` (E0308) ✅[^lab] | as `dyn Fn` with a boxed future ✅[^t206] | — |
| `F: AsyncFnMut(A)` / `AsyncFn(&A) -> T` | Yes ✅[^lab] ✅[^r185] | Yes ✅[^lab] ✅[^r185] | No: E0038 ✅[^tr] ✅[^lab] | 1.85 ✅[^r185] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief | What the lab and sources show |
|---|---|
| "`S: Send + Sync + 'static` makes `s.load()` spawnable." | No; the future is a separate anonymous type with no `Send` promise ✅[^lab]. |
| "`-> impl Future + Send` forces implementers to write the long form." | No; `async fn` in the impl is accepted and checked against the bound ✅[^lab]. |
| "Return type notation is the fix on stable." | E0658 on 1.100.1 ✅[^lab]. |
| "Async traits are now dyn-compatible." | Not in 1.100.1: E0038 "because method `load` is `async`" ✅[^lab] ✅[^tr]. |
| "`Box<dyn AsyncFn()>` stores an async callback." | E0038 ✅[^lab] ✅[^tr]. |
| "An impl may freely return a concrete type for `-> impl Trait`." | Allowed, with the `refining_impl_trait` warning, because it widens the public API ✅[^b175] ✅[^lab]. |
| "`|x| async { .. }` is the same as `async |x| { .. }`." | Not when the body borrows captures or a borrowed argument: the first fails, the second compiles ✅[^lab] ✅[^r185]. |

**Choosing a signature** (analysis, ours, from §3): an application-internal trait used only generically can keep `async fn`. A public trait whose futures may be spawned should declare `-> impl Future + Send` (or offer both variants). A trait that must be stored as `dyn` needs boxed futures, paying one allocation per call (none for a zero-sized future) ✅[^t203]. Settled on 2026-12-04 by the T-203 re-run (§3.4): the clause was marked unverified.

## References
- `research/rust/async-traits-2026-12-04/` — 16 programs and the std-only executor (`src/`), `run.sh`, `README.md` (commands, sources, what was not run) and raw outputs (`out/`); Windows 11 Pro 10.0.26300 x64 native, `rustc 1.100.1 (20ddd0171 2026-11-25)`, `cargo 1.100.1 (3acc79c0c 2026-11-05)`, edition 2024, 2026-12-04. [^lab]
- `research/rust/async-traits-2026-12-04/t203-rerun/` — the T-203 re-run on the same machine and toolchain, 2026-12-04, `README.md` (what each line shows) and raw outputs: allocation counts (`out/b01_alloc_per_call.debug.txt:8–14`, `out/b01_alloc_per_call.release.txt:5–14`) and the `-O` assembly (`out/b01_alloc_per_call.release.asm-extract.txt`; `.s` lines 1737–1781, 2053–2098, 2297–2300, 2357–2359); the borrow of `self` (`out/b02_future_borrows_self.debug.txt:2–12`, `out/b03_future_borrows_self_unused.debug.txt:2–12`, `out/b04_future_self_kept.debug.txt:2–5`); `Send` of a closure's future (`out/b05_closure_rc_across_await.debug.txt:2–22`, `out/b06_closure_rc_dropped_before_await.debug.txt:2–5`, `out/b07_closure_captures_rc.debug.txt:2–12`); `BoxFuture` without `Send` (`out/b08_boxfuture_without_send.debug.txt:2–20`, `out/b09_boxfuture_without_send_no_spawn.debug.txt:2–6`). [^t203]
- `research/rust/async-traits-2026-12-04/t206-rerun/` — the T-206 re-run on the same machine and toolchain, 2026-12-04, `README.md` and raw outputs: `src/g01_boxed_dyn_fn_callback.rs`, the boxed callbacks (`out/g01_boxed_dyn_fn_callback.debug.txt:2–10`, `out/g01_boxed_dyn_fn_callback.release.txt:12–20`), and `a13` again, E0038 (`out/a13_asyncfn_dyn.debug.txt:2–12`). [^t206]
- [The Rust Reference: Traits, dyn compatibility](https://doc.rust-lang.org/reference/items/traits.html#dyn-compatibility) — Rust project, living, retrieved 2026-12-04. Rank 1. Backs: §2, §3.4, §3.5, §5, §6. [^tr]
- [The Rust Reference: Impl trait](https://doc.rust-lang.org/reference/types/impl-trait.html) — Rust project, living, retrieved 2026-12-04. Rank 1. Backs: §3.1. [^it]
- [Announcing `async fn` and return-position `impl Trait` in traits](https://blog.rust-lang.org/2023/12/21/async-fn-rpit-in-traits/) — Tyler Mandry for the Async Working Group, 2023, retrieved 2026-12-04. Rank 1. Backs: §2, §3.1–3.4, §5, §6. [^b175]
- [Announcing Rust 1.85.0](https://blog.rust-lang.org/2025/02/20/Rust-1.85.0/) — The Rust Release Team, 2025, retrieved 2026-12-04. Rank 1. Backs: §3.5, §5, §6. [^r185]
- [Asynchronous Programming in Rust: Introduction](https://rust-lang.github.io/async-book/) — Rust Async Working Group, living, retrieved 2026-12-04. Rank 1. Backs: §1. [^ab]
- [Asynchronous Programming in Rust: More async/await topics](https://rust-lang.github.io/async-book/part-guide/more-async-await.html) — Rust Async Working Group, living (draft outline), retrieved 2026-12-04. Rank 1. Backs: §1, §3.2. [^abm]
- [Async trait methods (async-trait README at 0.1.92)](https://github.com/dtolnay/async-trait/blob/0.1.92/README.md) — David Tolnay, 2026 (tag 0.1.92, the latest release, published 2026-08-08), read 2026-12-04. Rank 1. Backs (the crate's own repository): §3.4: the expansion to `Pin<Box<dyn Future<Output = ()> + Send + 'async_trait>>` with `Box::pin(async move { … })` (lines 121–137) and `#[async_trait(?Send)]` (lines 146–148). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/rust-1-async-trait-expansion.txt`. [^asynctrait]

## Related
- `rust/async/async-traits-and-async-closures.md` — the concept doc synthesized from this dive.
- `rust/traits-and-generics/advanced-traits-and-type-system.md` — `impl Trait` and `async fn` in traits among the other trait features (tokio 1.54.1 run of the `Send` problem).
- `rust/traits-and-generics/trait-objects-and-dynamic-dispatch.md` — vtables and dyn compatibility in general.
- `rust/async/futures-and-async-await.md` — `Future`, `poll`, wakers and a `block_on` like `exec.rs`.
- `rust/async/tokio-runtime-tasks-and-cancellation.md` — `tokio::spawn` and its `Send + 'static` bounds.
- `rust/closures-and-iterators/` — closure capture and the `Fn*` traits.
