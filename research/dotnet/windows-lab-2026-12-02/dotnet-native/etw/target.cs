#:property PublishAot=false
// ETW target: allocates short-lived objects (GC events) and spins for the given number of seconds (default 40).
using System.Diagnostics;
int seconds = args.Length > 0 ? int.Parse(args[0]) : 40;
Console.WriteLine($"target pid={Environment.ProcessId} runtime={System.Runtime.InteropServices.RuntimeInformation.FrameworkDescription} for {seconds} s");
var sw = Stopwatch.StartNew(); long n = 0; object? keep = null;
while (sw.Elapsed.TotalSeconds < seconds)
{
    keep = new byte[1024]; n++;
    if (n % 1_000_000 == 0) Thread.Sleep(10);
}
GC.KeepAlive(keep);
Console.WriteLine($"target done: {n} allocations, gen0={GC.CollectionCount(0)} gen1={GC.CollectionCount(1)} gen2={GC.CollectionCount(2)}");
