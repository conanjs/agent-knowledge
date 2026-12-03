#:property PublishAot=false
// Probes for System.Diagnostics.Process: arguments, redirection deadlock, exit codes, killing a tree, waiting with a timeout.
// Run: dotnet run proc.cs   (needs /usr/bin/printf, sh, head, sleep)
using System.Diagnostics;
using System.Runtime.InteropServices;

Console.WriteLine($"runtime {RuntimeInformation.FrameworkDescription} | {RuntimeInformation.OSDescription} | {RuntimeInformation.ProcessArchitecture}");

static (int code, string stdout, string stderr) Run(ProcessStartInfo psi)
{
    psi.RedirectStandardOutput = true; psi.RedirectStandardError = true;
    using var p = Process.Start(psi)!;
    var o = p.StandardOutput.ReadToEndAsync(); var e = p.StandardError.ReadToEndAsync();
    p.WaitForExit();
    return (p.ExitCode, o.Result, e.Result);
}
static string Show(string s) => s.Replace("\n", "⏎");

// 1. Arguments: one string parsed into argv, against ArgumentList passed as is. printf prints each argument in brackets.
Console.WriteLine("== 1 arguments (child: /usr/bin/printf '[%s]\\n' ...)");
string[] items = { "a b", "\"q\"", @"back\slash", @"trail\", "$HOME", "", "*.cs" };
var list = new ProcessStartInfo("/usr/bin/printf"); list.ArgumentList.Add("[%s]\n"); foreach (var i in items) list.ArgumentList.Add(i);
Console.WriteLine("ArgumentList: " + Show(Run(list).stdout));
var str = new ProcessStartInfo("/usr/bin/printf", "\"[%s]\\n\" a b \"q\" back\\slash trail\\ $HOME \"\" *.cs");
Console.WriteLine($"Arguments {str.Arguments}: " + Show(Run(str).stdout));
var quoted = new ProcessStartInfo("/usr/bin/printf", "\"[%s]\\n\" \"a b\" \\\"q\\\" \"trail\\\\\"");
Console.WriteLine($"Arguments {quoted.Arguments}: " + Show(Run(quoted).stdout));
Console.WriteLine($"UseShellExecute default: {new ProcessStartInfo().UseShellExecute}");

// 2. Redirection: read stdout to the end while the child also fills stderr.
Console.WriteLine("== 2 redirection: ReadToEnd(stdout) first, child writes N bytes to stderr then 'done' to stdout");
foreach (int n in new[] { 8 * 1024, 16 * 1024, 16 * 1024 + 1, 64 * 1024, 64 * 1024 + 1, 1024 * 1024 })
{
    var psi = new ProcessStartInfo("sh") { RedirectStandardOutput = true, RedirectStandardError = true };
    psi.ArgumentList.Add("-c"); psi.ArgumentList.Add($"head -c {n} /dev/zero >&2; echo done");
    using var p = Process.Start(psi)!;
    var read = Task.Run(() => p.StandardOutput.ReadToEnd());
    bool finished = read.Wait(TimeSpan.FromSeconds(3));
    Console.WriteLine($"  stderr {n,8} bytes: sequential read {(finished ? "finished" : "BLOCKED after 3 s")}");
    if (!finished) { _ = p.StandardError.ReadToEndAsync(); read.Wait(); }   // drain to unblock the child
    p.WaitForExit();
}
{
    var psi = new ProcessStartInfo("sh") { RedirectStandardOutput = true, RedirectStandardError = true };
    psi.ArgumentList.Add("-c"); psi.ArgumentList.Add("head -c 1048576 /dev/zero >&2; echo done");
    using var p = Process.Start(psi)!;
    var o = p.StandardOutput.ReadToEndAsync(); var e = p.StandardError.ReadToEndAsync();
    await Task.WhenAll(o, e); await p.WaitForExitAsync();
    Console.WriteLine($"  concurrent ReadToEndAsync on both, 1 MiB stderr: stdout '{o.Result.Trim()}', stderr {e.Result.Length} chars, exit {p.ExitCode}");
}

// 3. Exit codes.
Console.WriteLine("== 3 exit codes");
foreach (var script in new[] { "exit 0", "exit 3", "exit 143", "exit 256", "exit 257", "kill -TERM $$", "kill -INT $$", "kill -KILL $$" })
{
    var psi = new ProcessStartInfo("sh"); psi.ArgumentList.Add("-c"); psi.ArgumentList.Add(script);
    Console.WriteLine($"  sh -c '{script}': ExitCode {Run(psi).code}");
}
{
    using var p = Process.Start(new ProcessStartInfo("sleep", "30"))!;
    try { _ = p.ExitCode; } catch (InvalidOperationException ex) { Console.WriteLine($"  ExitCode while running: {ex.GetType().Name}"); }
    p.Kill(); p.WaitForExit();
    Console.WriteLine($"  sleep 30, Kill(): ExitCode {p.ExitCode}");
}

// 4. Kill() against Kill(entireProcessTree: true): the child sh starts a grandchild sleep and records its pid.
Console.WriteLine("== 4 killing a tree");
static bool Alive(int pid) { try { using var q = Process.GetProcessById(pid); return !q.HasExited; } catch (ArgumentException) { return false; } }
foreach (bool tree in new[] { false, true })
{
    string pidFile = Path.Combine(Path.GetTempPath(), $"gc-{Environment.ProcessId}-{tree}.pid");
    var psi = new ProcessStartInfo("sh"); psi.ArgumentList.Add("-c"); psi.ArgumentList.Add($"sleep 30 & echo $! > {pidFile}; wait");
    using var p = Process.Start(psi)!;
    for (int i = 0; i < 50 && !(File.Exists(pidFile) && new FileInfo(pidFile).Length > 0); i++) Thread.Sleep(50);
    int gc = int.Parse(File.ReadAllText(pidFile).Trim());
    p.Kill(entireProcessTree: tree); p.WaitForExit(); Thread.Sleep(300);
    Console.WriteLine($"  Kill(entireProcessTree: {tree}): child exit {p.ExitCode}, grandchild sleep alive: {Alive(gc)}");
    if (Alive(gc)) { using var g = Process.GetProcessById(gc); g.Kill(); g.WaitForExit(); }
    File.Delete(pidFile);
}

// 5. Waiting with a timeout does not stop the child.
Console.WriteLine("== 5 WaitForExitAsync with a 500 ms token");
{
    using var p = Process.Start(new ProcessStartInfo("sleep", "30"))!;
    using var cts = new CancellationTokenSource(500);
    try { await p.WaitForExitAsync(cts.Token); } catch (OperationCanceledException ex) { Console.WriteLine($"  {ex.GetType().Name}; child HasExited: {p.HasExited}"); }
    p.Kill(); await p.WaitForExitAsync(); Console.WriteLine($"  after Kill(): HasExited {p.HasExited}, ExitCode {p.ExitCode}");
}

// 6. Environment and a missing executable.
Console.WriteLine("== 6 environment and errors");
{
    var psi = new ProcessStartInfo("sh"); psi.ArgumentList.Add("-c"); psi.ArgumentList.Add("echo \"LAB_VAR=$LAB_VAR HOME_set=${HOME:+yes}\"");
    psi.Environment["LAB_VAR"] = "42"; psi.Environment.Remove("HOME");
    Console.WriteLine("  " + Run(psi).stdout.Trim());
    try { Process.Start(new ProcessStartInfo("no-such-program-xyz")); }
    catch (Exception ex) { Console.WriteLine($"  missing program: {ex.GetType().FullName} (NativeErrorCode {(ex as System.ComponentModel.Win32Exception)?.NativeErrorCode})"); }
}
