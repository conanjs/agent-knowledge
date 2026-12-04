---
schema: deep-dive/v1
topic: go/standard-library
status: draft
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "maphash.Comparable: Go ≥ 1.24", "ErrInsecurePath in archive/zip and archive/tar: opt-in through GODEBUG in Go 1.27.4"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: go/standard-library/containers-hashing-and-compression.md, on: 2026-12-04 }
tags: [go, golang, container-heap, container-list, container-ring, maphash, fnv, crc32, crc64, math-big, math-bits, gzip, multistream, archive-zip, archive-tar]
ranked-sources: true
---

# Go standard library containers, non-cryptographic hashes, big numbers, bit tricks and gzip: a case-by-case run

## Summary
**TL;DR:** The smaller standard-library packages each have one rule that trips people up, and the go1.27.4 lab ran one case per rule ✅[^lab]: `container/heap` only keeps order if you call `heap.Push`/`heap.Pop`/`heap.Fix` rather than your own methods; `container/list` silently ignores an element from another list; `hash/maphash` values change with every seed, and a zero `maphash.Hash` picks a random seed; `math/big` values are pointers whose methods write into the receiver; a gzip stream without `Close` has no footer and reads as `unexpected EOF`; and the `zip`/`tar` readers accept `../` names unless `GODEBUG` turns on `ErrInsecurePath`.
**Use this when:** you pick a priority queue, linked list or ring; hash keys for your own hash table or a checksum; do arbitrary-precision or carry arithmetic; write or read gzip streams (including concatenated ones); or open zip and tar archives.
**Depth:** `container/heap`, `list`, `ring`; `hash/maphash`, `fnv`, `crc32`, `crc64`; `math/big`, `math/bits`; `compress/gzip` footer and multistream; `archive/zip` and `archive/tar` path checks. Each with lab values. Archive extraction safety itself is in `go/best-practices/security.md` (`GB-X9`).

## 1. Mental model

| Package | One-line model | Everyday comparison |
|---|---|---|
| `container/heap` | Functions that keep any slice-like type in heap order through your `Less`/`Swap`/`Push`/`Pop` ✅[^heap] | A triage nurse who only keeps the queue sorted if every arrival goes through the desk |
| `container/list`, `container/ring` | A doubly linked list; a circular list | A train of cars; a carousel |
| `hash/maphash` | Fast seeded hashing of bytes, strings and comparable values for your own data structures; not cryptographic ✅[^maphash] | A locker system whose numbering changes with every new building key |
| `hash/fnv`, `crc32`, `crc64` | Fixed, portable hashes and checksums | A postcode: everyone computes the same one |
| `math/big` | Arbitrary-size `Int`, `Rat`, `Float`; results go into the receiver ✅[^big] | A scratchpad you reuse for each sum instead of a new sheet |
| `math/bits` | Single-word bit operations and carry arithmetic | An abacus with one rod |
| `compress/gzip` | A DEFLATE stream wrapped in a header and an 8-byte footer ✅[^gzip] ✅[^lab] | A parcel with a packing slip at the end that lists contents and weight |

Artifact, the gzip trap ✅[^lab]:

```go
zw := gzip.NewWriter(&buf)
zw.Write(data)
zw.Flush()           // data flushed, but no footer yet
// reading buf now: unexpected EOF
zw.Close()           // writes the footer: CRC-32 and size
```

## 2. Concept architecture

| Need | Package | Portable across processes? |
|---|---|---|
| Priority queue | `container/heap` over your slice | n/a |
| O(1) insert and remove in the middle with a held pointer | `container/list` | n/a |
| Fixed-size circular buffer of references | `container/ring` | n/a |
| Hash table, Bloom filter, sharding inside one process | `hash/maphash` | No: seed is per process unless you store and reuse it ✅[^maphash] ✅[^lab] |
| A hash stored on disk or sent to another program | `hash/fnv`, `hash/crc32`, `hash/crc64` | Yes: same value every run ✅[^lab] |
| Security (MACs, signatures, passwords) | `crypto/...` | see `go/standard-library/crypto-and-tls.md` ✅[^maphash] |

## 3. How it works

### 3.1 `container/heap`

1. A heap is a tree in which each node is the minimum of its subtree; the minimum is at index 0 ✅[^heap].
2. Your type implements `sort.Interface` plus `Push(x any)` and `Pop() any`; `heap.Init`, `heap.Push`, `heap.Pop`, `heap.Fix` and `heap.Remove` call them and restore the order ✅[^heap].
3. For a max-priority queue, invert `Less` (the docs suggest the negative priority) ✅[^heap].
4. Calling your own `Pop` method directly just removes the last slice element: on `[5 2 8]` without `heap.Init` it returned 8 and left `[5 2]` ✅[^lab].

