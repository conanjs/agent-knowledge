#:property PublishAot=false
// Fourth pass: floats of the form (U - 0.5) * k from Random(42) at three positions in the stream.
var forms = new (string, Func<Random, float>)[]
{
    ("(NextSingle-0.5f)*1000", r => (r.NextSingle() - 0.5f) * 1000),
    ("NextSingle*1000-500", r => r.NextSingle() * 1000 - 500),
    ("(float)(NextDouble()*1000-500)", r => (float)(r.NextDouble() * 1000 - 500)),
    ("(float)((NextDouble()-0.5)*1000)", r => (float)((r.NextDouble() - 0.5) * 1000)),
    ("(NextSingle*2-1)*1000", r => (r.NextSingle() * 2 - 1) * 1000),
    ("(float)(NextDouble()*2000-1000)", r => (float)(r.NextDouble() * 2000 - 1000)),
};
foreach (var pos in new[] { "fresh", "afterInts", "afterIntsBytes" })
foreach (var (name, gen) in forms)
{
    var r = new Random(42);
    if (pos != "fresh") for (int i = 0; i < 1_000_003; i++) r.Next(-1000, 1000);
    if (pos == "afterIntsBytes") r.NextBytes(new byte[1_000_000]);
    float s = 0; double d = 0; for (int i = 0; i < 1_000_000; i++) { float x = gen(r); s += x; d += x; }
    Console.WriteLine($"{pos} {name}: float={s} double={d:F2}");
}
