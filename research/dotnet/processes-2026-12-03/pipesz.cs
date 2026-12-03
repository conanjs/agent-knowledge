#:property PublishAot=false
using System.Diagnostics;
using System.IO.Pipes;
using System.Runtime.InteropServices;
const int F_GETPIPE_SZ = 1032;
[DllImport("libc", SetLastError = true)] static extern int fcntl(int fd, int cmd);
var psi = new ProcessStartInfo("sleep", "2") { RedirectStandardOutput = true, RedirectStandardError = true };
using (var p = Process.Start(psi)!)
{
    int fdOut = (int)((AnonymousPipeClientStream)p.StandardOutput.BaseStream).SafePipeHandle.DangerousGetHandle();
    int fdErr = (int)((AnonymousPipeClientStream)p.StandardError.BaseStream).SafePipeHandle.DangerousGetHandle();
    Console.WriteLine($"F_GETPIPE_SZ parent read ends: stdout {fcntl(fdOut, F_GETPIPE_SZ)}, stderr {fcntl(fdErr, F_GETPIPE_SZ)}");
    p.Kill(); p.WaitForExit();
}
foreach (int n in new[] { 65537, 1048576, 1048577, 2 * 1048576 })
{
    var q = new ProcessStartInfo("sh") { RedirectStandardOutput = true, RedirectStandardError = true };
    q.ArgumentList.Add("-c"); q.ArgumentList.Add((Environment.GetEnvironmentVariable("WRITER") ?? "head -c {n} /dev/zero").Replace("{n}", n.ToString()) + " >&2; echo done");
    using var p = Process.Start(q)!;
    var t = Task.Run(() => p.StandardOutput.ReadToEnd());
    bool ok = t.Wait(3000);
    int fdErrNow = (int)((AnonymousPipeClientStream)p.StandardError.BaseStream).SafePipeHandle.DangerousGetHandle();
    Console.WriteLine($"stderr {n,8}: sequential read {(ok ? "finished" : "BLOCKED")}; F_GETPIPE_SZ of the stderr pipe afterwards {fcntl(fdErrNow, F_GETPIPE_SZ)}");
    if (!ok) { p.Kill(); p.WaitForExit(); }
}
