#:package Microsoft.Extensions.TimeProvider.Testing@10.11.1
#:property PublishAot=false
#:property UseAppHost=false
using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;
using Microsoft.Extensions.Time.Testing;

Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.OSDescription} {RuntimeInformation.ProcessArchitecture}; TimeProvider.Testing {typeof(FakeTimeProvider).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion}");
var time = new FakeTimeProvider();
Console.WriteLine($"default start: {time.GetUtcNow():o}; LocalTimeZone={time.LocalTimeZone.Id}");

// Task.Delay(TimeSpan, TimeProvider)
var sw = Stopwatch.StartNew();
var delay = Task.Delay(TimeSpan.FromSeconds(30), time);
Console.WriteLine($"Task.Delay(30 s, fake): completed at start={delay.IsCompleted}");
time.Advance(TimeSpan.FromSeconds(29));
Console.WriteLine($"after Advance(29 s): completed={delay.IsCompleted}");
time.Advance(TimeSpan.FromSeconds(1));
await delay;
Console.WriteLine($"after Advance(1 s) more: completed={delay.IsCompleted}; wall clock {sw.ElapsedMilliseconds} ms");

// CancellationTokenSource(TimeSpan, TimeProvider)
using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(10), time);
Console.WriteLine($"CTS(10 s, fake): canceled at start={cts.IsCancellationRequested}");
time.Advance(TimeSpan.FromSeconds(9));
Console.WriteLine($"after Advance(9 s): canceled={cts.IsCancellationRequested}");
time.Advance(TimeSpan.FromSeconds(1));
Console.WriteLine($"after Advance(1 s) more: canceled={cts.IsCancellationRequested}");

// A timer from the fake provider
int ticks = 0;
using var timer = time.CreateTimer(_ => Interlocked.Increment(ref ticks), null, TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(5));
time.Advance(TimeSpan.FromSeconds(16));
Console.WriteLine($"timer every 5 s, Advance(16 s): callback ran {ticks} times");

// The CS-Q4 session example: 30-second idle limit
var t2 = new FakeTimeProvider();
var session = new Session(t2, TimeSpan.FromSeconds(30));
t2.Advance(TimeSpan.FromSeconds(29));
bool at29 = session.IsExpired;
t2.Advance(TimeSpan.FromSeconds(1));
Console.WriteLine($"session: expired at 29 s={at29}, at 30 s={session.IsExpired}");

// AutoAdvanceAmount
var t3 = new FakeTimeProvider { AutoAdvanceAmount = TimeSpan.FromSeconds(1) };
var a = t3.GetUtcNow(); var b = t3.GetUtcNow();
Console.WriteLine($"AutoAdvanceAmount=1 s: two GetUtcNow calls differ by {(b - a).TotalSeconds} s");

public sealed class Session(TimeProvider time, TimeSpan idleLimit)
{
    private readonly DateTimeOffset _last = time.GetUtcNow();
    public bool IsExpired => time.GetUtcNow() - _last >= idleLimit;
}
