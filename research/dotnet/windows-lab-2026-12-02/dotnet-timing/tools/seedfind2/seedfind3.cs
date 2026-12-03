#:property PublishAot=false
// Third pass: floats drawn after the 1,000,003 ints and the 1,000,000 bytes of Random(42).
var forms = new (string, Func<Random, float>)[]
{
    ("NextSingle", r => r.NextSingle()),
    ("NextDouble", r => (float)r.NextDouble()),
    ("NextSingle-0.5", r => r.NextSingle() - 0.5f),
    ("NextSingle*2-1", r => r.NextSingle() * 2 - 1),
    ("Next(-1000,1000)/1000", r => r.Next(-1000, 1000) / 1000f),
    ("Next(0,1000)/1000", r => r.Next(0, 1000) / 1000f),
    ("Next(-1000,1000)*0.1", r => r.Next(-1000, 1000) * 0.1f),
    ("NextSingle*100", r => r.NextSingle() * 100),
};
foreach (var (name, gen) in forms)
foreach (var n in new[] { 1_000_000, 1_000_003 })
{
    var r = new Random(42); for (int i = 0; i < 1_000_003; i++) r.Next(-1000, 1000); r.NextBytes(new byte[1_000_000]);
    float s = 0; double d = 0; for (int i = 0; i < n; i++) { float x = gen(r); s += x; d += x; }
    Console.WriteLine($"{name} n={n}: float={s} double={d:F2}");
}
