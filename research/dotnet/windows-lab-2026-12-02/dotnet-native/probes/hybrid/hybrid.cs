#:sdk Microsoft.NET.Sdk.Web
#:package Microsoft.Extensions.Caching.Hybrid@10.11.1
#:property PublishAot=false
#:property UseAppHost=false
using System.ComponentModel;
using System.Reflection;
using System.Runtime.InteropServices;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Caching.Hybrid;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.OSDescription} {RuntimeInformation.ProcessArchitecture}; Hybrid {typeof(HybridCache).Assembly.GetName().Version} / {typeof(HybridCacheOptions).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion}");
var services = new ServiceCollection();
services.AddMemoryCache();
services.AddDistributedMemoryCache();
services.AddHybridCache();
using var sp = services.BuildServiceProvider();
var memory = sp.GetRequiredService<IMemoryCache>();
var hybrid = sp.GetRequiredService<HybridCache>();
var l2 = sp.GetRequiredService<IDistributedCache>();
Console.WriteLine($"HybridCache implementation: {hybrid.GetType().FullName}; IDistributedCache: {l2.GetType().Name}");

// 1. Stampede: 8 callers, one missing key, 200 ms factory
int runs = 0;
int[] r1 = await Race(() => Task.FromResult(memory.GetOrCreate("k", e => { Interlocked.Increment(ref runs); Thread.Sleep(200); return 7; })));
Console.WriteLine($"IMemoryCache.GetOrCreate: factory ran {runs} times, results {string.Join(",", r1)}");
runs = 0;
int[] r2 = await Race(() => memory.GetOrCreateAsync("ka", async e => { Interlocked.Increment(ref runs); await Task.Delay(200); return 7; })!);
Console.WriteLine($"IMemoryCache.GetOrCreateAsync: factory ran {runs} times, results {string.Join(",", r2)}");
runs = 0;
int[] r3 = await Race(() => hybrid.GetOrCreateAsync("h", async ct => { Interlocked.Increment(ref runs); await Task.Delay(200, ct); return 7; }).AsTask());
Console.WriteLine($"HybridCache.GetOrCreateAsync: factory ran {runs} times, results {string.Join(",", r3)}");

// 2. L2 = AddDistributedMemoryCache: is anything written there?
var inner = l2.GetType().GetField("_memCache", BindingFlags.NonPublic | BindingFlags.Instance)?.GetValue(l2) as MemoryCache;
Console.WriteLine($"IDistributedCache.Get(\"h\") is null: {l2.Get("h") is null}; distributed store entry count: {inner?.Count.ToString() ?? "n/a"}");

// 3. Tags
int tagRuns = 0;
await hybrid.GetOrCreateAsync("p1", ct => { tagRuns++; return ValueTask.FromResult("v1"); }, tags: ["product"]);
await hybrid.GetOrCreateAsync("p1", ct => { tagRuns++; return ValueTask.FromResult("v1"); }, tags: ["product"]);
Console.WriteLine($"before RemoveByTagAsync: factory ran {tagRuns} time(s)");
await hybrid.RemoveByTagAsync("product");
await hybrid.GetOrCreateAsync("p1", ct => { tagRuns++; return ValueTask.FromResult("v1"); }, tags: ["product"]);
Console.WriteLine($"after RemoveByTagAsync(\"product\"): factory ran {tagRuns} times in total");

// 4. Limits
var opts = sp.GetRequiredService<IOptions<HybridCacheOptions>>().Value;
Console.WriteLine($"MaximumPayloadBytes={opts.MaximumPayloadBytes} MaximumKeyLength={opts.MaximumKeyLength}");
string longKey = new string('x', 2000); int longRuns = 0;
await hybrid.GetOrCreateAsync(longKey, ct => { longRuns++; return ValueTask.FromResult(1); });
await hybrid.GetOrCreateAsync(longKey, ct => { longRuns++; return ValueTask.FromResult(1); });
Console.WriteLine($"2,000-character key, two reads: factory ran {longRuns} times");
string okKey = new string('y', 1024); int okRuns = 0;
await hybrid.GetOrCreateAsync(okKey, ct => { okRuns++; return ValueTask.FromResult(1); });
await hybrid.GetOrCreateAsync(okKey, ct => { okRuns++; return ValueTask.FromResult(1); });
Console.WriteLine($"1,024-character key, two reads: factory ran {okRuns} time(s)");

// 5. Copies versus instance reuse
var m1 = await hybrid.GetOrCreateAsync("mutable", ct => ValueTask.FromResult(new Box { N = 1 }));
m1.N = 500;
var m2 = await hybrid.GetOrCreateAsync("mutable", ct => ValueTask.FromResult(new Box { N = 1 }));
Console.WriteLine($"mutable class: same instance={ReferenceEquals(m1, m2)}, second read N={m2.N}");
var f1 = await hybrid.GetOrCreateAsync("frozen", ct => ValueTask.FromResult(new Frozen { N = 1 }));
var f2 = await hybrid.GetOrCreateAsync("frozen", ct => ValueTask.FromResult(new Frozen { N = 1 }));
Console.WriteLine($"sealed [ImmutableObject(true)] class: same instance={ReferenceEquals(f1, f2)}");

static async Task<int[]> Race(Func<Task<int>> call)
{
    var gate = new TaskCompletionSource();
    var tasks = Enumerable.Range(0, 8).Select(_ => Task.Run(async () => { await gate.Task; return await call(); })).ToArray();
    gate.SetResult();
    return await Task.WhenAll(tasks);
}

public class Box { public int N { get; set; } }
[ImmutableObject(true)] public sealed class Frozen { public int N { get; init; } }
