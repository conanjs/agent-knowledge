#:property PublishAot=false
#:property UseAppHost=false
using System.Diagnostics;
using System.Diagnostics.Tracing;
using System.Globalization;
using System.Runtime;
using System.Runtime.InteropServices;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
using var listener = new GcListener();
var cfg = GC.GetConfigurationVariables();
string Cfg(string k) => cfg.TryGetValue(k, out var v) ? v?.ToString() ?? "null" : "absent";
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.OSDescription} {RuntimeInformation.ProcessArchitecture} cpus={Environment.ProcessorCount} server={GCSettings.IsServerGC} latency={GCSettings.LatencyMode}");
Console.WriteLine($"config: GCDynamicAdaptationMode={Cfg("GCDynamicAdaptationMode")} GCHeapCount={Cfg("GCHeapCount")} GCGen0MaxBudget={Cfg("GCGen0MaxBudget")} GCRegionSize={Cfg("GCRegionSize")} GCRegionRange={Cfg("GCRegionRange")} GCConserveMemory={Cfg("GCConserveMemory")}");

Phase("A: 200 MB of 32-byte objects, 1 thread", 1, 200L << 20, keep: 0);
Phase("B: 2 GiB of 32-byte objects, 1 thread, rolling 100,000 live", 1, 2048L << 20, keep: 100_000);
Phase("C: 8 threads x 256 MiB of 32-byte objects, rolling 100,000 live each", 8, 256L << 20, keep: 100_000);
cfg = GC.GetConfigurationVariables();
Console.WriteLine($"end: GCHeapCount config={Cfg("GCHeapCount")}; peak working set {Process.GetCurrentProcess().PeakWorkingSet64 / 1048576} MB");

void Phase(string name, int threads, long bytesPerThread, int keep)
{
    GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect();
    Thread.Sleep(300);
    listener.Reset();
    int g0 = GC.CollectionCount(0), g1 = GC.CollectionCount(1), g2 = GC.CollectionCount(2);
    long peak = 0; bool done = false;
    var sampler = new Thread(() => { while (!Volatile.Read(ref done)) { long c = GC.GetGCMemoryInfo().TotalCommittedBytes; if (c > peak) peak = c; Thread.Sleep(1); } });
    sampler.Start();
    var workers = Enumerable.Range(0, threads).Select(_ => new Thread(() => Allocate(bytesPerThread, keep))).ToArray();
    foreach (var w in workers) w.Start();
    foreach (var w in workers) w.Join();
    Volatile.Write(ref done, true); sampler.Join();
    Thread.Sleep(500); // let the event dispatcher catch up
    Console.WriteLine($"{name}: gen0={GC.CollectionCount(0) - g0} gen1={GC.CollectionCount(1) - g1} gen2={GC.CollectionCount(2) - g2} peakCommitted={peak / 1048576.0:F0} MB heaps(min/max/last over {listener.Count} GCs)={listener.Min}/{listener.Max}/{listener.Last}");
}

static void Allocate(long bytes, int keep)
{
    long n = bytes / 32;
    var window = keep > 0 ? new byte[keep][] : null;
    for (long i = 0; i < n; i++)
    {
        var o = new byte[8];   // 32-byte object on 64-bit: header, method table, length, 8 bytes
        if (window != null) window[i % keep] = o;
    }
    GC.KeepAlive(window);
}

sealed class GcListener : EventListener
{
    private int _min = int.MaxValue, _max, _last, _count;
    public int Min => _count == 0 ? 0 : _min; public int Max => _max; public int Last => _last; public int Count => _count;
    public void Reset() { lock (this) { _min = int.MaxValue; _max = 0; _last = 0; _count = 0; } }
    protected override void OnEventSourceCreated(EventSource source)
    {
        if (source.Name == "Microsoft-Windows-DotNETRuntime") EnableEvents(source, EventLevel.Informational, (EventKeywords)0x1);
    }
    protected override void OnEventWritten(EventWrittenEventArgs e)
    {
        if (e.EventName is null || !e.EventName.StartsWith("GCGlobalHeapHistory") || e.PayloadNames is null) return;
        int i = e.PayloadNames.IndexOf("NumHeaps");
        if (i < 0) return;
        int n = Convert.ToInt32(e.Payload![i]);
        lock (this) { _count++; _last = n; if (n < _min) _min = n; if (n > _max) _max = n; }
    }
}
