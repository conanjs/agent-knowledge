---
schema: knowledge-doc/v1
type: concept
topic: dotnet/performance
status: verified
applies-to: [".NET 10 (runtime 10.0.12) on Apple M2, macOS 26.1 arm64 (128-bit AdvSimd/NEON)", ".NET 10 (runtime 10.0.12) on an Intel Core i7-10750H (AVX2, no AVX-512), x64 Linux container on Windows 11: flags and results only, no timings", ".NET 10 (runtime 10.0.12) on an Intel Core i7-10750H x64 (AVX2, no AVX-512), in the mcr.microsoft.com/dotnet/sdk:10.0.401 linux/amd64 container on Windows 11 (Docker Desktop WSL2 VM); capability flags also natively on Windows 11 through PowerShell 7.6.9 (.NET 10.0.14)", "Windows 11 x64 native (Smart App Control off), runtime 10.0.12: flags and results (2026-12-02), timings on a quiet machine (2026-12-03)", "C# 14", "System.Numerics.Tensors 10.0.12", "Apple M2, macOS 26.1 arm64, .NET 10.0.15 (SDK 10.0.404), System.Numerics.Tensors 10.0.12: quiet re-run of the rebuilt probes at a one-minute load average below 2, flags, results and timings (2026-12-03)"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [dotnet, csharp, simd, vectorization, vector128, vector256, vector-t, hardware-intrinsics, advsimd, neon, avx2, x64, ishardwareaccelerated, tensorprimitives, enablehwintrinsic, enableavx2, sve, jitdisasm]
ranked-sources: true
---

# SIMD and vectorization in .NET

## Summary
**TL;DR:** SIMD (single instruction, multiple data) applies one operation to several values at once ✅[^simd]. .NET exposes it in layers:
- **`Vector<T>`** has a width that depends on the CPU (central processing unit) ✅[^simd].
- **`Vector64`–`Vector512`** have fixed widths and are the recommended starting point for new algorithms ✅[^simd].
- **Platform intrinsics** (`AdvSimd`, `Avx2`, …) map to single instructions ✅[^simd].
- **`TensorPrimitives`** is ready-made vectorized math over spans ✅[^simd].

On the lab's Apple M2, `Vector128` was accelerated and `Vector256` and `Vector512` were not, and `Vector<int>.Count` was 4 ✅[^lab]. Summing a million `int`s took 150 µs (microseconds) with `Vector128` against 329–343 µs for a scalar loop, after warm-up ✅[^lab]. A quiet re-run on the same M2 with the probe rebuilt for x64 (runtime 10.0.15) measured 194–206 µs against 341–364 µs, a smaller gain ✅[^m2quiet].

On an x64 Intel Core i7-10750H, which has AVX2 (Advanced Vector Extensions 2) but no AVX-512, `Vector128` and `Vector256` were accelerated, `Vector64` and `Vector512` were not, and `Vector<int>.Count` was 8 ✅[^x64-untimed] ✅[^x64]. There, in a Linux container, the same sum took 112–120 µs with `Vector128`, 68–71 µs with `Vector256` and 332–352 µs for the scalar loop ✅[^x64]; natively on Windows, 108 µs, 70–76 µs and 327–344 µs ✅[^winnative-timed].

The traps are correctness and fallbacks:
- **The tail.** A loop that ignores the leftover elements returned the wrong sum ✅[^lab].
- **Overflow.** Vector additions wrapped silently, while LINQ `Sum` threw `OverflowException` ✅[^lab].
- **Floating point.** A vectorized `float` sum differed from the sequential one ✅[^lab] ✅[^tensor-sum]. On x64, `TensorPrimitives.Sum` gave three different totals for the same array, depending on which instruction sets were enabled ✅[^x64-untimed].
- **No acceleration.** With hardware intrinsics turned off (`DOTNET_EnableHWIntrinsic=0`) ✅[^simd], hand-written `Vector128` code ran 5.6 times slower than scalar code on the M2 (5.3–5.4 times in the quiet re-run ✅[^m2quiet]) and 10.6–11.0 times slower on the x64 machine, while the built-in methods fell back to scalar speed ✅[^lab] ✅[^x64].
**Use this when:** you consider writing vectorized loops, want to know what your CPU accelerates, see different floating-point results between machines, or need to test the non-accelerated path.
**Not this doc:** spans and `SearchValues` → `dotnet/performance/span-and-memory.md`; warm-up and BenchmarkDotNet → `dotnet/performance/measuring-and-reducing-allocations.md`; JIT (just-in-time compiler) tiers and `DOTNET_JitDisasm` → `dotnet/runtime/jit-tiering-and-aot.md`; generic math (`INumber<T>`) → `dotnet/generics/generic-math.md`. The x64 machine ran the probes twice: an untimed run, while other jobs shared the machine, checked only the flags and results; a timed run, on the quiet machine, gave the x64 timings. AVX-512 behaviour was not measured: the x64 lab CPU has no AVX-512 ✅[^x64].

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
- **The CPU**: on the M2, 128-bit NEON registers; on the x64 machine, 256-bit AVX2 registers ✅[^x64].
- **Library code**: LINQ (Language-Integrated Query), span helpers and `TensorPrimitives`, which already contain vector paths.

1. **What the machine accelerates.** The lab's M2 printed:
   - `Vector.IsHardwareAccelerated=True`, with `Vector<byte>.Count=16` and `Vector<int>.Count=4`.
   - `Vector64` and `Vector128` accelerated; `Vector256` and `Vector512` not.
   - `AdvSimd` and `AdvSimd.Arm64` supported; `Sve`, `Sse2`, `Avx2` and `Avx512F` not ✅[^lab].

   The quiet M2 re-run of the rebuilt `simd.cs` (runtime 10.0.15) printed the same values, and `False` for every x86 class it lists ✅[^m2quiet].

   The x64 machine (an Intel Core i7-10750H) printed, in a Linux container, the flags below. The untimed run printed a subset (`Sse2`, `Sse42`, `Avx`, `Avx2`, `Avx512F`, `AdvSimd` and `AdvSimd.Arm64`) with the same values ✅[^x64-untimed]; a native read of the same properties on Windows, through PowerShell, matched every flag it covered (all but `AdvSimd.Arm64` and `Sve`) ✅[^x64]. With Smart App Control off, the untimed `simd.cs` itself ran natively on Windows and printed the same flags, exceptions, sums and `TensorPrimitives` results as the container under all four settings ✅[^winnative]:
   - `Vector.IsHardwareAccelerated=True`, with `Vector<byte>.Count=32` and `Vector<int>.Count=8`: twice the M2's width.
   - `Vector128` and `Vector256` accelerated; `Vector64` and `Vector512` not.
   - `X86Base`, `Sse` to `Sse42`, `Popcnt`, `Avx`, `Avx2`, `Fma`, `Bmi1`, `Bmi2` and `Lzcnt` supported; `AvxVnni`, `Avx512F`, `Avx512BW`, `Avx512CD`, `Avx512DQ`, `Avx512Vbmi`, `Avx10v1`, `AdvSimd`, `AdvSimd.Arm64` and `Sve` not.

   `Vector<T>`'s length is fixed for the life of the process but depends on the CPU, and the JIT treats `Count` as a constant ✅[^simd].
2. **Checks are free; fallbacks are not.**
   - **The cross-platform types run everywhere.** `Vector<T>` and `Vector64`–`Vector512` work without SIMD hardware, through software fallbacks ✅[^simd]. Platform intrinsics have no fallback: on the M2, `Sse2.Add` threw `PlatformNotSupportedException`, and with `DOTNET_EnableHWIntrinsic=0` so did `AdvSimd.Add`, while `Vector128`'s `+` still returned `<3, 3, 3, 3>` ✅[^lab]. On the x64 machine, `Sse2.Add` and `Avx2.Add` returned their sums, `AdvSimd.Add` and `Avx512F.Add` threw `PlatformNotSupportedException`, and `Vector512`'s `+` still returned sixteen 3s in software ✅[^x64]. In the untimed x64 run, `DOTNET_EnableHWIntrinsic=0` made `Sse2.Add` and `Avx2.Add` throw too, and `Vector128`'s `+` returned `<3, 3, 3, 3>` in every run ✅[^x64-untimed]. Guard each intrinsic with its class's `IsSupported`.
   - **The checks cost nothing.** `IsHardwareAccelerated` and the `Count` properties become JIT-time constants, so untaken branches disappear. Read them where you need them instead of caching them ✅[^simd].
   - **Check each width.** An accelerated width does not guarantee every operation on it, or the narrower width, is accelerated ✅[^simd].
3. **Testing the other paths.** `DOTNET_EnableHWIntrinsic=0` disables intrinsics, so `Vector128`, `Vector64` and `Vector<T>` report no acceleration. `DOTNET_EnableAVX2=0` does the same for `Vector256` on x64 ✅[^simd]. With `DOTNET_EnableHWIntrinsic=0` the lab printed `False` for every flag ✅[^lab]. On the x64 machine it also turned off every x86 class down to `Sse` and `X86Base`, and `Vector<int>.Count` dropped to 4. There `DOTNET_EnableAVX2=0` turned off `Vector256` and `Avx2`, and with them `Fma`, `Bmi1`, `Bmi2` and `Lzcnt`, while `Avx` stayed supported; `Vector<int>.Count` dropped to 4 and `Avx2.Add` threw `PlatformNotSupportedException` ✅[^x64]. The untimed x64 run also tried `DOTNET_EnableAVX=0`; there the switches did this ✅[^x64-untimed]:

   | Setting | Flags printed | `Vector<int>.Count` |
   |---|---|---|
   | none | `Vector128`, `Vector256`, `Avx`, `Avx2` true | 8 |
   | `DOTNET_EnableAVX2=0` | `Vector256` and `Avx2` false; `Vector128` and `Avx` still true | 4 |
   | `DOTNET_EnableAVX=0` | `Vector256`, `Avx` and `Avx2` false; `Vector128` true | 4 |
   | `DOTNET_EnableHWIntrinsic=0` | every flag false, `Vector.IsHardwareAccelerated` too | 4 |

   With `DOTNET_EnableHWIntrinsic=0`, the same build then took ✅[^lab] ✅[^x64] ✅[^winnative-timed] ✅[^m2quiet]:

   | Code | Time per run, M2 (arm64), macOS | Time per run, M2 (arm64), macOS, quiet re-run with the rebuilt probe | Time per run, x64 (i7-10750H), Linux container on Windows 11, Docker Desktop WSL2 VM | Time per run, x64 (same CPU), Windows 11 native (Smart App Control off) |
   |---|---|---|---|---|
   | Hand-written `Vector128` sum | 1,875 µs (5.6 times the scalar 335 µs) | 1,798–1,803 µs (5.3–5.4 times the scalar 335–339 µs) | 3,516–3,612 µs (10.6–11.0 times the scalar 328–332 µs) | 3,481–3,499 µs (10.8–11.2 times the scalar 312–324 µs) |
   | Hand-written `Vector256` sum | — | 909–914 µs | 3,074–3,097 µs | 3,018–3,019 µs |
   | Hand-written `Vector<int>` sum | — | 1,246–1,288 µs | 1,542–1,558 µs | 1,495–1,506 µs |
   | Hand-written `Vector128` byte count | 974 µs (2.7 times the scalar 355 µs) | 967–1,142 µs (2.6–3.3 times the scalar 348–378 µs) | 2,064 µs in both runs (6.7–7.0 times the scalar 296–309 µs) | 1,883–1,951 µs (6.7–6.9 times the scalar 282–283 µs) |
   | LINQ `Sum` | 407 µs | 397–401 µs | 352–361 µs | 414–441 µs |
   | `TensorPrimitives.Sum` | 388 µs | 380–398 µs | 346–359 µs | 334–349 µs |
   | `span.Count` | 347 µs | 348–406 µs | 296–304 µs | 285–314 µs |

   With `DOTNET_EnableAVX2=0` on the x64 machine, hand-written `Vector128` code kept its speed (sum 110–119 µs, byte count 40–44 µs), while hand-written `Vector256` code ran on two 128-bit halves: 221–232 µs for the sum, three times its AVX2 time but still faster than the scalar 338–343 µs. `Vector<int>` (now four lanes) took 170–188 µs, LINQ `Sum` 192–208 µs, `TensorPrimitives.Sum` 82–86 µs and `span.Count` 37–40 µs ✅[^x64]. Natively on Windows the same setting gave `Vector128` 116 µs and 39–42 µs, `Vector256` 218–232 µs against a scalar 318–389 µs, `Vector<int>` 154–160 µs, LINQ `Sum` 183–187 µs, `TensorPrimitives.Sum` 86–96 µs and `span.Count` 33 µs ✅[^winnative-timed].
4. **What the JIT emits.** In the lab's tier-1 code for the loop above, each iteration was one 128-bit load (`ldr q17, [x1, x5]`) and one `add v16.4s, v16.4s, v17.4s` adding four `int`s, and the final `Vector128.Sum` became `addv s16, v16.4s` ✅[^lab]. On the x64 machine the tier-1 OSR (on-stack replacement) code of the same loop added four `int`s per instruction with `vpaddd xmm0, xmm0, xmmword ptr [rdx+4*r8]`, and the `Vector256` loop eight with `vpaddd ymm0, ymm0, ymmword ptr [...]`, its `Vector256.Sum` starting with `vextracti128`. With `DOTNET_EnableAVX2=0`, the `Vector256` loop became pairs of 128-bit `vpaddd xmm` instructions joined by `vextractf128` ✅[^x64].
5. **Speed after warm-up.** Each method was warmed up with 900 calls and pauses, then measured as the median of 7 runs of 50 calls, at load averages 4–10 on the shared 8-core machine ✅[^lab]. The x64 column comes from two runs of a probe rebuilt with the same method and inputs, each started only when the Windows host's mean processor time was below 10% and its processor queue length below 2 over 10 seconds ✅[^x64]. Smart App Control on that host blocked locally built .NET code (a probe's apphost `.exe`, and its `.dll` with `UseAppHost=false`), so the x64 timings ran in a Linux container and no native Windows timings were taken ✅[^x64]. Smart App Control was turned off later that day; the native probes were built and smoke-tested then ✅[^winnative], and the native column comes from two runs on 2026-12-03 of the same probe, built natively, alone on the machine and behind the same quiet check ✅[^winnative-timed]. The quiet M2 column comes from two runs on 2026-12-03 of the same rebuilt `count.cs` on the lab's M2, on runtime 10.0.15 (10.0.12 in the first M2 column), each started at a one-minute load average below 2 ✅[^m2quiet].

   | Task, 1 million values | Code | Median time, M2 (arm64), macOS | Median time, M2 (arm64), macOS, quiet re-run with the rebuilt probe | Median time, x64 (i7-10750H), Linux container on Windows 11, Docker Desktop WSL2 VM | Median time, x64 (same CPU), Windows 11 native (Smart App Control off) |
   |---|---|---|---|---|---|
   | `int` sum | scalar loop | 329–343 µs | 341–364 µs | 332–352 µs | 327–344 µs |
   | `int` sum | `Vector128` | 150–151 µs | 194–206 µs | 112–120 µs | 108 µs |
   | `int` sum | `Vector256` | — | 103–147 µs | 68–71 µs | 70–76 µs |
   | `int` sum | `Vector<int>` | — | 200–213 µs | 92–93 µs | 90–104 µs |
   | `int` sum | `TensorPrimitives.Sum` | 150–153 µs | 203–213 µs | 65–70 µs | 60–66 µs |
   | `int` sum | LINQ `Sum` | 192–193 µs | 231–240 µs | 116–131 µs | 117–123 µs |
   | byte count | scalar loop | 367–380 µs | 357–393 µs | 307–313 µs | 280–294 µs |
   | byte count | hand-written `Vector128` | 64–65 µs | 89–117 µs | 40–41 µs | 40–42 µs |
   | byte count | hand-written `Vector256` | — | 54–107 µs | 24–25 µs | 23–26 µs |
   | byte count | `MemoryExtensions.Count` | 63–65 µs | 74–103 µs | 21–23 µs | 21–25 µs |

   - **Native Windows against the Linux container on the same CPU.** The ordering and the ratios held, and most native ranges overlap the container's. Outside the container's range in both native runs: the scalar byte count was faster natively (280–294 against 307–313 µs); with `DOTNET_EnableAVX2=0`, LINQ `Sum` was faster (183–187 against 192–208 µs); with `DOTNET_EnableHWIntrinsic=0`, LINQ `Sum` was slower (414–441 against 352–361 µs) ✅[^x64] ✅[^winnative-timed]. A first native pass, whose runs inherited empty `DOTNET_*` variables, gave other values in several rows; the References entry keeps them as superseded ✅[^winnative-timed].

   - **The quiet M2 re-run against the first M2 column.** The scalar rows stayed close (`int` sum 341–364 against 329–343 µs), while every vector and built-in row was slower in the re-run (rebuilt probe and runtime 10.0.15; this pass does not separate them), for example the `Vector128` sum 194–206 against 150–151 µs, so the `Vector128` gain over the scalar loop was 1.7–1.9 times instead of 2.2–2.3 ✅[^m2quiet]. The orderings held: vector code beat the scalar loops, and `MemoryExtensions.Count` was at least as fast as the hand-written `Vector128` count ✅[^m2quiet]. These medians are noisy: the two runs differed by up to twice (hand-written `Vector256` byte count 54 and 107 µs), and single timed runs of 50 calls spread widely (`MemoryExtensions.Count` 67.0–294.9 µs in the second run) ✅[^m2quiet]. The rebuilt probe also timed `Vector256` on the M2, where it is not accelerated: its `int` sum (103–147 µs) was faster than the `Vector128` one (194–206 µs) ✅[^m2quiet]. On x64 with `DOTNET_EnableAVX2=0`, an unaccelerated `Vector256` loop ran as pairs of 128-bit instructions (item 4) ✅[^x64]; this lab did not inspect the M2's JIT output, so why `Vector256` beat `Vector128` there is not known.

   - **Why LINQ is slower.** LINQ `Sum` vectorizes `int` spans with overflow checks. Where `Vector<T>` is 128 bits, it does not vectorize `long` at all, because checking overflow costs more than it saves ✅[^linq-sum].
   - **The span helpers check too.** They test `Vector128.IsHardwareAccelerated` before their vector paths ✅[^spanhelpers].
   - **Short warm-ups mislead.** An earlier run with only about 100 warm-up calls measured LINQ `Sum` at 376–400 µs and `span.Count` at 192–239 µs. A short warm-up made the built-ins look two to three times slower than they are ✅[^lab]. On the x64 machine, 100 warm-up calls without pauses measured LINQ `Sum` at 538 µs and `span.Count` at 40 µs, against 116–131 µs and 21–23 µs after the full warm-up ✅[^x64]. Natively on Windows the same short warm-up cost much less: LINQ `Sum` 157 µs, `span.Count` 38.9 µs and `TensorPrimitives.Sum` 131 µs, against 117–123 µs, 21–25 µs and 60–66 µs after the full warm-up, so the built-ins looked 1.3–2.2 times slower instead of up to 4.6 times; one run each, so this difference is a single observation ✅[^winnative-timed].
   - **Precompiled framework code did not matter after warm-up.** With `DOTNET_ReadyToRun=0` the x64 medians stayed in the same ranges, for example LINQ `Sum` 116–125 µs and `span.Count` 24–25 µs ✅[^x64], and natively 112–127 µs and 21 µs ✅[^winnative-timed]. On the quiet M2 re-run, 235–241 µs and 96–99 µs, against 231–240 µs and 74–103 µs without the variable ✅[^m2quiet].
