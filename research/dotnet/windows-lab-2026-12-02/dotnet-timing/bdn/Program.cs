// The job of the macOS run: 3 warm-up and 10 measured iterations, one launch, [MemoryDiagnoser].
// --dry swaps in BenchmarkDotNet's Dry job (one invocation per benchmark): only for the environment summary and the
// allocated bytes, never for times. The power plan is left as the user set it (no switch to High Performance).
using BenchmarkDotNet.Configs;
using BenchmarkDotNet.Diagnosers;
using BenchmarkDotNet.Environments;
using BenchmarkDotNet.Jobs;
using BenchmarkDotNet.Running;

bool dry = args.Contains("--dry");
var rest = args.Where(a => a != "--dry").ToArray();
var job = (dry ? Job.Dry : Job.Default.WithWarmupCount(3).WithIterationCount(10).WithLaunchCount(1))
    .WithPowerPlan(PowerPlan.UserPowerPlan);
var config = ManualConfig.Create(DefaultConfig.Instance)
    .AddJob(job)
    .AddDiagnoser(MemoryDiagnoser.Default);
BenchmarkSwitcher.FromAssembly(typeof(Strings).Assembly).Run(rest, config);
