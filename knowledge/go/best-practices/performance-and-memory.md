---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-12-01, linux/arm64 in the golang:1.27.4 image on an Apple M2, GOMAXPROCS 8; review re-run of 2026-12-02 on linux/amd64 (allocations, heap sizes and compiler output; no times); follow-up run of 2026-12-02, Windows 11 x64 native, Go 1.27.4 (open-coded defers; no times)", "slices.Delete zeroing the tail: Go ≥ 1.22", "encoding/json on the v2 implementation: Go ≥ 1.27", "allocation counts are exact for this build; times are from one busy machine, except the GB-P12 defer benchmark and the GB-P15 encoding/json benchmark: Windows 11 x64 native (Smart App Control off), Go 1.27.4 windows/amd64, run alone on a quiet machine on 2026-12-03"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [go, golang, best-practices, performance, allocation, escape-analysis, slices, maps, strings, strconv, interfaces, boxing, sync-pool, bufio, defer, regexp, encoding-json, memory-retention]
ranked-sources: true
---

# Go best practices: performance and memory

## Summary
**TL;DR:** Sixteen practices about allocations and retained memory in Go 1.27.4, measured mostly as exact allocation counts and heap sizes rather than times. The largest effects: appending 1,000,000 integers to a nil slice made 35 allocations and 41.7 MB of garbage against 1 allocation and 8.0 MB with the capacity set first ✅[^lab]; a `sync.Pool` of `*bytes.Buffer` took a rendering loop from 419 garbage collections to 0 ✅[^lab]; and a map emptied by `delete` or `clear` kept all 36.1 MiB of its tables until it was replaced ✅[^lab]. Three popular rewrites made no allocation difference: indexing instead of `range` by value when only fields are read (the same machine code), removing `defer` from ordinary functions (0 allocations either way; run time was compared only between open-coded and stack-allocated defers, in `GB-P12`), and avoiding `[]byte`-to-`string` conversions that the compiler already optimizes ✅[^lab].
**Use this when:** you write or review Go code that runs per request or per element of a large input, a profile shows allocation or garbage-collection cost, memory stays high after work is done, or someone proposes a rewrite "for performance".
**Not this doc:** how escape analysis, size classes and the garbage collector work → `go/runtime/memory-allocation-and-gc.md`; inlining and bounds checks → `go/runtime/compiler-optimizations.md`; how to profile → `go/runtime/profiling-and-diagnostics.md`; how to benchmark and compare runs → `go/tooling/testing-benchmarks-and-fuzzing.md`; lock and channel costs → `go/best-practices/concurrency-and-synchronization.md`; review-side problem classes across languages → `performance/code-review/problem-classes-language-runtimes.md`.

## Scope
The catalog covers sixteen practices, `GB-P1` to `GB-P16`, for Go 1.27.4 on linux/arm64 (`go 1.27.4` in `go.mod`), run on 2026-12-01 in the `golang:1.27.4` image ✅[^lab]. The evidence is mostly deterministic: allocations per call from `testing.AllocsPerRun`, bytes from `runtime.MemStats`, heap sizes after `runtime.GC()`, compiler output from `-gcflags=-m` and `go tool compile -S`, and counts of calls ✅[^lab]. Those numbers repeat exactly on the same build; they may change with another Go version or architecture. The few times quoted are from a shared, busy machine and only show an order of magnitude, except the `GB-P12` defer benchmark and the `GB-P15` JSON benchmark, which ran alone on a quiet Windows machine ✅[^quiet] ✅[^jsonlab].

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default), `hot path` (only in code that runs per request, per element of a large collection, or that a profile points at), `large data` (only above the size the note gives), `service` (long-running programs whose memory must come back), `check version` (the answer depends on the Go version), `no gain` (measured: no useful difference, so no reason to rewrite code for it). Correct and clear code comes first; measure with a benchmark or a profile before trading clarity for speed.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Allocation | Memory taken from the heap that the garbage collector must later find and free | Borrowing a plate that someone must wash |
| Escape | The compiler cannot prove a value dies with the function, so it puts it on the heap | A note that leaves the room has to be filed, one that stays can go in the bin |
| Boxing | Storing a non-pointer value in an interface, which may copy it to the heap | Putting a loose item in a labelled box before handing it over |
| Backing array | The array a slice or a string points into | The notebook that several bookmarks point into |
| Retention | Memory kept alive because something small still points into something large | Keeping a whole library card catalogue because one card is still on loan |
| Open-coded defer | A `defer` the compiler turns into inline code at each exit, with no allocation | A sticky note on the door instead of a written request to the front desk |

**Already covered elsewhere** (not repeated as rows unless a row adds new measurements):

