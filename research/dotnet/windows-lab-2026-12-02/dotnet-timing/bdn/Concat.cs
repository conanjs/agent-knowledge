using System.Text;
using BenchmarkDotNet.Attributes;

// CS-P3: appending "ab" N times.
public class Concat
{
    [Params(100, 1_000, 10_000)]
    public int N;

    [Benchmark]
    public string P03_PlusEquals()
    {
        string s = "";
        for (int i = 0; i < N; i++) s += "ab";
        return s;
    }

    [Benchmark]
    public string P03_StringBuilder()
    {
        var sb = new StringBuilder();
        for (int i = 0; i < N; i++) sb.Append("ab");
        return sb.ToString();
    }
}
