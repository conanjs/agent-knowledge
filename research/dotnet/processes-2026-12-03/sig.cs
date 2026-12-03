#:property PublishAot=false
// Child for the signal probes: dotnet run sig.cs -- <mode>. Prints "ready <pid>", then waits for the driver's signal.
using System.Runtime.InteropServices;

string mode = args.Length > 0 ? args[0] : "none";
int main = Environment.CurrentManagedThreadId;
var log = (string s) => Console.WriteLine(s);
AppDomain.CurrentDomain.ProcessExit += (_, _) => log("ProcessExit raised");
var regs = new List<PosixSignalRegistration>();
var done = new ManualResetEventSlim();

switch (mode)
{
    case "path":
        log(Environment.ProcessPath ?? "?"); return 0;
    case "names":
        log("PosixSignal names: " + string.Join(", ", Enum.GetValues<PosixSignal>().Select(s => $"{s}={(int)s}")));
        if (!Enum.TryParse<PosixSignal>("SIGKILL", out var sigkill)) log("PosixSignal has no SIGKILL member");
        else try { using var k = PosixSignalRegistration.Create(sigkill, _ => { }); log("Create(SIGKILL): registered"); }
        catch (Exception ex) { log($"Create(SIGKILL): {ex.GetType().Name}: {ex.Message}"); }
        return 0;
    case "term-cancel":
        regs.Add(PosixSignalRegistration.Create(PosixSignal.SIGTERM, c => {
            log($"handler: {c.Signal} {ThreadInfo()}");
            c.Cancel = true; done.Set(); }));
        break;
    case "term-default":
        regs.Add(PosixSignalRegistration.Create(PosixSignal.SIGTERM, c => log($"handler: {c.Signal}, Cancel left false")));
        break;
    case "order":
        regs.Add(PosixSignalRegistration.Create(PosixSignal.SIGTERM, c => { log("handler A (registered first)"); c.Cancel = true; done.Set(); }));
        regs.Add(PosixSignalRegistration.Create(PosixSignal.SIGTERM, c => log("handler B (registered second)")));
        break;
    case "int-both":
        Console.CancelKeyPress += (_, e) => { log($"CancelKeyPress: {e.SpecialKey}"); e.Cancel = true; done.Set(); };
        regs.Add(PosixSignalRegistration.Create(PosixSignal.SIGINT, c => log($"handler: {c.Signal}")));
        break;
    case "int-cancel":
        regs.Add(PosixSignalRegistration.Create(PosixSignal.SIGINT, c => { log($"handler: {c.Signal}"); c.Cancel = true; done.Set(); }));
        break;
    case "raw-usr1":
        int usr1 = OperatingSystem.IsMacOS() ? 30 : 10;
        regs.Add(PosixSignalRegistration.Create((PosixSignal)usr1, c => { log($"handler: raw signal {(int)c.Signal}"); c.Cancel = true; done.Set(); }));
        log($"registered raw {usr1} as SIGUSR1");
        break;
    case "int-both-rev":   // the same two handlers subscribed in the opposite order; the one subscribed first releases main
        regs.Add(PosixSignalRegistration.Create(PosixSignal.SIGINT, c => { log($"handler: {c.Signal}, Cancel already {c.Cancel}"); done.Set(); }));
        Console.CancelKeyPress += (_, e) => { log($"CancelKeyPress: {e.SpecialKey}"); e.Cancel = true; };
        break;
    case "hup-cancel":
        regs.Add(PosixSignalRegistration.Create(PosixSignal.SIGHUP, c => { log($"handler: {c.Signal} {ThreadInfo()}"); c.Cancel = true; done.Set(); }));
        break;
    case "chld":
        int calls = 0;
        regs.Add(PosixSignalRegistration.Create(PosixSignal.SIGCHLD, c => { Interlocked.Increment(ref calls); c.Cancel = true; }));
        using (var p = System.Diagnostics.Process.Start("sh", new[] { "-c", "exit 7" })!) { p.WaitForExit(); Thread.Sleep(200); log($"child ExitCode {p.ExitCode}, SIGCHLD handler calls {calls}"); }
        return 0;
    case "none":
        break;
}
log($"ready {Environment.ProcessId}");
bool signalled = done.Wait(TimeSpan.FromSeconds(8));
log(signalled ? "main continued after the signal" : "no handled signal within 8 s");
foreach (var r in regs) r.Dispose();
return signalled ? 0 : 9;

string ThreadInfo() => $"thread {Environment.CurrentManagedThreadId} (main {main}) pool {Thread.CurrentThread.IsThreadPoolThread} name '{Thread.CurrentThread.Name}'";
