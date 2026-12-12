---
schema: knowledge-doc/v1
type: concept
topic: rust/ecosystem
status: verified
applies-to: ["Rust 1.100.0 (edition 2024)", "regex 1.13.2, winnow 1.0.5, nom 8.0.0, jiff 0.2.46, chrono 0.4.45, time 0.3.55, bytes 1.12.2, rkyv 0.8.18 (bytecheck 0.8.3), uuid 1.29.3, url 2.5.9, itertools 0.15.0 (Windows 11 x64 native lab of 2026-12-12)", "polars as documented on docs.rs on 2026-12-12"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, ecosystem, regex, winnow, nom, jiff, chrono, time, bytes, rkyv, polars, uuid, url, itertools]
ranked-sources: true
---

# Parsing, text, time, buffers and data crates

## Summary
**TL;DR:** Because Rust's standard library stays intentionally lean, everyday text, parsing, time, buffer and data workloads rely on a well-established crate set. `regex` guarantees linear-time matching (immune to ReDoS; `a?^25 a^25` matched in 629 µs in the lab) ✅[^regex] ✅[^lab]; `winnow` and `nom` compose zero-copy parsers over `&str`/`&[u8]` ✅[^winnow] ✅[^nom] ✅[^lab]; `jiff` brings Temporal-inspired timezone and DST-safe calendar arithmetic alongside `chrono` and `time` ✅[^jiff] ✅[^chrono] ✅[^time] ✅[^lab]; `bytes` shares zero-copy slices across network buffers ✅[^bytes] ✅[^lab]; `rkyv` validates and reads archived bytes with zero deserialization copies ✅[^rkyv]; `polars` runs vectorized Arrow DataFrame queries lazily ✅[^polars]; and `uuid`, `url` and `itertools` fill the remaining daily gaps ✅[^uuid] ✅[^url] ✅[^itertools] ✅[^lab].
**Use this when:** you match text with regexes, write a custom binary or DSL parser, handle timezones/DST, slice network frames without copying, generate database UUIDs, parse URLs, or process large tabular/archived datasets.
**Not this doc:** `serde` and `serde_json` → [serde-data-model.md](serde-data-model.md); `std::fmt` and `FromStr` → `rust/data-modeling/formatting-and-parsing.md`; `String`, `&str` and UTF-8 → `rust/collections/strings-and-utf-8.md`.

## Problem
Compiling a `Regex` inside a loop destroys throughput. Parsing structured protocols by ad hoc `.split()` chains misses edge cases and allocates intermediate `String`s. Naive date arithmetic breaks silently across Daylight Saving Time (DST) gaps and overlaps. Using random `Uuid::new_v4()` as a clustered B-tree primary key fragments database indexes, and cloning `Vec<u8>` slices while framing TCP streams multiplies heap traffic.

## Mental model
**Analogy:** `regex` is a conveyor-belt scanner that inspects each byte once without ever backing up (`O(m · n)` worst case). `winnow`/`nom` are snap-together Lego sieves that advance a cursor over the original input slice without copying it. `bytes::Bytes` is a shared photo negative where two viewers hold non-overlapping cardboard frames over the same backing memory. `rkyv` is vacuum-packed furniture you can sit on straight out of the shipping crate after `bytecheck` confirms the frame is intact.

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
- Uses finite automata (Thompson NFA / lazy DFA), guaranteeing linear worst-case matching time proportional to pattern size times input length — immune to catastrophic backtracking (ReDoS), at the deliberate cost of omitting backreferences and look-around ✅[^regex].
- Always compile static patterns once in `std::sync::LazyLock<Regex>` rather than inside hot loops ✅[^regex] ✅[^lab]. Use `RegexSet` to test many patterns in a single pass over the text ✅[^regex] ✅[^lab].

### 2. Parser combinators (`winnow` and `nom`)
- Both build zero-copy text and binary parsers from small composable functions (`separated_pair`, `delimited`, `alt`, `take_while`) ✅[^winnow] ✅[^nom].
- **`winnow`** (forked from and evolving beyond `nom`) takes `&mut Input` (`fn parse(input: &mut &str) -> ModalResult<Out>`) so combinators mutate the stream cursor in place, supporting rich error context and streaming without threading `(remaining, output)` tuples manually ✅[^winnow] ✅[^lab].
- **`nom`** keeps the classic functional signature `Fn(I) -> IResult<I, O, E>` (with `nom 8` introducing the `Parser` trait for ergonomics) and has broad existing ecosystem examples ✅[^nom].

### 3. Date and time (`jiff`, `chrono` and `time`)
- **`jiff`** (TC39 Temporal-inspired): separates `Timestamp` (UTC instant), `civil::DateTime` (wall-clock without timezone) and `Zoned` (instant + IANA timezone), bundling/loading IANA TZDB so DST gaps, overlaps and calendar `Span` arithmetic are explicit and safe by default ✅[^jiff] ✅[^lab].
- **`chrono`**: the most widely integrated Rust datetime crate across older APIs and database crates (`DateTime<Utc>`, `NaiveDateTime`), pairing with `chrono-tz` for IANA zones ✅[^chrono] ✅[^lab].
- **`time`**: lightweight and strict (`OffsetDateTime`, `PrimitiveDateTime`), refusing unsafe Unix `localtime_r` calls in multithreaded processes by default unless soundness preconditions hold ✅[^time].

