---
schema: knowledge-doc/v1
type: concept
topic: rust/data-modeling
status: verified
applies-to: ["Rust and Cargo 1.100.0 (edition 2024)", "Windows 11 x64 native lab of 2026-12-11, plus four rustc 1.100.1 repros of 2026-12-12", "The Rust Standard Library (std::fmt, std::str::FromStr, core::convert::TryFrom)"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, fmt, display, debug, formatter, format-args, fmt-write, io-write, fromstr, parse, tryfrom, to-string]
ranked-sources: true
---

# Formatting and parsing: `std::fmt` and `FromStr`

## Summary
**TL;DR:** Rust separates text generation (`std::fmt`) from text parsing (`std::str::FromStr`). Formatting macros (`format!`, `println!`, `write!`) all desugar through `format_args!` into a lightweight, non-allocating `fmt::Arguments<'_>` value that writes directly into a `Formatter`, a `String` (`std::fmt::Write`) or a byte stream (`std::io::Write`) ✅[^fmt-mod] ✅[^format-args] ✅[^lab]. Implementing `Display` automatically grants `ToString` via a blanket impl — implementing `ToString` manually fails with `E0119` ✅[^lab] — and manual `Display` impls silently ignore width and alignment specifiers like `{:>12}` unless they call `Formatter::pad` ✅[^formatter] ✅[^lab]. On the parsing side, `FromStr` backs `str::parse::<T>()` for owned values, while zero-copy types that borrow from the input string must implement `TryFrom<&'a str>` instead because `FromStr::from_str` has no lifetime connecting input to output ✅[^from-str] ✅[^lab].
**Use this when:** you write custom `Display` or redacted `Debug` implementations, accept formatted messages without allocating a `String`, parse structured text with `str::parse`, or wonder why `{:>12}` did not pad your custom type.
**Not this doc:** UTF-8, `String` vs `&str` and `Cow<str>` → `rust/collections/strings-and-utf-8.md`; `write!` into a `String` vs `format!` allocation benchmarks → `rust/best-practices/memory-and-allocation.md` (`RB-M2`); redacting secrets in `Debug` as a security practice → `rust/best-practices/untrusted-input-and-secrets.md` (`RB-S7`); core trait laws table → `rust/traits-and-generics/core-traits-reference.md`.

## Problem
Hand-written formatting and parsing hit five subtle traps: a custom `Display` that uses `write!(f, …)` ignores the caller's `{:>12}` width and alignment; `#[derive(Debug)]` leaks sensitive fields or dumps giant buffers; logging helpers that take `String` force heap allocations even when a log level is disabled; attempting to implement `ToString` alongside `Display` hits `E0119`; and attempting to parse a borrowing struct `Token<'a>` with `FromStr` fails because the trait's signature cannot tie `Self`'s lifetime to `&str`.

## Mental model
**Analogy:** `format_args!` is a recipe card holding references to the ingredients already on the counter, without cooking anything into a separate bowl (`format!`). `Formatter` is the plating station that knows the guest's preferences (width, padding, alignment, alternate `#` style), and `debug_struct` / `pad` are the templates that keep plating consistent. `FromStr` is the reverse factory that turns a text label into a fresh owned product, whereas `TryFrom<&'a str>` places glass dividers over the original label without copying it.

**Artifact:** formatting specifiers, redacted `Debug`, `f.pad` vs naive `write!`, `Display`/`FromStr` round-trip, and zero-allocation `format_args!` in `lab_fmt_parse` (Rust 1.100.0) ✅[^lab]:
```console
hex=0x2a HEX=0x2A bin=0b00101010 oct=0o52 exp=3.14e0
align: left=|rs      | center=|   rs   | right=|      rs| fill=|***rs***|
dynamic width/prec: |   3.142| sign=+7
compact Debug: ApiKey { id: 9, label: "ci", .. }
naive  |CODE-7|
padded |      CODE-7|
display=api.internal:8443 alt=tcp://api.internal:8443 to_string=api.internal:8443
roundtrip equal=true
fmt::Write buf="[LOG] user=ana count=3\n" cap_unchanged=true
```

## How it works

### 1. Format syntax and formatting traits
Every placeholder in `format!`, `println!`, `write!` and `format_args!` follows `{[arg]:[[fill]align][sign]['#']['0'][width]['.' precision][type]}` ✅[^fmt-mod]:

