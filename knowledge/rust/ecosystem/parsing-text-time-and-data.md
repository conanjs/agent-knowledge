---
schema: knowledge-doc/v1
type: concept
topic: rust/ecosystem
status: verified
applies-to: ["Rust 1.100.0 (edition 2024)", "Lab versions (built and run, Windows 11 x64, 2026-12-12): regex 1.13.2, winnow 1.0.5, nom 8.0.0, jiff 0.2.46, chrono 0.4.45, time 0.3.55, bytes 1.12.2, rkyv 0.8.18 (bytecheck 0.8.3), uuid 1.29.3, url 2.5.9, itertools 0.15.0", "Latest on docs.rs on 2026-12-12 where newer than the lab: jiff 1.1.1, chrono 0.4.46 (marked deprecated); docs only: polars 0.55.2"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, ecosystem, regex, winnow, nom, jiff, chrono, time, bytes, rkyv, polars, uuid, url, itertools]
ranked-sources: true
---

# Parsing, text, time, buffers and data crates

## Summary
**TL;DR:** Because Rust's standard library stays intentionally lean, everyday text, parsing, time, buffer and data workloads rely on a well-established crate set. `regex` guarantees worst-case `O(m · n)` search time, so it does not backtrack catastrophically (ReDoS) ✅[^regex] (one lab observation: `a?^25 a^25` matched in 629 µs ✅[^lab]); `winnow` and `nom` compose zero-copy parsers over `&str`/`&[u8]` ✅[^winnow] ✅[^nom] ✅[^lab]; `jiff` brings Temporal-inspired timezone and DST-safe calendar arithmetic alongside `chrono` (whose 0.4.46 docs now mark it deprecated) and `time` ✅[^jiff] ✅[^chrono] ✅[^time] ✅[^lab]; `bytes` shares zero-copy slices across network buffers ✅[^bytes] ✅[^lab]; `rkyv` validates and reads archived bytes with zero deserialization copies ✅[^rkyv]; `polars` runs vectorized Arrow DataFrame queries lazily ✅[^polars]; and `uuid`, `url` and `itertools` fill the remaining daily gaps ✅[^uuid] ✅[^url] ✅[^itertools] ✅[^lab].
**Versions:** the lab versions in `applies-to` were built and run; `polars` is described from its docs only, and `jiff` (1.1.1) and `chrono` (0.4.46) have newer releases than the lab's.
**Use this when:** you match text with regexes, write a custom binary or DSL parser, handle timezones/DST, slice network frames without copying, generate database UUIDs, parse URLs, or process large tabular/archived datasets.
**Not this doc:** `serde` and `serde_json` → [serde-data-model.md](serde-data-model.md); `std::fmt` and `FromStr` → `rust/data-modeling/formatting-and-parsing.md`; `String`, `&str` and UTF-8 → `rust/collections/strings-and-utf-8.md`.

## Problem
Compiling a `Regex` inside a loop destroys throughput. Parsing structured protocols by ad hoc `.split()` chains misses edge cases and allocates intermediate `String`s. Naive date arithmetic breaks silently across Daylight Saving Time (DST) gaps and overlaps. Using random `Uuid::new_v4()` as a clustered B-tree primary key fragments database indexes, and cloning `Vec<u8>` slices while framing TCP streams multiplies heap traffic.

## Mental model
**Analogy:** `regex` is a conveyor-belt scanner that never backs up to retry an earlier position, so its work is bounded by pattern size times input length (`O(m · n)` worst case). `winnow`/`nom` are snap-together Lego sieves that advance a cursor over the original input slice without copying it. `bytes::Bytes` is a shared photo negative where two viewers hold non-overlapping cardboard frames over the same backing memory. `rkyv` is vacuum-packed furniture you can sit on straight out of the shipping crate after `bytecheck` confirms the frame is intact.

**Artifact:** eight cached ecosystem crates run offline in `rust_ecosystem_lab` (`src/bin/parsing_time_data.rs`, Rust 1.100.0) ✅[^lab]:
```console
regex captures: level=WARN msg=disk at 92%
regex set matches: [1, 2]
regex adversarial a?^25a^25: matched=true elapsed_us=629
winnow parsed: key=region val=ap-southeast-1 remaining=" rest" zero_copy=true
jiff ny=2026-03-08T01:30:00-05:00[America/New_York] +1h=2026-03-08T03:30:00-04:00[America/New_York] gap_resolved=2026-03-08T03:30:00-04:00[America/New_York]
chrono utc=2026-03-08 06:30:00 UTC
bytes head="HEADER:" tail="PAYLOAD" contiguous_same_alloc=true
uuid v4_ver=4 v7_ver=7 v7_ordered=true
url host=Some("api.example.com") joined=https://api.example.com/health query=[("page", "2")]
itertools unique_join="3, 1, 2" izip=[("a", 10), ("b", 20)]
```

