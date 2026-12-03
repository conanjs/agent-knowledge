#:property PublishAot=false
// Probes for System.Diagnostics.Process: arguments, redirection deadlock, exit codes, killing a tree, waiting with a timeout.
// Run: dotnet run proc.cs   (needs /usr/bin/printf, sh, head, sleep)
// Windows (added 2026-12-03): the same six sections run from WinSections at the end of this file, whose children are this
// program itself started with a mode as its first argument (WinChild), plus cmd.exe; nothing else is needed. The Unix code
// below runs only when the OS is not Windows and is unchanged.
using System.Diagnostics;
using System.Runtime.InteropServices;

if (OperatingSystem.IsWindows() && args.Length > 0) { WinChild(args); return; }   // Windows child modes
if (OperatingSystem.IsWindows()) Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), new System.Text.UTF8Encoding(false)) { AutoFlush = true });   // keep ⏎ in a redirected file

Console.WriteLine($"runtime {RuntimeInformation.FrameworkDescription} | {RuntimeInformation.OSDescription} | {RuntimeInformation.ProcessArchitecture}");
if (OperatingSystem.IsWindows()) { await WinSections(); return; }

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

// ---- Windows only (added 2026-12-03) ----
// The child: this program, started by the parent below with a mode as its first argument.
static void WinChild(string[] a)
{
    switch (a[0])
    {
        case "argv":    // the raw command line the process received, then each argument after the mode, as the C runtime parsed it
            Console.WriteLine("cmdline " + Marshal.PtrToStringUni(GetCommandLineW()));
            foreach (var x in a[1..]) Console.WriteLine($"[{x}]");
            break;
        case "stderr":  // stderr N CHUNK: N zero bytes to stderr in Stream.Write calls of CHUNK bytes, then "done" to stdout
            int n = int.Parse(a[1]), chunk = int.Parse(a[2]);
            using (var err = Console.OpenStandardError()) { var buf = new byte[chunk]; for (int left = n; left > 0; left -= chunk) err.Write(buf, 0, Math.Min(chunk, left)); }
            Console.WriteLine("done");
            break;
        case "exit": Environment.Exit(int.Parse(a[1])); break;
        case "sleep": Thread.Sleep(int.Parse(a[1]) * 1000); break;
        case "tree":    // start a grandchild in mode "sleep 30", record its pid, wait for it
            using (var g = Process.Start(WinSelf("sleep", "30"))!) { File.WriteAllText(a[1] + ".tmp", g.Id.ToString()); File.Move(a[1] + ".tmp", a[1]); g.WaitForExit(); }
            break;
        case "env":
            Console.WriteLine($"LAB_VAR={Environment.GetEnvironmentVariable("LAB_VAR")} USERPROFILE_set={(Environment.GetEnvironmentVariable("USERPROFILE") is null ? "" : "yes")}");
            break;
    }
}
static ProcessStartInfo WinSelf(params string[] a)
{
    var psi = new ProcessStartInfo(Environment.ProcessPath!);   // the app host proc.exe that `dotnet run` started
    foreach (var x in a) psi.ArgumentList.Add(x);
    return psi;
}
static string WinShow(string s) => s.Replace("\r\n", "⏎");
static (string cmdline, string argv) WinArgv(ProcessStartInfo psi)
{
    string o = Run(psi).stdout; int nl = o.IndexOf("\r\n");
    return (o[..nl]["cmdline ".Length..].Replace(Environment.ProcessPath!, "<self>"), WinShow(o[(nl + 2)..]));
}
static ProcessStartInfo WinRedirected(params string[] a) { var psi = WinSelf(a); psi.RedirectStandardOutput = true; psi.RedirectStandardError = true; return psi; }
static Microsoft.Win32.SafeHandles.SafeFileHandle ErrHandle(Process p) => ((FileStream)p.StandardError.BaseStream).SafeFileHandle;

