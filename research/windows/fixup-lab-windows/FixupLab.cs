// FixupLab.cs: four follow-up tests that correct or complete HandleLab.cs, CritSecLab.cs and IocpLab.cs.
// Written in C# 5 so that the compiler that ships with every Windows (.NET Framework 4, csc.exe) can build it:
//   C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:FixupLab.exe FixupLab.cs
//   FixupLab.exe > fixup-output-1.txt 2>&1        (every test; 'FixupLab.exe 2 3' runs only tests 2 and 3)
// Each test prints what it did and what came back. Nothing is asserted: the output is the result.
//   T1  the identity of a file (volume serial number and file index) through four handles. HandleLab's T4 printed
//       wrong numbers because it declared the structure with 64-bit time fields; here each time is two 32-bit fields.
//   T2  what the SpinCount field of a critical section holds for different requested spin counts.
//   T3  four threads contending, with the field's real value printed next to each result. CritSecLab's T6 called its
//       first row "spin count 0" although the field was not 0.
//   T4  many overlapped reads of a file that is in the file cache: how many return TRUE at once, and whether a
//       completion packet still arrives. In IocpLab's T7 every file call returned "pending".
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security;
using System.Threading;

public static class FixupLab
{
    [StructLayout(LayoutKind.Sequential)]
    struct BY_HANDLE_FILE_INFORMATION
    {
        public uint FileAttributes;
        public uint CreationTimeLow, CreationTimeHigh, LastAccessTimeLow, LastAccessTimeHigh, LastWriteTimeLow, LastWriteTimeHigh;
        public uint VolumeSerialNumber, FileSizeHigh, FileSizeLow, NumberOfLinks, FileIndexHigh, FileIndexLow;
    }

    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sa, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetFileInformationByHandle(IntPtr h, out BY_HANDLE_FILE_INFORMATION info);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool DuplicateHandle(IntPtr srcProcess, IntPtr src, IntPtr dstProcess, out IntPtr dst, uint access, bool inherit, uint options);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool CreateHardLinkW(string newName, string existingName, IntPtr sa);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool ReadFile(IntPtr h, IntPtr buf, uint n, IntPtr read, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetFileCompletionNotificationModes(IntPtr h, byte flags);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateIoCompletionPort(IntPtr fileHandle, IntPtr existingPort, UIntPtr key, uint concurrentThreads);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetQueuedCompletionStatus(IntPtr port, out uint bytes, out UIntPtr key, out IntPtr overlapped, uint ms);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void InitializeCriticalSection(IntPtr cs);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern bool InitializeCriticalSectionAndSpinCount(IntPtr cs, uint spinCount);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern bool InitializeCriticalSectionEx(IntPtr cs, uint spinCount, uint flags);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern uint SetCriticalSectionSpinCount(IntPtr cs, uint spinCount);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void EnterCriticalSection(IntPtr cs);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void LeaveCriticalSection(IntPtr cs);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void DeleteCriticalSection(IntPtr cs);

    static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);
    const uint GENERIC_READ = 0x80000000;
    const uint OPEN_EXISTING = 3;
    const uint FILE_FLAG_OVERLAPPED = 0x40000000;

    static void Say(string format, params object[] args) { Console.WriteLine(args.Length == 0 ? format : string.Format(format, args)); }
    static void Title(string s) { Say(""); Say("=== " + s); }
    static string Hex(IntPtr p) { return "0x" + p.ToInt64().ToString("X"); }
    static string TempPath(string tag) { return Path.Combine(Path.GetTempPath(), "fixup-lab-" + Process.GetCurrentProcess().Id + "-" + tag); }

    static IntPtr OpenRead(string path, uint flags)
    {
        IntPtr h = CreateFileW(path, GENERIC_READ, 7, IntPtr.Zero, OPEN_EXISTING, flags, IntPtr.Zero);
        if (h == INVALID_HANDLE_VALUE) throw new Exception("CreateFile failed, error " + Marshal.GetLastWin32Error() + " for " + path);
        return h;
    }

    static string Identity(IntPtr h)
    {
        BY_HANDLE_FILE_INFORMATION i;
        if (!GetFileInformationByHandle(h, out i)) return "GetFileInformationByHandle failed, error " + Marshal.GetLastWin32Error();
        return string.Format("volume serial {0:X8}, file index {1:X8}{2:X8}, links {3}, size {4}", i.VolumeSerialNumber, i.FileIndexHigh, i.FileIndexLow, i.NumberOfLinks, ((long)i.FileSizeHigh << 32) | i.FileSizeLow);
    }

