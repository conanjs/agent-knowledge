#:property UseAppHost=false
#:property PublishAot=false
foreach (int seed in new[] { 0, 1, 7, 42, 123, 1234, 2024, 2025, 2026, 12345 })
foreach (var (lo, hi) in new[] { (-1000, 1000), (-1000, 1001), (-999, 1000) })
{
    var r = new Random(seed); var a = new int[1_000_003]; long s = 0;
    for (int i = 0; i < a.Length; i++) { a[i] = r.Next(lo, hi); s += a[i]; }
    if (a[^3] == 806 || s == -791_803) Console.WriteLine($"MATCH seed={seed} [{lo},{hi}) sum={s} last={a[^3]},{a[^2]},{a[^1]}");
}
Console.WriteLine("done");
