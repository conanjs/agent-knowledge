using BenchmarkDotNet.Attributes;

// Allocations with sizes known from the x64 object layout (.NET 10, 64-bit):
//   every object: 8-byte header + 8-byte method-table pointer, total rounded up to 8, at least 24 bytes;
//   array: 24 + element size x N (the length field takes 8 bytes with padding), rounded up to 8;
//   string: 22 + 2 x length (4-byte length field + UTF-16 characters + 2-byte terminator), rounded up to 8.
public sealed class Pair { public int A, B; public Pair(int a, int b) { A = a; B = b; } }
public sealed class Node { public long Value; public object Next; public Node(long v, object n) { Value = v; Next = n; } }

public static class AllocOps
{
    public static int I = 42;          // static, not readonly: the JIT cannot fold it into a constant
    public static int Big = 123_456;

    public static object NewObject() => new object();
    public static byte[] Bytes0() => new byte[0];
    public static byte[] Bytes1() => new byte[1];
    public static byte[] Bytes100() => new byte[100];
    public static byte[] Bytes1000() => new byte[1000];
    public static byte[] Bytes10000() => new byte[10_000];
    public static byte[] Bytes100000() => new byte[100_000];   // above 85,000 bytes: large object heap
    public static int[] Ints100() => new int[100];
    public static Pair NewPair() => new Pair(I, I + 1);
    public static Node NewNode() => new Node(I, null);
    public static object BoxInt() => I;
    public static string String10() => new string('x', 10);
    public static string String249() => new string('x', 249);
    public static string IntToString() => Big.ToString();     // "123456", not in the small-number string cache
    public static List<int> ListGrowth100()
    {
        var l = new List<int>();
        for (int i = 0; i < 100; i++) l.Add(i);
        return l;
    }
    public static Func<int> Closure()
    {
        int v = I;
        return () => v;
    }

    // Name, expected bytes on x64, how the expected number is computed, the operation.
    public static readonly (string Name, long Expected, string Formula, Func<object> Op)[] All =
    {
        ("NewObject", 24, "8 + 8 + 8 (minimum object)", NewObject),
        ("Bytes0", 24, "24 + 0", Bytes0),
        ("Bytes1", 32, "24 + 1 = 25 -> 32", Bytes1),
        ("Bytes100", 128, "24 + 100 = 124 -> 128", Bytes100),
        ("Bytes1000", 1_024, "24 + 1,000", Bytes1000),
        ("Bytes10000", 10_024, "24 + 10,000", Bytes10000),
        ("Bytes100000", 100_024, "24 + 100,000 (large object heap)", Bytes100000),
        ("Ints100", 424, "24 + 4 x 100", Ints100),
        ("NewPair", 24, "16 + 4 + 4", NewPair),
        ("NewNode", 32, "16 + 8 + 8", NewNode),
        ("BoxInt", 24, "16 + 4 = 20 -> 24", BoxInt),
        ("String10", 48, "22 + 2 x 10 = 42 -> 48", String10),
        ("String249", 520, "22 + 2 x 249", String249),
        ("IntToString", 40, "22 + 2 x 6 = 34 -> 40", IntToString),
        ("ListGrowth100", 1_184, "List 32 + int[4] 40 + [8] 56 + [16] 88 + [32] 152 + [64] 280 + [128] 536", ListGrowth100),
        ("Closure", 88, "closure object 24 + Func<int> 64 (16 + 6 x 8)", Closure),
    };
}

public class AllocBenchmarks
{
    [Benchmark] public object NewObject() => AllocOps.NewObject();
    [Benchmark] public byte[] Bytes0() => AllocOps.Bytes0();
    [Benchmark] public byte[] Bytes1() => AllocOps.Bytes1();
    [Benchmark] public byte[] Bytes100() => AllocOps.Bytes100();
    [Benchmark] public byte[] Bytes1000() => AllocOps.Bytes1000();
    [Benchmark] public byte[] Bytes10000() => AllocOps.Bytes10000();
    [Benchmark] public byte[] Bytes100000() => AllocOps.Bytes100000();
    [Benchmark] public int[] Ints100() => AllocOps.Ints100();
    [Benchmark] public Pair NewPair() => AllocOps.NewPair();
    [Benchmark] public Node NewNode() => AllocOps.NewNode();
    [Benchmark] public object BoxInt() => AllocOps.BoxInt();
    [Benchmark] public string String10() => AllocOps.String10();
    [Benchmark] public string String249() => AllocOps.String249();
    [Benchmark] public string IntToString() => AllocOps.IntToString();
    [Benchmark] public List<int> ListGrowth100() => AllocOps.ListGrowth100();
    [Benchmark] public Func<int> Closure() => AllocOps.Closure();
}
