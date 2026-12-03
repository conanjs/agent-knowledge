using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

// Runs one command line inside a job object that allows only one active process.
// Any child process the command tries to start is refused by Windows, and the job's
// completion port reports JOB_OBJECT_MSG_ACTIVE_PROCESS_LIMIT (3). So a crash-report
// uploader that Bun tries to spawn never runs and never reaches the network, but the
// attempt is still seen.
public static class JobRun
{
    [StructLayout(LayoutKind.Sequential)] struct IO_COUNTERS { public ulong a, b, c, d, e, f; }
    [StructLayout(LayoutKind.Sequential)] struct JOBOBJECT_BASIC_LIMIT_INFORMATION {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit; public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize; public uint ActiveProcessLimit;
        public UIntPtr Affinity; public uint PriorityClass, SchedulingClass; }
    [StructLayout(LayoutKind.Sequential)] struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION {
        public JOBOBJECT_BASIC_LIMIT_INFORMATION Basic; public IO_COUNTERS Io;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed; }
    [StructLayout(LayoutKind.Sequential)] struct JOBOBJECT_ASSOCIATE_COMPLETION_PORT { public IntPtr Key; public IntPtr Port; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUPINFO {
        public int cb; public string r, d, t; public int x, y, xs, ys, xc, yc, fa, flags; public short sw, cb2;
        public IntPtr r2, hin, hout, herr; }
    [StructLayout(LayoutKind.Sequential)] struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public int pid, tid; }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateJobObjectW(IntPtr a, string n);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr j, int c, IntPtr i, uint l);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateIoCompletionPort(IntPtr f, IntPtr p, IntPtr k, uint n);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetQueuedCompletionStatus(IntPtr p, out uint b, out IntPtr k, out IntPtr o, uint ms);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcessW(string app, System.Text.StringBuilder cmd, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr env, string cwd, ref STARTUPINFO si, out PROCESS_INFORMATION pi);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
    [DllImport("kernel32.dll")] static extern uint ResumeThread(IntPtr t);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out uint c);

    public static string Run(string cmdLine, string cwd, string envBlock)
    {
        IntPtr job = CreateJobObjectW(IntPtr.Zero, null);
        var ext = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
        ext.Basic.LimitFlags = 0x8 | 0x2000; // ACTIVE_PROCESS | KILL_ON_JOB_CLOSE
        ext.Basic.ActiveProcessLimit = 1;
        IntPtr p1 = Marshal.AllocHGlobal(Marshal.SizeOf(ext)); Marshal.StructureToPtr(ext, p1, false);
        if (!SetInformationJobObject(job, 9, p1, (uint)Marshal.SizeOf(ext))) return "SetInformationJobObject(limit) failed " + Marshal.GetLastWin32Error();
        IntPtr port = CreateIoCompletionPort(new IntPtr(-1), IntPtr.Zero, IntPtr.Zero, 1);
        var acp = new JOBOBJECT_ASSOCIATE_COMPLETION_PORT { Key = job, Port = port };
        IntPtr p2 = Marshal.AllocHGlobal(Marshal.SizeOf(acp)); Marshal.StructureToPtr(acp, p2, false);
        if (!SetInformationJobObject(job, 7, p2, (uint)Marshal.SizeOf(acp))) return "SetInformationJobObject(port) failed " + Marshal.GetLastWin32Error();
        var si = new STARTUPINFO(); si.cb = Marshal.SizeOf(si);
        IntPtr envPtr = Marshal.StringToHGlobalUni(envBlock);
        PROCESS_INFORMATION pi;
        if (!CreateProcessW(null, new System.Text.StringBuilder(cmdLine), IntPtr.Zero, IntPtr.Zero, false, 0x4 | 0x400 /*SUSPENDED|UNICODE_ENV*/, envPtr, cwd, ref si, out pi))
            return "CreateProcess failed " + Marshal.GetLastWin32Error();
        if (!AssignProcessToJobObject(job, pi.hProcess)) return "AssignProcessToJobObject failed " + Marshal.GetLastWin32Error();
        ResumeThread(pi.hThread);
        WaitForSingleObject(pi.hProcess, 30000);
        uint code; GetExitCodeProcess(pi.hProcess, out code);
        var msgs = new List<string>();
        uint m; IntPtr k, o;
        while (GetQueuedCompletionStatus(port, out m, out k, out o, 1500)) {
            string name = m == 1 ? "END_OF_JOB_TIME" : m == 3 ? "ACTIVE_PROCESS_LIMIT" : m == 4 ? "ACTIVE_PROCESS_ZERO" : m == 6 ? "NEW_PROCESS" : m == 7 ? "EXIT_PROCESS" : m == 8 ? "ABNORMAL_EXIT_PROCESS" : "MSG" + m;
            msgs.Add(name);
        }
        return "exit=" + code + " job messages: " + string.Join(", ", msgs);
    }
}