6. **The tail.** A buffer rarely divides evenly into vectors, so the leftover elements need handling. One robust way is to reprocess the last full vector, masking an overlap that a sum would otherwise count twice ✅[^simd]. In the lab, a `Vector128` loop without a tail loop returned −791,339 for 1,000,003 values whose true sum was −791,803. The difference, −464, is exactly the last three values (806, −996, −274) ✅[^lab]. With the same input, rebuilt as `new Random(42).Next(-1000, 1000)` 1,000,003 times, the untimed x64 run returned −791,339 for both a `Vector128` and a `Vector256` loop without a tail, and −791,803 for both with the tail loop ✅[^x64-untimed]; the timed x64 run returned the same −791,339 for both loops without a tail ✅[^x64], and so did the quiet M2 re-run of the rebuilt probe ✅[^m2quiet]. 1,000,000 is a multiple of both widths, so 1,000,003 leaves 3 elements over for both.
7. **Overflow.** For 64 copies of `int.MaxValue`, the scalar unchecked loop, the `Vector128` loop and `TensorPrimitives.Sum` all returned −64, while LINQ `Sum` threw `OverflowException` ✅[^lab]. On the x64 machine a `Vector256` loop joined the −64 group and LINQ threw again ✅[^x64-untimed], and in the timed run the `Vector256` and `Vector<int>` loops returned −64 under every setting ✅[^x64]. On the quiet M2 re-run, the scalar unchecked loop, the `Vector128`, `Vector256` and `Vector<int>` loops and `TensorPrimitives.Sum` all returned −64, and LINQ threw ✅[^m2quiet]. LINQ tracks overflow inside its vector loop ✅[^linq-sum].
8. **Floating point.** Vector code adds in a different order, so rounding differs. `TensorPrimitives.Sum` may use architecture-specific instructions, and its exact results may differ between operating systems and architectures ✅[^tensor-sum]. For one million `float`s, the lab's sums were ✅[^lab]:

   | Method | Result |
   |---|---|
   | Sequential `float` loop | 138,790.3 |
   | `Vector128` | 138,997.6 |
   | `TensorPrimitives.Sum` | 138,997.6 |
   | Accumulated in `double` | 138,999.96 |

   Here the four partial sums of the vector code happened to be more accurate than the single sequential one.

   Each x64 run used float inputs of its own, because the macOS float inputs were not kept, so each run's digits compare only within its own table. In the untimed x64 run the input was one million `new Random(42).NextSingle()` values (a different array from the M2's), and the totals were ✅[^x64-untimed]:

   | Method | No setting | `DOTNET_EnableAVX2=0` | `DOTNET_EnableHWIntrinsic=0` |
   |---|---|---|---|
   | Sequential `float` loop | 499,848.28 | 499,848.28 | 499,848.28 |
   | `Vector128` | 499,853.8 | 499,853.8 | 499,853.8 |
   | `Vector256` | 499,854.94 | 499,854.94 | 499,854.94 |
   | `TensorPrimitives.Sum` | 499,854.9 | 499,853.8 | 499,848.28 |
   | Accumulated in `double` | 499,854.34 | 499,854.34 | 499,854.34 |

   The hand-written loops always add in the same order, accelerated or not, so their totals never moved. `TensorPrimitives.Sum` changed with the setting: with AVX2 it gave a total of its own, different even from the simple `Vector256` loop; without AVX2 it matched the `Vector128` loop, and without intrinsics the sequential loop.

   The timed x64 run used other inputs, one million `NextSingle()` values, so its digits compare only within its own table; the quiet M2 re-run below used the same `simd.cs`, so the same inputs ✅[^x64]:

   | Method | No variable (AVX2) | `DOTNET_EnableAVX2=0` | `DOTNET_EnableHWIntrinsic=0` |
   |---|---|---|---|
   | Sequential `float` loop | 500,135.78 | 500,135.78 | 500,135.78 |
   | `Vector128` | 500,139.94 | 500,139.94 | 500,139.94 |
   | `Vector256` | 500,140.25 | 500,140.25 | 500,140.25 |
   | `Vector<float>` | 500,140.25 | 500,139.94 | 500,139.94 |
   | `TensorPrimitives.Sum` | 500,140.22 | 500,139.9 | 500,135.78 |
   | Accumulated in `double` | 500,140.16 | 500,140.16 | 500,140.16 |

   On one machine and one build, `TensorPrimitives.Sum` returned three different totals: its result changed with the widest accelerated vector, and with intrinsics off it equalled the sequential loop. `Vector<float>` matched the hand-written loop of its own width ✅[^x64].

   The quiet M2 re-run of the rebuilt `simd.cs` used the timed x64 run's inputs, with no variable, and printed exactly that table's `DOTNET_EnableAVX2=0` column: 500,135.78, 500,139.94, 500,140.25, 500,139.94, 500,139.9 and 500,140.16 ✅[^m2quiet]. On the M2, as on x64 with AVX2 off, 128 bits is the widest accelerated vector, which fits the reading that `TensorPrimitives.Sum` follows the widest accelerated vector.
