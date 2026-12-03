using System.Runtime.InteropServices;
using BenchmarkDotNet.Attributes;

// CS-P7, CS-P8, CS-P9.
public class Lookups
{
    private Dictionary<string, int> _dict;   // CS-P7: 1,000 entries
    private string[] _keys;                  // the 1,000 keys, all hits
    private string[] _keys2000;              // CS-P8: 2,000 calls on 1,000 distinct keys (each key twice)
    private List<int> _list;                 // CS-P9: 10,000 integers
    private HashSet<int> _set;
    private int[] _probes;                   // 1,000 probes, all present

    [GlobalSetup]
    public void Setup()
    {
        _keys = Enumerable.Range(0, 1_000).Select(i => "k" + i).ToArray();
        _dict = _keys.Select((k, i) => (k, i)).ToDictionary(t => t.k, t => t.i);
        _keys2000 = _keys.Concat(_keys).ToArray();
        _list = Enumerable.Range(0, 10_000).ToList();
        _set = _list.ToHashSet();
        var rng = new Random(42);
        _probes = Enumerable.Range(0, 1_000).Select(_ => rng.Next(0, 10_000)).ToArray();
    }

    [Benchmark]
    public int P07_ContainsKeyThenIndexer()
    {
        int s = 0;
        foreach (var k in _keys) if (_dict.ContainsKey(k)) s += _dict[k];
        return s;
    }

    [Benchmark]
    public int P07_TryGetValue()
    {
        int s = 0;
        foreach (var k in _keys) if (_dict.TryGetValue(k, out var v)) s += v;
        return s;
    }

    [Benchmark]
    public int P08_ContainsKeyThenAdd()
    {
        var d = new Dictionary<string, int>();
        foreach (var k in _keys2000) if (!d.ContainsKey(k)) d.Add(k, 1);
        return d.Count;
    }

    [Benchmark]
    public int P08_TryAdd()
    {
        var d = new Dictionary<string, int>();
        foreach (var k in _keys2000) d.TryAdd(k, 1);
        return d.Count;
    }

    [Benchmark]
    public int P08_CounterTryGetValue()
    {
        var d = new Dictionary<string, int>();
        foreach (var w in _keys2000) d[w] = d.TryGetValue(w, out var c) ? c + 1 : 1;
        return d.Count;
    }

    [Benchmark]
    public int P08_CounterGetValueRefOrAddDefault()
    {
        var d = new Dictionary<string, int>();
        foreach (var w in _keys2000) CollectionsMarshal.GetValueRefOrAddDefault(d, w, out _)++;
        return d.Count;
    }

    [Benchmark]
    public int P09_ListContains()
    {
        int c = 0;
        foreach (var p in _probes) if (_list.Contains(p)) c++;
        return c;
    }

    [Benchmark]
    public int P09_HashSetContains()
    {
        int c = 0;
        foreach (var p in _probes) if (_set.Contains(p)) c++;
        return c;
    }
}
