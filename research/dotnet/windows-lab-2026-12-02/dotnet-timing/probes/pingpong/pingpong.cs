#:property PublishAot=false
// pingpong.cs: reconstructed on 2026-12-02 for the x64 lab from the description in
// knowledge/dotnet/concurrency/signaling-and-coordination.md, Trade-offs (the macOS probe's source was not kept).
// Timing probe. Two threads (or two tasks) signal each other 100,000 times per type; 4 rounds; the doc quotes the median
// of rounds 2-4 as microseconds per round trip. Monitor uses Pulse with a turn flag; ManualResetEventSlim includes Reset.
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
const int N = 100_000;
const int Rounds = 4;
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.ProcessArchitecture} | {RuntimeInformation.OSDescription} | logical processors={Environment.ProcessorCount} | {N:N0} round trips per type, {Rounds} rounds");

var names = new[] { "ManualResetEventSlim (with Reset)", "AutoResetEvent", "SemaphoreSlim, threads", "SemaphoreSlim.WaitAsync, tasks", "Monitor.Wait/Pulse, turn flag" };
var results = new double[names.Length, Rounds];
for (int round = 0; round < Rounds; round++)
{
    results[0, round] = Mres();
    results[1, round] = Are();
    results[2, round] = SemThreads();
    results[3, round] = SemTasks().GetAwaiter().GetResult();
    results[4, round] = Mon();
    Console.WriteLine($"round {round + 1}: " + string.Join(" | ", Enumerable.Range(0, names.Length).Select(t => $"{names[t]} {results[t, round]:F2} us")));
}
for (int t = 0; t < names.Length; t++)
{
    var later = Enumerable.Range(1, Rounds - 1).Select(r => results[t, r]).Order().ToArray();
    Console.WriteLine($"{names[t]} | median of rounds 2-{Rounds} {later[later.Length / 2]:F2} us | rounds 2-{Rounds} range {later[0]:F2}-{later[^1]:F2} us");
}

static double Pair(Action a, Action b)
{
    var other = new Thread(() => b());
    long start = Stopwatch.GetTimestamp();
    other.Start(); a(); other.Join();
    return Stopwatch.GetElapsedTime(start).TotalMicroseconds / N;
}

static double Mres()
{
    var ping = new ManualResetEventSlim(); var pong = new ManualResetEventSlim();
    return Pair(
        () => { for (int i = 0; i < N; i++) { ping.Set(); pong.Wait(); pong.Reset(); } },
        () => { for (int i = 0; i < N; i++) { ping.Wait(); ping.Reset(); pong.Set(); } });
}

static double Are()
{
    var ping = new AutoResetEvent(false); var pong = new AutoResetEvent(false);
    return Pair(
        () => { for (int i = 0; i < N; i++) { ping.Set(); pong.WaitOne(); } },
        () => { for (int i = 0; i < N; i++) { ping.WaitOne(); pong.Set(); } });
}

static double SemThreads()
{
    var ping = new SemaphoreSlim(0); var pong = new SemaphoreSlim(0);
    return Pair(
        () => { for (int i = 0; i < N; i++) { ping.Release(); pong.Wait(); } },
        () => { for (int i = 0; i < N; i++) { ping.Wait(); pong.Release(); } });
}

static async Task<double> SemTasks()
{
    var ping = new SemaphoreSlim(0); var pong = new SemaphoreSlim(0);
    long start = Stopwatch.GetTimestamp();
    var b = Task.Run(async () => { for (int i = 0; i < N; i++) { await ping.WaitAsync(); pong.Release(); } });
    var a = Task.Run(async () => { for (int i = 0; i < N; i++) { ping.Release(); await pong.WaitAsync(); } });
    await Task.WhenAll(a, b);
    return Stopwatch.GetElapsedTime(start).TotalMicroseconds / N;
}

static double Mon()
{
    var gate = new object(); int turn = 0;
    return Pair(
        () => { for (int i = 0; i < N; i++) lock (gate) { while (turn != 0) Monitor.Wait(gate); turn = 1; Monitor.Pulse(gate); } },
        () => { for (int i = 0; i < N; i++) lock (gate) { while (turn != 1) Monitor.Wait(gate); turn = 0; Monitor.Pulse(gate); } });
}
