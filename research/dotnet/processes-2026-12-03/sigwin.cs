#:property PublishAot=false
// T-195, 2026-12-04: PosixSignalRegistration on Windows 11 native, .NET 10.
// Parent: dotnet run sigwin.cs --artifacts-path <folder> -- parent <output file> <log folder>
//   Detaches from the console it was started in and allocates a fresh one, so the console control events it sends reach
//   only itself and its own children. For each case it starts its own app host (Environment.ProcessPath) as the child with
//   CreateProcessW, with or without CREATE_NEW_PROCESS_GROUP, waits for "ready", calls GenerateConsoleCtrlEvent and
//   records the child's log, the parent's own handler calls and the child's exit code.
// Child: sigwin.exe child <log file> <none|cancel|nocancel>
//   Tries Create for every PosixSignal member, keeps SIGINT, SIGQUIT, SIGTERM and SIGHUP registered (except in "none"),
//   prints "ready <pid>" and waits up to 8 s; each handler logs its signal and thread, and in "cancel" sets Cancel = true.
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;

if (args.Length > 0 && args[0] == "child") return Child(args[1], args[2]);
if (args.Length > 0 && args[0] == "parent") return Parent(args[1], args[2]);
Console.Error.WriteLine("usage: parent <output file> <log folder> | child <log file> <mode>");
return 2;

static int Child(string logPath, string mode)
{
    var w = new StreamWriter(logPath, append: false, Encoding.UTF8) { AutoFlush = true };
    var gate = new object();
    void Log(string s) { lock (gate) w.WriteLine(s); }
    int main = Environment.CurrentManagedThreadId;
    var done = new ManualResetEventSlim();
    AppDomain.CurrentDomain.ProcessExit += (_, _) => Log("ProcessExit raised");
    var keep = new List<PosixSignalRegistration>();
    var kept = new[] { PosixSignal.SIGINT, PosixSignal.SIGQUIT, PosixSignal.SIGTERM, PosixSignal.SIGHUP };
    var results = new List<string>();
    foreach (var sig in Enum.GetValues<PosixSignal>())
    {
        try
        {
            var reg = PosixSignalRegistration.Create(sig, c =>
            {
                var t = Thread.CurrentThread;
                Log($"handler: {c.Signal} thread {Environment.CurrentManagedThreadId} (main {main}) pool {t.IsThreadPoolThread} name '{t.Name}', Cancel was {c.Cancel}");
                if (mode == "cancel") { c.Cancel = true; done.Set(); }
            });
            results.Add($"{sig}=ok");
            if (mode != "none" && kept.Contains(sig)) keep.Add(reg); else reg.Dispose();
        }
        catch (Exception ex) { results.Add($"{sig}={ex.GetType().Name}"); }
    }
    Log("create: " + string.Join(", ", results));
    Log($"registered: {(mode == "none" ? "nothing" : string.Join(", ", kept))}; mode {mode}");
    Log($"ready {Environment.ProcessId}");
    Log(done.Wait(TimeSpan.FromSeconds(8)) ? "main continued after the signal" : "no canceled signal within 8 s");
    GC.KeepAlive(keep);
    return 0;
}

