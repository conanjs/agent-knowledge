---
schema: knowledge-doc/v1
type: reference
topic: go/standard-library
status: verified
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "maphash.Comparable: Go ≥ 1.24"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [go, golang, container-heap, container-list, container-ring, maphash, fnv, crc32, crc64, math-big, math-bits, gzip, archive-zip, archive-tar]
derived-from: [go/standard-library/containers-hashing-and-compression-deep-dive.md]
ranked-sources: true
---

# Go containers, hashing, big numbers and compression reference

## Summary
**TL;DR:** Lookup tables for `container/heap`, `list` and `ring`, the non-cryptographic hashes (`hash/maphash`, `fnv`, `crc32`, `crc64`) with known values, `math/big` and `math/bits`, `compress/gzip` and the `archive/zip`/`archive/tar` path checks, each row run on go1.27.4 ✅[^lab]. The rows most often missed: call `heap.Pop(h)`, not `h.Pop()`; `maphash` values change per process; close a gzip writer or the stream has no footer ✅[^lab].
**Use this when:** you need the exact call, a known hash value to test against, the gzip footer layout, or the default for `../` names in archives.
**Not this doc:** why each rule holds and the full lab narrative → `go/standard-library/containers-hashing-and-compression-deep-dive.md`; extracting archives safely → `go/best-practices/security.md` (`GB-X9`); cryptographic hashes → `go/standard-library/crypto-and-tls.md`.

## Scope
Go 1.27.4 standard library: `container/heap`, `container/list`, `container/ring`, `hash/maphash`, `hash/fnv`, `hash/crc32`, `hash/crc64`, `math/big`, `math/bits`, `compress/gzip`, and the insecure-path checks of `archive/zip` and `archive/tar`. Values are from `research/go/containers-hashing-compression-2026-12-04/out/run.txt`.

## Catalog

### Containers

| Call | Behaviour |
|---|---|
| `heap.Init(h)`, `heap.Push(h, x)`, `heap.Pop(h)` | Keep and use heap order; minimum at `h[0]` ✅[^heap]. `{5,2,8}`, Init, Push 3 → min 2 ✅[^lab] |
| `heap.Fix(h, i)` | Restore order after changing element `i` ✅[^heap]; setting the last to 0 then Fix → min 0 ✅[^lab] |
| `heap.Remove(h, i)` | Removes and returns element `i` ✅[^heap]; `Remove(h, 0)` returned the minimum 0 ✅[^lab] |
| `h.Pop()` (your method) | Removes the last slice element, no ordering: `{5,2,8}` → 8 ✅[^lab] |
| Max-heap | Invert `Less` ✅[^heap] |
| `list.New()`, zero `list.List` | Both usable ✅[^lab] |
| `l.Remove(e)` with `e` from another list | Returns `e.Value`, changes nothing ✅[^lab] |
| `e.Next()` after `l.Remove(e)` | `nil` ✅[^lab] |
| `l.MoveToFront(e)` | `[a b c]` → `[c a b]` ✅[^lab] |
| `ring.New(n)`, `r.Do(f)`, `r.Move(k)`, `r.Unlink(k)` | n elements; visit in order; step k (negative = back); remove k and return them as a ring ✅[^lab] |

### Hashes

| Hash of `"hello"` | Value ✅[^lab] |
|---|---|
| `fnv.New32a` | `0x4f9f2cab` (`Sum(nil)` bytes `4f9f2cab`, big-endian) |
| `fnv.New64a` | `0xa430d84680aabd0b` |
| `crc32.ChecksumIEEE` (also `crc32.Update` over `"hel"` then `"lo"`) | `0x3610a686` |
| `crc32.Checksum(…, crc32.MakeTable(crc32.Castagnoli))` | `0x9a71bb4c` |
| `crc64.Checksum(…, crc64.MakeTable(crc64.ISO))` | `0x3c3eeee2d8100000` |
| `crc64.Checksum(…, crc64.MakeTable(crc64.ECMA))` | `0x9b1edae5dbb937b1` |

| `hash/maphash` | Behaviour |
|---|---|
| `maphash.String(seed, s)`, `Bytes`, `Comparable` (Go 1.24) | Depends only on seed and value ✅[^maphash] ✅[^go124] |
| Two `MakeSeed()` seeds | Different results ✅[^lab] |
| `MakeSeed()` in the next process | A different value for the same string (`0xc78a59d4872971be`, then `0xede49b89fb8974c3`) ✅[^lab] |
| Zero `maphash.Hash` | Random seed on first use; two zero hashes disagreed ✅[^maphash] ✅[^lab] |
| `Hash.SetSeed(s)` + writes in parts | Equals `String(s, whole)` ✅[^lab] |
| Concurrency | `Hash` not safe for concurrent use; `Seed` is ✅[^maphash] |
| Security | Not cryptographic ✅[^maphash] |

### `math/big` and `math/bits`

