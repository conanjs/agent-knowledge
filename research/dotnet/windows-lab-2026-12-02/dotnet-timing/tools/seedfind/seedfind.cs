#:property PublishAot=false
// Looks for the generator behind the macOS simd.cs inputs: 1,000,003 ints summing to -791,803, last three 806, -996, -274.
int n = 1_000_003;
int[] seeds = [0, 1, 2, 3, 5, 7, 11, 13, 17, 42, 99, 100, 123, 777, 1000, 1234, 2024, 2025, 2026, 4242, 12345, 31337, 65536, 20261201];
(int lo, int hi)[] ranges = [(-1000, 1001), (-1000, 1000), (-999, 1000), (-1024, 1024), (-1000, 1000 + 1), (-500, 501), (-1023, 1024)];
foreach (var s in seeds)
foreach (var (lo, hi) in ranges)
{
    var r = new Random(s); long sum = 0; int a = 0, b = 0, c = 0;
    for (int i = 0; i < n; i++) { int v = r.Next(lo, hi); sum += v; a = b; b = c; c = v; }
    if (c == -274 || sum == -791803) Console.WriteLine($"seed={s} range=[{lo},{hi}) sum={sum} last={a},{b},{c}");
}
Console.WriteLine("done");