| Practice | Where it is explained |
|---|---|
| Build strings in loops with `strings.Builder` | `go/data-types/strings-bytes-and-runes.md` (`GB-P3` adds `Grow`, `strconv` and the counts) |
| Copy a small part of a big buffer out | `go/data-types/arrays-and-slices.md` (`GB-P10` adds the retained sizes and what does not help) |
| Call `Flush` on every `bufio.Writer` | `go/standard-library/io-and-encoding-json.md` (`GB-P8` adds the call counts) |
| Write benchmarks with `b.Loop`, compare with benchstat over 10 runs | `go/tooling/testing-benchmarks-and-fuzzing.md` |
| Keep hot leaf functions free of `defer` if they must inline | `go/runtime/compiler-optimizations.md` |
| Set `GOMEMLIMIT` and tune `GOGC` from measurements | `go/runtime/memory-allocation-and-gc.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-P1` | `var out []T` or `make([]T, 0)` then `append` in a loop whose count is known | `make([]T, 0, n)`, or `slices.Grow(s, k)` before appending k more | large data | n = 1,000,000 `int`: 35 allocations and 41.7 MB against 1 and 8.0 MB ✅[^lab] |
| `GB-P2` | `make(map[K]V)` filled with a known number of entries | `make(map[K]V, n)` | large data | 100,000 inserts: 532 allocations and 4.7 MB against 258 and 2.4 MB ✅[^lab] |
| `GB-P3` | `s += x` or `fmt.Sprintf` in a loop; `fmt.Sprint` or `Sprintf("%d")` for one integer | `strings.Builder` with `Grow`, or `strings.Join`; `strconv.Itoa`/`AppendInt` for numbers | hot path | 1,000 pieces: `+=` 999 allocations and 4.8 MB, `Sprintf` 3,000, Builder with `Grow` 1 and 9.5 KB ✅[^lab] |
| `GB-P4` | `strings.Contains(string(b), x)`, `w.Write([]byte(s))`, or a conversion rewritten away "to save an allocation" | Use the `bytes` form, and `io.WriteString` when the writer has a `WriteString` method; keep `m[string(b)]`, `string(b) == s`, `switch string(b)` with constant cases and `range []byte(s)` as they are | hot path | Free forms: 0 allocations at 100 bytes; `strings.Contains(string(b))` and `w.Write([]byte(s))` 1 each ✅[^lab]; `io.WriteString` into a writer without `WriteString` 1, and `switch string(b)` with a non-constant case 1 ✅[^rerun] |
| `GB-P5` | Integers, floats or structs passed as `any` (logging fields, `fmt`, `...any`) per element | Keep hot loops free of interface conversions; use typed APIs or generics | hot path | `any(256)` 1 allocation, `any(255)` 0; `fmt.Sprintf("%d-%d", 256, 1000000)` 3; a generic sum 0 ✅[^lab] |
| `GB-P6` | A constructor returning `*T` that is never inlined, for short-lived values | Keep constructors small enough to inline, or return `T` when callers do not share it | hot path | Inlined `NewPoint` used locally 0 allocations; not inlined 1; stored in a global 1 ✅[^lab] |
| `GB-P7` | A large temporary buffer allocated per request in many goroutines | A `sync.Pool` of pointers, `Reset` before use, oversized buffers dropped | hot path | 160,000 renders of 16 KiB: 419 collections and 7,500 MiB without a pool, 0 and 0.5 MiB with ✅[^lab] |
| `GB-P8` | Many small writes or reads straight to a file or socket | `bufio.Writer` (with `Flush`) or `bufio.Reader` | hot path | 30,000 writes became 25; 100,001 reads became 26 ✅[^lab] |
| `GB-P9` | A long-lived map that grows big, then is emptied by `delete` or `clear` | Copy the survivors into a new map, or assign a new map | service | 1,000,000 entries: 36.1 MiB (36,944 KiB) after deleting all or `clear`; 53 KiB after copying 1,000 survivors ✅[^lab] |
| `GB-P10` | A short prefix of a large input kept in a long-lived structure | `bytes.Clone`, `strings.Clone` or `string(b[:n])`; not `slices.Clip` | service | 100 × 10-byte prefixes of 1 MiB inputs: 100 MiB retained, 5 to 24 KiB after cloning ✅[^lab] |
| `GB-P11` | Removing elements from a slice of pointers by re-slicing or a manual filter | `slices.Delete`/`DeleteFunc`, or `clear(s[len(out):])` after a manual filter | service | Keeping 100 of 1,000 pointers to 100 KiB objects: 92.6 to 101.7 MiB retained by re-slicing, 10.3 MiB with zeroing ✅[^lab] |
| `GB-P12` | `defer` inside a loop body | Move the body into a function so each `defer` can be open-coded (the `GB-P12` note below lists the other conditions) | hot path | `defer` in a loop: 2 allocations for 1 iteration, 11 for 10 (a re-run gave the same when the deferred closure changes a captured local, 1 and 10 for `defer c.Close()`, 0 for a closure that captures nothing ✅[^rerun]); in a function body: 0 ✅[^lab]; quiet native timing, 10 runs: 8 open-coded defers 19.90 to 20.83 ns per call, 9 stack-allocated 140.9 to 147.8 ns ✅[^quiet] |
| `GB-P13` | `regexp.MustCompile` or `regexp.MatchString` inside a function called per request | Compile once at package level | always | 56 allocations per call (50 in a re-run ✅[^rerun]) against 0 ✅[^lab] |
| `GB-P14` | `io.ReadAll` then `json.Unmarshal`, or `Decode` of a whole large array | Decode element by element with `Decoder.Token`, `More` and `Decode` | large data | 18.8 MB file of 200,000 items: peak RSS 71 to 95 MB whole, 8.2 to 8.5 MB streamed ✅[^lab] |
| `GB-P15` | `GOEXPERIMENT=nojsonv2` kept after moving to Go 1.27, or a third-party JSON library added for speed without measuring | Measure the Go 1.27 `encoding/json` first; drop the opt-out once code is compatible | check version | Unmarshal of a 450-byte order: 7.2 µs and 13 allocations with the Go 1.27 implementation, 38.2 µs and 27 with the old one (one run) ✅[^lab]; a 453-byte order natively on Windows, quiet machine, 10 runs: 4.56 µs and 13 against 7.43 µs and 28 ✅[^jsonlab] |
| `GB-P16` | `for _, v := range big` rewritten to `for i := range big` "to avoid the copy" | Keep `range` by value when the body reads fields; pass `&s[i]` when calling a function that is not inlined | no gain | 256-byte elements: the same 48-byte loop for value, index and pointer; a call by value added 8 copy instructions per element ✅[^lab] |

## Lookup notes