9. **Experimental instruction sets.** Using `System.Runtime.Intrinsics.Arm.Sve` without suppressing SYSLIB5003 failed the build in the lab ✅[^lab]. Sve has been experimental since .NET 9 ✅[^syslib5003].

## Worked example
Counting commas in a 1,000,000-byte buffer on the M2 ✅[^lab], on the x64 machine in a Linux container ✅[^x64] and natively on Windows on the same CPU ✅[^winnative-timed], and on the M2 again, quiet, with the rebuilt probe ✅[^m2quiet]:

| Step | Code | Median time, M2 (arm64), macOS | Median time, M2 (arm64), macOS, quiet re-run with the rebuilt probe | Median time, x64 (i7-10750H), Linux container on Windows 11, Docker Desktop WSL2 VM | Median time, x64 (same CPU), Windows 11 native (Smart App Control off) | Result |
|---|---|---|---|---|---|---|
| 1 | `foreach (var b in a) if (b == v) c++;` | 367–380 µs | 357–393 µs | 307–313 µs | 280–294 µs | 3,958 |
| 2 | `Vector128.Equals` + `ExtractMostSignificantBits` + `PopCount` per 16 bytes, plus a scalar tail | 64–65 µs | 89–117 µs | 40–41 µs | 40–42 µs | 3,958 |
| 3 | `text.AsSpan().Count((byte)0x2C)` | 63–65 µs | 74–103 µs | 21–23 µs | 21–25 µs | 3,958 |
| 4 | Step 2 with `DOTNET_EnableHWIntrinsic=0` | 974 µs | 967–1,142 µs | 2,064 µs | 1,883–1,951 µs | slower than step 1 |
| 5 | Step 3 with `DOTNET_EnableHWIntrinsic=0` | 347 µs | 348–406 µs | 296–304 µs | 285–314 µs | about step 1's speed |