    static void T1_FileIdentity()
    {
        Title("T1 the identity of a file through different handles (structure size " + Marshal.SizeOf(typeof(BY_HANDLE_FILE_INFORMATION)) + " bytes; 52 is right)");
        string a = TempPath("t1-a.txt"), b = TempPath("t1-b.txt"), link = TempPath("t1-a-link.txt");
        File.WriteAllText(a, "ABCDEFGHIJ"); File.WriteAllText(b, "0123456789");
        IntPtr h1 = OpenRead(a, 0), h2 = OpenRead(a, 0), hb = OpenRead(b, 0), dup;
        DuplicateHandle(GetCurrentProcess(), h1, GetCurrentProcess(), out dup, 0, false, 2);
        Say("  file A, first open       ({0}): {1}", Hex(h1), Identity(h1));
        Say("  file A, duplicate handle ({0}): {1}", Hex(dup), Identity(dup));
        Say("  file A, second open      ({0}): {1}", Hex(h2), Identity(h2));
        Say("  file B                   ({0}): {1}", Hex(hb), Identity(hb));
        bool linked = CreateHardLinkW(link, a, IntPtr.Zero);
        Say("CreateHardLink(a second name for file A) returned {0}, GetLastError={1}", linked, linked ? 0 : Marshal.GetLastWin32Error());
        if (linked)
        {
            IntPtr hl = OpenRead(link, 0);
            Say("  file A through its second name ({0}): {1}", Hex(hl), Identity(hl));
            Say("  file A, first open, asked again:        {0}", Identity(h1));
            CloseHandle(hl);
        }
        CloseHandle(h1); CloseHandle(h2); CloseHandle(hb); CloseHandle(dup);
        File.Delete(a); File.Delete(b); if (linked) File.Delete(link);
    }

    static IntPtr NewBlock() { IntPtr p = Marshal.AllocHGlobal(64); for (int i = 0; i < 64; i += 8) Marshal.WriteInt64(p, i, 0); return p; }
    static string SpinField(IntPtr cs) { long v = Marshal.ReadInt64(cs, 32); return string.Format("SpinCount field 0x{0:X} (low 24 bits = {1}, high byte = 0x{2:X2})", v, v & 0xFFFFFF, (v >> 24) & 0xFF); }
    static string DebugField(IntPtr cs) { return "DebugInfo field " + Hex(Marshal.ReadIntPtr(cs, 0)); }

    static void T2_SpinCountField()
    {
        Title("T2 what the SpinCount field holds for different requests (64-bit layout: the field is at byte 32)");
        IntPtr cs = NewBlock();
        InitializeCriticalSection(cs);
        Say("  InitializeCriticalSection:                         {0}; {1}", SpinField(cs), DebugField(cs));
        DeleteCriticalSection(cs);
        foreach (uint n in new uint[] { 0, 1, 100, 2000, 4000, 0x00FFFFFF })
        {
            cs = NewBlock();
            InitializeCriticalSectionAndSpinCount(cs, n);
            Say("  InitializeCriticalSectionAndSpinCount({0,8}):   {1}", n, SpinField(cs));
            DeleteCriticalSection(cs);
        }
        foreach (uint flags in new uint[] { 0, 0x01000000 })
        {
            cs = NewBlock();
            bool ok = InitializeCriticalSectionEx(cs, 4000, flags);
            Say("  InitializeCriticalSectionEx(4000, flags 0x{0:X8}) returned {1}: {2}; {3}", flags, ok, SpinField(cs), DebugField(cs));
            DeleteCriticalSection(cs);
        }
        cs = NewBlock();
        InitializeCriticalSection(cs);
        uint prev = SetCriticalSectionSpinCount(cs, 0);
        Say("  after InitializeCriticalSection, SetCriticalSectionSpinCount(0) returned {0}: {1}", prev, SpinField(cs));
        prev = SetCriticalSectionSpinCount(cs, 4000);
        Say("  then SetCriticalSectionSpinCount(4000) returned {0}: {1}", prev, SpinField(cs));
        DeleteCriticalSection(cs);
    }

    static void Contend(string label, IntPtr cs)
    {
        const int THREADS = 4;
        long[] counts = new long[THREADS];
        bool stop = false;
        string before = SpinField(cs);
        ManualResetEvent go = new ManualResetEvent(false);
        Thread[] ts = new Thread[THREADS];
        for (int n = 0; n < THREADS; n++)
        {
            int me = n;
            ts[n] = new Thread(delegate ()
            {
                go.WaitOne();
                while (!Volatile.Read(ref stop)) { EnterCriticalSection(cs); counts[me]++; LeaveCriticalSection(cs); }
            });
            ts[n].Start();
        }
        go.Set();
        Thread.Sleep(1000);
        Volatile.Write(ref stop, true);
        foreach (Thread t in ts) t.Join();
        long total = 0; foreach (long c in counts) total += c;
        Say("  {0}: total {1:N0} in 1 s; per thread {2:N0} / {3:N0} / {4:N0} / {5:N0}", label.PadRight(46), total, counts[0], counts[1], counts[2], counts[3]);
        Say("      before: {0}; after: {1}", before, SpinField(cs));
    }

