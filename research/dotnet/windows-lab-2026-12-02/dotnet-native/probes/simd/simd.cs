#:package System.Numerics.Tensors@10.0.12
#:property PublishAot=false
#:property UseAppHost=false
using System.Globalization;
using System.Numerics;
using System.Numerics.Tensors;
using System.Runtime.InteropServices;
using System.Runtime.Intrinsics;
using System.Runtime.Intrinsics.Arm;
using System.Runtime.Intrinsics.X86;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.OSDescription} {RuntimeInformation.ProcessArchitecture} cpus={Environment.ProcessorCount}");
Console.WriteLine($"Vector.IsHardwareAccelerated={Vector.IsHardwareAccelerated} Vector<byte>.Count={Vector<byte>.Count} Vector<int>.Count={Vector<int>.Count}");
Console.WriteLine($"V64={Vector64.IsHardwareAccelerated} V128={Vector128.IsHardwareAccelerated} V256={Vector256.IsHardwareAccelerated} V512={Vector512.IsHardwareAccelerated}");
Console.WriteLine($"Sse2={Sse2.IsSupported} Sse42={Sse42.IsSupported} Avx={Avx.IsSupported} Avx2={Avx2.IsSupported} Avx512F={Avx512F.IsSupported} AdvSimd={AdvSimd.IsSupported} AdvSimd.Arm64={AdvSimd.Arm64.IsSupported}");

// Platform intrinsics without hardware support
var one = Vector128.Create(1); var two = Vector128.Create(2);
Try("AdvSimd.Add", () => AdvSimd.Add(one, two).ToString());
Try("Sse2.Add", () => Sse2.Add(one, two).ToString());
Try("Avx2.Add", () => Avx2.Add(Vector256.Create(1), Vector256.Create(2)).ToString());
Console.WriteLine($"Vector128 +: {one + two}");

// The tail: Random(42).Next(-1000, 1000) x 1,000,003
var rng = new Random(42);
int[] a = new int[1_000_003];
for (int k = 0; k < a.Length; k++) a[k] = rng.Next(-1000, 1000);
Console.WriteLine($"last three: {a[^3]}, {a[^2]}, {a[^1]}");
Console.WriteLine($"scalar={SumScalar(a)} V128 no tail={SumV128(a, tail: false)} V128={SumV128(a, tail: true)} V256 no tail={SumV256(a, tail: false)} V256={SumV256(a, tail: true)} TensorPrimitives={TensorPrimitives.Sum<int>(a)} LINQ={a.Sum()}");

// Overflow: 64 copies of int.MaxValue
int[] big = Enumerable.Repeat(int.MaxValue, 64).ToArray();
Console.WriteLine($"overflow: scalar={SumScalar(big)} V128={SumV128(big, true)} V256={SumV256(big, true)} TensorPrimitives={TensorPrimitives.Sum<int>(big)}");
Try("overflow LINQ Sum", () => big.Sum().ToString());

// Floating point: Random(42).NextSingle() x 1,000,000
var frng = new Random(42);
float[] f = new float[1_000_000];
for (int k = 0; k < f.Length; k++) f[k] = frng.NextSingle();
float seq = 0; double dbl = 0;
foreach (var x in f) { seq += x; dbl += x; }
Console.WriteLine($"float: sequential={seq:R} V128={SumF128(f):R} V256={SumF256(f):R} VectorT={SumFVecT(f):R} TensorPrimitives={TensorPrimitives.Sum<float>(f):R} double={dbl:R}");

static void Try(string name, Func<string> f)
{
    try { Console.WriteLine($"{name}: {f()}"); }
    catch (Exception e) { Console.WriteLine($"{name}: {e.GetType().Name}"); }
}
static int SumScalar(int[] a) { int s = 0; foreach (var x in a) s = unchecked(s + x); return s; }
static int SumV128(int[] a, bool tail)
{
    ref int r = ref MemoryMarshal.GetArrayDataReference(a);
    var acc = Vector128<int>.Zero; int i = 0;
    for (; i <= a.Length - Vector128<int>.Count; i += Vector128<int>.Count) acc += Vector128.LoadUnsafe(ref r, (nuint)i);
    int s = Vector128.Sum(acc);
    if (tail) for (; i < a.Length; i++) s += a[i];
    return s;
}
static int SumV256(int[] a, bool tail)
{
    ref int r = ref MemoryMarshal.GetArrayDataReference(a);
    var acc = Vector256<int>.Zero; int i = 0;
    for (; i <= a.Length - Vector256<int>.Count; i += Vector256<int>.Count) acc += Vector256.LoadUnsafe(ref r, (nuint)i);
    int s = Vector256.Sum(acc);
    if (tail) for (; i < a.Length; i++) s += a[i];
    return s;
}
static float SumF128(float[] a)
{
    ref float r = ref MemoryMarshal.GetArrayDataReference(a);
    var acc = Vector128<float>.Zero; int i = 0;
    for (; i <= a.Length - Vector128<float>.Count; i += Vector128<float>.Count) acc += Vector128.LoadUnsafe(ref r, (nuint)i);
    float s = Vector128.Sum(acc); for (; i < a.Length; i++) s += a[i]; return s;
}
static float SumF256(float[] a)
{
    ref float r = ref MemoryMarshal.GetArrayDataReference(a);
    var acc = Vector256<float>.Zero; int i = 0;
    for (; i <= a.Length - Vector256<float>.Count; i += Vector256<float>.Count) acc += Vector256.LoadUnsafe(ref r, (nuint)i);
    float s = Vector256.Sum(acc); for (; i < a.Length; i++) s += a[i]; return s;
}
static float SumFVecT(float[] a)
{
    var acc = Vector<float>.Zero; int i = 0;
    for (; i <= a.Length - Vector<float>.Count; i += Vector<float>.Count) acc += new Vector<float>(a, i);
    float s = Vector.Sum(acc); for (; i < a.Length; i++) s += a[i]; return s;
}
