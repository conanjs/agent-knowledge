// T-24 lab, 2026-12-03, Windows 11 x64 (Intel Core i7-10750H). Modes:
//   pgo   [BenchmarkDotNet args]  Dynamic PGO: the default job against a DOTNET_TieredPGO=0 job (the baseline), both in one run
//   alloc [BenchmarkDotNet args]  MemoryDiagnoser accuracy: Default, ShortRun and Dry jobs, sizes shown in bytes
//   probe                         independent allocation count with GC.GetAllocatedBytesForCurrentThread, outside BenchmarkDotNet
//   jitcheck                      drives three PGO benchmarks in a plain loop, for DOTNET_JitDisasmSummary / DOTNET_JitDisasm
// Every job keeps the user's power plan (PowerPlan.UserPowerPlan): by default BenchmarkDotNet switches Windows to High Performance.
using BenchmarkDotNet.Configs;
using BenchmarkDotNet.Diagnosers;
using BenchmarkDotNet.Environments;
using BenchmarkDotNet.Exporters.Json;
using BenchmarkDotNet.Jobs;
using BenchmarkDotNet.Reports;
using BenchmarkDotNet.Running;
using BenchmarkDotNet.Columns;
using Perfolizer.Metrology;

string mode = args.Length > 0 ? args[0] : "";
var rest = args.Skip(1).ToArray();
switch (mode)
{
    case "pgo":
    {
        var pgoOff = Job.Default.WithPowerPlan(PowerPlan.UserPowerPlan)
            .WithEnvironmentVariables(new EnvironmentVariable("DOTNET_TieredPGO", "0"))
            .WithId("TieredPGO-0").AsBaseline();
        var pgoOn = Job.Default.WithPowerPlan(PowerPlan.UserPowerPlan).WithId("PGO-default");
        var config = ManualConfig.Create(DefaultConfig.Instance)
            .AddJob(pgoOff, pgoOn)
            .AddExporter(JsonExporter.Full)
            .WithSummaryStyle(SummaryStyle.Default.WithRatioStyle(RatioStyle.Value));
        BenchmarkRunner.Run(new[] { typeof(PgoBenchmarks), typeof(PgoAnyBenchmarks) }, config, rest);
        return 0;
    }
    case "alloc":
    {
        var config = ManualConfig.Create(DefaultConfig.Instance)
            .AddJob(
                Job.Default.WithPowerPlan(PowerPlan.UserPowerPlan).WithId("Default"),
                Job.ShortRun.WithPowerPlan(PowerPlan.UserPowerPlan).WithId("ShortRun"),
                Job.Dry.WithPowerPlan(PowerPlan.UserPowerPlan).WithId("Dry"))
            .AddDiagnoser(MemoryDiagnoser.Default)
            .AddExporter(JsonExporter.Full)
            .WithSummaryStyle(SummaryStyle.Default.WithSizeUnit(SizeUnit.B));
        BenchmarkRunner.Run<AllocBenchmarks>(config, rest);
        return 0;
    }
    case "probe":
        Probe.Run();
        return 0;
    case "jitcheck":
        JitCheck.Run();
        return 0;
    case "jitcheck2":   // added after all benchmark runs
        JitCheck.Run2();
        return 0;
    case "probe-loh":   // added after all benchmark runs
        ProbeLoh.Run();
        return 0;
    default:
        Console.Error.WriteLine("usage: T24 pgo|alloc|probe|jitcheck [BenchmarkDotNet args]");
        return 2;
}