## How it works

### 1. Regular expressions (`regex`)
- Guarantees worst-case `O(m * n)` time for a search (`m` = pattern size, `n` = haystack length; iterating all matches with `find_iter`/`captures_iter` is `O(m * n²)` in the worst case), so untrusted haystacks cannot trigger catastrophic backtracking (ReDoS); untrusted patterns are supported only with size limits ✅[^regex]. The price is that look-around and backreferences are not supported ✅[^regex]; `Regex::new` rejected `foo(?=bar)`, `(?<=x)y` and `(a)\1` with `look-around, including look-ahead and look-behind, is not supported` and `backreferences are not supported` ✅[^lab].
- Always compile static patterns once in `std::sync::LazyLock<Regex>` rather than inside hot loops ✅[^regex] ✅[^lab]. Use `RegexSet` to test many patterns in a single pass over the text ✅[^regex] ✅[^lab].

### 2. Parser combinators (`winnow` and `nom`)
- Both build zero-copy text and binary parsers from small composable functions (`separated_pair`, `delimited`, `alt`, `take_while`) ✅[^winnow] ✅[^nom].
- **`winnow`** (forked from and evolving beyond `nom`) takes `&mut Input` (`fn parse(input: &mut &str) -> ModalResult<Out>`) so combinators mutate the stream cursor in place, supporting rich error context and streaming without threading `(remaining, output)` tuples manually ✅[^winnow] ✅[^lab].
- **`nom`** keeps the classic functional signature `fn parser(input: I) -> IResult<I, O, E>`, and every nom parser implements the `Parser` trait ✅[^nom].

