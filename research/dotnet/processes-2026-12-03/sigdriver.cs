#:property PublishAot=false
// Starts sig.cs in each mode, sends a signal with kill(1) once the child prints "ready", and prints the child's output and exit code.
// Run: SIG_CHILD="<command that starts sig.cs, e.g. dotnet run sig.cs -->" dotnet run sigdriver.cs
using System.Diagnostics;
using System.Runtime.InteropServices;

Console.WriteLine($"runtime {RuntimeInformation.FrameworkDescription} | {RuntimeInformation.OSDescription}");
string child = Environment.GetEnvironmentVariable("SIG_CHILD") ?? throw new Exception("set SIG_CHILD");

string Run(string mode, string? signal)
{
    var psi = new ProcessStartInfo("sh") { RedirectStandardOutput = true, RedirectStandardError = true };
    psi.ArgumentList.Add("-c"); psi.ArgumentList.Add($"exec {child} {mode}");
    using var p = Process.Start(psi)!;
    var lines = new List<string>(); var ready = new TaskCompletionSource<int>();
    p.OutputDataReceived += (_, e) => { if (e.Data is null) return; lock (lines) lines.Add(e.Data); if (e.Data.StartsWith("ready ")) ready.TrySetResult(int.Parse(e.Data[6..])); };
    p.ErrorDataReceived += (_, e) => { if (e.Data is not null) lock (lines) lines.Add("stderr: " + e.Data); };
    p.BeginOutputReadLine(); p.BeginErrorReadLine();
    if (signal is not null)
    {
        if (!ready.Task.Wait(TimeSpan.FromSeconds(60))) return "child never became ready";
        Thread.Sleep(200);
        Process.Start("kill", new[] { "-" + signal, ready.Task.Result.ToString() })!.WaitForExit();
    }
    if (!p.WaitForExit(TimeSpan.FromSeconds(20))) { p.Kill(); return "TIMEOUT"; }
    p.WaitForExit();
    lock (lines) return string.Join(" | ", lines.Where(l => !l.StartsWith("ready "))) + $" || exit {p.ExitCode}";
}

Console.WriteLine("names: " + Run("names", null));
Console.WriteLine("chld: " + Run("chld", null));
foreach (var (mode, sig) in new[] { ("none", "TERM"), ("term-default", "TERM"), ("term-cancel", "TERM"), ("order", "TERM"),
                                    ("none", "INT"), ("int-cancel", "INT"), ("int-both", "INT"), ("int-both-rev", "INT"), ("none", "QUIT"),
                                    ("none", "HUP"), ("hup-cancel", "HUP"), ("raw-usr1", "USR1") })
    Console.WriteLine($"{mode} + SIG{sig}: {Run(mode, sig)}");
