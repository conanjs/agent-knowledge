#:package System.Numerics.Tensors@10.0.12
#:property PublishAot=false
// simd.cs: reconstructed on 2026-12-02 for the x64 lab from the description in
// knowledge/dotnet/performance/simd-and-vectorization.md (the macOS probe's source was not kept).
// Inputs: Random(42), 1,000,003 ints from Next(-1000, 1000), then 1,000,000 bytes from NextBytes; this reproduces the
// macOS values (sum -791,803, last values 806, -996, -274, 3,958 commas). The macOS float inputs could not be
// recovered, so the floats here are the next 1,000,000 NextSingle() values of the same generator.
// Non-timing: prints what the machine accelerates, then the tail, overflow and float-order results.
using System.Globalization;
using System.Numerics;
using System.Numerics.Tensors;
using System.Runtime.InteropServices;
using System.Runtime.Intrinsics;
using System.Runtime.Intrinsics.Arm;
using System.Runtime.Intrinsics.X86;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.ProcessArchitecture} | {RuntimeInformation.OSDescription} | logical processors={Environment.ProcessorCount}");
foreach (var v in new[] { "DOTNET_EnableHWIntrinsic", "DOTNET_EnableAVX2", "DOTNET_EnableAVX512F", "DOTNET_PreferredVectorBitWidth", "DOTNET_ReadyToRun" })
    Console.WriteLine($"env {v}={Environment.GetEnvironmentVariable(v) ?? "(unset)"}");

Console.WriteLine("== flags");
Console.WriteLine($"Vector.IsHardwareAccelerated={Vector.IsHardwareAccelerated} Vector<byte>.Count={Vector<byte>.Count} Vector<int>.Count={Vector<int>.Count}");
Console.WriteLine($"Vector64={Vector64.IsHardwareAccelerated} Vector128={Vector128.IsHardwareAccelerated} Vector256={Vector256.IsHardwareAccelerated} Vector512={Vector512.IsHardwareAccelerated}");
Console.WriteLine($"x86: X86Base={X86Base.IsSupported} Sse={Sse.IsSupported} Sse2={Sse2.IsSupported} Sse3={Sse3.IsSupported} Ssse3={Ssse3.IsSupported} Sse41={Sse41.IsSupported} Sse42={Sse42.IsSupported} Popcnt={Popcnt.IsSupported}");
Console.WriteLine($"x86: Avx={Avx.IsSupported} Avx2={Avx2.IsSupported} Fma={Fma.IsSupported} Bmi1={Bmi1.IsSupported} Bmi2={Bmi2.IsSupported} Lzcnt={Lzcnt.IsSupported} AvxVnni={AvxVnni.IsSupported}");
Console.WriteLine($"x86: Avx512F={Avx512F.IsSupported} Avx512BW={Avx512BW.IsSupported} Avx512CD={Avx512CD.IsSupported} Avx512DQ={Avx512DQ.IsSupported} Avx512Vbmi={Avx512Vbmi.IsSupported} Avx10v1={Avx10v1.IsSupported}");
#pragma warning disable SYSLIB5003 // Sve is experimental
Console.WriteLine($"arm: AdvSimd={AdvSimd.IsSupported} AdvSimd.Arm64={AdvSimd.Arm64.IsSupported} Sve={Sve.IsSupported}");
#pragma warning restore SYSLIB5003

var rng = new Random(42);
var a = new int[1_000_003];
for (int i = 0; i < a.Length; i++) a[i] = rng.Next(-1000, 1000);
var text = new byte[1_000_000];
rng.NextBytes(text);
var f = new float[1_000_000];
for (int i = 0; i < f.Length; i++) f[i] = rng.NextSingle();

Console.WriteLine("== int sum, 1,000,003 values");
long exact = 0; foreach (var x in a) exact += x;
Console.WriteLine($"exact (long)={exact}");
Console.WriteLine($"scalar={K.Scalar(a)} Vector128={K.V128(a)} Vector256={K.V256(a)} Vector<int>={K.VT(a)} LINQ={a.Sum()} TensorPrimitives={TensorPrimitives.Sum<int>(a)}");
Console.WriteLine($"Vector128 without tail={K.V128NoTail(a)} Vector256 without tail={K.V256NoTail(a)} last three={a[^3]},{a[^2]},{a[^1]} (sum {a[^3] + a[^2] + a[^1]})");

Console.WriteLine("== byte count of 0x2C in 1,000,000 bytes");
Console.WriteLine($"scalar={K.CountScalar(text, 0x2C)} Vector128={K.CountV128(text, 0x2C)} Vector256={K.CountV256(text, 0x2C)} span.Count={text.AsSpan().Count((byte)0x2C)}");

Console.WriteLine("== overflow, 64 x int.MaxValue");
var big = Enumerable.Repeat(int.MaxValue, 64).ToArray();
Console.Write($"scalar unchecked={K.Scalar(big)} Vector128={K.V128(big)} Vector256={K.V256(big)} Vector<int>={K.VT(big)} TensorPrimitives={TensorPrimitives.Sum<int>(big)} LINQ=");
try { Console.WriteLine(big.Sum()); } catch (Exception e) { Console.WriteLine(e.GetType().Name); }