### 3. Date and time (`jiff`, `chrono` and `time`)
- **`jiff`** (inspired by TC39 Temporal): separates `Timestamp` (UTC instant), `civil::DateTime` (wall-clock without timezone) and a zoned datetime (instant + IANA timezone; `Zoned` in the lab's 0.2.46), reads the system's IANA Time Zone Database (with an embedded copy as fallback), and resolves DST gaps and folds with `Disambiguation::Compatible` by default, so calendar `Span` arithmetic is explicit ✅[^jiff] ✅[^lab].
- **`chrono`**: the long-standing Rust datetime crate behind many older APIs and database integrations (`DateTime<Utc>`, `NaiveDateTime`), pairing with `chrono-tz` for IANA zones ✅[^chrono] ✅[^lab]. As of 0.4.46 (2026-12-12) its docs say chrono is deprecated and no longer maintained, that `chrono-tz` will no longer receive time zone database updates, and recommend migrating to `jiff` or `time` ✅[^chrono].
- **`time`**: lightweight and strict (`OffsetDateTime`, `PrimitiveDateTime`); reading the local UTC offset needs the `local-offset` feature, and `OffsetDateTime::now_local()` returns `Err(IndeterminateOffset)` when the offset cannot be determined ✅[^time].

### 4. Buffers, zero-copy archiving and DataFrames (`bytes`, `rkyv`, `polars`)
- **`bytes`:** `Bytes` (immutable, `Arc`-backed) and `BytesMut` (mutable buffer) allow `split_to` and `freeze` to hand off sub-slices of the exact same heap allocation without copying — foundational to `tokio`, `hyper` and `tonic` ✅[^bytes] ✅[^lab].
- **`rkyv`:** serializes structs into an **archived** representation (`#[derive(Archive, Serialize, Deserialize)]`) readable directly from a `&[u8]` buffer with zero allocations; `rkyv::access` runs `bytecheck` validation first so untrusted byte buffers cannot cause undefined behavior ✅[^rkyv].
- **`polars`:** DataFrame library based on Apache Arrow's memory model that runs expressions in parallel ✅[^polars]; building queries through `LazyFrame` lets the optimizer apply predicate pushdown (filters at scan level) and projection pushdown (only needed columns) before `.collect()` materializes results ✅[^polars-opt].

### 5. Everyday utilities (`uuid`, `url`, `itertools`)
- **`uuid`:** `Uuid::new_v4()` creates random 128-bit IDs, while `Uuid::now_v7()` (RFC 9562) embeds a millisecond Unix timestamp prefix so generated IDs sort chronologically and preserve B-tree index locality in SQL databases ✅[^uuid] ✅[^lab].
- **`url`:** implements the WHATWG URL Standard (`Url::parse`, relative `.join()`, `.query_pairs()`, IDNA host handling) ✅[^url] ✅[^lab].
- **`itertools`:** extends `std::iter::Iterator` with adapters not in std (`.unique()`, `.join()`, `.chunks()`, `.sorted()`, `izip!`) ✅[^itertools] ✅[^lab].

## Worked example
Key verified measurements from `src/bin/parsing_time_data.rs` (Rust 1.100.0, Windows 11 x64, offline) ✅[^lab]:
- **Adversarial pattern (`regex 1.13.2`):** compiling and matching `a?^25 a^25` against 25 `a`s (an input that stalls backtracking engines) finished in **629 µs** (`matched=true`). This is a single timing at one size: it is an observation, not evidence of linear time, which rests on the crate's documented `O(m * n)` guarantee ✅[^regex].
- **Zero-copy parsing (`winnow 1.0.5`):** parsing `"region=ap-southeast-1 rest"` returned `("region", "ap-southeast-1")`, advanced the cursor to `" rest"`, and `k.as_ptr() == src.as_ptr()` confirmed zero heap allocation.
- **DST arithmetic (`jiff 0.2.46`):** converting `2026-03-08T06:30:00Z` to `America/New_York` gave `01:30-05:00`; adding `1.hour()` produced `03:30-04:00` across the spring-forward transition; and resolving the nonexistent civil time `02:30` deterministically resolved to `03:30-04:00`.
- **Zero-copy buffer split (`bytes 1.12.2`):** `buf.split_to(7).freeze()` followed by `buf.freeze()` produced `"HEADER:"` and `"PAYLOAD"` 7 bytes apart inside the same allocation (`contiguous_same_alloc=true`).
- **Zero-copy archiving + validation (`rkyv 0.8.18` + `bytecheck 0.8.3` in `extra_ecosystem.rs`):** serializing `Record { id: 7, name: "alpha", active: true }` produced 16 bytes; `rkyv::access` read `archived_id=7`, `archived_name="alpha"` directly from the buffer, and rejected a 4-byte truncated copy (`truncated_rejected=true`) ✅[^lab].
- **Functional combinators (`nom 8.0.0`) & strict time (`time 0.3.55`):** `nom_parse_kv("env=prod rest")` returned `("env", "prod")` zero-copy (`k.as_ptr() == src.as_ptr()`), and `OffsetDateTime::parse("2026-12-12T07:30:00+07:00", &Rfc3339)` parsed `utc_offset=+07:00:00` (`unix_ts=1797035400`) ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Putting `Regex::new(…)` inside a function called per request | Severe CPU overhead compiling the automaton repeatedly | Automaton construction is much slower than matching; hoist into `LazyLock<Regex>` ✅[^regex] |
| Writing a lookahead `(?=…)` or backreference `\1` in `regex` | `Regex::new` returns an error (`look-around, including look-ahead and look-behind, is not supported`; `backreferences are not supported`) ✅[^lab] | The crate does not support them, which is what keeps its `O(m * n)` guarantee ✅[^regex] |
| Using `rkyv::access_unchecked` on untrusted network or disk bytes | Potential undefined behavior on malformed or misaligned buffers | Always validate untrusted inputs via `rkyv::access` (`bytecheck`) and ensure buffer alignment ✅[^rkyv] |
| Calling `OffsetDateTime::now_local()` in `time` | Returns `Err(IndeterminateOffset)` when the system's UTC offset cannot be determined | The method is behind the `local-offset` feature and reports failure instead of guessing ✅[^time] |
| Splitting `BytesMut` into many small `Bytes` slices and holding one tiny slice forever | The entire original backing allocation stays alive until the last `Bytes` drops | `Bytes` slices share one reference-counted backing buffer ✅[^bytes] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `regex` vs `winnow`/`nom` | `regex`: concise pattern matching in linear time ✅[^regex]; `winnow`/`nom`: nested/recursive grammars and binary protocols ✅[^winnow] ✅[^nom] | `regex` cannot parse nested grammars; combinators take more code for simple matches |
| `jiff` vs `chrono` vs `time` | `jiff`: Temporal-inspired DST/TZ handling ✅[^jiff]; `chrono`: long-standing crate interop, but deprecated and unmaintained as of 0.4.46 ✅[^chrono]; `time`: smaller, strict API ✅[^time] | Older ecosystem crates often expose `chrono` feature gates before `jiff` |
| `rkyv` vs `serde` | `rkyv`: zero-copy instant reads for large trusted/validated blobs ✅[^rkyv] | Binary format tied to Rust type layout/schema evolution; `serde` wins for JSON/interop |
| `polars` `LazyFrame` vs eager `DataFrame` | Query optimizer pushes filters/projections down before execution ✅[^polars-opt] | Errors surface at `.collect()` rather than step-by-step |

## Takeaways
- Compile static `Regex` patterns once in `std::sync::LazyLock<Regex>` and use `RegexSet` for multi-pattern scans ✅[^regex] ✅[^lab]. [rule-candidate]
- Reach for `winnow` (or `nom`) over nested regexes or `.split()` chains when parsing structured text or binary formats without allocations ✅[^winnow] ✅[^lab].
- Prefer `jiff` for timezone/DST-sensitive business logic, `Uuid::now_v7()` over `v4` for B-tree database keys, and `bytes::Bytes` for zero-copy network framing ✅[^jiff] ✅[^uuid] ✅[^bytes] ✅[^lab]. [rule-candidate]
- Always validate untrusted `rkyv` buffers with `bytecheck` (`rkyv::access`), and use `polars` `LazyFrame` for multi-step tabular pipelines ✅[^rkyv] ✅[^polars]. [rule-candidate]

## Verification status
- Verified: 75 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `src/bin/parsing_time_data.rs`, `src/bin/extra_ecosystem.rs` and captured outputs (`out/parsing_time_data.txt`, `out/extra_ecosystem.txt`; the look-around check `src/bin/regex_syntax_check.rs` → `out/regex_syntax_check.txt` ran on 2026-12-12 with rustc 1.100.1 and the same lock file), run on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.0, `regex 1.13.2`, `winnow 1.0.5`, `nom 8.0.0`, `jiff 0.2.46`, `chrono 0.4.45`, `time 0.3.55`, `bytes 1.12.2`, `rkyv 0.8.18` (`bytecheck 0.8.3`), `uuid 1.29.3`, `url 2.5.9` and `itertools 0.15.0`. Programs and outputs: [`research/rust/rust-ecosystem-2026-12-12/`](../../../research/rust/rust-ecosystem-2026-12-12/README.md). [^lab]
- [regex](https://docs.rs/regex/) — docs.rs (1.13.2 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §1, Edge cases, Trade-offs, Takeaways. [^regex]
- [winnow](https://docs.rs/winnow/) — docs.rs (1.0.5 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §2, Trade-offs, Takeaways. [^winnow]
- [nom](https://docs.rs/nom/) — docs.rs (8.0.0 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §2, Trade-offs. [^nom]
- [jiff](https://docs.rs/jiff/) — docs.rs (1.1.1 on 2026-12-12; the lab built 0.2.46), living. Rank 1. Backs: Summary, How it works §3, Trade-offs, Takeaways. [^jiff]
- [chrono](https://docs.rs/chrono/) — docs.rs (0.4.46 on 2026-12-12; the lab built 0.4.45), living. Rank 1. Backs: Summary, How it works §3, Trade-offs (types, `chrono-tz`, deprecation notice). [^chrono]
- [time](https://docs.rs/time/) — docs.rs (0.3.55 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §3, Edge cases, Trade-offs. [^time]
- [bytes](https://docs.rs/bytes/) — docs.rs (1.12.2 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §4, Edge cases, Takeaways. [^bytes]
- [rkyv](https://docs.rs/rkyv/) — docs.rs (0.8.18 on 2026-12-12, the lab version; bytecheck 0.8.3), living. Rank 1. Backs: Summary, How it works §4, Edge cases, Trade-offs, Takeaways. [^rkyv]
- [polars](https://docs.rs/polars/) — docs.rs (0.55.2 on 2026-12-12, docs only), living. Rank 1. Backs: Summary, How it works §4, Takeaways. [^polars]
- [Optimizations](https://docs.pola.rs/user-guide/lazy/optimizations/) — Polars user guide, Polars project, living. Rank 1. Backs: How it works §4, Trade-offs (predicate and projection pushdown in the lazy API). [^polars-opt]
- [uuid](https://docs.rs/uuid/) — docs.rs (1.29.3 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §5, Takeaways. [^uuid]
- [url](https://docs.rs/url/) — docs.rs (2.5.9 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §5. [^url]
- [itertools](https://docs.rs/itertools/) — docs.rs (0.15.0 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §5. [^itertools]

## Related
- [serde-data-model.md](serde-data-model.md) — general-purpose serialization with `serde` and `serde_json`.
- `rust/data-modeling/formatting-and-parsing.md` — `std::fmt` and `FromStr` parsing without external crates.
- `rust/collections/strings-and-utf-8.md` — UTF-8 text fundamentals in `std`.
- [crate-landscape-reference.md](crate-landscape-reference.md) — full Rust crate selection catalog.