| Call | Result ✅[^lab] |
|---|---|
| `new(big.Int).MulRange(1, 30)` | 265252859812191058636308480000000, `BitLen` 108 |
| `z.Exp(2, 100, 1000000007)` | 976371285 |
| `yy := xx; yy.Add(yy, 5)` | changes `xx` (shared pointer); use `cp.Set(xx)` for a copy |
| `new(big.Rat).Add(1/3, 1/6)` | `1/2` |
| `big.Float` prec 200, `1/3`, printed with `Text('g', 40)` | 40 significant 3s (the 40 is the format's digit count, not the precision; corrected on 2026-12-04, the row first omitted the format) |
| `SetString("0x1f", 0)` / `SetString("12a", 10)` | 31, true / false |
| `bits.OnesCount(255)`, `LeadingZeros64(1)`, `TrailingZeros(8)`, `Len(8)` | 8, 63, 3, 4 |
| `bits.RotateLeft8(0b00010001, ±1)` | `00100010` / `10001000` |
| `bits.Add64(MaxUint64, 1, 0)` | sum 0, carry 1 |
| `bits.Mul64(1<<63, 4)` | hi 2, lo 0 |
| `bits.Div64(1, 0, 1)` | panic `runtime error: integer overflow` |

`big` methods write the result into the receiver, which may also be an operand ✅[^big].

### `compress/gzip`

| Case | Result |
|---|---|
| `Writer.Close` | Flushes, writes the footer; does not close the underlying writer ✅[^gzip] |
| Footer | Last 8 bytes: CRC-32 IEEE of the data, then its length, little-endian (`0x0fd7564c`, 1100) ✅[^lab] |
| `Flush` without `Close`, then read | `unexpected EOF` ✅[^lab] |
| CRC byte flipped / 4 bytes cut | `gzip: invalid checksum` / `unexpected EOF` ✅[^lab] |
| Two members concatenated | Read as one: `first|second`; `Multistream(false)`: `first|` ✅[^gzip] ✅[^lab] |
| `NewReader` on non-gzip bytes | `unexpected EOF` ✅[^lab] |
| `NewWriterLevel(w, 10)` | `gzip: invalid compression level: 10` ✅[^lab] |
| `Header.Name`, `ModTime` | Round-trip ✅[^lab] |

### Archive path checks

| Setting | `zip.NewReader` with `../evil.txt` | `tar.Reader.Next` on `../evil.txt` |
|---|---|---|
| Default (go1.27.4) | no error ✅[^lab] | no error ✅[^lab] |
| `GODEBUG=zipinsecurepath=0,tarinsecurepath=0` | `zip: insecure file path` (`ErrInsecurePath`), reader still returned ✅[^zip] ✅[^lab] | `archive/tar: insecure file path` ✅[^lab] |
| zip `fs.FS` `Open("../evil.txt")` | `invalid argument` in both ✅[^lab] | — |

## Lookup notes
- Persist or exchange FNV or CRC values, never `maphash` values, unless you store the seed ✅[^lab].
- `maphash.Comparable` hashes equal values equally; it needs Go 1.24 ✅[^maphash] ✅[^go124].
- Call `Close` on the gzip writer, not only `Flush`, and check its error before using the bytes.

## Takeaways
- Use `heap.Push`/`heap.Pop`/`heap.Fix` on heaps, never the methods directly. [rule-candidate]
- Check the error of `gzip.Writer.Close`; without it the stream has no footer. [rule-candidate]
- Treat archive entry names as untrusted: the default reader accepts `../` (see `GB-X9`).

## Verification status
- Verified: 45 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/go/containers-hashing-compression-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, `--network none`): `main.go`, `run.sh`, raw output `out/run.txt`. [^lab]
- [Package container/heap](https://pkg.go.dev/container/heap) — Go team, go1.27.4. Rank 1. Backs: Catalog (containers). [^heap]
- [Package hash/maphash](https://pkg.go.dev/hash/maphash) — Go team, go1.27.4. Rank 1. Backs: Catalog (maphash), Lookup notes. [^maphash]
- [Package math/big](https://pkg.go.dev/math/big) — Go team, go1.27.4. Rank 1. Backs: Catalog (receiver rule). [^big]
- [Package compress/gzip](https://pkg.go.dev/compress/gzip) — Go team, go1.27.4. Rank 1. Backs: Catalog (gzip). [^gzip]
- [Package archive/zip](https://pkg.go.dev/archive/zip) — Go team, go1.27.4. Rank 1. Backs: Catalog (archive path checks). [^zip]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: Catalog and Lookup notes (`maphash.Comparable`). [^go124]
- `go/standard-library/containers-hashing-and-compression-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `go/standard-library/containers-hashing-and-compression-deep-dive.md` — how each rule works, with the lab narrative.
- `go/best-practices/security.md` — `GB-X9`.
- `go/standard-library/crypto-and-tls.md` — cryptographic hashes.
