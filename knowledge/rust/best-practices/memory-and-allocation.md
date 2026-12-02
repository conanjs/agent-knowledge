---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Rust 1.100.0, edition 2024, std on Linux aarch64 (lab of 2026-12-01)", "Clippy 0.1.100"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [rust, best-practices, memory, allocation, clone_from, collect, size_hint, retain, vec-macro, arc-str, box-str, large-enum-variant, sort, to_string]
derived-from: [rust/best-practices/best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Rust best practices: memory and allocation

## Summary
**TL;DR:** Nine practices about where Rust code allocates without showing it, each with an allocation count from the lab. Reusing a buffer with `clone_from` turned 100,100 allocations into 1,001 ✅[^lab], `write!` into a `String` turned 1,000 into 0 ✅[^lab], and `sort_unstable` allocated nothing where `sort` of 1,000,000 `u64` took an 8,000,000-byte buffer, as large as the slice ✅[^lab]. One common piece of advice no longer pays: `to_string()` on `&str` and `&&str` compiles to the same code as `to_owned()` ✅[^string-src].
**Use this when:** you write or review code that builds strings and collections in a loop, filters or sorts large vectors, shares strings between many owners, or defines enums with one big variant.
**Not this doc:** what a `Vec` is and how it grows → `rust/collections/vec-hashmap-and-std-collections.md`; `with_capacity` before `push`, counting allocations, `Cow`, benchmarking → `rust/performance/zero-cost-abstractions-and-optimization.md`; `Box<str>` and type sizes → `rust/unsafe/memory-layout-and-repr.md`; the lab itself → [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.1.

## Scope
Nine practices, `RB-M1` to `RB-M9`, for safe Rust on Rust 1.100.0 (edition 2024) with the default allocator on Linux aarch64 ✅[^lab]. Allocation counts come from a counting global allocator and do not depend on load; the two timings quoted (`RB-M5`, `RB-M9`) are ranges over several rounds on a loaded machine ✅[^lab]. Several mechanisms here are implementation details that std says may change, such as in-place `collect` ✅[^vec-collect] and the size of `sort`'s buffer ✅[^slice]; the **Check it** line of each note says how to re-measure.

How to read **Applies**: `always` (the better form is as clear: use it by default), `hot path` (only in code that runs per request, per element or in a loop a profile points at), `large data` (only above the size the note gives), `no gain` (measured to make no difference: do not rewrite code for it).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Allocation | One call to the memory allocator for a heap block | Renting a storage unit: paperwork each time |
| Capacity | Space a `Vec` or `String` has reserved, beyond its length | Chairs set out before the guests arrive |
| `size_hint` | An iterator's estimate of how many items remain, `(lower, Option<upper>)` | A queue sign saying "at least 10 people ahead" |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-M1` | `dst = src.clone()` inside a loop, where `dst` already holds a value | `dst.clone_from(&src)`; for `&str` into `String`, `src.clone_into(&mut dst)` | hot path | `Vec<String>` of 1,000, 100 times: 100,100 against 1,001 allocations ✅[^lab]; `clone_from` may reuse `dst`'s resources ✅[^clone] |
| `RB-M2` | `s.push_str(&format!(…))` or `s += &format!(…)` | `write!(s, …)` with `std::fmt::Write` | hot path | 1,000 against 0 allocations into a pre-sized `String` ✅[^lab]; Clippy `format_push_string` (pedantic) ✅[^clippy-lints] |
| `RB-M3` | Filtering a `Vec` into a new `Vec` | `retain`, or `into_iter().filter(…).collect()`, which reuse the buffer; `shrink_to_fit` when a small result lives long | large data | 0 allocations for both; from `iter()` 1 allocation and 14 reallocations; 0.1% kept still held 800,000 bytes ✅[^lab] |
| `RB-M4` | `collect()` from `filter`, `flat_map` over iterators, `chars()`, or another adapter whose lower bound is low | `Vec::with_capacity(n)` plus `extend` when an upper bound `n` is known | hot path | 1 allocation and 11 reallocations against 1 ✅[^lab] |
| `RB-M5` | A zero-filled buffer built with `with_capacity` plus a `push` loop or `resize` | `vec![0; n]` | large data | 256 MiB: one `alloc_zeroed` in 22 to 156 µs against 0.64 to 1.96 s for the `push` loop ✅[^lab] |
| `RB-M6` | An immutable string cloned into many owners (map keys, events, caches) | `Arc<str>` (or `Rc<str>`); `Box<str>` for a string that never grows | always | 1,000 clones: 1,001 against 1 allocation; `Arc<str>` and `Box<str>` are 16 bytes, `String` 24 ✅[^lab]; `Arc::clone` only bumps a count ✅[^arc] |
| `RB-M7` | An enum with one variant much larger than the others | Box the large payload | always | 1,028 against 16 bytes per value ✅[^lab]; Clippy `large_enum_variant` warns by default above 200 bytes ✅[^clippy-lints] |
| `RB-M8` | `sort()` on keys where equal elements need no fixed order (integers, unique keys) | `sort_unstable()`; `sort_by_cached_key` only when computing the key costs more than an allocation | large data | `sort` of 1,000,000 `u64`: one 8,000,000-byte buffer; `sort_unstable`: none ✅[^lab] ✅[^slice] |
| `RB-M9` | A review asking to replace `s.to_string()` with `s.to_owned()` on `&str`, `&&str` or `&&&str` | Keep either; avoid only `format!("{s}")` for a plain copy | no gain | Same machine code for `to_string` and `to_owned` ✅[^lab]; std specializes `ToString` for `&str` up to twelve references ✅[^string-src] |

## Lookup notes
### `RB-M1` Reuse the destination with `clone_from`
**Seen in code as:** `cache = template.clone();` or `self.buf = other.buf.clone();` in a loop or a frequently called method.
**Prefer:**
```rust
dst.clone_from(&src);        // Vec<String>, String, HashMap…: reuses dst's buffers
name_str.clone_into(&mut name); // &str into an existing String
```
**Why:** `clone_from` has the same result as assignment from `clone`, but std's collections override it to reuse the destination's allocations ✅[^clone]. **Evidence:** 100 reassignments of a 1,000-string `Vec`: 100,100 allocations with `clone`, 1,001 with `clone_from` (all of them in the first call) ✅[^lab]. **Exceptions:** a destination that is empty or much smaller than the source gains nothing. **Check it:** Clippy's `assigning_clones` (pedantic) flags `a = b.clone()` ✅[^clippy-lints].

### `RB-M2` Format into the buffer, not into a temporary
**Prefer:** `use std::fmt::Write; write!(out, "{id},")?;` **Avoid:** `out.push_str(&format!("{id},"));`
**Why:** `format!` always returns a new `String`; `write!` appends to the existing one ✅[^lab]. **Evidence:** 1,000 numbers: 1,000 allocations against 0 ✅[^lab]. **Check it:** Clippy `format_push_string` ✅[^clippy-lints]. A `format!` whose result is only one argument copied unchanged is also flagged, by `useless_format` (on by default) ✅[^lab].

### `RB-M3` Filter in place, then shrink if the result lives long
**Prefer:**
```rust
v.retain(|x| keep(x));                                    // same buffer
let mut kept: Vec<_> = v.into_iter().filter(keep).collect();  // reuses v's buffer here
kept.shrink_to_fit();                                     // only if kept is small and long-lived
```
**Why:** `retain` works in place; collecting from `vec::IntoIter` into the same element type may reuse the source allocation, which std documents as an implementation detail ✅[^vec-collect]. **Evidence:** both forms made 0 allocations, and the result kept capacity 100,000 for 33,334 items; collecting from `iter()` made 1 allocation and 14 reallocations; keeping 100 of 100,000 items held 800,000 bytes until `shrink_to_fit` released them (one `realloc`) ✅[^lab]. Changing the element type (`u64` to `u32`) got a fresh allocation ✅[^lab]. **Exceptions:** a borrowed source must be collected from `iter()`.

### `RB-M4` Give `collect` a size when the iterator cannot
**Seen in code as:** `let evens: Vec<_> = items.iter().filter(p).collect();` in a hot loop.
**Prefer:** `let mut out = Vec::with_capacity(items.len()); out.extend(items.iter().filter(p));`
**Why:** `collect` reserves from the iterator's lower bound; `filter` reports 0, so the vector grows step by step; `map` over a range and `flat_map` over fixed arrays report an exact length ✅[^lab]. **Evidence:** 10,000 items: `filter().collect()` 1 allocation and 11 reallocations; `with_capacity` plus `extend` 1; `map().collect()` 1 ✅[^lab]. **Exceptions:** an upper bound far above the real size wastes memory; prefer `RB-M3`'s `shrink_to_fit` then.

### `RB-M5` Zeroed buffers come from `vec![0; n]`
**Why:** in this build `vec![0u8; n]` made one `alloc_zeroed` call that returned in microseconds, and the cost of the memory showed up at its first full read instead ✅[^lab]. The `vec!` docs only promise that the element is cloned ✅[^vec-macro], so this is measured, not guaranteed. **Evidence:** 256 MiB: `vec![0u8; n]` 22 to 156 µs and its first full read 33 to 191 ms; `vec![1u8; n]` 36 ms to 1.1 s; a `push(0)` loop 0.64 to 1.96 s (six rounds, two runs, loaded machine) ✅[^lab]. **Exceptions:** a buffer that is immediately overwritten in full costs the same either way; the gain is for sparse use.

### `RB-M6` Share immutable strings by count, not by copy
**Prefer:** `let region: Arc<str> = Arc::from(name.as_str());` then `Arc::clone(&region)` per owner; `Box<str>` (`into_boxed_str`) for a string that is built once and kept.
**Why:** cloning an `Arc` points at the same allocation and increases a count ✅[^arc]; `Arc<str>` and `Box<str>` store pointer and length only ✅[^lab] (string sizes in general: `rust/collections/strings-and-utf-8.md`). **Evidence:** 1,000 clones into a `Vec`: 1,001 allocations for `String`, 1 for `Arc<str>`; `into_boxed_str` on a string with spare capacity cost one `realloc` to shrink it ✅[^lab]. **Exceptions:** strings that are later changed; short strings cloned rarely.

### `RB-M7` Box the big variant
**Prefer:** `enum Msg { Ping, Ack(u32), Frame(Box<[u8; 1024]>) }`
**Why:** an enum is as large as its largest variant, so every `Ping` and `Ack` in a `Vec<Msg>` pays for a `Frame` ✅[^lab]; the Performance Book gives the same advice ✅[^perf-types]. **Evidence:** 1,028 against 16 bytes; 1,000 `Ack`s: 1,028,000 against 16,000 bytes of buffer ✅[^lab]. Clippy's `large_enum_variant` (perf group, warn by default, threshold 200 bytes) flagged it ✅[^clippy-lints] ✅[^lab]. **Exceptions:** when almost every value is the large variant, boxing adds an allocation each.

### `RB-M8` Pick the sort by what it allocates
**Why:** stable `sort` allocates nothing for short slices, the slice's length for medium ones and half the length beyond that ✅[^slice]. In 1.100.0, slices of up to 20 elements are sorted by insertion with no buffer; longer ones get a buffer of `max(len - len / 2, min(len, 8_000_000 / size_of::<T>()), 48)` elements, which comes from a 4 KiB stack buffer when it fits, which is up to 512 `u64`: the whole slice up to 8 MB of data, exactly 8 MB between 8 and 16 MB, half the slice above that ✅[^sort-src]; the floor of 48 is `SMALL_SORT_GENERAL_SCRATCH_LEN` (32 + 16) ✅[^smallsort-src]. `sort_unstable` is in place ✅[^slice]. **Evidence:** `u64`: `sort` 0 heap bytes for 20 and 21 elements (sizes from 22 to 999 were not run), 8,000 for 1,000, 8,000,000 for 1,000,000 and 2,000,000, 40,000,000 for 10,000,000; `sort_unstable` 0 everywhere; `sort_by_cached_key` with a `to_string` key 1,000,001 allocations ✅[^lab]. **Exceptions:** keep `sort` when equal elements must keep their order (records sorted by one field after another).

### `RB-M9` `to_string()` on `&str` is not slower than `to_owned()`
**Why:** std 1.100.0 specializes `ToString` for `str`, `String`, `Cow<str>` and `&str` with up to twelve `&`, building the `String` directly ✅[^string-src]. **Evidence:** the assembly defines `via_to_string = via_to_owned`, one function under two names; `&&str` and `&&&str` called `malloc` and `memcpy` directly; `format!("{s}")` went through `format_inner` and took about twice as long ✅[^lab]. Clippy's `inefficient_to_string` stayed silent on `&&str` ✅[^lab]; once enabled (it is in `pedantic`, allowed by default), the lint follows `rust-version` and warns only when it is below 1.82, the version before which `&&str` still went through formatting ✅[^lab] ✅[^clippy-lints]. **Exceptions:** a user type with only `Display` still formats; write `String::from` or `to_owned` when that reads better, not for speed.

## Takeaways
- Reuse buffers in loops: `clone_from`, `write!`, `retain` and a pre-sized `extend` each removed one allocation per iteration ✅[^lab]. [rule-candidate]
- Box an enum variant that is more than a few times larger than the others ✅[^lab]. [rule-candidate]
- Use `sort_unstable` unless equal elements must keep their order ✅[^slice]. [rule-candidate]
- Do not spend review time on `to_string` against `to_owned` for strings ✅[^string-src].

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: experiments M1 to M9 in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.1, run on 2026-12-01 in `rustlab-bp:1` (Rust 1.100.0, Linux 7.2.12 aarch64, Apple M2), with a counting global allocator; scripts and raw output there. [^lab]
- [Clone::clone_from](https://doc.rust-lang.org/std/clone/trait.Clone.html#method.clone_from) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-M1`, Lookup notes. [^clone]
- [impl FromIterator for Vec: Allocation behavior](https://doc.rust-lang.org/std/vec/struct.Vec.html#impl-FromIterator%3CT%3E-for-Vec%3CT%3E) — Rust standard library 1.100.1, living. Rank 1. Backs: Scope, Lookup notes `RB-M3`. [^vec-collect]
- [vec!](https://doc.rust-lang.org/std/macro.vec.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-M5`. [^vec-macro]
- [Arc](https://doc.rust-lang.org/std/sync/struct.Arc.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-M6`, Lookup notes. [^arc]
- [Primitive type slice: sort, sort_unstable](https://doc.rust-lang.org/std/primitive.slice.html#method.sort) — Rust standard library 1.100.1, living. Rank 1. Backs: Scope, Catalog `RB-M8`, Lookup notes, Takeaways. [^slice]
- [library/core/src/slice/sort/stable/mod.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/core/src/slice/sort/stable/mod.rs) — Rust project, 2026. Rank 1. Backs: Lookup notes `RB-M8`. [^sort-src]
- [library/core/src/slice/sort/shared/smallsort.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/core/src/slice/sort/shared/smallsort.rs) — Rust project, 2026. Rank 1. Backs: Lookup notes `RB-M8`, the 48-element floor. [^smallsort-src]
- [library/alloc/src/string.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/alloc/src/string.rs) — Rust project, 2026. Rank 1. Backs: Summary, Catalog `RB-M9`, Lookup notes, Takeaways. [^string-src]
- [Clippy lints, Rust 1.100.0](https://rust-lang.github.io/rust-clippy/rust-1.100.0/index.html) — Clippy project, 2026. Rank 1. Backs: Catalog `RB-M2`, `RB-M7`, Lookup notes, `inefficient_to_string` describing the slow path as "before Rust 1.82.0" and listing it as `pedantic`, allowed by default. [^clippy-lints]
- [Type sizes](https://nnethercote.github.io/perf-book/type-sizes.html) — Nicholas Nethercote and others, The Rust Performance Book, living. Rank 3. Backs: Lookup notes `RB-M7`. [^perf-types]

## Related
- [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) — the experiments, scripts and outputs.
- `rust/performance/zero-cost-abstractions-and-optimization.md` — allocation counting, `with_capacity` before `push`, `Cow`, benchmarks.
- `rust/collections/vec-hashmap-and-std-collections.md` — `Vec` growth and capacity.
- `performance/code-review/problem-classes-language-runtimes.md` — `missing-capacity-hint` and `copy-per-iteration` as review classes.
