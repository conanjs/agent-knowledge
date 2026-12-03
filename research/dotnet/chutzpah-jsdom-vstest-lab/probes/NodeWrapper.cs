// Lab probe for T-162: stands in for Chutzpah's bundled node.exe.
// It records how Chutzpah starts the engine (command line, working directory,
// environment), runs the real node.exe (renamed node-real.exe) with the same
// arguments, passes stdout through unchanged (Chutzpah parses it), copies
// stdout and stderr into the log, and returns node's exit code.
using System;
using System.Collections;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;

class NodeWrapper
{
    static int Main()
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string logDir = Environment.GetEnvironmentVariable("T162_LOGDIR") ?? dir;
        string log = Path.Combine(logDir, "node-wrapper-" + Process.GetCurrentProcess().Id + ".log");
        var sb = new StringBuilder();
        sb.AppendLine("commandline: " + Environment.CommandLine);
        sb.AppendLine("cwd: " + Environment.CurrentDirectory);
        sb.AppendLine("parent-cmd-not-recorded");
        var env = Environment.GetEnvironmentVariables();
        // Values only for variables that can change how node starts; names for the rest
        // (no secrets in the log).
        string[] keep = { "PATH", "PATHEXT", "TEMP", "TMP", "NoDefaultCurrentDirectoryInExePath" };
        string[] keepPrefix = { "NODE", "VSTEST", "DOTNET", "COMPLUS", "CHUTZPAH", "HTTP", "NO_PROXY" };
        foreach (var k in env.Keys.Cast<object>().Select(o => o.ToString()).OrderBy(s => s, StringComparer.OrdinalIgnoreCase))
        {
            bool show = keep.Any(x => string.Equals(x, k, StringComparison.OrdinalIgnoreCase))
                || keepPrefix.Any(x => k.StartsWith(x, StringComparison.OrdinalIgnoreCase));
            sb.AppendLine("env " + k + (show ? "=" + env[k] : ""));
        }

        // Pass the original argument string through unchanged.
        string cmd = Environment.CommandLine;
        string args;
        if (cmd.StartsWith("\"")) args = cmd.Substring(cmd.IndexOf('"', 1) + 1);
        else { int sp = cmd.IndexOf(' '); args = sp < 0 ? "" : cmd.Substring(sp); }
        args = args.TrimStart();
        sb.AppendLine("forwarded-args: " + args);

        var psi = new ProcessStartInfo(Path.Combine(dir, "node-real.exe"), args)
        {
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        var outLog = new StringBuilder();
        var errLog = new StringBuilder();
        using (var p = new Process { StartInfo = psi })
        {
            p.OutputDataReceived += (s, e) => { if (e.Data != null) { lock (outLog) outLog.AppendLine(e.Data); Console.Out.WriteLine(e.Data); Console.Out.Flush(); } };
            p.ErrorDataReceived += (s, e) => { if (e.Data != null) { lock (errLog) errLog.AppendLine(e.Data); Console.Error.WriteLine(e.Data); } };
            p.Start();
            p.BeginOutputReadLine();
            p.BeginErrorReadLine();
            p.WaitForExit();
            sb.AppendLine("exit-code: " + p.ExitCode);
            sb.AppendLine("---- stdout ----");
            sb.Append(outLog);
            sb.AppendLine("---- stderr ----");
            sb.Append(errLog);
            File.WriteAllText(log, sb.ToString());
            return p.ExitCode;
        }
    }
}
