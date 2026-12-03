#:property PublishAot=false
// .NET 11 only: Process.Signal and ProcessStartInfo.StandardErrorHandle.
using System.Diagnostics;
using System.Runtime.InteropServices;
Console.WriteLine($"runtime {RuntimeInformation.FrameworkDescription} | {RuntimeInformation.OSDescription}");
using (var p = Process.Start(new ProcessStartInfo("sleep", "30"))!)
{
    bool sent = p.Signal(PosixSignal.SIGTERM); p.WaitForExit();
    Console.WriteLine($"Signal(SIGTERM) on sleep 30 returned {sent}; ExitCode {p.ExitCode}; Signal after the exit returned {p.Signal(PosixSignal.SIGTERM)}");
}
string path = Path.Combine(Path.GetTempPath(), "net11-stderr.bin");
using (var fh = File.OpenHandle(path, FileMode.Create, FileAccess.Write))
{
    var psi = new ProcessStartInfo("sh") { RedirectStandardOutput = true, StandardErrorHandle = fh };
    psi.ArgumentList.Add("-c"); psi.ArgumentList.Add("dd if=/dev/zero bs=1 count=1048576 status=none >&2; echo done");
    using var q = Process.Start(psi)!;
    var t = Task.Run(() => q.StandardOutput.ReadToEnd());
    Console.WriteLine($"StandardErrorHandle = a file, child writes 1 MiB to stderr in 1-byte writes: sequential stdout read {(t.Wait(30000) ? "finished '" + t.Result.Trim() + "'" : "BLOCKED")}");
    q.WaitForExit();
}
Console.WriteLine($"file length {new FileInfo(path).Length}");
