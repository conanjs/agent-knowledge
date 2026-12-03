#:property PublishAot=false
// Second pass: the byte buffer (1,000,000 bytes with 3,958 commas) and the one million floats
// (sequential float sum 138,790.3, double sum 138,999.96) of the macOS simd.cs and count.cs.
int Commas(byte[] b) { int c = 0; foreach (var x in b) if (x == 0x2C) c++; return c; }
foreach (var seed in new[] { 0, 1, 7, 42, 123, 2026 })
{
    var b = new byte[1_000_000]; new Random(seed).NextBytes(b);
    Console.WriteLine($"fresh Random({seed}).NextBytes: commas={Commas(b)}");
    var r = new Random(seed); for (int i = 0; i < 1_000_003; i++) r.Next(-1000, 1000); r.NextBytes(b);
    Console.WriteLine($"Random({seed}) after ints NextBytes: commas={Commas(b)}");
}
void F(string name, Func<Random, float> gen, int seed, bool afterInts)
{
    var r = new Random(seed); if (afterInts) for (int i = 0; i < 1_000_003; i++) r.Next(-1000, 1000);
    var f = new float[1_000_000]; for (int i = 0; i < f.Length; i++) f[i] = gen(r);
    float s = 0; double d = 0; foreach (var x in f) { s += x; d += x; }
    if (Math.Abs(d - 138999.96) < 50) Console.WriteLine($"MATCH? {name} seed={seed} afterInts={afterInts} float={s} double={d:F2}");
}
foreach (var seed in new[] { 0, 1, 7, 42, 123, 2026 })
foreach (var after in new[] { false, true })
{
    F("NextSingle", r => r.NextSingle(), seed, after);
    F("NextDouble", r => (float)r.NextDouble(), seed, after);
    F("Next(0,1000)/1000", r => r.Next(0, 1000) / 1000f, seed, after);
    F("Next(-1000,1000)/1000", r => r.Next(-1000, 1000) / 1000f, seed, after);
    F("Next(-1000,1000)/1000+0.14", r => r.Next(-1000, 1000) / 1000f + 0.14f, seed, after);
    F("NextSingle-0.361", r => r.NextSingle() - 0.361f, seed, after);
    F("NextSingle*0.278", r => r.NextSingle() * 0.278f, seed, after);
}
Console.WriteLine("done");