### `GB-P1` Set the capacity when the final length is known
**Prefer:**
```go
out := make([]Row, 0, len(in))
for _, r := range in { out = append(out, convert(r)) }
s = slices.Grow(s, len(extra)) // then append len(extra) items
```
**Avoid:** `var out []Row` followed by `append` in a loop over `in`.
**Why:** `append` grows the backing array in steps and copies it each time; the growth rule is in `runtime/slice.go` and explained in `go/data-types/arrays-and-slices.md`. `slices.Grow` guarantees room for n more elements without another allocation ✅[^slices-pkg].
**Evidence:** `[]int`, `testing.AllocsPerRun`: n = 1,000: 9 allocations and 25,179 B for append-to-nil, 1 and 8,192 B with `make(…, 0, n)`; n = 1,000,000: 35 allocations and 41.7 MB against 1 and 8.0 MB; appending 1,000,000 more to a full slice: 4 allocations and 57.7 MB, with `slices.Grow` first 1 and 19.5 MB ✅[^lab]. With the Go 1.26 stack allocation of small backing arrays turned off (`-gcflags=all=-d=variablemakehash=n`), the n = 1,000 append-to-nil case made 12 allocations instead of 9 ✅[^lab]; that optimization is in the Go 1.26 release notes ✅[^go126].
**Exceptions:** the count is unknown or usually small; filtering that keeps few items (a full-size capacity wastes memory).
**Check it:** `-benchmem` shows more than one allocation for a loop that builds one slice.
**Mechanism:** `go/data-types/arrays-and-slices.md`.

### `GB-P2` Give maps a size hint when the count is known
**Why:** `n` in `make(map[K]V, n)` is a hint of initial space for about n elements ✅[^go-spec]; without it the table grows and rehashes several times.
**Evidence:** `map[int]int`: 100,000 inserts made 532 allocations and 4.73 MB without a hint and 258 and 2.36 MB with one; the live map was 2.36 MB either way ✅[^lab]. At 1,000 inserts the hint cut allocations from 22 to 6, and one measurement found the live map larger with the hint (36,768 B against 31,656 B) ✅[^lab]; averaged over 100 maps in a re-run, the two were about the same size (36,989 B with the hint against 36,593 B without) ✅[^rerun].
**Exceptions:** small maps, or a guessed count much larger than the real one: the hint reserves memory up front.
**Check it:** allocations per fill in a benchmark.
**Mechanism:** `go/data-types/maps.md`.

### `GB-P3` Build strings once; format numbers with `strconv`
**Prefer:**
```go
var b strings.Builder
b.Grow(total)                       // when the size is known or easy to compute
for i, p := range parts {
	if i > 0 { b.WriteByte(',') }
	b.WriteString(p)
}
buf = strconv.AppendInt(buf[:0], n, 10) // reuse one []byte for many numbers
```
**Avoid:** `s += "," + p`, `s = fmt.Sprintf("%s,%s", s, p)`, `fmt.Fprintf(&b, "%d,", n)` per item.
**Why:** strings are immutable, so each `+=` copies everything so far; `fmt` goes through interfaces and reflection for each argument.
**Evidence:** 1,000 pieces of 8 bytes joined with commas: `+=` 999 allocations and 4.8 MB; `Sprintf` 3,000 and 4.9 MB; `Builder` without `Grow` 15 and 34 KB; `Fprintf` into a `Builder` 1,016; `Builder` with `Grow` 1 and 9.5 KB; `strings.Join` 1 and 9.5 KB. 1,000 six-digit integers: `Fprintf("%d,")` 1,016 allocations, `strconv.Itoa` 1,015, `strconv.AppendInt` into a reused buffer 0. One integer: `fmt.Sprint(42)` 1 allocation, `strconv.Itoa(42)` 0 ✅[^lab].
**Exceptions:** a handful of concatenations, or code that is not hot; `fmt` remains the clearest choice for mixed formatting.
**Check it:** allocations per call in a benchmark of the builder function.
**Mechanism:** `go/data-types/strings-bytes-and-runes.md`.

### `GB-P4` Know which `[]byte`/`string` conversions are free
**Prefer:** `bytes.Contains(b, sep)` over `strings.Contains(string(b), sep)`; `io.WriteString(w, s)` over `w.Write([]byte(s))` when `w` may implement `io.StringWriter` (`*bytes.Buffer`, `*bufio.Writer`, `*os.File`, `*strings.Builder`): for any other writer `io.WriteString` calls `w.Write([]byte(s))` itself ✅[^io-pkg] and allocates the same ✅[^rerun].
**Keep as they are:** `m[string(b)]`, `string(b) == "x"`, `string(b1) == string(b2)`, `switch string(b)` when every case is a constant, `for i, c := range []byte(s)`.
**Why:** for a conversion whose result does not escape, the runtime may use a 32-byte buffer on the stack (`tmpStringBufSize = 32`) ✅[^string-src], and the compiler handles some forms without any copy; for `switch string(b)` it uses the bytes without a copy only when every case is a constant ✅[^switch-src].
**Evidence:** allocations per operation: map lookup with `string(b)` 0 at 10 and 100 bytes; comparisons and `switch` 0 at 100 bytes; `range []byte(s)` 0; `io.WriteString` 0 into a writer with a `WriteString` method; a 10-byte `string(b)` passed to a function that keeps nothing 0, a 100-byte one 1; `strings.Contains(string(b), …)` at 100 bytes 1; `w.Write([]byte(s))` through an `io.Writer` 1; `for _, r := range string(b)` at 100 bytes 1; a converted value stored in a global or used as a new map key 1 ✅[^lab]. `-gcflags=-m` printed `does not escape` even for some conversions that allocated at 100 bytes, because they did not fit the 32-byte buffer ✅[^lab]. In a re-run at 100 bytes, `io.WriteString` into a writer with only a `Write` method allocated 1, like `w.Write([]byte(s))`, and a `switch string(b)` with one non-constant case allocated 1 ✅[^rerun].
**Exceptions:** none for the free forms; for the others, only hot paths need the rewrite.
**Check it:** `testing.AllocsPerRun` on the line; `-gcflags=-m` alone does not tell you whether a large conversion allocates.
**Mechanism:** `go/data-types/strings-bytes-and-runes.md`.