| Specifier | Trait | Example (`42u32` / `3.14159`) | Lab output ✅[^lab] |
|---|---|---|---|
| `{}` | `Display` | `{hp}` | `api.internal:8443` |
| `{:?}` / `{:#?}` | `Debug` | `{key:?}` / `{key:#?}` | compact / pretty-printed multi-line |
| `{:#x}` / `{:#X}` | `LowerHex` / `UpperHex` | `{n:#x}` / `{n:#X}` | `0x2a` / `0x2A` |
| `{:#010b}` / `{:#o}` | `Binary` / `Octal` | `{n:#010b}` / `{n:#o}` | `0b00101010` / `0o52` |
| `{:.2e}` | `LowerExp` (`UpperExp` for `E`) | `{pi:.2e}` | `3.14e0` |
| `{:<8}` / `{:^8}` / `{:>8}` / `{:*^8}` | alignment & fill | `"rs"` | `rs      ` / `   rs   ` / `      rs` / `***rs***` |
| `{pi:width$.prec$}` | dynamic width & precision | `width=8, prec=3` | `   3.142` |

The alternate flag `#` is exposed inside any trait's `fmt` method via `f.alternate()` ✅[^formatter]. In the lab, `HostPort`'s `Display` used `f.alternate()` to format `{hp}` as `api.internal:8443` and `{hp:#}` as `tcp://api.internal:8443` ✅[^lab].

### 2. `format_args!` and `fmt::Arguments<'_>`
- `format_args!(…)` builds a `fmt::Arguments<'_>` value without allocating on the heap ✅[^format-args]. Functions that log or append into an existing buffer can accept `args: fmt::Arguments<'_>` and call `buf.write_fmt(args)` directly ✅[^lab].
- When `format_args!` is the initializer of a `let` binding, Rust extends the lifetimes of temporaries borrowed by `fmt::Arguments` to match the binding ✅[^format-args]. In the lab on Rust 1.100.0 (edition 2024), both `let args = format_args!("x={x}");` and `let args = format_args!("x={}", x + 1);` compiled and printed `x=42` ✅[^lab].

### 3. `Formatter` helpers for `Debug` and `Display`
- **Structural `Debug` builders:** `f.debug_struct("Name")`, `debug_tuple`, `debug_list`, `debug_set` and `debug_map` automatically honor both compact (`{:?}`) and pretty (`{:#?}`) formatting ✅[^formatter] ✅[^debug-struct]. Ending with `.finish_non_exhaustive()` appends `..` to signal omitted or redacted fields (such as an API secret) ✅[^debug-struct] ✅[^lab].
- **Respecting width/alignment in `Display`:** calling `write!(f, "CODE-{}", self.0)` writes straight through and ignores caller alignment flags. Formatting into a buffer and passing it to `f.pad(&buf)` applies the caller's width, fill, alignment and precision truncation ✅[^formatter]. In the lab, `{:>12}` printed `|CODE-7|` for `NaiveCode` and `|      CODE-7|` for `PaddedCode` ✅[^lab].
- **Never implement `ToString` manually:** `alloc` supplies `impl<T: Display + ?Sized> ToString for T` ✅[^display]. Adding `impl ToString for Tag` alongside `impl Display for Tag` fails with `error[E0119]: conflicting implementations of trait ToString` ✅[^lab].

### 4. `std::fmt::Write` versus `std::io::Write`
The `write!` macro calls `.write_fmt(format_args!(…))` on its first argument, so it works with either trait depending on which one is in scope (or inherent on the type) ✅[^fmt-write]:
- **`std::fmt::Write`** writes UTF-8 `&str` chunks (for `String` and `fmt::Formatter`), returning `fmt::Result` (`Result<(), fmt::Error>`, a unit error with no OS details) ✅[^fmt-write]. Writing into a pre-sized `String` with `write_fmt` performed zero reallocations (`cap_unchanged=true`) ✅[^lab].
- **`std::io::Write`** writes raw `&[u8]` byte slices (for `File`, `TcpStream`, `Vec<u8>`), returning `io::Result<()>` carrying full `std::io::Error` information ✅[^io-write] ✅[^lab].

### 5. Parsing with `FromStr` versus `TryFrom<&'a str>`
- `FromStr` defines `type Err;` and `fn from_str(s: &str) -> Result<Self, Self::Err>;` ✅[^from-str]. Callers invoke it ergonomically through `str::parse::<T>()` or type inference (`let hp: HostPort = s.parse()?;`) ✅[^from-str] ✅[^lab].
- **No borrowing from `s`:** `FromStr` has no lifetime parameter, so it can only parse types that do not themselves contain a lifetime tied to the input ✅[^from-str]. Returning a `BorrowedPair<'a>` built from `s` failed with `error: lifetime may not live long enough` (rustc 1.100.1) ✅[^lab]. When zero-copy slicing into the input string is needed, implement `TryFrom<&'a str>` for `MyView<'a>` instead ✅[^lab].

## Worked example
A `HostPort` type implementing `Display` (with `#` alternate form) and `FromStr` (with a typed `Error` that preserves `ParseIntError` in `source()`), next to a zero-copy `BorrowedPair<'a>` using `TryFrom<&'a str>` (`lab_fmt_parse/src/main.rs`) ✅[^lab]:

```rust
impl fmt::Display for HostPort {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if f.alternate() {
            write!(f, "tcp://{}:{}", self.host, self.port)
        } else {
            write!(f, "{}:{}", self.host, self.port)
        }
    }
}

impl FromStr for HostPort {
    type Err = ParseHostPortError;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let (host, port_str) = s.rsplit_once(':').ok_or(ParseHostPortError::MissingColon)?;
        if host.is_empty() { return Err(ParseHostPortError::EmptyHost); }
        let port = port_str.parse::<u16>().map_err(ParseHostPortError::InvalidPort)?;
        Ok(Self { host: host.to_owned(), port })
    }
}
```

| Input / Call | Output (lab) ✅[^lab] |
|---|---|
| `"api.internal:8443".parse::<HostPort>()` then `{hp}` / `{hp:#}` | `api.internal:8443` / `tcp://api.internal:8443` |
| `hp.to_string().parse::<HostPort>() == Ok(hp)` | `true` (round-trip invariant holds) |
| `"localhost".parse::<HostPort>()` | `Err(MissingColon)` |
| `"localhost:99999".parse::<HostPort>()` | `Err(InvalidPort(ParseIntError { kind: PosOverflow }))` |
| `BorrowedPair::try_from("mode=strict")` | `Ok(BorrowedPair { key: "mode", val: "strict" })` (zero allocation) |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `{:>12}` on a custom `Display` that uses `write!(f, …)` directly | Outputs unpadded `CODE-7` | `write!` does not apply the `Formatter`'s alignment/width; call `f.pad(…)` ✅[^formatter] ✅[^lab] |
| Implementing both `Display` and `ToString` on the same type | Compile error `E0119` | `alloc` already provides a blanket `impl<T: Display + ?Sized> ToString for T` ✅[^display] ✅[^lab] |
| Both `std::fmt::Write` and `std::io::Write` imported in one file | `write!` on a type that implements both fails with `error[E0034]: multiple applicable items in scope` (`multiple write_fmt found`); `write!` on `String` (only `fmt::Write`) and `Vec<u8>` (only `io::Write`) compiled and ran ✅[^lab] | Both traits provide a `write_fmt` method, and two traits supplying the same method name make the call ambiguous ✅[^e0034]; import with anonymous aliases (`use std::fmt::Write as _;`) and, for a type with both, call `fmt::Write::write_fmt(&mut w, …)` explicitly |
| Trying to return `BorrowedPair<'a>` from `FromStr::from_str` | `error: lifetime may not live long enough` (rustc 1.100.1) ✅[^lab] | `FromStr` has no lifetime parameter on the trait; use `TryFrom<&'a str>` ✅[^from-str] |
| Calling `f.debug_struct(…).finish_non_exhaustive()` with `{:?}` vs `{:#?}` | Prints `ApiKey { id: 9, label: "ci", .. }` compactly and indented multi-line with `{:#?}` | `DebugStruct` honors `Formatter::alternate()` automatically ✅[^debug-struct] ✅[^lab] |
| Returning `Err(fmt::Error)` from a `Display` impl on invalid state | `format!` panicked (`a formatting trait implementation returned an error when the underlying stream did not`) and `to_string()` panicked (`a Display implementation returned an error unexpectedly`); `fmt::write` into a `String` returned `Err(Error)` without panicking (rustc 1.100.1) ✅[^lab] | A `Display` impl should return `Err` only when the `Formatter` it writes to returns `Err` ✅[^display]; `to_string` documents that it panics otherwise ✅[^to-string] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `#[derive(Debug)]` | Zero boilerplate; stays in sync as fields are added | Prints every field verbatim, including secrets or large byte arrays |
| Manual `Debug` with `debug_struct` + `finish_non_exhaustive` | Redacts secrets while keeping `{:?}` and `{:#?}` formatting consistent | Must be updated manually when new non-secret fields are added |
| `FromStr` (`str::parse`) | Works with `.parse()`, `clap` and standard generics; ergonomic turbofish | Cannot borrow from the input `&str` (must allocate owned strings) |
| `TryFrom<&'a str>` | Zero-copy parsing into borrowed views | Does not plug into `str::parse()` directly |
| `fmt::Arguments<'_>` (`format_args!`) parameter | Zero heap allocation when writing to buffers or skipping disabled logs | Callers must wrap format strings in `format_args!(…)` (often hidden behind a helper macro) |

