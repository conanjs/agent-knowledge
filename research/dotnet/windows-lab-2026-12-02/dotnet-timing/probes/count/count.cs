#:package System.Numerics.Tensors@10.0.12
#:property PublishAot=false
// count.cs: reconstructed on 2026-12-02 for the x64 lab from the description in
// knowledge/dotnet/performance/simd-and-vectorization.md, How it works 5 (the macOS probe's source was not kept).
// Timing probe. Each method is warmed up with 900 calls (9 batches of 100, a 100 ms pause after each batch, so tiered
// compilation can finish in the background), then measured as the median of 7 runs of 50 calls each.
// Same inputs as simd.cs: Random(42), 1,000,003 ints from Next(-1000, 1000), then 1,000,000 bytes (3,958 commas).
// Rows marked [x64] are additions for the x64 run (Vector256, Vector<T>); the others repeat the macOS rows.
// Usage: dotnet count.dll [--short]   (--short: about 100 warm-up calls without pauses, the misleading warm-up of the doc)
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Numerics;
using System.Numerics.Tensors;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Runtime.Intrinsics;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
bool shortWarmup = args.Contains("--short");
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.ProcessArchitecture} | {RuntimeInformation.OSDescription} | logical processors={Environment.ProcessorCount}");
Console.WriteLine($"env DOTNET_EnableHWIntrinsic={Env("DOTNET_EnableHWIntrinsic")} DOTNET_EnableAVX2={Env("DOTNET_EnableAVX2")} DOTNET_ReadyToRun={Env("DOTNET_ReadyToRun")} DOTNET_TieredPGO={Env("DOTNET_TieredPGO")}");
Console.WriteLine($"Vector128={Vector128.IsHardwareAccelerated} Vector256={Vector256.IsHardwareAccelerated} Vector512={Vector512.IsHardwareAccelerated} Vector<int>.Count={Vector<int>.Count}");
Console.WriteLine(shortWarmup ? "warm-up: 100 calls, no pauses" : "warm-up: 900 calls in 9 batches with 100 ms pauses; measure: median of 7 runs of 50 calls");

var rng = new Random(42);
var a = new int[1_000_003];
for (int i = 0; i < a.Length; i++) a[i] = rng.Next(-1000, 1000);
var text = new byte[1_000_000];
rng.NextBytes(text);

Time("int sum", "scalar loop", () => K.Scalar(a));
Time("int sum", "Vector128", () => K.V128(a));
Time("int sum", "Vector256 [x64]", () => K.V256(a));
Time("int sum", "Vector<int> [x64]", () => K.VT(a));
Time("int sum", "TensorPrimitives.Sum", () => K.Tensor(a));
Time("int sum", "LINQ Sum", () => K.Linq(a));
Time("byte count", "scalar loop", () => K.CountScalar(text, 0x2C));
Time("byte count", "hand-written Vector128", () => K.CountV128(text, 0x2C));
Time("byte count", "hand-written Vector256 [x64]", () => K.CountV256(text, 0x2C));
Time("byte count", "MemoryExtensions.Count", () => K.CountSpan(text, 0x2C));
Console.WriteLine($"sink={K.Sink}");

void Time(string task, string code, Func<int> body)
{
    int result = 0;
    if (shortWarmup) { for (int i = 0; i < 100; i++) result = body(); }
    else
    {
        for (int batch = 0; batch < 9; batch++)
        {
            for (int i = 0; i < 100; i++) result = body();
            Thread.Sleep(100);
        }
    }
    var runs = new double[7];
    for (int r = 0; r < runs.Length; r++)
    {
        long start = Stopwatch.GetTimestamp();
        for (int i = 0; i < 50; i++) K.Sink ^= body();
        runs[r] = Stopwatch.GetElapsedTime(start).TotalMicroseconds / 50;
    }
    Array.Sort(runs);
    Console.WriteLine($"{task} | {code} | median {runs[3]:F1} us | min {runs[0]:F1} max {runs[^1]:F1} | result {result}");
}

static string Env(string name) => Environment.GetEnvironmentVariable(name) ?? "(unset)";

static class K
{
    public static int Sink;

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int Scalar(int[] a) { int s = 0; for (int i = 0; i < a.Length; i++) s += a[i]; return s; }

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int V128(int[] a)
    {
        ref int r = ref MemoryMarshal.GetArrayDataReference(a);
        var acc = Vector128<int>.Zero; int i = 0;
        for (; i <= a.Length - Vector128<int>.Count; i += Vector128<int>.Count) acc += Vector128.LoadUnsafe(ref r, (nuint)i);
        int sum = Vector128.Sum(acc);
        for (; i < a.Length; i++) sum += a[i];
        return sum;
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int V256(int[] a)
    {
        ref int r = ref MemoryMarshal.GetArrayDataReference(a);
        var acc = Vector256<int>.Zero; int i = 0;
        for (; i <= a.Length - Vector256<int>.Count; i += Vector256<int>.Count) acc += Vector256.LoadUnsafe(ref r, (nuint)i);
        int sum = Vector256.Sum(acc);
        for (; i < a.Length; i++) sum += a[i];
        return sum;
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int VT(int[] a)
    {
        var acc = Vector<int>.Zero; int i = 0;
        for (; i <= a.Length - Vector<int>.Count; i += Vector<int>.Count) acc += new Vector<int>(a, i);
        int sum = Vector.Sum(acc);
        for (; i < a.Length; i++) sum += a[i];
        return sum;
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int Tensor(int[] a) => TensorPrimitives.Sum<int>(a);

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int Linq(int[] a) => a.Sum();

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int CountScalar(byte[] a, byte v) { int c = 0; foreach (var b in a) if (b == v) c++; return c; }

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int CountV128(byte[] a, byte v)
    {
        ref byte r = ref MemoryMarshal.GetArrayDataReference(a);
        var needle = Vector128.Create(v); int c = 0, i = 0;
        for (; i <= a.Length - Vector128<byte>.Count; i += Vector128<byte>.Count)
            c += BitOperations.PopCount(Vector128.Equals(Vector128.LoadUnsafe(ref r, (nuint)i), needle).ExtractMostSignificantBits());
        for (; i < a.Length; i++) if (a[i] == v) c++;
        return c;
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int CountV256(byte[] a, byte v)
    {
        ref byte r = ref MemoryMarshal.GetArrayDataReference(a);
        var needle = Vector256.Create(v); int c = 0, i = 0;
        for (; i <= a.Length - Vector256<byte>.Count; i += Vector256<byte>.Count)
            c += BitOperations.PopCount(Vector256.Equals(Vector256.LoadUnsafe(ref r, (nuint)i), needle).ExtractMostSignificantBits());
        for (; i < a.Length; i++) if (a[i] == v) c++;
        return c;
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static int CountSpan(byte[] a, byte v) => a.AsSpan().Count(v);
}
