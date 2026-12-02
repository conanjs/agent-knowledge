---
schema: knowledge-doc/v1
type: concept
topic: dotnet/performance
status: verified
applies-to: [".NET 10 (runtime 10.0.12) on Apple M2, macOS 26.1 arm64 (128-bit AdvSimd/NEON)", ".NET 10 (runtime 10.0.12) on an Intel Core i7-10750H (AVX2, no AVX-512), x64 Linux container on Windows 11: flags and results only, no timings", "C# 14", "System.Numerics.Tensors 10.0.12"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [dotnet, csharp, simd, vectorization, vector128, vector-t, hardware-intrinsics, advsimd, neon, ishardwareaccelerated, tensorprimitives, enablehwintrinsic, sve, jitdisasm]
ranked-sources: true
---

# SIMD and vectorization in .NET

## Summary
**TL;DR:** SIMD (single instruction, multiple data) applies one operation to several values at once ✅[^simd]. .NET exposes it in layers:
- **`Vector<T>`** has a width that depends on the CPU (central processing unit) ✅[^simd].
- **`Vector64`–`Vector512`** have fixed widths and are the recommended starting point for new algorithms ✅[^simd].
- **Platform intrinsics** (`AdvSimd`, `Avx2`, …) map to single instructions ✅[^simd].
- **`TensorPrimitives`** is ready-made vectorized math over spans ✅[^simd].

On the lab's Apple M2, `Vector128` was accelerated and `Vector256` and `Vector512` were not, and `Vector<int>.Count` was 4 ✅[^lab]. On an x64 Intel Core i7-10750H, `Vector128` and `Vector256` were accelerated, `Vector64` and `Vector512` were not, and `Vector<int>.Count` was 8 ✅[^x64]. Summing a million `int`s took 150 µs (microseconds) with `Vector128` against 329–343 µs for a scalar loop, after warm-up ✅[^lab].

The traps are correctness and fallbacks:
- **The tail.** A loop that ignores the leftover elements returned the wrong sum ✅[^lab].
- **Overflow.** Vector additions wrapped silently, while LINQ `Sum` threw `OverflowException` ✅[^lab].
- **Floating point.** A vectorized `float` sum differed from the sequential one ✅[^lab] ✅[^tensor-sum]. On x64, `TensorPrimitives.Sum` gave three different totals for the same array, depending on which instruction sets were enabled ✅[^x64].
- **No acceleration.** With hardware intrinsics turned off (`DOTNET_EnableHWIntrinsic=0`) ✅[^simd], hand-written `Vector128` code ran 5.6 times slower than scalar code, while the built-in methods fell back to scalar speed ✅[^lab].
**Use this when:** you consider writing vectorized loops, want to know what your CPU accelerates, see different floating-point results between machines, or need to test the non-accelerated path.
**Not this doc:** spans and `SearchValues` → `dotnet/performance/span-and-memory.md`; warm-up and BenchmarkDotNet → `dotnet/performance/measuring-and-reducing-allocations.md`; JIT (just-in-time compiler) tiers and `DOTNET_JitDisasm` → `dotnet/runtime/jit-tiering-and-aot.md`; generic math (`INumber<T>`) → `dotnet/generics/generic-math.md`. On x64 (AVX2, Advanced Vector Extensions 2), only the flags and results were checked, on a machine without AVX-512; x64 timings were not measured here.

## Problem
- A hand-written vector loop is fast on the developer's machine and slower than a plain loop on another one.
- A vectorized sum is off by a few hundred, because the last 3 elements never got added.
- A financial total silently wraps around instead of failing.
- A `float` total over a million values moves by about 200 after "only an optimization".
- A benchmark says the built-in `span.Count` is three times slower than a hand-written loop.

## Mental model
**Analogy:** a scalar loop is a cashier scanning items one by one. A vector loop is a cashier who scans a tray of four at once, which is four times fewer motions as long as items come in full trays. Leftovers that don't fill a tray must still be scanned, or the bill is wrong. Some shops (CPUs) have trays of four, some of eight or sixteen, and some have none. In a shop with no trays, insisting on "tray mode" means simulating it item by item, which is slower than just scanning.

**Artifact** (lab, .NET 10.0.12 on Apple M2 ✅[^lab]):
```csharp
int[] a = data;                                       // the input array
ref int r = ref MemoryMarshal.GetArrayDataReference(a); // a reference to a[0]
var acc = Vector128<int>.Zero; int i = 0;
for (; i <= a.Length - Vector128<int>.Count; i += Vector128<int>.Count)
    acc += Vector128.LoadUnsafe(ref r, (nuint)i);   // tier-1 code: ldr q17 / add v16.4s, v16.4s, v17.4s
int sum = Vector128.Sum(acc);                       // addv s16, v16.4s
for (; i < a.Length; i++) sum += a[i];              // the tail: the elements that do not fill a vector
```

## How it works
Four kinds of actor take part:
- **Your code**: written against `Vector128<T>`, `Vector<T>` or intrinsics.
- **The JIT**: it turns `IsHardwareAccelerated` and `Count` into constants and emits SIMD instructions.
- **The CPU**: on the M2, 128-bit NEON registers.
- **Library code**: LINQ (Language-Integrated Query), span helpers and `TensorPrimitives`, which already contain vector paths.

1. **What the machine accelerates.** The lab's M2 printed:
   - `Vector.IsHardwareAccelerated=True`, with `Vector<byte>.Count=16` and `Vector<int>.Count=4`.
   - `Vector64` and `Vector128` accelerated; `Vector256` and `Vector512` not.
   - `AdvSimd` and `AdvSimd.Arm64` supported; `Sve`, `Sse2`, `Avx2` and `Avx512F` not ✅[^lab].

   The x64 machine (an Intel Core i7-10750H, in a Linux container) printed ✅[^x64]:
   - `Vector.IsHardwareAccelerated=True`, with `Vector<byte>.Count=32` and `Vector<int>.Count=8`: twice the M2's width.
   - `Vector128` and `Vector256` accelerated; `Vector64` and `Vector512` not.
   - `Sse2`, `Sse42`, `Avx` and `Avx2` supported; `Avx512F`, `AdvSimd` and `AdvSimd.Arm64` not.

   `Vector<T>`'s length is fixed for the life of the process but depends on the CPU, and the JIT treats `Count` as a constant ✅[^simd].
2. **Checks are free; fallbacks are not.**
   - **The cross-platform types run everywhere.** `Vector<T>` and `Vector64`–`Vector512` work without SIMD hardware, through software fallbacks ✅[^simd]. Platform intrinsics have no fallback: on the M2, `Sse2.Add` threw `PlatformNotSupportedException`, and with `DOTNET_EnableHWIntrinsic=0` so did `AdvSimd.Add`, while `Vector128`'s `+` still returned `<3, 3, 3, 3>` ✅[^lab]. The x64 run mirrored it: `AdvSimd.Add` threw `PlatformNotSupportedException`, `Sse2.Add` and `Avx2.Add` worked until `DOTNET_EnableHWIntrinsic=0` made both throw, and `Vector128`'s `+` returned `<3, 3, 3, 3>` in every run ✅[^x64]. Guard each intrinsic with its class's `IsSupported`.
   - **The checks cost nothing.** `IsHardwareAccelerated` and the `Count` properties become JIT-time constants, so untaken branches disappear. Read them where you need them instead of caching them ✅[^simd].
   - **Check each width.** An accelerated width does not guarantee every operation on it, or the narrower width, is accelerated ✅[^simd].
3. **Testing the other paths.** `DOTNET_EnableHWIntrinsic=0` disables intrinsics, so `Vector128`, `Vector64` and `Vector<T>` report no acceleration. `DOTNET_EnableAVX2=0` does the same for `Vector256` on x64 ✅[^simd]. With `DOTNET_EnableHWIntrinsic=0` the lab printed `False` for every flag ✅[^lab]. On x64 the switches did this ✅[^x64]:

   | Setting | Flags printed | `Vector<int>.Count` |
   |---|---|---|
   | none | `Vector128`, `Vector256`, `Avx`, `Avx2` true | 8 |
   | `DOTNET_EnableAVX2=0` | `Vector256` and `Avx2` false; `Vector128` and `Avx` still true | 4 |
   | `DOTNET_EnableAVX=0` | `Vector256`, `Avx` and `Avx2` false; `Vector128` true | 4 |
   | `DOTNET_EnableHWIntrinsic=0` | every flag false, `Vector.IsHardwareAccelerated` too | 4 |

   On the M2, the same build with `DOTNET_EnableHWIntrinsic=0` then took ✅[^lab]:

   | Code | Time per run |
   |---|---|
   | Hand-written `Vector128` sum | 1,875 µs (5.6 times the scalar 335 µs) |
   | Hand-written `Vector128` byte count | 974 µs (2.7 times the scalar 355 µs) |
   | LINQ `Sum` | 407 µs |
   | `TensorPrimitives.Sum` | 388 µs |
   | `span.Count` | 347 µs |
4. **What the JIT emits.** In the lab's tier-1 code for the loop above, each iteration was one 128-bit load (`ldr q17, [x1, x5]`) and one `add v16.4s, v16.4s, v17.4s` adding four `int`s, and the final `Vector128.Sum` became `addv s16, v16.4s` ✅[^lab].
5. **Speed after warm-up.** Each method was warmed up with 900 calls and pauses, then measured as the median of 7 runs of 50 calls, at load averages 4–10 on the shared 8-core machine ✅[^lab].

   | Task, 1 million values | Code | Median time |
   |---|---|---|
   | `int` sum | scalar loop | 329–343 µs |
   | `int` sum | `Vector128` | 150–151 µs |
   | `int` sum | `TensorPrimitives.Sum` | 150–153 µs |
   | `int` sum | LINQ `Sum` | 192–193 µs |
   | byte count | scalar loop | 367–380 µs |
   | byte count | hand-written `Vector128` | 64–65 µs |
   | byte count | `MemoryExtensions.Count` | 63–65 µs |

   - **Why LINQ is slower.** LINQ `Sum` vectorizes `int` spans with overflow checks. Where `Vector<T>` is 128 bits, it does not vectorize `long` at all, because checking overflow costs more than it saves ✅[^linq-sum].
   - **The span helpers check too.** They test `Vector128.IsHardwareAccelerated` before their vector paths ✅[^spanhelpers].
   - **Short warm-ups mislead.** An earlier run with only about 100 warm-up calls measured LINQ `Sum` at 376–400 µs and `span.Count` at 192–239 µs. A short warm-up made the built-ins look two to three times slower than they are ✅[^lab].
6. **The tail.** A buffer rarely divides evenly into vectors, so the leftover elements need handling. One robust way is to reprocess the last full vector, masking an overlap that a sum would otherwise count twice ✅[^simd]. In the lab, a `Vector128` loop without a tail loop returned −791,339 for 1,000,003 values whose true sum was −791,803. The difference, −464, is exactly the last three values (806, −996, −274) ✅[^lab]. The same input, rebuilt as `new Random(42).Next(-1000, 1000)` 1,000,003 times, gave the same −791,339 on x64 for both a `Vector128` and a `Vector256` loop without a tail, because 1,000,000 is a multiple of both widths; with the tail loop, both returned −791,803 ✅[^x64].
7. **Overflow.** For 64 copies of `int.MaxValue`, the scalar unchecked loop, the `Vector128` loop and `TensorPrimitives.Sum` all returned −64, while LINQ `Sum` threw `OverflowException` ✅[^lab]; on x64 a `Vector256` loop joined the −64 group, and LINQ threw again ✅[^x64]. LINQ tracks overflow inside its vector loop ✅[^linq-sum].
8. **Floating point.** Vector code adds in a different order, so rounding differs. `TensorPrimitives.Sum` may use architecture-specific instructions, and its exact results may differ between operating systems and architectures ✅[^tensor-sum]. For one million `float`s, the lab's sums were ✅[^lab]:

   | Method | Result |
   |---|---|
   | Sequential `float` loop | 138,790.3 |
   | `Vector128` | 138,997.6 |
   | `TensorPrimitives.Sum` | 138,997.6 |
   | Accumulated in `double` | 138,999.96 |

   Here the four partial sums of the vector code happened to be more accurate than the single sequential one.

   On x64 the input was one million `new Random(42).NextSingle()` values (a different array from the M2's), and the totals were ✅[^x64]:

   | Method | No setting | `DOTNET_EnableAVX2=0` | `DOTNET_EnableHWIntrinsic=0` |
   |---|---|---|---|
   | Sequential `float` loop | 499,848.28 | 499,848.28 | 499,848.28 |
   | `Vector128` | 499,853.8 | 499,853.8 | 499,853.8 |
   | `Vector256` | 499,854.94 | 499,854.94 | 499,854.94 |
   | `TensorPrimitives.Sum` | 499,854.9 | 499,853.8 | 499,848.28 |
   | Accumulated in `double` | 499,854.34 | 499,854.34 | 499,854.34 |

   The hand-written loops always add in the same order, accelerated or not, so their totals never moved. `TensorPrimitives.Sum` changed with the setting: with AVX2 it gave a total of its own, different even from the simple `Vector256` loop; without AVX2 it matched the `Vector128` loop, and without intrinsics the sequential loop.
9. **Experimental instruction sets.** Using `System.Runtime.Intrinsics.Arm.Sve` without suppressing SYSLIB5003 failed the build in the lab ✅[^lab]. Sve has been experimental since .NET 9 ✅[^syslib5003].

## Worked example
Counting commas in a 1,000,000-byte buffer on the M2 ✅[^lab]:

| Step | Code | Median time | Result |
|---|---|---|---|
| 1 | `foreach (var b in a) if (b == v) c++;` | 367–380 µs | 3,958 |
| 2 | `Vector128.Equals` + `ExtractMostSignificantBits` + `PopCount` per 16 bytes, plus a scalar tail | 64–65 µs | 3,958 |
| 3 | `text.AsSpan().Count((byte)0x2C)` | 63–65 µs | 3,958 |
| 4 | Step 2 with `DOTNET_EnableHWIntrinsic=0` | 974 µs | slower than step 1 |
| 5 | Step 3 with `DOTNET_EnableHWIntrinsic=0` | 347 µs | about step 1's speed |

The built-in call in step 3 is as fast as the hand-written vector loop and also degrades gracefully, so it is the better choice.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Loop bound `i < a.Length` with full-width loads | The last loads need `Count` elements where fewer remain: a checked load such as `Vector128.Create(span)` throws `ArgumentOutOfRangeException` ✅[^v128-create], and `LoadUnsafe` reads from a reference, so nothing stops it at the array's end | `i < a.Length` guarantees one element, not `Count`; loop to `a.Length - Count` and handle the tail ✅[^simd] |
| Hand-written vector code on a CPU without acceleration | Slower than scalar code ✅[^lab] | Software fallback ✅[^simd]; branch on `IsHardwareAccelerated` and keep a scalar path |
| `long` sum through LINQ on arm64 | Not vectorized ✅[^linq-sum] | Overflow checks on two-element vectors cost more than they save ✅[^linq-sum] |
| Results compared bit-for-bit across machines | `float` results can differ ✅[^tensor-sum]; on one x64 machine, `TensorPrimitives.Sum` changed with `DOTNET_EnableAVX2=0` and `DOTNET_EnableHWIntrinsic=0` ✅[^x64] | Different instruction sets and summation order |
| Benchmark with a short warm-up | Built-ins look 2–3 times slower ✅[^lab] | They had not finished tiering; see `dotnet/performance/measuring-and-reducing-allocations.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Built-in span, LINQ and `TensorPrimitives` methods | Vectorized, with the tail and hardware fallbacks handled ✅[^lab]; overflow and floating-point order remain the caller's decisions | Only the operations they offer; `TensorPrimitives` is a package |
| `Vector128<T>` by hand | Fine control; the recommended start ✅[^simd] | Tail, overflow and fallback are yours; test with `EnableHWIntrinsic=0` |
| `Vector<T>` | Width adapts to the CPU ✅[^simd] | Width unknown at compile time ✅[^simd] |
| Platform intrinsics (`AdvSimd`, `Avx2`) | Instructions the portable API (application programming interface) lacks ✅[^simd] | One code path per architecture; `PlatformNotSupportedException` without the hardware ✅[^lab] |

## Takeaways
- Look for a built-in vectorized API (`MemoryExtensions`, LINQ on arrays, `TensorPrimitives`) before writing SIMD code. [rule-candidate]
- In hand-written vector code, branch on `IsHardwareAccelerated`, keep a scalar fallback, and handle the tail. [rule-candidate]
- Decide on overflow and floating-point reproducibility before vectorizing a sum.
- Run tests once with `DOTNET_EnableHWIntrinsic=0` (and on x64 once with `DOTNET_EnableAVX2=0`) to exercise the other paths. [rule-candidate]
- Measure the steady-state speed of vector code only after warm-up, and measure cold start separately when that is what matters.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 on an Apple M2 with 8 cores). Every behaviour marked with this note ran there on 2026-12-01: `simd.cs` and `count.cs`, built with `-c Release` and `System.Numerics.Tensors` 10.0.12, the latter run as a built DLL (dynamic-link library) with and without `DOTNET_ReadyToRun=0` and `DOTNET_EnableHWIntrinsic=0`, plus `DOTNET_JitDisasm="K:V128"` with `DOTNET_JitStdOutFile`, and `pnse.cs` for platform intrinsics with and without `DOTNET_EnableHWIntrinsic=0`. Load averages are quoted with the timings, which come from a shared machine. [^lab]
- `dotnet/lab-setup.md` (Step 13's container method), x64 re-run on 2026-12-02 — `simd.cs` with `System.Numerics.Tensors` 10.0.12, built with `-c Release` in `mcr.microsoft.com/dotnet/sdk:10.0.401` (SDK 10.0.401, runtime 10.0.12, Ubuntu 24.04.5, linux/amd64) and run as a built DLL with no setting, `DOTNET_EnableHWIntrinsic=0`, `DOTNET_EnableAVX2=0` and `DOTNET_EnableAVX=0`. Machine: x64, Linux container on Windows 11 Pro 10.0.26300 (Docker Desktop 29.9.2), an ASUS ROG Strix G512LI laptop with an Intel Core i7-10750H (6 cores, 12 threads; AVX2, no AVX-512; `/proc/cpuinfo` in the container lists `avx2`). The macOS lab ran arm64; this run is x86-64. It checked flags, exceptions and results only: no timings were taken, because other jobs shared the machine. The same probe built natively on the Windows host could not run: Smart App Control refused to load `simd.dll` (`FileLoadException`, 0x800711C7, "An Application Control policy has blocked this file"). [^x64]
- [Use SIMD and hardware intrinsics in .NET](https://learn.microsoft.com/en-us/dotnet/standard/simd) — Microsoft, updated 2026-07-18. Rank 1. Backs: the API layers and the recommended starting point; `Vector<T>` width; software fallbacks; JIT-constant checks; per-width checks; tail handling; `DOTNET_EnableHWIntrinsic` and `DOTNET_EnableAVX2`. [^simd]
- [Vector128.Create Method](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.intrinsics.vector128.create) — Microsoft, living. Rank 1. Backs: `Create(ReadOnlySpan<T>)` throws `ArgumentOutOfRangeException` when the span is shorter than `Count`. [^v128-create]
- [Sum.cs (System.Linq), release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Linq/src/System/Linq/Sum.cs) — .NET runtime team, 2025. Rank 1. Backs: vectorized `int` sums with overflow tracking; no `long` vectorization on 128-bit `Vector<T>`. [^linq-sum]
- [SpanHelpers.T.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.CoreLib/src/System/SpanHelpers.T.cs) — .NET runtime team, 2025. Rank 1. Backs: span helpers check `Vector128.IsHardwareAccelerated` before vector paths. [^spanhelpers]
- [TensorPrimitives.Sum Method](https://learn.microsoft.com/en-us/dotnet/api/system.numerics.tensors.tensorprimitives.sum) — Microsoft, living. Rank 1. Backs: architecture-specific instructions; results may differ between operating systems or architectures. [^tensor-sum]
- [Experimental features overview (SYSLIB5001–SYSLIB5999)](https://learn.microsoft.com/en-us/dotnet/fundamentals/syslib-diagnostics/experimental-overview) — Microsoft, living. Rank 1. Backs: SYSLIB5003, `Sve` experimental since .NET 9. [^syslib5003]

## Related
- `dotnet/performance/span-and-memory.md` — the spans these loops read and `SearchValues`.
- `dotnet/performance/measuring-and-reducing-allocations.md` — warm-up and BenchmarkDotNet.
- `dotnet/runtime/jit-tiering-and-aot.md` — tiering and reading JIT disassembly.
- `dotnet/best-practices/performance-strings-and-collections.md` — performance practices that come before SIMD.
