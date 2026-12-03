using System.Runtime.CompilerServices;
using BenchmarkDotNet.Attributes;

// Dynamic PGO (profile-guided optimization) cases: where the runtime docs say it helps (guarded devirtualization of
// interface, virtual and delegate calls; hot/cold block layout) and two controls where it should not matter.
public interface IValue { int Get(int x); }
public sealed class AddOne : IValue { public int Get(int x) => x + 1; }

public abstract class Shape { public abstract double Area(); }
public sealed class Circle : Shape { private readonly double _r; public Circle(double r) => _r = r; public override double Area() => Math.PI * _r * _r; }
public sealed class Square : Shape { private readonly double _s; public Square(double s) => _s = s; public override double Area() => _s * _s; }

public class PgoBenchmarks
{
    private const int N = 1024;
    private IValue[] _mono;          // N items, all AddOne (one type at the call site)
    private Shape[] _shapes;         // N items, 90% Circle, 10% Square, shuffled (seed 42)
    private int[] _data;             // N ints in 0..999 (seed 42)
    private int[] _rareNegative;     // _data with one negative value (index 500): the cold branch runs once per call
    private Func<int, int> _f;       // one delegate, called N times per call
    private Dictionary<string, int> _dict;
    private string[] _keys;          // the 1,000 keys of _dict, all hits

    // Copies of the two simplest examples in Stephen Toub, "Performance Improvements in .NET 8" (Tiering and Dynamic PGO).
    private readonly IList<int> _ilist = new List<int>();
    private readonly List<int> _list = new();

    [GlobalSetup]
    public void Setup()
    {
        var rng = new Random(42);
        _mono = Enumerable.Range(0, N).Select(_ => (IValue)new AddOne()).ToArray();
        _shapes = Enumerable.Range(0, N).Select(i => i % 10 == 0 ? (Shape)new Square(i % 7 + 1) : new Circle(i % 5 + 1)).ToArray();
        rng.Shuffle(_shapes);
        _data = Enumerable.Range(0, N).Select(_ => rng.Next(0, 1000)).ToArray();
        _rareNegative = (int[])_data.Clone();
        _rareNegative[500] = -7;
        _f = x => x + 1;
        _keys = Enumerable.Range(0, 1000).Select(i => "key" + i).ToArray();
        _dict = _keys.Select((k, i) => (k, i)).ToDictionary(t => t.k, t => t.i);
        Console.WriteLine($"// T24 GlobalSetup: pid={Environment.ProcessId} runtime={Environment.Version} " +
                          $"DOTNET_TieredPGO={Environment.GetEnvironmentVariable("DOTNET_TieredPGO") ?? "(unset)"}");
    }

    [Benchmark]
    public int InterfaceCall_OneType()
    {
        int s = 0;
        var a = _mono;
        for (int i = 0; i < a.Length; i++) s += a[i].Get(i);
        return s;
    }

    [Benchmark]
    public double VirtualCall_90PercentOneType()
    {
        double s = 0;
        var a = _shapes;
        for (int i = 0; i < a.Length; i++) s += a[i].Area();
        return s;
    }

    [Benchmark]
    public int DelegateCall()
    {
        int s = 0;
        var f = _f;
        var d = _data;
        for (int i = 0; i < d.Length; i++) s += f(d[i]);
        return s;
    }

    [Benchmark]
    public int LinqWhereSelectSum() => _data.Where(x => (x & 1) == 0).Select(x => x * 3).Sum();

    [Benchmark]
    public int DictionaryTryGetValue_StringKeys()
    {
        int s = 0;
        foreach (var k in _keys) if (_dict.TryGetValue(k, out var v)) s += v;
        return s;
    }

    [Benchmark]
    public int HotLoopColdBranch()
    {
        int s = 0;
        var d = _rareNegative;
        for (int i = 0; i < d.Length; i++)
        {
            int x = d[i];
            if (x < 0) s += Cold(x);
            else s += x;
        }
        return s;
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static int Cold(int x)
    {
        int r = 0;
        for (int i = 0; i < 16; i++) r = r * 31 + (x ^ i);
        return r;
    }

    [Benchmark]
    public void Toub_IList_AddClear() { _ilist.Add(42); _ilist.Clear(); }

    [Benchmark]
    public void Toub_List_AddClear() { _list.Add(42); _list.Clear(); }

    // Controls: no calls through interfaces, virtuals or delegates, and no rare branch.
    [Benchmark]
    public long Control_SumArray()
    {
        long s = 0;
        var d = _data;
        for (int i = 0; i < d.Length; i++) s += d[i];
        return s;
    }

    [Benchmark]
    public int Control_StaticCalls()
    {
        int s = 0;
        var d = _data;
        for (int i = 0; i < d.Length; i++) s += Mix(d[i]);
        return s;
    }

    private static int Mix(int x) => (x * 31) ^ (x >> 3);
}

// Toub's Enumerable.Any example, as the article describes it: a [Params] Probability and two predicates.
public class PgoAnyBenchmarks
{
    private static readonly Random s_rand = new Random(42);
    private readonly IEnumerable<int> _source = Enumerable.Repeat(0, 1024);

    [Params(1.0, 0.5)]
    public double Probability { get; set; }

    [GlobalSetup]
    public void Setup() =>
        Console.WriteLine($"// T24 GlobalSetup: pid={Environment.ProcessId} runtime={Environment.Version} " +
                          $"DOTNET_TieredPGO={Environment.GetEnvironmentVariable("DOTNET_TieredPGO") ?? "(unset)"}");

    [Benchmark]
    public bool Toub_Any() => s_rand.NextDouble() < Probability ? _source.Any(i => i == 42) : _source.Any(i => i == 43);
}