### 4. Buffers, zero-copy archiving and DataFrames (`bytes`, `rkyv`, `polars`)
- **`bytes`:** `Bytes` (immutable, `Arc`-backed) and `BytesMut` (mutable buffer) allow `split_to` and `freeze` to hand off sub-slices of the exact same heap allocation without copying — foundational to `tokio`, `hyper` and `tonic` ✅[^bytes] ✅[^lab].
- **`rkyv`:** serializes structs into an **archived** representation (`#[derive(Archive, Serialize, Deserialize)]`) readable directly from a `&[u8]` buffer with zero allocations; `rkyv::access` runs `bytecheck` validation first so untrusted byte buffers cannot cause undefined behavior ✅[^rkyv].
- **`polars`:** columnar DataFrame engine built on Apache Arrow; building queries through `LazyFrame` enables predicate pushdown, projection pushdown and multi-threaded execution before `.collect()` materializes results ✅[^polars].

### 5. Everyday utilities (`uuid`, `url`, `itertools`)
- **`uuid`:** `Uuid::new_v4()` creates random 128-bit IDs, while `Uuid::now_v7()` (RFC 9562) embeds a millisecond Unix timestamp prefix so generated IDs sort chronologically and preserve B-tree index locality in SQL databases ✅[^uuid] ✅[^lab].
- **`url`:** implements the WHATWG URL Standard (`Url::parse`, relative `.join()`, `.query_pairs()`, IDNA host handling) ✅[^url] ✅[^lab].
- **`itertools`:** extends `std::iter::Iterator` with adapters not in std (`.unique()`, `.join()`, `.chunks()`, `.sorted()`, `izip!`) ✅[^itertools] ✅[^lab].

## Worked example
Key verified measurements from `src/bin/parsing_time_data.rs` (Rust 1.100.0, Windows 11 x64, offline) ✅[^lab]:
- **ReDoS resistance (`regex 1.13.2`):** compiling and matching `a?^25 a^25` against 25 `a`s (an input that stalls backtracking engines) finished in **629 µs** (`matched=true`).
- **Zero-copy parsing (`winnow 1.0.5`):** parsing `"region=ap-southeast-1 rest"` returned `("region", "ap-southeast-1")`, advanced the cursor to `" rest"`, and `k.as_ptr() == src.as_ptr()` confirmed zero heap allocation.
- **DST arithmetic (`jiff 0.2.46`):** converting `2026-03-08T06:30:00Z` to `America/New_York` gave `01:30-05:00`; adding `1.hour()` produced `03:30-04:00` across the spring-forward transition; and resolving the nonexistent civil time `02:30` deterministically resolved to `03:30-04:00`.
- **Zero-copy buffer split (`bytes 1.12.2`):** `buf.split_to(7).freeze()` followed by `buf.freeze()` produced `"HEADER:"` and `"PAYLOAD"` 7 bytes apart inside the same allocation (`contiguous_same_alloc=true`).
- **Zero-copy archiving + validation (`rkyv 0.8.18` + `bytecheck 0.8.3` in `extra_ecosystem.rs`):** serializing `Record { id: 7, name: "alpha", active: true }` produced 16 bytes; `rkyv::access` read `archived_id=7`, `archived_name="alpha"` directly from the buffer, and rejected a 4-byte truncated copy (`truncated_rejected=true`) ✅[^lab].
- **Functional combinators (`nom 8.0.0`) & strict time (`time 0.3.55`):** `nom_parse_kv("env=prod rest")` returned `("env", "prod")` zero-copy (`k.as_ptr() == src.as_ptr()`), and `OffsetDateTime::parse("2026-12-12T07:30:00+07:00", &Rfc3339)` parsed `utc_offset=+07:00:00` (`unix_ts=1797035400`) ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Putting `Regex::new(…)` inside a function called per request | Severe CPU overhead compiling the automaton repeatedly | Automaton construction is much slower than matching; hoist into `LazyLock<Regex>` ✅[^regex] |
| Writing a lookahead `(?=…)` or backreference `\1` in `regex` | `Regex::new` returns a syntax error | Omitted deliberately to preserve linear-time ReDoS safety (use `fancy-regex` only on trusted input) ✅[^regex] |
| Using `rkyv::access_unchecked` on untrusted network or disk bytes | Potential undefined behavior on malformed or misaligned buffers | Always validate untrusted inputs via `rkyv::access` (`bytecheck`) and ensure buffer alignment ✅[^rkyv] |
| Calling `OffsetDateTime::now_local()` in `time` on multithreaded Unix | Returns `Err(IndeterminateOffset)` | `time` refuses calling non-thread-safe `getenv`/TZ routines when multiple threads exist ✅[^time] |
| Splitting `BytesMut` into many small `Bytes` slices and holding one tiny slice forever | The entire original backing allocation stays alive until the last `Bytes` drops | `Bytes` slices share one reference-counted backing buffer ✅[^bytes] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `regex` vs `winnow`/`nom` | `regex`: concise pattern matching in linear time ✅[^regex]; `winnow`/`nom`: nested/recursive grammars and binary protocols ✅[^winnow] ✅[^nom] | `regex` cannot parse nested grammars; combinators take more code for simple matches |
| `jiff` vs `chrono` vs `time` | `jiff`: Temporal-grade DST/TZ ergonomics ✅[^jiff]; `chrono`: broadest crate interop ✅[^chrono]; `time`: minimal footprint ✅[^time] | Older ecosystem crates often expose `chrono` feature gates before `jiff` |
| `rkyv` vs `serde` | `rkyv`: zero-copy instant reads for large trusted/validated blobs ✅[^rkyv] | Binary format tied to Rust type layout/schema evolution; `serde` wins for JSON/interop |
| `polars` `LazyFrame` vs eager `DataFrame` | Query optimizer pushes filters/projections down before execution ✅[^polars] | Errors surface at `.collect()` rather than step-by-step |