## Takeaways
- Implement `Display` (never `ToString`), and call `f.pad(…)` when your custom `Display` should honor width and alignment specifiers ✅[^formatter] ✅[^lab]. [rule-candidate]
- Use `f.debug_struct(…)` with `.finish_non_exhaustive()` for manual or redacted `Debug` implementations so `{:?}` and `{:#?}` stay consistent ✅[^debug-struct] ✅[^lab]. [rule-candidate]
- Accept `fmt::Arguments<'_>` (built with `format_args!`) in logging or buffer-writing APIs to avoid intermediate `String` allocations ✅[^format-args] ✅[^lab].
- Implement `FromStr` for owned parsed types (aiming for a clean `Display` ↔ `FromStr` round-trip) and `TryFrom<&'a str>` when the parsed value should borrow from the input ✅[^from-str] ✅[^lab]. [rule-candidate]

## Verification status
- Verified: 59 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `lab_fmt_parse/` and captured outputs (`out/lab_fmt_parse.txt`; the `format_args!` runs are §4b of `out/lab_cfg_followup.txt` and §4c of `out/lab_cfg_clean.txt`, which print only `x=42`), run on 2026-12-11 natively on Windows 11 x64 (`x86_64-pc-windows-msvc`) with `rustc 1.100.0` and `cargo 1.100.0`. The `fmt::Write`/`io::Write` ambiguity, the `FromStr` borrowing error and the `Display`-error panics were compiled on 2026-12-12 with `rustc 1.100.1` (`out/lab_followup_2026-12-12.txt` §F1–F4, sources `out/fmt_io_write_ok.rs`, `out/fmt_io_write_ambiguous.rs`, `out/fromstr_borrow.rs`, `out/display_err_panics.rs`). Programs and outputs: [`research/rust/rust-expansion-2026-12-11/`](../../../research/rust/rust-expansion-2026-12-11/README.md). [^lab]
- [Module `std::fmt`](https://doc.rust-lang.org/std/fmt/index.html) — Rust standard library docs, living. Rank 1. Backs: Summary, How it works §1 (formatting syntax, traits). [^fmt-mod]
- [Struct `std::fmt::Formatter`](https://doc.rust-lang.org/std/fmt/struct.Formatter.html) — Rust standard library docs, living. Rank 1. Backs: Summary, How it works §1, §3, Edge cases, Takeaways (`alternate()`, `pad()`, `debug_struct()`). [^formatter]
- [Struct `std::fmt::DebugStruct`](https://doc.rust-lang.org/std/fmt/struct.DebugStruct.html) — Rust standard library docs, living. Rank 1. Backs: How it works §3, Edge cases, Takeaways (`field`, `finish_non_exhaustive`). [^debug-struct]
- [Trait `std::fmt::Display`](https://doc.rust-lang.org/std/fmt/trait.Display.html) — Rust standard library docs, living. Rank 1. Backs: How it works §3, Edge cases (blanket `ToString` implementation, when `fmt` may return `Err`). [^display]
- [Macro `std::format_args`](https://doc.rust-lang.org/std/macro.format_args.html) — Rust standard library docs, living. Rank 1. Backs: Summary, How it works §2, Takeaways (`fmt::Arguments`, zero-allocation formatting, `let` lifetime extension). [^format-args]
- [Trait `std::fmt::Write`](https://doc.rust-lang.org/std/fmt/trait.Write.html) — Rust standard library docs, living. Rank 1. Backs: How it works §4 (UTF-8 formatting sink and `write_fmt`). [^fmt-write]
- [Trait `std::io::Write`](https://doc.rust-lang.org/std/io/trait.Write.html) — Rust standard library docs, living. Rank 1. Backs: How it works §4 (byte stream sink and `io::Result`). [^io-write]
- [Trait `std::string::ToString`](https://doc.rust-lang.org/std/string/trait.ToString.html) — Rust standard library docs, living. Rank 1. Backs: Edge cases (`to_string` panics when `Display` returns an error; implement `Display`, not `ToString`). [^to-string]
- [E0034](https://doc.rust-lang.org/error_codes/E0034.html) — Rust error codes index, Rust project, living. Rank 1. Backs: Edge cases (ambiguous method from two traits). [^e0034]
- [Trait `std::str::FromStr`](https://doc.rust-lang.org/std/str/trait.FromStr.html) — Rust standard library docs, living. Rank 1. Backs: Summary, How it works §5, Edge cases, Takeaways (`from_str`, `str::parse`, no borrowing lifetime). [^from-str]

## Related
- `rust/collections/strings-and-utf-8.md` — `String`, `&str`, UTF-8 and `Cow<str>`.
- `rust/traits-and-generics/core-traits-reference.md` — catalog of `Debug`, `Display`, `FromStr` and `TryFrom`.
- `rust/best-practices/memory-and-allocation.md` — `RB-M2` (`write!` into `String` vs `format!`).
- `rust/best-practices/untrusted-input-and-secrets.md` — `RB-S7` (redacting credentials in `Debug`).
- `rust/best-practices/code-style-and-naming.md` — `RB-N8` (inlined format arguments).