### 3.2 `container/list` and `container/ring`

1. `list.Remove(e)` returns `e.Value`; if `e` belongs to another list nothing changes: it returned `"x"` and both lengths stayed the same ✅[^lab].
2. After `Remove`, the element's `Next()` is `nil`, so remove inside a loop only after saving `e.Next()` ✅[^lab].
3. The zero `list.List` is ready to use ✅[^lab].
4. `ring.New(4)` has 4 elements; `Do` visits them in order; `Move(-1)` steps backwards; `Unlink(2)` removes 2 elements and returns them as a ring ✅[^lab].

### 3.3 Hashes

1. `maphash` results depend only on the seed and the bytes, not on how the bytes were split across writes ✅[^maphash]; in the lab, `"g"` then `"o"` with seed `s1` equalled `maphash.String(s1, "go")` ✅[^lab].
2. A zero `maphash.Hash` seeds itself randomly on first use, so two zero `Hash` values disagreed on `"go"`; use `SetSeed` with a shared `Seed` ✅[^maphash] ✅[^lab].
3. A `Hash` is not safe for concurrent use; a `Seed` is ✅[^maphash].
4. `maphash.Comparable` (Go 1.24) hashes any comparable value, so equal values hash equally ✅[^go124] ✅[^maphash] ✅[^lab].
5. The value of `String(s1, "go")` was `0xc78a59d4872971be` in one process and `0xede49b89fb8974c3` in the next ✅[^lab].
6. Fixed hashes of `"hello"` ✅[^lab]: FNV-1a 32 `0x4f9f2cab`, FNV-1a 64 `0xa430d84680aabd0b`, CRC-32 IEEE `0x3610a686` (also when computed with `crc32.Update` in two parts), CRC-32 Castagnoli `0x9a71bb4c`, CRC-64 ISO `0x3c3eeee2d8100000`, CRC-64 ECMA `0x9b1edae5dbb937b1`. `Sum(nil)` of FNV-32a gave the bytes `4f9f2cab` (big-endian) ✅[^lab].

### 3.4 `math/big` and `math/bits`

1. Methods store the result in the receiver; the receiver may also be an operand, so `sum.Add(sum, x)` is fine ✅[^big].
2. `*big.Int` is a pointer: after `yy := xx; yy.Add(yy, 5)`, `xx` was 15; `cp.Set(xx)` made an independent copy ✅[^lab].
3. Lab values: `MulRange(1, 30)` = 265252859812191058636308480000000 (108 bits); `2^100 mod 1000000007` = 976371285; `1/3 + 1/6` = `1/2`; `1/3` at 200 bits, printed with `Text('g', 40)`, showed 40 threes (the 40 comes from the format argument, not from the precision; corrected on 2026-12-04: the old text read "`1/3` at 200 bits printed 40 threes", which tied the count to the precision); `SetFloat64(0.1)` showed `0.100000000000000005551115123126`; `SetString("0x1f", 0)` = 31; `SetString("12a", 10)` returned `ok=false` ✅[^lab].
4. `math/bits` ✅[^lab]: `OnesCount(255)` 8, `LeadingZeros64(1)` 63, `TrailingZeros(8)` 3, `Len(8)` 4, `RotateLeft8(0b00010001, 1)` `00100010` and `-1` `10001000`, `Reverse8(1)` `10000000`, `ReverseBytes32(0x01020304)` `0x4030201`, `Add64(MaxUint64, 1, 0)` sum 0 carry 1, `Mul64(1<<63, 4)` hi 2 lo 0, `Div64(1, 0, 1)` (high word not below the divisor) panicked `runtime error: integer overflow`.

### 3.5 `compress/gzip`

1. `Writer.Close` flushes and writes the gzip footer; it does not close the underlying writer ✅[^gzip].
2. The footer is the last 8 bytes: CRC-32 (IEEE) of the uncompressed data, then its size, both little-endian; in the lab `0x0fd7564c` matched `crc32.ChecksumIEEE(data)` and the size read 1100 ✅[^lab].
3. Reading checks the footer: a flipped CRC byte gave `gzip: invalid checksum`; a stream cut by 4 bytes, or flushed but not closed, gave `unexpected EOF` ✅[^lab].
4. `Header.Name` and `ModTime` round-trip (`hello.txt`, `2026-12-04 00:00:00 UTC`) ✅[^lab].
5. By default a `Reader` reads concatenated members as one stream (`"first|second"`); `Multistream(false)` stops after the first member (`"first|"`) ✅[^gzip] ✅[^lab].
6. `NewReader` on non-gzip input returned `unexpected EOF`; `NewWriterLevel(…, 10)` returned `gzip: invalid compression level: 10` ✅[^lab].