## Takeaways
- Compile static `Regex` patterns once in `std::sync::LazyLock<Regex>` and use `RegexSet` for multi-pattern scans ✅[^regex] ✅[^lab]. [rule-candidate]
- Reach for `winnow` (or `nom`) over nested regexes or `.split()` chains when parsing structured text or binary formats without allocations ✅[^winnow] ✅[^lab].
- Prefer `jiff` for timezone/DST-sensitive business logic, `Uuid::now_v7()` over `v4` for B-tree database keys, and `bytes::Bytes` for zero-copy network framing ✅[^jiff] ✅[^uuid] ✅[^bytes] ✅[^lab]. [rule-candidate]
- Always validate untrusted `rkyv` buffers with `bytecheck` (`rkyv::access`), and use `polars` `LazyFrame` for multi-step tabular pipelines ✅[^rkyv] ✅[^polars]. [rule-candidate]

## Verification status
- Verified: 69 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `src/bin/parsing_time_data.rs`, `src/bin/extra_ecosystem.rs` and captured outputs (`out/parsing_time_data.txt`, `out/extra_ecosystem.txt`), run on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.0, `regex 1.13.2`, `winnow 1.0.5`, `nom 8.0.0`, `jiff 0.2.46`, `chrono 0.4.45`, `time 0.3.55`, `bytes 1.12.2`, `rkyv 0.8.18` (`bytecheck 0.8.3`), `uuid 1.29.3`, `url 2.5.9` and `itertools 0.15.0`. Programs and outputs: [`research/rust/rust-ecosystem-2026-12-12/`](../../../research/rust/rust-ecosystem-2026-12-12/README.md). [^lab]
- [regex](https://docs.rs/regex/) — docs.rs, living. Rank 1. Backs: Summary, How it works §1, Edge cases, Trade-offs, Takeaways. [^regex]
- [winnow](https://docs.rs/winnow/) — docs.rs, living. Rank 1. Backs: Summary, How it works §2, Trade-offs, Takeaways. [^winnow]
- [nom](https://docs.rs/nom/) — docs.rs, living. Rank 1. Backs: Summary, How it works §2, Trade-offs. [^nom]
- [jiff](https://docs.rs/jiff/) — docs.rs, living. Rank 1. Backs: Summary, How it works §3, Trade-offs, Takeaways. [^jiff]
- [chrono](https://docs.rs/chrono/) — docs.rs, living. Rank 1. Backs: Summary, How it works §3, Trade-offs. [^chrono]
- [time](https://docs.rs/time/) — docs.rs, living. Rank 1. Backs: Summary, How it works §3, Edge cases, Trade-offs. [^time]
- [bytes](https://docs.rs/bytes/) — docs.rs, living. Rank 1. Backs: Summary, How it works §4, Edge cases, Takeaways. [^bytes]
- [rkyv](https://docs.rs/rkyv/) — docs.rs, living. Rank 1. Backs: Summary, How it works §4, Edge cases, Trade-offs, Takeaways. [^rkyv]
- [polars](https://docs.rs/polars/) — docs.rs, living. Rank 1. Backs: Summary, How it works §4, Trade-offs, Takeaways. [^polars]
- [uuid](https://docs.rs/uuid/) — docs.rs, living. Rank 1. Backs: Summary, How it works §5, Takeaways. [^uuid]
- [url](https://docs.rs/url/) — docs.rs, living. Rank 1. Backs: Summary, How it works §5. [^url]
- [itertools](https://docs.rs/itertools/) — docs.rs, living. Rank 1. Backs: Summary, How it works §5. [^itertools]

## Related
- [serde-data-model.md](serde-data-model.md) — general-purpose serialization with `serde` and `serde_json`.
- `rust/data-modeling/formatting-and-parsing.md` — `std::fmt` and `FromStr` parsing without external crates.
- `rust/collections/strings-and-utf-8.md` — UTF-8 text fundamentals in `std`.
- [crate-landscape-reference.md](crate-landscape-reference.md) — full Rust crate selection catalog.