Console.WriteLine("== float sum, 1,000,000 values");
float seq = 0; double dbl = 0; foreach (var x in f) { seq += x; dbl += x; }
Console.WriteLine($"sequential float={seq:R} Vector128={K.F128(f):R} Vector256={K.F256(f):R} Vector<float>={K.FVT(f):R} TensorPrimitives={TensorPrimitives.Sum(f):R} double={dbl:F2}");

static class K
{
    public static int Scalar(int[] a) { int s = 0; for (int i = 0; i < a.Length; i++) s += a[i]; return s; }

    public static int V128(int[] a)
    {
        ref int r = ref MemoryMarshal.GetArrayDataReference(a);
        var acc = Vector128<int>.Zero; int i = 0;
        for (; i <= a.Length - Vector128<int>.Count; i += Vector128<int>.Count) acc += Vector128.LoadUnsafe(ref r, (nuint)i);
        int sum = Vector128.Sum(acc);
        for (; i < a.Length; i++) sum += a[i];
        return sum;
    }

    public static int V128NoTail(int[] a)
    {
        ref int r = ref MemoryMarshal.GetArrayDataReference(a);
        var acc = Vector128<int>.Zero;
        for (int i = 0; i <= a.Length - Vector128<int>.Count; i += Vector128<int>.Count) acc += Vector128.LoadUnsafe(ref r, (nuint)i);
        return Vector128.Sum(acc);
    }

    public static int V256(int[] a)
    {
        ref int r = ref MemoryMarshal.GetArrayDataReference(a);
        var acc = Vector256<int>.Zero; int i = 0;
        for (; i <= a.Length - Vector256<int>.Count; i += Vector256<int>.Count) acc += Vector256.LoadUnsafe(ref r, (nuint)i);
        int sum = Vector256.Sum(acc);
        for (; i < a.Length; i++) sum += a[i];
        return sum;
    }

    public static int V256NoTail(int[] a)
    {
        ref int r = ref MemoryMarshal.GetArrayDataReference(a);
        var acc = Vector256<int>.Zero;
        for (int i = 0; i <= a.Length - Vector256<int>.Count; i += Vector256<int>.Count) acc += Vector256.LoadUnsafe(ref r, (nuint)i);
        return Vector256.Sum(acc);
    }

    public static int VT(int[] a)
    {
        var acc = Vector<int>.Zero; int i = 0;
        for (; i <= a.Length - Vector<int>.Count; i += Vector<int>.Count) acc += new Vector<int>(a, i);
        int sum = Vector.Sum(acc);
        for (; i < a.Length; i++) sum += a[i];
        return sum;
    }

    public static int CountScalar(byte[] a, byte v) { int c = 0; foreach (var b in a) if (b == v) c++; return c; }

    public static int CountV128(byte[] a, byte v)
    {
        ref byte r = ref MemoryMarshal.GetArrayDataReference(a);
        var needle = Vector128.Create(v); int c = 0, i = 0;
        for (; i <= a.Length - Vector128<byte>.Count; i += Vector128<byte>.Count)
            c += BitOperations.PopCount(Vector128.Equals(Vector128.LoadUnsafe(ref r, (nuint)i), needle).ExtractMostSignificantBits());
        for (; i < a.Length; i++) if (a[i] == v) c++;
        return c;
    }

    public static int CountV256(byte[] a, byte v)
    {
        ref byte r = ref MemoryMarshal.GetArrayDataReference(a);
        var needle = Vector256.Create(v); int c = 0, i = 0;
        for (; i <= a.Length - Vector256<byte>.Count; i += Vector256<byte>.Count)
            c += BitOperations.PopCount(Vector256.Equals(Vector256.LoadUnsafe(ref r, (nuint)i), needle).ExtractMostSignificantBits());
        for (; i < a.Length; i++) if (a[i] == v) c++;
        return c;
    }

    public static float F128(float[] a)
    {
        ref float r = ref MemoryMarshal.GetArrayDataReference(a);
        var acc = Vector128<float>.Zero; int i = 0;
        for (; i <= a.Length - Vector128<float>.Count; i += Vector128<float>.Count) acc += Vector128.LoadUnsafe(ref r, (nuint)i);
        float sum = Vector128.Sum(acc);
        for (; i < a.Length; i++) sum += a[i];
        return sum;
    }

    public static float F256(float[] a)
    {
        ref float r = ref MemoryMarshal.GetArrayDataReference(a);
        var acc = Vector256<float>.Zero; int i = 0;
        for (; i <= a.Length - Vector256<float>.Count; i += Vector256<float>.Count) acc += Vector256.LoadUnsafe(ref r, (nuint)i);
        float sum = Vector256.Sum(acc);
        for (; i < a.Length; i++) sum += a[i];
        return sum;
    }

    public static float FVT(float[] a)
    {
        var acc = Vector<float>.Zero; int i = 0;
        for (; i <= a.Length - Vector<float>.Count; i += Vector<float>.Count) acc += new Vector<float>(a, i);
        float sum = Vector.Sum(acc);
        for (; i < a.Length; i++) sum += a[i];
        return sum;
    }
}