static async Task WinSections()
{
    if (!Path.GetFileNameWithoutExtension(Environment.ProcessPath!).Equals("proc", StringComparison.OrdinalIgnoreCase))
        throw new InvalidOperationException($"expected the proc.exe app host, got {Environment.ProcessPath}");

    // 1. Arguments: on Windows both forms become one command line (CreateProcess); the child's C runtime splits it into argv.
    Console.WriteLine("== 1 arguments (child: this program in mode 'argv', printing its raw command line, then each argument in brackets; <self> = its path)");
    string[] items = { "a b", "\"q\"", @"back\slash", @"trail\", "$HOME", "", "*.cs", @"a dir\" };
    var list = WinSelf("argv"); foreach (var i in items) list.ArgumentList.Add(i);
    var (c1, a1) = WinArgv(list);
    Console.WriteLine("ArgumentList: " + a1);
    Console.WriteLine("  command line: " + c1);
    foreach (string s in new[] { "argv a b \"q\" back\\slash trail\\ $HOME \"\" *.cs", "argv \"a b\" \\\"q\\\" \"trail\\\\\"" })
    {
        var (c, a) = WinArgv(new ProcessStartInfo(Environment.ProcessPath!, s));
        Console.WriteLine($"Arguments {s}: {a}");
        Console.WriteLine("  command line: " + c);
    }
    var cmd = new ProcessStartInfo("cmd.exe"); foreach (var i in new[] { "/c", "echo", "a b", "\"q\"", "%OS%", "x&echo", "second" }) cmd.ArgumentList.Add(i);
    Console.WriteLine("cmd.exe, ArgumentList /c | echo | a b | \"q\" | %OS% | x&echo | second: " + WinShow(Run(cmd).stdout));
    Console.WriteLine($"UseShellExecute default: {new ProcessStartInfo().UseShellExecute}");

    // 2. Redirection: the same sequential read; the writer is this program, with one write of N bytes or N writes of 1 byte.
    Console.WriteLine("== 2 redirection: ReadToEnd(stdout) first, child (this program, mode 'stderr N CHUNK') writes N bytes to stderr then 'done' to stdout");
    {
        using var p = Process.Start(WinRedirected("stderr", "1", "1"))!;
        bool ok = GetNamedPipeInfo(ErrHandle(p), out uint flags, out uint outSize, out uint inSize, out uint maxInstances);
        Console.WriteLine(ok ? $"  GetNamedPipeInfo on the parent's end of the stderr pipe: flags {flags}, out buffer {outSize}, in buffer {inSize}, max instances {maxInstances}"
                             : $"  GetNamedPipeInfo failed: error {Marshal.GetLastPInvokeError()}");
        p.StandardOutput.ReadToEnd(); p.StandardError.ReadToEnd(); p.WaitForExit();
    }
    foreach (bool oneByte in new[] { false, true })
        foreach (int n in new[] { 4096, 4097, 8 * 1024, 16 * 1024, 16 * 1024 + 1, 64 * 1024, 64 * 1024 + 1, 1024 * 1024 })
        {
            if (oneByte && n > 64 * 1024 + 1) continue;   // 1 MiB of 1-byte writes adds nothing once 65,537 is known
            using var p = Process.Start(WinRedirected("stderr", n.ToString(), (oneByte ? 1 : n).ToString()))!;
            var read = Task.Run(() => p.StandardOutput.ReadToEnd());
            bool finished = read.Wait(TimeSpan.FromSeconds(3));
            string waiting = !finished && PeekNamedPipe(ErrHandle(p), IntPtr.Zero, 0, IntPtr.Zero, out uint avail, IntPtr.Zero) ? $" ({avail} bytes readable in the stderr pipe)" : "";
            Console.WriteLine($"  {(oneByte ? "1-byte writes" : "one write    ")} stderr {n,8} bytes: sequential read {(finished ? "finished" : "BLOCKED after 3 s")}{waiting}");
            if (!finished) { _ = p.StandardError.ReadToEndAsync(); read.Wait(); }   // drain to unblock the child
            p.WaitForExit();
        }
    {
        using var p = Process.Start(WinRedirected("stderr", "1048576", "1048576"))!;
        var o = p.StandardOutput.ReadToEndAsync(); var e = p.StandardError.ReadToEndAsync();
        await Task.WhenAll(o, e); await p.WaitForExitAsync();
        Console.WriteLine($"  concurrent ReadToEndAsync on both, 1 MiB stderr: stdout '{o.Result.Trim()}', stderr {e.Result.Length} chars, exit {p.ExitCode}");
    }

    // 3. Exit codes: no POSIX signals; a normal exit keeps all 32 bits, and Kill() is TerminateProcess.
    Console.WriteLine("== 3 exit codes (child: this program, mode 'exit N' = Environment.Exit(N))");
    foreach (int code in new[] { 0, 3, 143, 256, 257, -1 })
        Console.WriteLine($"  exit {code}: ExitCode {Run(WinSelf("exit", code.ToString())).code}");
    {
        using var p = Process.Start(WinSelf("sleep", "30"))!;
        try { _ = p.ExitCode; } catch (InvalidOperationException ex) { Console.WriteLine($"  ExitCode while running: {ex.GetType().Name}"); }
        p.Kill(); p.WaitForExit();
        Console.WriteLine($"  sleep 30, Kill(): ExitCode {p.ExitCode}");
    }

    // 4. Kill() against Kill(entireProcessTree: true): the child starts a grandchild and records its pid.
    Console.WriteLine("== 4 killing a tree (child: this program, mode 'tree', which starts a grandchild in mode 'sleep 30')");
    foreach (bool tree in new[] { false, true })
    {
        string pidFile = Path.Combine(Path.GetTempPath(), $"gc-{Environment.ProcessId}-{tree}.pid");
        using var p = Process.Start(WinSelf("tree", pidFile))!;
        for (int i = 0; i < 200 && !File.Exists(pidFile); i++) Thread.Sleep(50);
        int gc = int.Parse(File.ReadAllText(pidFile).Trim());
        p.Kill(entireProcessTree: tree); p.WaitForExit(); Thread.Sleep(300);
        Console.WriteLine($"  Kill(entireProcessTree: {tree}): child exit {p.ExitCode}, grandchild sleep alive: {Alive(gc)}");
        if (Alive(gc)) { using var g = Process.GetProcessById(gc); g.Kill(); g.WaitForExit(); }
        File.Delete(pidFile);
    }

    // 5. Waiting with a timeout does not stop the child.
    Console.WriteLine("== 5 WaitForExitAsync with a 500 ms token (child: this program, mode 'sleep 30')");
    {
        using var p = Process.Start(WinSelf("sleep", "30"))!;
        using var cts = new CancellationTokenSource(500);
        try { await p.WaitForExitAsync(cts.Token); } catch (OperationCanceledException ex) { Console.WriteLine($"  {ex.GetType().Name}; child HasExited: {p.HasExited}"); }
        p.Kill(); await p.WaitForExitAsync(); Console.WriteLine($"  after Kill(): HasExited {p.HasExited}, ExitCode {p.ExitCode}");
    }

    // 6. Environment (keys compared without case on Windows) and a missing executable.
    Console.WriteLine("== 6 environment and errors (child: this program, mode 'env')");
    {
        var psi = WinSelf("env"); psi.Environment["LAB_VAR"] = "42"; psi.Environment.Remove("userprofile");
        Console.WriteLine($"  {Run(psi).stdout.Trim()}   (parent has USERPROFILE: {Environment.GetEnvironmentVariable("USERPROFILE") is not null}; removed as \"userprofile\")");
        try { Process.Start(new ProcessStartInfo("no-such-program-xyz")); }
        catch (Exception ex) { Console.WriteLine($"  missing program: {ex.GetType().FullName} (NativeErrorCode {(ex as System.ComponentModel.Win32Exception)?.NativeErrorCode})"); }
    }
}

[DllImport("kernel32.dll")] static extern IntPtr GetCommandLineW();
[DllImport("kernel32.dll", SetLastError = true)] static extern bool GetNamedPipeInfo(Microsoft.Win32.SafeHandles.SafeFileHandle pipe, out uint flags, out uint outBufferSize, out uint inBufferSize, out uint maxInstances);
[DllImport("kernel32.dll", SetLastError = true)] static extern bool PeekNamedPipe(Microsoft.Win32.SafeHandles.SafeFileHandle pipe, IntPtr buffer, uint bufferSize, IntPtr bytesRead, out uint totalBytesAvail, IntPtr bytesLeftThisMessage);
