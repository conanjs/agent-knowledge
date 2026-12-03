using System.Runtime;
using System.Runtime.InteropServices;

// Independent allocation count, outside BenchmarkDotNet: the same AllocOps operations, called through a delegate
// (as BenchmarkDotNet calls a benchmark) after a warm-up long enough for tier 1, measured three ways.
public static class Probe
{
    private static object s_sink;

    public static void Run()
    {
        Console.WriteLine($"// T24 probe: runtime {Environment.Version}, {RuntimeInformation.ProcessArchitecture}, " +
                          $"{RuntimeInformation.OSDescription}, pid {Environment.ProcessId}, ServerGC={GCSettings.IsServerGC}, " +
                          $"DOTNET_TieredPGO={Environment.GetEnvironmentVariable("DOTNET_TieredPGO") ?? "(unset)"}");
        for (int round = 0; round < 2; round++)
        {
            foreach (var op in AllocOps.All)
                for (int i = 0; i < 20_000; i++) s_sink = op.Op();
            Thread.Sleep(300);
        }

        const int Calls = 10_000;
        Console.WriteLine("name | expected B | 1 call, thread counter | per call over 10,000, thread counter | " +
                          "per call over 10,000, process counter (precise) | process minus thread, bytes over 10,000 calls");
        foreach (var op in AllocOps.All)
        {
            long a = GC.GetAllocatedBytesForCurrentThread();
            s_sink = op.Op();
            long one = GC.GetAllocatedBytesForCurrentThread() - a;

            long t0 = GC.GetAllocatedBytesForCurrentThread();
            for (int i = 0; i < Calls; i++) s_sink = op.Op();
            long thread = GC.GetAllocatedBytesForCurrentThread() - t0;

            long p0 = GC.GetTotalAllocatedBytes(precise: true);
            long t1 = GC.GetAllocatedBytesForCurrentThread();
            for (int i = 0; i < Calls; i++) s_sink = op.Op();
            long thread2 = GC.GetAllocatedBytesForCurrentThread() - t1;
            long process = GC.GetTotalAllocatedBytes(precise: true) - p0;

            Console.WriteLine($"{op.Name} | {op.Expected} | {one} | {(double)thread / Calls:0.###} | " +
                              $"{(double)process / Calls:0.###} | {process - thread2}");
        }
        GC.KeepAlive(s_sink);
    }
}

// Drives three PGO benchmarks outside BenchmarkDotNet in batches with pauses, so tiering can finish; run it with
// DOTNET_JitDisasmSummary=1 (and DOTNET_JitDisasm=<method>) plus DOTNET_JitStdOutFile to see which code each got.
public static class JitCheck
{
    public static void Run()
    {
        var b = new PgoBenchmarks();
        b.Setup();
        double s = 0;
        for (int batch = 0; batch < 10; batch++)
        {
            for (int i = 0; i < 2_000; i++)
                s += b.InterfaceCall_OneType() + b.VirtualCall_90PercentOneType() + b.DelegateCall();
            Thread.Sleep(100);
        }
        Console.WriteLine($"// T24 jitcheck: checksum {s}, methods compiled {System.Runtime.JitInfo.GetCompiledMethodCount()}");
    }

    // Added after all benchmark runs: the same loop for HotLoopColdBranch and DictionaryTryGetValue_StringKeys.
    public static void Run2()
    {
        var b = new PgoBenchmarks();
        b.Setup();
        long s = 0;
        for (int batch = 0; batch < 10; batch++)
        {
            for (int i = 0; i < 2_000; i++)
                s += b.HotLoopColdBranch() + b.DictionaryTryGetValue_StringKeys() + b.DelegateCall();
            Thread.Sleep(100);
        }
        Console.WriteLine($"// T24 jitcheck2: checksum {s}, methods compiled {System.Runtime.JitInfo.GetCompiledMethodCount()}");
    }
}

// Added after all benchmark runs: where the extra bytes of new byte[100_000] come from when counted process-wide.
// A finalizable object that re-registers itself records the finalizer thread's own allocation counter each time it runs.
public sealed class FinalizerSpy
{
    public static long LastBytes;
    public static int Runs;
    public static int ThreadId;
    ~FinalizerSpy()
    {
        LastBytes = GC.GetAllocatedBytesForCurrentThread();
        ThreadId = Environment.CurrentManagedThreadId;
        Runs++;
        GC.ReRegisterForFinalize(this);
    }
}

public static class ProbeLoh
{
    private static object s_sink;

    public static void Run()
    {
        new FinalizerSpy();
        for (int i = 0; i < 20_000; i++) s_sink = AllocOps.Bytes100000();
        const int Calls = 10_000;
        for (int round = 0; round < 3; round++)
        {
            GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect(); GC.WaitForPendingFinalizers();
            long fin0 = FinalizerSpy.LastBytes; int runs0 = FinalizerSpy.Runs;
            int g2 = GC.CollectionCount(2), g1 = GC.CollectionCount(1), g0 = GC.CollectionCount(0);
            long p0 = GC.GetTotalAllocatedBytes(precise: true);
            long t0 = GC.GetAllocatedBytesForCurrentThread();
            for (int i = 0; i < Calls; i++) s_sink = AllocOps.Bytes100000();
            long thread = GC.GetAllocatedBytesForCurrentThread() - t0;
            long process = GC.GetTotalAllocatedBytes(precise: true) - p0;
            int dg2 = GC.CollectionCount(2) - g2, dg1 = GC.CollectionCount(1) - g1, dg0 = GC.CollectionCount(0) - g0;
            GC.Collect(); GC.WaitForPendingFinalizers();
            long fin = FinalizerSpy.LastBytes - fin0;
            Console.WriteLine($"round {round}: main thread {thread} B ({(double)thread / Calls:0.###}/call), process {process} B " +
                              $"({(double)process / Calls:0.###}/call), other threads {process - thread} B; GCs gen0 {dg0} gen1 {dg1} gen2 {dg2} " +
                              $"({(double)(process - thread) / Math.Max(dg2, 1):0.#} B per gen2 GC); finalizer thread (id {FinalizerSpy.ThreadId}) " +
                              $"allocated {fin} B over {FinalizerSpy.Runs - runs0} spy runs, incl. the closing collection");
        }
        GC.KeepAlive(s_sink);
    }
}