static int Parent(string outPath, string logDir)
{
    var w = new StreamWriter(outPath, append: false, new UTF8Encoding(false)) { AutoFlush = true };
    var gate = new object();
    void Log(string s) { lock (gate) w.WriteLine(s); }
    Log($"runtime {RuntimeInformation.FrameworkDescription} | {RuntimeInformation.OSDescription} | {RuntimeInformation.ProcessArchitecture}");
    // A fresh console: GenerateConsoleCtrlEvent(..., 0) reaches every process attached to the caller's console.
    bool freed = Native.FreeConsole(); bool alloc = Native.AllocConsole();
    Log($"parent: FreeConsole {freed}, AllocConsole {alloc}");
    // Clear an inherited "ignore Ctrl+C" flag, which children would inherit, then handle the events in the parent so
    // a CTRL_C_EVENT sent to the whole console does not end the parent.
    Log($"parent: SetConsoleCtrlHandler(NULL, FALSE) {Native.SetConsoleCtrlHandler(IntPtr.Zero, false)}");
    var seen = new List<string>();
    Native.ParentHandler = ev => { lock (seen) seen.Add(ev switch { 0 => "CTRL_C_EVENT", 1 => "CTRL_BREAK_EVENT", _ => ev.ToString() }); return true; };
    Log($"parent: SetConsoleCtrlHandler(handler, TRUE) {Native.SetConsoleCtrlHandler(Native.ParentHandler, true)}");
    string self = Environment.ProcessPath!;
    Log("child: <self> = " + self);
    Directory.CreateDirectory(logDir);

    var cases = new (string name, bool newGroup, uint ev, bool toGroup, string mode)[]
    {
        ("break-none",        true,  Native.CTRL_BREAK_EVENT, true,  "none"),
        ("break-nocancel",    true,  Native.CTRL_BREAK_EVENT, true,  "nocancel"),
        ("break-cancel",      true,  Native.CTRL_BREAK_EVENT, true,  "cancel"),
        ("c-to-group-cancel", true,  Native.CTRL_C_EVENT,     true,  "cancel"),
        ("c-shared-nocancel", false, Native.CTRL_C_EVENT,     false, "nocancel"),
        ("c-shared-cancel",   false, Native.CTRL_C_EVENT,     false, "cancel"),
    };
    foreach (var c in cases)
    {
        string log = Path.Combine(logDir, c.name + ".log");
        if (File.Exists(log)) File.Delete(log);
        uint flags = c.newGroup ? Native.CREATE_NEW_PROCESS_GROUP : 0;
        var si = new Native.STARTUPINFO { cb = Marshal.SizeOf<Native.STARTUPINFO>() };
        var cmd = new StringBuilder($"\"{self}\" child \"{log}\" {c.mode}");
        if (!Native.CreateProcessW(null, cmd, IntPtr.Zero, IntPtr.Zero, false, flags, IntPtr.Zero, null, ref si, out var pi))
        { Log($"{c.name}: CreateProcessW failed: {new Win32Exception().Message}"); continue; }
        lock (seen) seen.Clear();
        var start = DateTime.UtcNow;
        while (!(File.Exists(log) && ReadShared(log).Contains("ready ")) && DateTime.UtcNow - start < TimeSpan.FromSeconds(30)) Thread.Sleep(50);
        Thread.Sleep(200);
        uint group = c.toGroup ? (uint)pi.dwProcessId : 0;
        bool sent = Native.GenerateConsoleCtrlEvent(c.ev, group);
        int err = sent ? 0 : Marshal.GetLastWin32Error();
        uint wait = Native.WaitForSingleObject(pi.hProcess, 15000);
        string timeout = "";
        if (wait != 0) { Native.TerminateProcess(pi.hProcess, 99); Native.WaitForSingleObject(pi.hProcess, 5000); timeout = " TIMEOUT (terminated)"; }
        Native.GetExitCodeProcess(pi.hProcess, out uint code);
        Native.CloseHandle(pi.hProcess); Native.CloseHandle(pi.hThread);
        Thread.Sleep(100);
        string[] lines; lock (seen) lines = seen.ToArray();
        string evName = c.ev == Native.CTRL_C_EVENT ? "CTRL_C_EVENT" : "CTRL_BREAK_EVENT";
        Log($"{c.name}: child {(c.newGroup ? "CREATE_NEW_PROCESS_GROUP" : "same group as parent")}; GenerateConsoleCtrlEvent({evName}, {group}) {sent}{(sent ? "" : $" error {err}")}");
        Log($"  child log: {string.Join(" | ", ReadShared(log).Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(l => l.TrimEnd('\r')).Where(l => !l.StartsWith("ready ")))}");
        Log($"  parent handler saw: {(lines.Length == 0 ? "nothing" : string.Join(", ", lines))}");
        Log($"  exit {(int)code} (0x{code:X8}){timeout}");
    }
    return 0;
}

static string ReadShared(string path)
{
    using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
    return new StreamReader(fs).ReadToEnd();
}

static class Native
{
    public const uint CTRL_C_EVENT = 0, CTRL_BREAK_EVENT = 1, CREATE_NEW_PROCESS_GROUP = 0x00000200;
    public delegate bool HandlerRoutine(uint ctrlType);
    public static HandlerRoutine? ParentHandler;   // kept in a static field so the delegate is not collected

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct STARTUPINFO
    {
        public int cb; public string? lpReserved, lpDesktop, lpTitle;
        public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
        public short wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
    }
    [StructLayout(LayoutKind.Sequential)]
    public struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public int dwProcessId, dwThreadId; }

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    public static extern bool CreateProcessW(string? app, StringBuilder cmdLine, IntPtr pa, IntPtr ta, bool inherit, uint flags,
        IntPtr env, string? cwd, ref STARTUPINFO si, out PROCESS_INFORMATION pi);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool GenerateConsoleCtrlEvent(uint ev, uint group);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool SetConsoleCtrlHandler(HandlerRoutine h, bool add);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool SetConsoleCtrlHandler(IntPtr h, bool add);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool FreeConsole();
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool AllocConsole();
    [DllImport("kernel32.dll", SetLastError = true)] public static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool GetExitCodeProcess(IntPtr h, out uint code);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool TerminateProcess(IntPtr h, uint code);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool CloseHandle(IntPtr h);
}