The built-in call in step 3 is as fast as the hand-written vector loop and also degrades gracefully, so it is the better choice. On the x64 machine it was even as fast as the same loop written with `Vector256` (24–25 µs) ✅[^x64]: the span helper behind it uses `Vector512` or `Vector256` when they are accelerated, and `Vector128` otherwise ✅[^spanhelpers].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Loop bound `i < a.Length` with full-width loads | The last loads need `Count` elements where fewer remain: a checked load such as `Vector128.Create(span)` throws `ArgumentOutOfRangeException` ✅[^v128-create], and `LoadUnsafe` reads from a reference, so nothing stops it at the array's end | `i < a.Length` guarantees one element, not `Count`; loop to `a.Length - Count` and handle the tail ✅[^simd] |
| Hand-written vector code on a CPU without acceleration | Slower than scalar code ✅[^lab] ✅[^x64] | Software fallback ✅[^simd]; branch on `IsHardwareAccelerated` and keep a scalar path |
| `DOTNET_EnableAVX2=0` on x64 | `Vector256` and `Avx2` report no support, and so do `Fma`, `Bmi1`, `Bmi2` and `Lzcnt`, while `Avx` stays supported (.NET 10.0.12) ✅[^x64] | The SIMD page documents the switch only for `Vector256` ✅[^simd]; print the `IsSupported` flags under the switch instead of assuming which classes it touches |
| AVX-512 code on a CPU without AVX-512 (the i7-10750H) | `Vector512.IsHardwareAccelerated` is false and `Avx512F.Add` throws `PlatformNotSupportedException`, while `Vector512` arithmetic still runs in software ✅[^x64] | No AVX-512 hardware: AVX-512 speed could not be measured on this machine |
| `long` sum through LINQ on arm64 | Not vectorized ✅[^linq-sum] | Overflow checks on two-element vectors cost more than they save ✅[^linq-sum] |
| Results compared bit-for-bit across machines | `float` results can differ ✅[^tensor-sum]; on one x64 machine, `TensorPrimitives.Sum` changed with `DOTNET_EnableAVX2=0` and `DOTNET_EnableHWIntrinsic=0` ✅[^x64-untimed] | Different instruction sets and summation order |
| Benchmark with a short warm-up | Built-ins look 2–3 times slower on the M2 ✅[^lab], 1.7–4.6 times on the x64 machine in a Linux container ✅[^x64], 1.3–2.2 times natively on Windows on the same CPU (one run) ✅[^winnative-timed] | They had not finished tiering; see `dotnet/performance/measuring-and-reducing-allocations.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Built-in span, LINQ and `TensorPrimitives` methods | Vectorized, with the tail and hardware fallbacks handled ✅[^lab]; overflow and floating-point order remain the caller's decisions | Only the operations they offer; `TensorPrimitives` is a package |
| `Vector128<T>` by hand | Fine control; the recommended start ✅[^simd] | Tail, overflow and fallback are yours; test with `EnableHWIntrinsic=0` |
| `Vector<T>` | Width adapts to the CPU ✅[^simd] | Width unknown at compile time ✅[^simd] |
| Platform intrinsics (`AdvSimd`, `Avx2`) | Instructions the portable API (application programming interface) lacks ✅[^simd] | One code path per architecture; `PlatformNotSupportedException` without the hardware ✅[^lab] ✅[^x64] |

## Takeaways
- Look for a built-in vectorized API (`MemoryExtensions`, LINQ on arrays, `TensorPrimitives`) before writing SIMD code. [rule-candidate]
- In hand-written vector code, branch on `IsHardwareAccelerated`, keep a scalar fallback, and handle the tail. [rule-candidate]
- Decide on overflow and floating-point reproducibility before vectorizing a sum.
- Run tests once with `DOTNET_EnableHWIntrinsic=0` (and on x64 once with `DOTNET_EnableAVX2=0`) to exercise the other paths. [rule-candidate]
- Measure the steady-state speed of vector code only after warm-up, and measure cold start separately when that is what matters.

## Verification status
- Verified: 116 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 on an Apple M2 with 8 cores). Every behaviour marked with this note ran there on 2026-12-01: `simd.cs` and `count.cs`, built with `-c Release` and `System.Numerics.Tensors` 10.0.12, the latter run as a built DLL (dynamic-link library) with and without `DOTNET_ReadyToRun=0` and `DOTNET_EnableHWIntrinsic=0`, plus `DOTNET_JitDisasm="K:V128"` with `DOTNET_JitStdOutFile`, and `pnse.cs` for platform intrinsics with and without `DOTNET_EnableHWIntrinsic=0`. Load averages are quoted with the timings, which come from a shared machine. [^lab]
- `dotnet/lab-setup.md` (Step 13's container method), untimed x64 re-run on 2026-12-02 — `simd.cs` with `System.Numerics.Tensors` 10.0.12, built with `-c Release` in `mcr.microsoft.com/dotnet/sdk:10.0.401` (SDK 10.0.401, runtime 10.0.12, Ubuntu 24.04.5, linux/amd64) and run as a built DLL with no setting, `DOTNET_EnableHWIntrinsic=0`, `DOTNET_EnableAVX2=0` and `DOTNET_EnableAVX=0`. Machine: x64, Linux container on Windows 11 Pro 10.0.26300 (Docker Desktop 29.9.2), an ASUS ROG Strix G512LI laptop with an Intel Core i7-10750H (6 cores, 12 threads; AVX2, no AVX-512; `/proc/cpuinfo` in the container lists `avx2`). The macOS lab ran arm64; this run is x86-64. It checked flags, exceptions and results only: no timings were taken, because other jobs shared the machine. The same probe built natively on the Windows host could not run: Smart App Control refused to load `simd.dll` (`FileLoadException`, 0x800711C7, "An Application Control policy has blocked this file"). [^x64-untimed]
- `dotnet/lab-setup.md` Step 13 method — timed x64 re-run on 2026-12-02 on an Intel Core i7-10750H laptop (Comet Lake, 6 cores and 12 threads, SSE4.2 and AVX2, no AVX-512) on AC power, Windows 11 Pro build 26300, power plan "Performance". Smart App Control blocked the locally built probe natively there, both its apphost `.exe` and, with `UseAppHost=false`, its `.dll` (`FileLoadException`, 0x800711C7). So the probes ran in the `mcr.microsoft.com/dotnet/sdk:10.0.401` linux/amd64 container (SDK 10.0.401, runtime 10.0.12, Ubuntu 24.04.5) in Docker Desktop 29.9.2's WSL2 VM (12 virtual CPUs), with `--network none`, and native Windows timings were not taken. The capability flags were also read natively on Windows, through PowerShell 7.6.9 (.NET 10.0.14) under each setting, and matched the container's. The macOS probe sources were not kept, so `simd.cs`, `count.cs` and `pnse.cs` were rebuilt from this doc with the same inputs (`new Random(42)`: 1,000,003 `Next(-1000, 1000)` values, then 1,000,000 `NextBytes`, which reproduced the sums, the last three values and the 3,958 commas), except the floats, which were the next 1,000,000 `NextSingle()` values; `count.cs` gained `Vector256` and `Vector<int>` rows. `simd.cs` and `pnse.cs` ran with no variable, `DOTNET_EnableAVX2=0` and `DOTNET_EnableHWIntrinsic=0`, and `simd.cs` also with `DOTNET_JitDisasm="K:V128 K:V256 K:VT"`. `count.cs` ran as a built DLL twice with no variable, `DOTNET_ReadyToRun=0`, `DOTNET_EnableHWIntrinsic=0` and `DOTNET_EnableAVX2=0`, and once with a 100-call warm-up; ranges span the two runs. Each timed run started only when the host's mean `\Processor(_Total)\% Processor Time` was below 10% and its mean `\System\Processor Queue Length` below 2 over 10 one-second `Get-Counter` samples; the passing checks read 6.9–9.9% and 0–0.1, and the container's 1-minute load average was 0.05–1.01. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-timing/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-timing/README.md) (`phase1/` and `results/phase2-20261202-182817/` in its `out.tar.gz`). [^x64]
- `dotnet/lab-setup.md` Windows section (Steps 20–22), native rerun on 2026-12-02 to 2026-12-03 (around midnight, UTC+7): the same laptop after Smart App Control was turned off, labelled "Windows 11 x64 native (Smart App Control off)"; SDK 10.0.401, runtime 10.0.12, `System.Numerics.Tensors` 10.0.12. The untimed `simd.cs` was built with `dotnet build -c Release` and its DLL run with no setting, `DOTNET_EnableHWIntrinsic=0`, `DOTNET_EnableAVX2=0` and `DOTNET_EnableAVX=0`; every line matched the untimed container output apart from the OS name. Other jobs shared the machine, so no timings were taken; the timing probes were built natively and checked with a smoke run only. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md). [^winnative]
- `dotnet/lab-setup.md` Windows section (Steps 20–22), native timing pass on 2026-12-03, 02:20–02:50 UTC+7, run alone on the machine: the same Intel Core i7-10750H laptop on AC power, Windows 11 Pro build 26300, power plan "Performance", Smart App Control off, labelled "Windows 11 x64 native (Smart App Control off)"; SDK 10.0.401, runtime 10.0.12. `count.cs` from the timed container entry above, built natively with `dotnet build -c Release`, ran as `dotnet count.dll` twice each with no variable, `DOTNET_ReadyToRun=0`, `DOTNET_EnableHWIntrinsic=0` and `DOTNET_EnableAVX2=0`, then once with `--short`, driven by `run-phase2-native.ps1` with the container run's quiet check; the passing checks read 6.4–9.9% and 0–0.3. Every run printed `(unset)` for each variable it did not set. Ranges span the two runs. Superseded: a first native pass at 00:45–01:23 the same night, with the same commands, whose driver restored each variable as an empty string after its first use, so most of its runs inherited empty `DOTNET_*` variables. Its values differed from this pass in several rows beyond the spread of either pass, for example LINQ `Sum` with `DOTNET_EnableAVX2=0` 219–223 µs (now 183–187 µs) and with `DOTNET_EnableHWIntrinsic=0` 317–380 µs (now 414–441 µs); its default `Vector<int>` 96–107 µs, which had sat outside the container's range, became 90–104 µs. Whether the empty variables caused the differences was not isolated. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-timing/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-timing/README.md) (`results/phase2-native-20261203-022036/` in its `out.tar.gz`; the console log is `out/wave-b-rerun.txt` in [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md)). [^winnative-timed]
- `research/dotnet/m2-timing-2026-12-03/` — quiet M2 timing pass on 2026-12-03, `count` and `simd` at 21:57–22:40 UTC+7, run alone on the machine with OrbStack and every container stopped: the lab's Apple M2 (8 cores, 16 GiB), macOS 26.1 (25B78), on AC power, labelled "quiet re-run with the rebuilt probe"; SDK 10.0.404, runtime 10.0.15 (Homebrew `dotnet@10`), Arm64, `System.Numerics.Tensors` 10.0.12 from nuget.org. The `count.cs` and `simd.cs` of the timed x64 and native Windows entries above (sources in `research/dotnet/windows-lab-2026-12-02/dotnet-timing/probes/`; the original macOS probes were not kept), built with `dotnet build -c Release`. `count.dll` ran twice each with no variable, `DOTNET_ReadyToRun=0` and `DOTNET_EnableHWIntrinsic=0`; `DOTNET_EnableAVX2` does not apply on Arm64, and no `--short` run was made. `simd.dll` ran twice with no variable. Every run printed `(unset)` for each variable it did not set. Each run started only once the one-minute load average was below 2 (`quiet.sh`, `LOAD_LIMIT=2.0`); the gates used were reached at loads 1.71–1.98. The second `DOTNET_ReadyToRun=0` run missed its gate (it waited 1,800 s and ran at 3.33), so it was repeated (gate reached after 150 s, at 1.91) and only the repeat is quoted. Ranges span the two runs. [^m2quiet]
- [Use SIMD and hardware intrinsics in .NET](https://learn.microsoft.com/en-us/dotnet/standard/simd) — Microsoft, updated 2026-07-18. Rank 1. Backs: the API layers and the recommended starting point; `Vector<T>` width; software fallbacks; JIT-constant checks; per-width checks; tail handling; `DOTNET_EnableHWIntrinsic` and `DOTNET_EnableAVX2`. [^simd]
- [Vector128.Create Method](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.intrinsics.vector128.create) — Microsoft, living. Rank 1. Backs: `Create(ReadOnlySpan<T>)` throws `ArgumentOutOfRangeException` when the span is shorter than `Count`. [^v128-create]
- [Sum.cs (System.Linq), release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Linq/src/System/Linq/Sum.cs) — .NET runtime team, 2025. Rank 1. Backs: vectorized `int` sums with overflow tracking; no `long` vectorization on 128-bit `Vector<T>`. [^linq-sum]
- [SpanHelpers.T.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.CoreLib/src/System/SpanHelpers.T.cs) — .NET runtime team, 2025. Rank 1. Backs: span helpers check `Vector128.IsHardwareAccelerated` before vector paths; `CountValueType` then uses `Vector512` or `Vector256` when accelerated, else `Vector128`. [^spanhelpers]
- [TensorPrimitives.Sum Method](https://learn.microsoft.com/en-us/dotnet/api/system.numerics.tensors.tensorprimitives.sum) — Microsoft, living. Rank 1. Backs: architecture-specific instructions; results may differ between operating systems or architectures. [^tensor-sum]
- [Experimental features overview (SYSLIB5001–SYSLIB5999)](https://learn.microsoft.com/en-us/dotnet/fundamentals/syslib-diagnostics/experimental-overview) — Microsoft, living. Rank 1. Backs: SYSLIB5003, `Sve` experimental since .NET 9. [^syslib5003]

## Related
- `dotnet/performance/span-and-memory.md` — the spans these loops read and `SearchValues`.
- `dotnet/performance/measuring-and-reducing-allocations.md` — warm-up and BenchmarkDotNet.
- `dotnet/runtime/jit-tiering-and-aot.md` — tiering and reading JIT disassembly.
- `dotnet/best-practices/performance-strings-and-collections.md` — performance practices that come before SIMD.