### `GB-P5` Keep interface conversions out of hot loops
**Why:** an interface holds a pointer to its value; the runtime avoids allocating only in special cases, such as integers below 256 (served from a read-only `staticuint64s` table of 256 values) and zero values ✅[^iface-src].
**Evidence:** allocations per conversion to `any`: `int` 7 or 255: 0; 256 or 1,000,000: 1; `float64` 0: 0, 1.5: 1; `bool`: 0; empty string: 0; a non-constant `"hello"`: 1, a constant: 0; a 24-byte struct: 1; a pointer: 0; a 1-byte or zero-size struct: 0. `fmt.Sprintf("%d-%d", 256, 1000000)`: 3; with 7 and 255: 1. A generic sum over `[]int`: 0 ✅[^lab].
**Exceptions:** code that is not hot; values already behind pointers. A `...any` parameter that does not escape (here `count(a, b)`) did not allocate at all ✅[^lab].
**Check it:** `-gcflags=-m` prints `escapes to heap` for the converted value ✅[^lab]; `-benchmem` confirms.
**Mechanism:** `go/methods-interfaces/interfaces.md`, `go/runtime/memory-allocation-and-gc.md`.

### `GB-P6` Let small constructors inline
**Prefer:** a small `func NewPoint(x, y float64) *Point { return &Point{x, y} }` (inlined, so the caller's escape analysis decides), or a value-returning `MakePoint` for short-lived values.
**Why:** once inlined, `&Point{…}` is analysed in the caller and can stay on the stack; a call that is not inlined must return heap memory.
**Evidence:** inlined `NewPoint` used locally: 0 allocations and `-m` printed `&Point{...} does not escape`; the same constructor marked `//go:noinline`: 1; a value-returning constructor: 0; the inlined constructor whose result was stored in a global: 1 ✅[^lab].
**Exceptions:** values that are shared or long-lived must be on the heap anyway; do not contort APIs for a non-hot path.
**Check it:** `go build -gcflags=-m` and look for `can inline NewX` and `escapes to heap` at the call site.
**Mechanism:** `go/runtime/compiler-optimizations.md` (inlining budget), `go/runtime/memory-allocation-and-gc.md` (escape analysis).

### `GB-P7` Pool large temporary buffers correctly: pointers, `Reset`, a size cap
**Prefer:**
```go
var bufPool = sync.Pool{New: func() any { return new(bytes.Buffer) }}

func render(w io.Writer, d Data) error {
	b := bufPool.Get().(*bytes.Buffer)
	b.Reset()
	defer func() {
		if b.Cap() <= 64<<10 { bufPool.Put(b) } // drop rare huge buffers
	}()
	// … write into b, then copy to w …
}
```
**Why:** a pool caches allocated but unused items for reuse and relieves pressure on the garbage collector ✅[^sync-pkg]. Putting a non-pointer value such as a `[]byte` into a pool allocates memory to box it (staticcheck SA6002) ✅[^staticcheck]. The `fmt` package drops buffers larger than 64 KiB instead of pooling them, because pooled entries should have about the same memory cost ✅[^fmt-src].
**Evidence:** 8 goroutines × 20,000 renders of about 16 KiB: a new buffer each time made 419 GC cycles and 7,500 MiB of allocations; a pool of `*bytes.Buffer` 0 cycles and 0.5 MiB; a pool of `[]byte` 1 cycle and 160,065 allocations; a pool of `*[]byte` 0 cycles and 51 allocations ✅[^lab]. A buffer put back without `Reset` handed the next user `"token=alice-secret;user=bob"` ✅[^lab]. With 1 request in 100 needing 4 MiB: no cap kept 6 to 8 buffers holding 24 to 32 MiB after a collection; a 64 KiB cap kept 1 buffer of 4 KiB, at the price of 1,281 MiB allocated for the large requests ✅[^lab].
**Exceptions:** small or short-lived objects the compiler can keep on the stack; free lists inside one object; anything with state that must not leak between users unless it is reset.
**Check it:** `-benchmem` and `GODEBUG=gctrace=1`; staticcheck SA6002 for non-pointer `Put`.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §3.7.

### `GB-P8` Buffer many small reads and writes
**Evidence:** writing 30,000 small pieces (98,890 bytes) to a counting writer: 30,000 `Write` calls unbuffered, 25 through a 4,096-byte `bufio.Writer` (24 before `Flush`, the last 586 bytes still in the buffer until then), 2 with a 64 KiB buffer; reading 100,000 bytes one at a time: 100,001 `Read` calls directly, 26 through `bufio.Reader.ReadByte` ✅[^lab].
**Why:** `bufio` wraps a reader or writer and adds a buffer ✅[^bufio-pkg], so many small calls reach the underlying file or socket as a few large ones (counts above).
**Exceptions:** writers that are already buffered (`bytes.Buffer`, `strings.Builder`, most compressors); interactive output that must appear at once.
**Check it:** `strace -c` or a counting wrapper; never forget `Flush` (see `go/standard-library/io-and-encoding-json.md`).
**Mechanism:** `go/standard-library/io-and-encoding-json.md`.

### `GB-P9` Replace a map that shrank; `delete` and `clear` keep the tables
**Prefer:**
```go
next := make(map[K]V) // or make(map[K]V, n) when the survivor count n is known
for k, v := range m { if keep(k) { next[k] = v } }
m = next
```
**Evidence:** `map[int]int` with 1,000,000 entries: 36,944 KiB live after a collection; after deleting every key still 36,944 KiB; after `clear(m)` 36,962 KiB; refilling after `clear` made 0 allocations (the tables were reused); after deleting all but 1,000 keys 36,962 KiB; after copying the 1,000 into a new map 42 to 53 KiB; after `m = make(map[int]int)` 6 to 17 KiB ✅[^lab].
**Why:** `delete` and `clear` remove entries ✅[^go-spec]; in this build neither released the map's tables (lab above).
**Exceptions:** a map that will grow back to the same size soon: keeping the tables avoids reallocating them.
**Check it:** heap profile (`inuse_space`) pointing at map growth in a long-lived structure.
**Mechanism:** `go/data-types/maps.md`.

### `GB-P10` Clone small parts of big buffers before keeping them
**Evidence:** keeping a 10-byte prefix of each of 100 inputs of 1 MiB: `b[:10]` kept 102,409 KiB alive; `slices.Clip(b[:10])` 102,404 KiB (Clip removes capacity from the slice header but the array is the same); `bytes.Clone(b[:10])` 24 KiB; `s[:10]` of a string 102,402 KiB; `strings.Clone(s[:10])` 5 KiB; `string(b[:10])` 5 KiB ✅[^lab].
**Why:** a sub-slice or substring points into the original backing array, which stays alive as long as any part is referenced; `slices.Clip` only returns `s[:len(s):len(s)]` ✅[^slices-pkg].
**Exceptions:** short-lived views inside one function.
**Check it:** heap profile; any field or map value assigned from `buf[i:j]` or `s[i:j]` of request data.
**Mechanism:** `go/data-types/arrays-and-slices.md`.

### `GB-P11` Zero the removed tail of a slice of pointers
**Prefer:** `s = slices.DeleteFunc(s, drop)`; after a hand-written filter, `clear(s[len(out):])`; `slices.Clone` when dropping the head.
**Why:** since Go 1.22, `Delete`, `DeleteFunc`, `Compact`, `CompactFunc` and `Replace` zero the elements between the new and the old length ✅[^go122]; a manual filter or `s = s[:k]` leaves the old pointers in the backing array, where the collector still sees them.
**Evidence:** 1,000 pointers to 100 KiB objects, keeping 100: before 101.7 MiB; manual `append` filter 92.6 MiB; manual filter plus `clear` 10.3 MiB; `slices.DeleteFunc` 10.3 MiB; `s = s[:100]` 101.7 MiB; `slices.Delete(s, 100, len(s))` 10.3 MiB; `s = s[900:]` 101.7 MiB; `slices.Clone(s[900:])` 10.3 MiB ✅[^lab].
**Exceptions:** slices of values without pointers (nothing to keep alive); short-lived slices.
**Check it:** heap profile after the filter; look for `s = s[:n]` on long-lived slices of pointers.
**Mechanism:** `go/data-types/arrays-and-slices.md`.

### `GB-P12` No `defer` inside loops
**Prefer:**
```go
for _, name := range names {
	if err := processOne(name); err != nil { return err } // processOne defers f.Close()
}
```
**Why:** the compiler open-codes at most 8 defers per function (`maxOpenDefers = 8`) and a `defer` inside a loop cannot be open-coded ✅[^walk-src]; `-gcflags=-d=defer` printed `open-coded defer` for function-level defers and `heap-allocated defer` for the one in a loop ✅[^lab]. A function of its own is necessary but not sufficient: a `defer` in a loop turns off open coding for every `defer` of that function ✅[^walkstmt-src], and open coding is also off when the number of `return` statements times the number of defers is above 15, with `-gcflags=-N`, under `-race`, and when a result parameter lives on the heap ✅[^ssa-src]. A `defer` that is not open-coded and not in a loop is stack-allocated ✅[^escape-src]; in a native run it allocated nothing, and only the loop's `defer` and a heap result allocated ✅[^followup].
**Evidence:** a function with one `defer`: 0 allocations; a `defer` in a loop: 2 allocations for 1 iteration, 11 for 10 ✅[^lab]. The original loop is not saved; a re-run reproduced 2 and 11 with `defer func() { cnt++ }()` on a local `cnt` (`-gcflags=-m`: `moved to heap: cnt`, one allocation per call, and `func literal escapes to heap`, one per iteration). `defer func() { c.n++ }()` with a pointer parameter `c` and `defer c.Close()` on an `io.Closer` gave 1 and 10, and `defer func() { sink++ }()` on a package variable 0, although `-gcflags=-d=defer` printed `heap-allocated defer` for all four: the allocations came from the closure and what it captures ✅[^rerun]. The deferred calls also run only when the function returns, so files stay open for the whole loop (see `go/fundamentals/control-flow-and-functions.md`). On Windows 11 x64 native, Go 1.27.4, `-gcflags=-d=defer` printed `open-coded defer` for 8 defers in one function and `stack-allocated defer` for 9; in a function with one `defer` at the top and one in a loop, the top one became `stack-allocated` and the loop one `heap-allocated`; 2 defers with 8 `return` statements in an `if` chain (16) gave `stack-allocated` and 2 defers with 7 returns (14) `open-coded`, while a `switch x` of 7 cases that each returned a constant, plus a final `return`, stayed `open-coded` ✅[^followup], because the compiler replaces the cases of an integer `switch` whose bodies are a single `return <int constant>` with a lookup table and one `return` ✅[^switch-src]; a named result whose address escaped gave `stack-allocated`; `-gcflags=-N` made every `defer` outside the loop stack-allocated, and so did `-race` in the linux/amd64 container, while the loop's `defer` stayed `heap-allocated` (natively `-race` stopped with `go: -race requires cgo`, since cgo is off without a C compiler). `testing.AllocsPerRun` gave 0 for every open-coded and stack-allocated `defer`, 1 and 10 for the loop with 1 and 10 iterations, and 1 for the heap result ✅[^followup]. Timed on the same machine while it ran nothing else (`go test -run '^$' -bench . -count 10 -benchtime 1s`, 10 runs each, nanoseconds per call of a `//go:noinline` function whose defers each call `c.Close()`): 8 open-coded defers 19.90 to 20.83 ns (median 20.4), 9 stack-allocated defers 140.9 to 147.8 ns (median 143.1), about 7 times as long for one more `defer`; one open-coded `defer` 2.98 to 3.14 ns ✅[^quiet]. The two return-count functions were both open-coded, `returns7` with 2 defers and 7 returns (14) and `returns8` with 2 defers and 8 returns in the `switch` counter-case above: 5.93 to 6.32 ns and 6.18 to 6.41 ns, so this pair does not time the return-count rule; that needs a variant with an `if` chain ✅[^quiet].
**Exceptions:** a loop with a fixed, small number of iterations where all resources must stay open until the end anyway.
**Check it:** `go build -gcflags=-d=defer` and look for `heap-allocated defer`, and for `stack-allocated defer` where you expected open coding.
**Mechanism:** `go/fundamentals/control-flow-and-functions.md`.

### `GB-P13` Compile regular expressions once
**Prefer:** `var orderID = regexp.MustCompile(`^order-\d+$`)` at package level; `orderID.MatchString(s)` per call.
**Avoid:** `regexp.MatchString(pattern, s)` or `regexp.MustCompile` inside the handler.
**Why:** compiling builds the matcher each time; a compiled `*Regexp` is safe for concurrent use ✅[^regexp-pkg].
**Evidence:** matching `"order-12345"` and `"bad id"`: 0 allocations per call with a package-level regexp, 56 when compiling per call ✅[^lab]; a re-run with the same pattern and inputs gave 50 per compile-and-match ✅[^rerun].
**Exceptions:** patterns built from user input at run time: compile once per pattern and cache.
**Check it:** search for `regexp.MustCompile(`, `regexp.Compile(` and `regexp.MatchString(` inside function bodies.
**Mechanism:** `go/standard-library/regexp.md`.

### `GB-P14` Stream large JSON arrays
**Prefer:**
```go
dec := json.NewDecoder(r)
if _, err := dec.Token(); err != nil { return err } // [
for dec.More() {
	var it Item
	if err := dec.Decode(&it); err != nil { return err }
	handle(it)
}
_, err := dec.Token() // ]
```
**Evidence:** an 18.8 MB file of 200,000 items, summing one field: `io.ReadAll` then `Unmarshal` peak RSS 71 to 73 MB, 92 MiB allocated, 6 collections; `Decoder.Decode` of the whole array 94 to 95 MB, 120 MiB, 6; element by element 8.5 MB, 12 MiB, 3; the same with a `jsontext.Decoder` and `json/v2.UnmarshalDecode` per element 8.2 to 8.4 MB ✅[^lab].
**Why:** decoding the whole array needs the whole document and every element in memory at once; `Token` and `More` let a decoder walk an array one element at a time ✅[^json-pkg].
**Exceptions:** small documents; code that needs random access to all elements anyway.
**Check it:** peak memory (RSS, resident set size) of the process on a realistic input.
**Mechanism:** `go/standard-library/io-and-encoding-json.md`.

### `GB-P15` Measure Go 1.27's `encoding/json` before reaching for an opt-out or a library
**Why:** in Go 1.27, `encoding/json` uses the new v2 implementation, and `GOEXPERIMENT=nojsonv2` restores the original v1 implementation; the opt-out is expected to be removed ✅[^go127].
**Evidence:** a 450-byte order with nested items, one run each on a busy machine: Go 1.27 `encoding/json` Marshal 3.6 µs (1 allocation), Unmarshal 7.2 µs (13 allocations); `encoding/json/v2` Marshal 3.2 µs, Unmarshal 4.3 µs (13 allocations); with `GOEXPERIMENT=nojsonv2` Marshal 2.0 µs (2 allocations) and Unmarshal 38.2 µs (27 allocations). v1 and v2 produced the same 450 bytes ✅[^lab]. Re-run with `-count 10` on a quiet machine, Windows 11 x64 native, on a rebuilt 453-byte order of the same shape, medians: Go 1.27 `encoding/json` Marshal 2.31 µs (3 allocations, 832 B), Unmarshal 4.56 µs (13 allocations); `encoding/json/v2` Marshal 2.34 µs, Unmarshal 3.80 µs (13 allocations); with `GOEXPERIMENT=nojsonv2` Marshal 1.60 µs (2 allocations, 656 B), Unmarshal 7.43 µs (28 allocations). Both builds produced the same 453 bytes ✅[^jsonlab]. The order of the three implementations is the same as in the first run; the old Unmarshal was 1.6 times slower than the new one, not 5.3 times.
**Exceptions:** the first lab had one run per variant on a busy machine; the quiet Windows run gives the size of the gap for one document shape only, so rerun with `-count 10` on your own types. Marshal was faster with the old implementation in both runs (1.4 times in the Windows run) ✅[^jsonlab].
**Check it:** `go test -bench . -count 10` with and without the experiment, compared with benchstat.
**Mechanism:** `go/standard-library/io-and-encoding-json.md`.

### `GB-P16` `range` by value is fine when the body only reads fields
**Evidence:** 256-byte elements: `for _, r := range rs { t += r.Score }`, the index form and the pointer form all compiled to the same 48-byte function with no 32-byte copy instructions; passing the element to a function that is not inlined (`score(r)` or `score(rs[i])`) compiled to 208 bytes with 8 copy instructions, `scorePtr(&rs[i])` to 144 bytes with none ✅[^lab].
**Why:** the compiler loads only the fields the loop body uses; a call by value must build the whole argument.
**Exceptions:** a body that passes the element by value, stores it, or takes its address (then the copy is real); other compilers or architectures were not checked.
**Check it:** `go build -gcflags=-S` and look for block copies in the loop; benchmark before rewriting.
**Mechanism:** `go/runtime/compiler-optimizations.md`; the cross-language class `copy-per-iteration` in `performance/code-review/problem-classes-language-runtimes.md`.

## Takeaways
- Set slice capacity and map size when the count is known. [rule-candidate]
- Keep `fmt`, interface conversions, regexp compilation and `defer` in loops out of hot paths. [rule-candidate]
- Pool only pointers, reset before reuse, and drop oversized buffers. [rule-candidate]
- In long-lived structures, clone small parts of big inputs, zero removed pointers, and rebuild maps that shrank. [rule-candidate]
- Stream large JSON arrays element by element.
- Measure allocations first: several popular rewrites (indexing instead of `range`, removing `defer`, avoiding free conversions) saved no allocations.

## Verification status
- Verified: 87 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-12-01: allocation counts from `testing.AllocsPerRun`, heap sizes from `runtime.MemStats` after `runtime.GC()`, compiler output from `-gcflags=-m`, `-gcflags=-d=defer` and `-S`. Programs, scripts and outputs: `research/go/lab-2026-11/performance/` (folders mapped in that lab's README.md). [^lab]
- Review re-run on 2026-12-02 — Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, image `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, `go version go1.27.4 linux/amd64`), `--network none`, allocations from `testing.AllocsPerRun`; the machine was shared, so no time was compared: (1) a 100-byte string written through an `io.Writer` returned by a `//go:noinline` function: `io.WriteString` into a writer with only `Write` 1 allocation, `w.Write([]byte(s))` 1, `io.WriteString` into a writer with `WriteString` 0; (2) a 100-byte `b`: `switch string(b)` with two constant cases 0, with one case a package-level string variable 1; (3) `` regexp.MustCompile(`^order-\d+$`) `` then `MatchString` on `"order-12345"` and `"bad id"`: 50 allocations per call, a package-level regexp 0; (4) `defer` in a loop, allocations for 1 and 10 iterations: `defer func() { cnt++ }()` on a local `cnt` 2 and 11 (`-gcflags=-m` printed `moved to heap: cnt` and `func literal escapes to heap`), `defer func() { c.n++ }()` with a pointer parameter `c` 1 and 10, `defer c.Close()` on an `io.Closer` 1 and 10, `defer func() { sink++ }()` on a package variable 0 and 0; `-gcflags=-d=defer` printed `heap-allocated defer` for all four, and `open-coded defer` for one `defer` in a function body, which allocated 0; (5) 100 maps of 1,000 `int` entries held live, `HeapAlloc` after `runtime.GC()` divided by 100: 36,593 B without a size hint, 36,989 B with `make(map[int]int, 1000)`; a second re-run of three repetitions gave 36,967 to 36,973 B without and 36,992 to 36,993 B with. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- Follow-up run on 2026-12-02 — Windows 11 x64 native, Go 1.27.4 (official `go1.27.4.windows-amd64.zip`, SHA-256 `178ab98950ac69ab25069307dc6ade79f3816e414cce95b4da166a115cde1e7e`, `go version go1.27.4 windows/amd64`), Intel i7-10750H, shared machine, no times; plus the `-race` build in `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64). Programs and outputs: `research/_audit/windows-review-2026-12-02/go-followup-lab/` (`p6`, `p6b`, `p6c`). `-gcflags=-d=defer`: one `defer` → `open-coded`; 8 defers → all `open-coded`; 9 → all `stack-allocated`; one `defer` at the top and one in a loop → `stack-allocated` and `heap-allocated`; 2 defers with 6 returns in a `switch x` plus a final `return` (14) → `open-coded`; 2 defers with 7 returns in a `switch x` whose cases return the constants 0 to 6, plus a final `return` (16 in the source) → `open-coded`, but the same with a tagless `switch` returning `y + k` → `stack-allocated`; 2 defers with 7 `if` returns plus a final `return` (16) → `stack-allocated`; 3 defers with 6 returns (18) → `stack-allocated`; 1 `defer` with 16 bare returns → `stack-allocated`; a named result whose address is stored in a package variable → `stack-allocated`; with `-gcflags='-N -d=defer'` every function-level `defer` → `stack-allocated`; with `-race` in the container, the same; natively `go build -race` → `go: -race requires cgo; enable cgo by setting CGO_ENABLED=1` (`go env CGO_ENABLED` printed `0`: no C compiler installed). `testing.AllocsPerRun(1000, …)`: one, eight, nine defers and both return-count functions 0; the loop function 1 for 1 iteration and 10 for 10; the heap-result function 1; the same counts with `-N` and with `-race`. [^followup]
- Quiet-machine benchmark on 2026-12-03 — Windows 11 x64 native (Smart App Control off), the same Go 1.27.4 `windows/amd64` and Intel i7-10750H (`cpu: Intel(R) Core(TM) i7-10750H CPU @ 2.60GHz` in the output), run alone with no other lab job: `go test -run '^$' -bench . -count 10 -benchtime 1s` in `research/_audit/windows-review-2026-12-02/go-followup-lab/p6` (`bench_test.go`); output `out/p6-bench-native.txt` (`ok p6lab 60.951s`). ns/op over 10 runs, lowest to highest: `BenchmarkOne` 2.978 to 3.140; `BenchmarkReturns7` 5.926 to 6.319; `BenchmarkReturns8` 6.175 to 6.408; `BenchmarkEight` 19.90 to 20.83; `BenchmarkNine` 140.9 to 147.8. One machine and one run of 10 counts: the ratio, not the nanoseconds, is the finding. [^quiet]
- `research/go/sync-lab-windows/` (`json_test.go`, `json_v2_test.go`) — quiet-machine native run on 2026-12-03 (2026-12-02 19:13 to 19:14 UTC), Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel i7-10750H, official Go 1.27.4 `windows/amd64`, nothing else running (processor time about 10 to 12% before the groups). An order of the shape `GB-P15` describes, rebuilt because the first program is not published: customer, three items, tags, 453 bytes. Two test binaries, the default build and a `GOEXPERIMENT=nojsonv2` build, each run with `-test.bench "^BenchmarkJSON(v2)?$" -test.cpu 8 -test.count 10 -test.benchtime 1s -test.benchmem`; outputs `out/quiet-json.txt` and `out/quiet-json-nojsonv2.txt`, medians in `out/benchstat.txt`. Ranges over the 10 runs: default Marshal 2.24 to 2.34 µs, Unmarshal 4.48 to 4.66 µs; v2 Marshal 2.30 to 2.52 µs, Unmarshal 3.72 to 3.92 µs; `nojsonv2` Marshal 1.56 to 1.69 µs, Unmarshal 7.37 to 7.52 µs. `TestOrderSize` printed the same SHA-256 (`574a2995…`) in both builds, and `TestV2SameBytes` passed. [^jsonlab]
- [The Go Programming Language Specification](https://go.dev/ref/spec) — Go team, Go 1.27. Rank 1. Backs: `GB-P2` (size hint), `GB-P9` (`delete`, `clear`). [^go-spec]
- [runtime/string.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/string.go) — Go team, 2026. Rank 1. Backs: `GB-P4` (`tmpStringBufSize = 32`). [^string-src]
- [runtime/iface.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/iface.go) — Go team, 2026. Rank 1. Backs: `GB-P5` (`staticuint64s`, zero values). [^iface-src]
- [fmt/print.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/fmt/print.go) — Go team, 2026. Rank 1. Backs: `GB-P7` (64 KiB cap on pooled buffers). [^fmt-src]
- [cmd/compile/internal/walk/walk.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/cmd/compile/internal/walk/walk.go) — Go team, 2026. Rank 1. Backs: `GB-P12` (`maxOpenDefers = 8`). [^walk-src]
- [cmd/compile/internal/walk/stmt.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/cmd/compile/internal/walk/stmt.go) — Go team, 2026. Rank 1. Backs: `GB-P12` ("this defer occurs in a loop, so open-coded defers cannot be used in this function"). [^walkstmt-src]
- [cmd/compile/internal/ssagen/ssa.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/cmd/compile/internal/ssagen/ssa.go) — Go team, 2026. Rank 1. Backs: `GB-P12` (`hasOpenDefers` needs `base.Flag.N == 0`; off when `instrumentEnterExit` is set for the race detector, when a result parameter is not on the stack, and when `NumReturns*NumDefers > 15`). [^ssa-src]
- [cmd/compile/internal/escape/call.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/cmd/compile/internal/escape/call.go) — Go team, 2026. Rank 1. Backs: `GB-P12` (a top-level `defer` is marked `EscNever` to "force stack allocation of defer record, unless open-coded defers are used"; `ssagen/ssa.go` then prints `stack-allocated defer` for it). [^escape-src]
- [cmd/compile/internal/walk/switch.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/cmd/compile/internal/walk/switch.go) — Go team, 2026. Rank 1. Backs: `GB-P4` (`switch string(byteslice)` uses a zero-cost alias only when `allCaseExprsAreSideEffectFree`, which requires every case to be a constant); `GB-P12` (`tryLookupTable` serves the cases whose bodies are a single "return <int constant>" from a static lookup table). [^switch-src]
- [Package slices](https://pkg.go.dev/slices) — Go team, Go 1.27. Rank 1. Backs: `GB-P1` (`Grow`), `GB-P10` (`Clip`). [^slices-pkg]
- [Package sync](https://pkg.go.dev/sync) — Go team, Go 1.27. Rank 1. Backs: `GB-P7` (`Pool` purpose). [^sync-pkg]
- [Package bufio](https://pkg.go.dev/bufio) — Go team, Go 1.27. Rank 1. Backs: `GB-P8`. [^bufio-pkg]
- [Package io](https://pkg.go.dev/io) — Go team, Go 1.27. Rank 1. Backs: `GB-P4` (`WriteString` calls `StringWriter.WriteString` directly, otherwise `Writer.Write` once). [^io-pkg]
- [Package regexp](https://pkg.go.dev/regexp) — Go team, Go 1.27. Rank 1. Backs: `GB-P13` (a `Regexp` is safe for concurrent use). [^regexp-pkg]
- [Package encoding/json](https://pkg.go.dev/encoding/json) — Go team, Go 1.27. Rank 1. Backs: `GB-P14` (`Decoder.Token`, `More`). [^json-pkg]
- [Go 1.22 Release Notes](https://go.dev/doc/go1.22) — Go team, 2024. Rank 1. Backs: `GB-P11` (shrinking `slices` functions zero the tail). [^go122]
- [Go 1.26 Release Notes](https://go.dev/doc/go1.26) — Go team, 2026. Rank 1. Backs: `GB-P1` (more slice backing stores on the stack, `variablemakehash`). [^go126]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: `GB-P15` (`encoding/json` on the v2 implementation, `GOEXPERIMENT=nojsonv2`). [^go127]
- [Checks](https://staticcheck.dev/docs/checks/) — Staticcheck project, living. Rank 1. Backs: `GB-P7` (SA6002). [^staticcheck]

## Related
- `go/runtime/memory-allocation-and-gc.md` — escape analysis, size classes, the collector.
- `go/runtime/profiling-and-diagnostics.md` — heap and allocation profiles.
- `go/best-practices/concurrency-and-synchronization.md` — costs of locks, atomics and channels.
- `performance/code-review/problem-classes-language-runtimes.md` — the review-side view across languages.
