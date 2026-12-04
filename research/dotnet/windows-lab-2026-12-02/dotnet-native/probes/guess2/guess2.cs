#:property PublishAot=false
using System.Globalization;
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
var gens = new (string, Func<Random, int, float>)[] {
  ("NextSingle", (r, i) => r.NextSingle()),
  ("NextSingle^2", (r, i) => { var x = r.NextSingle(); return x * x; }),
  ("NextSingle*NextSingle", (r, i) => r.NextSingle() * r.NextSingle()),
  ("Next(-1000,1000)/1000", (r, i) => r.Next(-1000, 1000) / 1000f),
  ("NextSingle-0.5", (r, i) => r.NextSingle() - 0.5f),
  ("NextDouble*0.278", (r, i) => (float)(r.NextDouble() * 0.278)),
  ("Next(0,1000)/1000*0.278", (r, i) => r.Next(0, 1000) / 1000f),
  ("1/(1+Next(0,100))", (r, i) => 1f / (1 + r.Next(0, 100))),
  ("NextSingle/7.2", (r, i) => r.NextSingle() / 3.6f),
};
foreach (int seed in new[] { 42, 1, 0 })
foreach (int n in new[] { 1_000_000, 1_000_003, 1 << 20 })
foreach (var (name, g) in gens)
{
    var r = new Random(seed); float s = 0; double d = 0;
    for (int i = 0; i < n; i++) { float x = g(r, i); s += x; d += x; }
    if (Math.Abs(d - 138_999.96) < 50 || Math.Abs(s - 138_790.3) < 50) Console.WriteLine($"MATCH seed={seed} n={n} {name} float={s} double={d}");
}
Console.WriteLine("done");