### 3.6 `archive/zip` and `archive/tar` path checks

1. With `GODEBUG` containing `zipinsecurepath=0`, `zip.NewReader` returns the reader together with `ErrInsecurePath` when a name is not local (per `filepath.IsLocal`) or contains a backslash; the docs say a future version may make that the default ✅[^zip].
2. In go1.27.4 by default, an archive with `../evil.txt` and `/abs.txt` opened with no error, and `tar.Reader.Next` returned `../evil.txt` with no error; with `zipinsecurepath=0,tarinsecurepath=0`, `zip.NewReader` returned `zip: insecure file path` and `Next` returned `archive/tar: insecure file path` for that entry ✅[^lab].
3. The zip reader's `fs.FS` view refused `Open("../evil.txt")` with `invalid argument` in both runs ✅[^lab].

## 4. Worked examples

Heap as a priority queue, from the lab ✅[^lab]: `IntHeap{5, 2, 8}` → `heap.Init` → `heap.Push(3)`: minimum 2. Setting the last element to 0 and calling `heap.Fix(h, last)`: minimum 0. `heap.Remove(h, 0)` returned 0, and popping the rest gave `[2 3 8]` (the 5 had been overwritten by the 0).

Concatenated gzip, from the lab ✅[^lab]: `gz("first|") + gz("second")` read back as `first|second` by default; with `Multistream(false)`, as `first|` with no error.

## 5. Reference & invariants

| Invariant | Source |
|---|---|
| Heap minimum at index 0 after any `heap.*` call | ✅[^heap] |
| `maphash` value is a function of seed and bytes only | ✅[^maphash] |
| `maphash.Comparable(s, v1) == Comparable(s, v2)` when `v1 == v2` | ✅[^maphash] |
| `big` operations permit aliasing unless documented otherwise | ✅[^big] |
| gzip footer = CRC-32 IEEE + uncompressed size, little-endian | ✅[^lab] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief or trap | What is true |
|---|---|
| "`h.Pop()` pops the minimum" | Only `heap.Pop(h)` does; the method removes the last slice element ✅[^lab] |
| "`maphash` is a fast hash for files or caches on disk" | Values differ between processes unless the seed is reused; use FNV or CRC for persisted values ✅[^lab] |
| "`maphash` is safe against attackers" | It is collision-resistant against chosen input, but not cryptographic ✅[^maphash] |
| "`Flush` is enough before sending gzip" | Without `Close` there is no footer, and the reader fails with `unexpected EOF` ✅[^lab] |
| "A gzip reader stops at the first member" | It reads all members unless `Multistream(false)` ✅[^gzip] ✅[^lab] |
| "Go rejects `../` in archives" | Not by default in go1.27.4; set the GODEBUG settings or check `filepath.IsLocal` (see `GB-X9`) ✅[^zip] ✅[^lab] |
| `container/list` versus a slice | Lists allocate one element per value and chase pointers; a slice is usually faster unless you remove from the middle through held pointers ⚠️ unverified (analysis, ours: not measured) |

## References
- `research/go/containers-hashing-compression-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64, `--network none`): `main.go`, `run.sh`, raw output `out/run.txt` (run 1 default, run 2 with the insecure-path settings, run 3 for a second maphash value), `go doc` text `godoc/packages.txt`. [^lab]
- [Package container/heap](https://pkg.go.dev/container/heap) — Go team, go1.27.4 (also read as `go doc` output in the lab's `godoc/`). Rank 1. Backs: §1, §3.1, §5. [^heap]
- [Package hash/maphash](https://pkg.go.dev/hash/maphash) — Go team, go1.27.4. Rank 1. Backs: §1, §2, §3.3, §5, §6. [^maphash]
- [Package math/big](https://pkg.go.dev/math/big) — Go team, go1.27.4. Rank 1. Backs: §1, §3.4, §5. [^big]
- [Package compress/gzip](https://pkg.go.dev/compress/gzip) — Go team, go1.27.4. Rank 1. Backs: §1, §3.5, §6. [^gzip]
- [Package archive/zip](https://pkg.go.dev/archive/zip) — Go team, go1.27.4. Rank 1. Backs: §3.6, §6. [^zip]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: §3.3 (`maphash.Comparable`). [^go124]

## Related
- `go/standard-library/containers-hashing-and-compression.md` — the reference distilled from this deep dive.
- `go/best-practices/security.md` — `GB-X9`, extracting archives safely.
- `go/standard-library/crypto-and-tls.md` — cryptographic hashes.
- `go/standard-library/io-and-encoding-json.md` — `io.Reader`/`Writer` contracts that gzip builds on.
