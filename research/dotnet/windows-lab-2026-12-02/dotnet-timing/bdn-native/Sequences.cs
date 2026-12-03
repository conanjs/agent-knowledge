using BenchmarkDotNet.Attributes;

// CS-P10, CS-P13, CS-P14, CS-P15.
public class Sequences
{
    private int[] _source;      // CS-P10: 10,000 integers to drain
    private List<int> _list;    // CS-P13, CS-P15: a 10,000-element List<int>
    private int[] _random;      // CS-P14: 10,000 random integers in an array

    [GlobalSetup]
    public void Setup()
    {
        _source = Enumerable.Range(0, 10_000).ToArray();
        _list = Enumerable.Range(0, 10_000).ToList();
        var rng = new Random(42);
        _random = Enumerable.Range(0, 10_000).Select(_ => rng.Next()).ToArray();
    }

    [Benchmark]
    public long P10_ListRemoveAt0()
    {
        var l = new List<int>(_source); long s = 0;
        while (l.Count > 0) { s += l[0]; l.RemoveAt(0); }
        return s;
    }

    [Benchmark]
    public long P10_QueueDequeue()
    {
        var q = new Queue<int>(_source); long s = 0;
        while (q.Count > 0) s += q.Dequeue();
        return s;
    }

    [Benchmark] public int P13_CountMethod() => _list.Count();
    [Benchmark] public int P13_CountProperty() => _list.Count;
    [Benchmark] public bool P13_AnyMethod() => _list.Any();
    [Benchmark] public bool P13_CountGreaterThanZero() => _list.Count > 0;

    [Benchmark] public int P14_OrderByFirst() => _random.OrderBy(x => x).First();
    [Benchmark] public int P14_MinBy() => _random.MinBy(x => x);
    [Benchmark] public int P14_Min() => _random.Min();

    [Benchmark]
    public long P15_InterfaceLocal()
    {
        IList<int> l = _list; long s = 0;
        for (int i = 0; i < l.Count; i++) s += l[i];
        return s;
    }

    [Benchmark]
    public long P15_ConcreteLocal()
    {
        List<int> l = _list; long s = 0;
        for (int i = 0; i < l.Count; i++) s += l[i];
        return s;
    }
}