    static void T3_ContentionWithRealField()
    {
        Title("T3 four threads take one critical section in a tight loop for 1 second, three settings");
        IntPtr a = NewBlock(); InitializeCriticalSection(a);
        IntPtr b = NewBlock(); InitializeCriticalSectionAndSpinCount(b, 4000);
        IntPtr c = NewBlock(); InitializeCriticalSection(c); SetCriticalSectionSpinCount(c, 0);
        Contend("InitializeCriticalSection (the default)", a);
        Contend("InitializeCriticalSectionAndSpinCount(4000)", b);
        Contend("default, then SetCriticalSectionSpinCount(0)", c);
        DeleteCriticalSection(a); DeleteCriticalSection(b); DeleteCriticalSection(c);
    }

    static void ReadMany(string label, IntPtr file, IntPtr port, int fileSize)
    {
        const int READS = 200;
        int immediate = 0, pending = 0, failed = 0, packets = 0, packetsAfterImmediate = 0;
        IntPtr buf = Marshal.AllocHGlobal(4096);
        for (int i = 0; i < READS; i++)
        {
            IntPtr ov = Marshal.AllocHGlobal(32);
            for (int k = 0; k < 32; k += 8) Marshal.WriteInt64(ov, k, 0);
            Marshal.WriteInt32(ov, 16, (i * 4096) % fileSize);
            bool ok = ReadFile(file, buf, 4096, IntPtr.Zero, ov);
            int err = ok ? 0 : Marshal.GetLastWin32Error();
            if (ok) immediate++; else if (err == 997) pending++; else failed++;
            if (ok || err == 997)
            {
                uint bytes; UIntPtr key; IntPtr got;
                // A pending read must produce a packet: wait for it. After an immediate TRUE, look for 20 ms.
                bool dq = GetQueuedCompletionStatus(port, out bytes, out key, out got, ok ? 20u : 5000u);
                if (dq && got == ov) { packets++; if (ok) packetsAfterImmediate++; }
            }
            Marshal.FreeHGlobal(ov);
        }
        Marshal.FreeHGlobal(buf);
        Say("  {0}: {1} reads of 4096 bytes: returned TRUE at once {2}, pending {3}, other error {4}; packets dequeued {5}, of which after a TRUE return {6}", label, READS, immediate, pending, failed, packets, packetsAfterImmediate);
    }

    static void T4_OverlappedReadsOfACachedFile()
    {
        Title("T4 200 overlapped reads of a 1 MiB file that was just written (so it is in the file cache)");
        string path = TempPath("t4.bin");
        int size = 1024 * 1024;
        File.WriteAllBytes(path, new byte[size]);
        byte[] warm = File.ReadAllBytes(path);
        Say("file of {0} bytes written and read once with ordinary calls", warm.Length);
        IntPtr port = CreateIoCompletionPort(INVALID_HANDLE_VALUE, IntPtr.Zero, UIntPtr.Zero, 0);
        IntPtr h1 = OpenRead(path, FILE_FLAG_OVERLAPPED);
        CreateIoCompletionPort(h1, port, new UIntPtr(1), 0);
        ReadMany("handle without the skip mode", h1, port, size);
        IntPtr h2 = OpenRead(path, FILE_FLAG_OVERLAPPED);
        CreateIoCompletionPort(h2, port, new UIntPtr(2), 0);
        Say("  SetFileCompletionNotificationModes(FILE_SKIP_COMPLETION_PORT_ON_SUCCESS) on a second handle returned {0}", SetFileCompletionNotificationModes(h2, 1));
        ReadMany("handle with the skip mode   ", h2, port, size);
        CloseHandle(h1); CloseHandle(h2); CloseHandle(port); File.Delete(path);
    }

    public static int Main(string[] args)
    {
        Say("FixupLab: {0} logical processors, pointer size {1}, CLR {2}", Environment.ProcessorCount, IntPtr.Size, Environment.Version);
        if (IntPtr.Size != 8) { Say("this program assumes 64-bit Windows; build it with /platform:x64"); return 1; }
        Action[] tests = { T1_FileIdentity, T2_SpinCountField, T3_ContentionWithRealField, T4_OverlappedReadsOfACachedFile };
        for (int i = 0; i < tests.Length; i++)
        {
            if (args.Length > 0 && Array.IndexOf(args, (i + 1).ToString()) < 0) continue;
            try { tests[i](); }
            catch (Exception e) { Say("  TEST FAILED WITH AN EXCEPTION: {0}: {1}", e.GetType().Name, e.Message); }
        }
        Say("");
        Say("done");
        return 0;
    }
}
