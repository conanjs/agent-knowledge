// HandleLab.cs: small tests of Windows handles, with file handles in the centre.
// Written in C# 5 so that the compiler that ships with every Windows (.NET Framework 4, csc.exe) can build it:
//   C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:HandleLab.exe HandleLab.cs
//   HandleLab.exe > handle-output-1.txt 2>&1      (every test; 'HandleLab.exe 4 7' runs only tests 4 and 7)
// Each test prints what it did and what came back. Nothing is asserted: the output is the result.
using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;

public static class HandleLab
{
    [StructLayout(LayoutKind.Sequential)]
    struct BY_HANDLE_FILE_INFORMATION
    {
        public uint FileAttributes; public long CreationTime; public long LastAccessTime; public long LastWriteTime;
        public uint VolumeSerialNumber; public uint FileSizeHigh; public uint FileSizeLow; public uint NumberOfLinks;
        public uint FileIndexHigh; public uint FileIndexLow;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct STARTUPINFO
    {
        public int cb; public IntPtr lpReserved; public IntPtr lpDesktop; public IntPtr lpTitle;
        public int dwX; public int dwY; public int dwXSize; public int dwYSize; public int dwXCountChars; public int dwYCountChars;
        public int dwFillAttribute; public int dwFlags; public short wShowWindow; public short cbReserved2; public IntPtr lpReserved2;
        public IntPtr hStdInput; public IntPtr hStdOutput; public IntPtr hStdError;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct PROCESS_INFORMATION { public IntPtr hProcess; public IntPtr hThread; public int dwProcessId; public int dwThreadId; }

    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sa, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool ReadFile(IntPtr h, byte[] buf, uint n, out uint read, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true, EntryPoint = "ReadFile")] static extern bool ReadFileNative(IntPtr h, IntPtr buf, uint n, IntPtr read, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool WriteFile(IntPtr h, byte[] buf, uint n, out uint written, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetFilePointerEx(IntPtr h, long distance, out long newPosition, uint method);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool DuplicateHandle(IntPtr srcProcess, IntPtr src, IntPtr dstProcess, out IntPtr dst, uint access, bool inherit, uint options);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentThread();
    [DllImport("kernelbase.dll", SetLastError = true)] static extern bool CompareObjectHandles(IntPtr a, IntPtr b);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetFileInformationByHandle(IntPtr h, out BY_HANDLE_FILE_INFORMATION info);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint GetFileType(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool DeleteFileW(string name);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern uint GetFileAttributesW(string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetHandleInformation(IntPtr h, out uint flags);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetHandleInformation(IntPtr h, uint mask, uint flags);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetProcessHandleCount(IntPtr process, out uint count);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateEventW(IntPtr sa, bool manualReset, bool initialState, IntPtr name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetEvent(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateMutexW(IntPtr sa, bool initialOwner, IntPtr name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateSemaphoreW(IntPtr sa, int initial, int maximum, IntPtr name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateFileMappingW(IntPtr file, IntPtr sa, uint protect, uint sizeHigh, uint sizeLow, IntPtr name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateIoCompletionPort(IntPtr file, IntPtr port, UIntPtr key, uint threads);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CreatePipe(out IntPtr read, out IntPtr write, IntPtr sa, uint size);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool CreateProcessW(string app, StringBuilder commandLine, IntPtr processAttrs, IntPtr threadAttrs, bool inheritHandles, uint flags, IntPtr env, string dir, ref STARTUPINFO si, out PROCESS_INFORMATION pi);
    [DllImport("ntdll.dll")] static extern int NtQueryObject(IntPtr h, int infoClass, IntPtr buffer, int length, out int returnLength);

    static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);
    const uint GENERIC_READ = 0x80000000, GENERIC_WRITE = 0x40000000;
    const uint SHARE_R = 1, SHARE_W = 2, SHARE_D = 4;
    const uint CREATE_ALWAYS = 2, OPEN_EXISTING = 3;
    const uint FILE_FLAG_OVERLAPPED = 0x40000000, FILE_FLAG_BACKUP_SEMANTICS = 0x02000000;
    const uint DUPLICATE_SAME_ACCESS = 2;
    const uint FILE_CURRENT = 1;

    static void Say(string format, params object[] args) { Console.WriteLine(args.Length == 0 ? format : string.Format(format, args)); }
    static void Title(string s) { Say(""); Say("=== " + s); }
    static string Hex(IntPtr p) { return "0x" + p.ToInt64().ToString("X"); }
    static string TempPath(string tag) { return Path.Combine(Path.GetTempPath(), "handle-lab-" + Process.GetCurrentProcess().Id + "-" + tag + ".txt"); }

    static IntPtr Open(string path, uint access, uint share, uint disposition, uint flags, out int error)
    {
        IntPtr h = CreateFileW(path, access, share, IntPtr.Zero, disposition, flags, IntPtr.Zero);
        error = h == INVALID_HANDLE_VALUE ? Marshal.GetLastWin32Error() : 0;
        return h;
    }

    static long Position(IntPtr h)
    {
        long pos;
        if (!SetFilePointerEx(h, 0, out pos, FILE_CURRENT)) return -1;
        return pos;
    }

    static string ReadText(IntPtr h, uint n)
    {
        byte[] buf = new byte[n]; uint got;
        bool ok = ReadFile(h, buf, n, out got, IntPtr.Zero);
        int err = Marshal.GetLastWin32Error();
        return ok ? "\"" + Encoding.ASCII.GetString(buf, 0, (int)got) + "\"" : "failed, GetLastError=" + err;
    }

    // The kernel's own name for the type of object a handle refers to (NtQueryObject, class 2), or its name (class 1).
    static string ObjectInfo(IntPtr h, int infoClass)
    {
        IntPtr buf = Marshal.AllocHGlobal(2048);
        try
        {
            int len;
            int st = NtQueryObject(h, infoClass, buf, 2048, out len);
            if (st != 0) return "NTSTATUS 0x" + st.ToString("X");
            int chars = (ushort)Marshal.ReadInt16(buf, 0) / 2;
            IntPtr text = Marshal.ReadIntPtr(buf, 8);
            return chars == 0 || text == IntPtr.Zero ? "(none)" : Marshal.PtrToStringUni(text, chars);
        }
        finally { Marshal.FreeHGlobal(buf); }
    }

    // ---- tests --------------------------------------------------------------------------------------------------
    static void T1_HandleValues()
    {
        Title("T1 what handle values look like, and that a closed value is given out again");
        IntPtr[] h = new IntPtr[8];
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 8; i++) { h[i] = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero); sb.Append(Hex(h[i])).Append(' '); }
        Say("8 new event handles: " + sb);
        bool allMultipleOf4 = true;
        foreach (IntPtr x in h) if (x.ToInt64() % 4 != 0) allMultipleOf4 = false;
        Say("every value is a multiple of 4: {0}", allMultipleOf4);
        CloseHandle(h[2]); CloseHandle(h[5]);
        IntPtr n1 = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero), n2 = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero);
        Say("closed {0} and {1}; the next two new handles are {2} and {3}", Hex(h[2]), Hex(h[5]), Hex(n1), Hex(n2));
        h[2] = n1; h[5] = n2;
        IntPtr tagged = new IntPtr(h[0].ToInt64() | 3);
        bool setOk = SetEvent(tagged);
        Say("SetEvent on the first handle with its two lowest bits set ({0}): returned {1}; WaitForSingleObject on the plain value: {2} (0 = signaled)", Hex(tagged), setOk, WaitForSingleObject(h[0], 0));
        foreach (IntPtr x in h) CloseHandle(x);
    }

    static void T2_PseudoHandles()
    {
        Title("T2 pseudo handles of the current process and thread");
        IntPtr p = GetCurrentProcess(), t = GetCurrentThread();
        Say("GetCurrentProcess() = {0} ({1}), GetCurrentThread() = {2} ({3})", p.ToInt64(), Hex(p), t.ToInt64(), Hex(t));
        Say("CloseHandle(GetCurrentProcess()) returned {0}, GetLastError={1}", CloseHandle(p), Marshal.GetLastWin32Error());
        IntPtr real;
        bool ok = DuplicateHandle(p, p, p, out real, 0, false, DUPLICATE_SAME_ACCESS);
        Say("DuplicateHandle of the pseudo handle: returned {0}, real handle {1}, type \"{2}\"", ok, Hex(real), ObjectInfo(real, 2));
        Say("CompareObjectHandles(pseudo, real) = {0}", CompareObjectHandles(p, real));
        CloseHandle(real);
    }

    static void T3_CloseErrors()
    {
        Title("T3 closing a handle twice, and closing a value that is no handle");
        IntPtr h = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero);
        bool a = CloseHandle(h);
        bool b = CloseHandle(h); int eb = Marshal.GetLastWin32Error();
        Say("event handle {0}: first CloseHandle returned {1}; second returned {2}, GetLastError={3} (6 = ERROR_INVALID_HANDLE)", Hex(h), a, b, eb);
        bool c = CloseHandle(new IntPtr(0x7FFF0)); int ec = Marshal.GetLastWin32Error();
        Say("CloseHandle(0x7FFF0), a value never returned to this process: returned {0}, GetLastError={1}", c, ec);
        IntPtr p = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero);
        SetHandleInformation(p, 2, 2);
        bool d = CloseHandle(p); int ed = Marshal.GetLastWin32Error();
        Say("handle {0} with HANDLE_FLAG_PROTECT_FROM_CLOSE: CloseHandle returned {1}, GetLastError={2}", Hex(p), d, ed);
        SetHandleInformation(p, 2, 0);
        Say("  after clearing the flag: CloseHandle returned {0}", CloseHandle(p));
    }

    static void T4_FileObjectAndFilePointer()
    {
        Title("T4 two handles to one file object share the file pointer; two opens of one file do not");
        string path = TempPath("t4");
        File.WriteAllText(path, "ABCDEFGHIJKLMNOPQRSTUVWXYZ");
        int err;
        IntPtr h1 = Open(path, GENERIC_READ, SHARE_R | SHARE_W, OPEN_EXISTING, 0, out err);
        Say("h1 = CreateFile(read): {0}; read 5 bytes: {1}; file pointer of h1 is now {2}", Hex(h1), ReadText(h1, 5), Position(h1));
        IntPtr dup;
        DuplicateHandle(GetCurrentProcess(), h1, GetCurrentProcess(), out dup, 0, false, DUPLICATE_SAME_ACCESS);
        Say("dup = DuplicateHandle(h1): {0}; its file pointer is {1}", Hex(dup), Position(dup));
        Say("read 3 bytes through dup: {0}; file pointer of h1 is now {1}", ReadText(dup, 3), Position(h1));
        IntPtr h2 = Open(path, GENERIC_READ, SHARE_R | SHARE_W, OPEN_EXISTING, 0, out err);
        Say("h2 = CreateFile(read) again: {0}; its file pointer is {1}; read 2 bytes: {2}", Hex(h2), Position(h2), ReadText(h2, 2));
        Say("CompareObjectHandles(h1, dup) = {0}; CompareObjectHandles(h1, h2) = {1}", CompareObjectHandles(h1, dup), CompareObjectHandles(h1, h2));
        BY_HANDLE_FILE_INFORMATION i1, i2;
        GetFileInformationByHandle(h1, out i1); GetFileInformationByHandle(h2, out i2);
        Say("file identity from h1: volume {0:X8}, index {1:X8}{2:X8}; from h2: volume {3:X8}, index {4:X8}{5:X8}", i1.VolumeSerialNumber, i1.FileIndexHigh, i1.FileIndexLow, i2.VolumeSerialNumber, i2.FileIndexHigh, i2.FileIndexLow);
        Say("CloseHandle(h1) returned {0}; reading 4 more bytes through dup: {1}", CloseHandle(h1), ReadText(dup, 4));
        CloseHandle(dup); CloseHandle(h2); File.Delete(path);
    }

    static void T5_AccessIsPerHandle()
    {
        Title("T5 the access rights belong to the handle");
        string path = TempPath("t5");
        File.WriteAllText(path, "0123456789");
        int err; uint n;
        IntPtr r = Open(path, GENERIC_READ, SHARE_R | SHARE_W, OPEN_EXISTING, 0, out err);
        bool ok = WriteFile(r, new byte[] { 65 }, 1, out n, IntPtr.Zero);
        Say("handle opened with GENERIC_READ: WriteFile returned {0}, GetLastError={1} (5 = ERROR_ACCESS_DENIED)", ok, Marshal.GetLastWin32Error());
        IntPtr rw = Open(path, GENERIC_READ | GENERIC_WRITE, SHARE_R | SHARE_W, OPEN_EXISTING, 0, out err);
        IntPtr readOnlyDup;
        DuplicateHandle(GetCurrentProcess(), rw, GetCurrentProcess(), out readOnlyDup, GENERIC_READ, false, 0);
        ok = WriteFile(readOnlyDup, new byte[] { 65 }, 1, out n, IntPtr.Zero);
        int e1 = Marshal.GetLastWin32Error();
        bool ok2 = WriteFile(rw, new byte[] { 65 }, 1, out n, IntPtr.Zero);
        Say("read-write handle duplicated with only GENERIC_READ: WriteFile on the duplicate returned {0}, GetLastError={1}; on the original returned {2}", ok, e1, ok2);
        Say("CompareObjectHandles(original, duplicate) = {0}", CompareObjectHandles(rw, readOnlyDup));
        CloseHandle(r); CloseHandle(rw); CloseHandle(readOnlyDup); File.Delete(path);
    }

    static string AccessName(uint a) { return a == GENERIC_READ ? "read" : a == GENERIC_WRITE ? "write" : "read+write"; }
    static string ShareName(uint s) { return s == 0 ? "none" : ((s & SHARE_R) != 0 ? "R" : "") + ((s & SHARE_W) != 0 ? "W" : "") + ((s & SHARE_D) != 0 ? "D" : ""); }

    static void T6_ShareModes()
    {
        Title("T6 sharing: which second open succeeds while a first handle is open (32 = ERROR_SHARING_VIOLATION)");
        string path = TempPath("t6");
        File.WriteAllText(path, "x");
        uint[][] first = { new uint[] { GENERIC_READ, SHARE_R }, new uint[] { GENERIC_READ, SHARE_W }, new uint[] { GENERIC_READ, SHARE_R | SHARE_W },
                           new uint[] { GENERIC_WRITE, SHARE_R }, new uint[] { GENERIC_WRITE, SHARE_R | SHARE_W }, new uint[] { GENERIC_READ | GENERIC_WRITE, 0 } };
        uint[][] second = { new uint[] { GENERIC_READ, SHARE_R }, new uint[] { GENERIC_READ, SHARE_R | SHARE_W }, new uint[] { GENERIC_WRITE, SHARE_R }, new uint[] { GENERIC_WRITE, SHARE_R | SHARE_W } };
        StringBuilder head = new StringBuilder("first open (access, share)".PadRight(30));
        foreach (uint[] s in second) head.Append(("| " + AccessName(s[0]) + ", share " + ShareName(s[1])).PadRight(22));
        Say(head.ToString());
        foreach (uint[] f in first)
        {
            int err;
            IntPtr a = Open(path, f[0], f[1], OPEN_EXISTING, 0, out err);
            StringBuilder row = new StringBuilder((AccessName(f[0]) + ", share " + ShareName(f[1])).PadRight(30));
            foreach (uint[] s in second)
            {
                IntPtr b = Open(path, s[0], s[1], OPEN_EXISTING, 0, out err);
                row.Append(("| " + (b == INVALID_HANDLE_VALUE ? "error " + err : "ok")).PadRight(22));
                if (b != INVALID_HANDLE_VALUE) CloseHandle(b);
            }
            Say(row.ToString());
            CloseHandle(a);
        }
        File.Delete(path);
    }

    static void T7_DeleteWhileOpen()
    {
        Title("T7 deleting a file that is open");
        int err;
        string p1 = TempPath("t7a");
        File.WriteAllText(p1, "still here");
        IntPtr a = Open(p1, GENERIC_READ, SHARE_R | SHARE_W, OPEN_EXISTING, 0, out err);
        bool ok = DeleteFileW(p1);
        Say("opened without FILE_SHARE_DELETE: DeleteFile returned {0}, GetLastError={1} (32 = ERROR_SHARING_VIOLATION)", ok, Marshal.GetLastWin32Error());
        CloseHandle(a); File.Delete(p1);

        string p2 = TempPath("t7b");
        File.WriteAllText(p2, "still here");
        IntPtr b = Open(p2, GENERIC_READ, SHARE_R | SHARE_W | SHARE_D, OPEN_EXISTING, 0, out err);
        ok = DeleteFileW(p2);
        Say("opened with FILE_SHARE_DELETE: DeleteFile returned {0}, GetLastError={1}", ok, ok ? 0 : Marshal.GetLastWin32Error());
        uint attrs = GetFileAttributesW(p2); int ea = Marshal.GetLastWin32Error();
        Say("  the handle is still open. GetFileAttributes(path): {0}", attrs == 0xFFFFFFFF ? "not found, GetLastError=" + ea + " (2 = ERROR_FILE_NOT_FOUND, 5 = ERROR_ACCESS_DENIED)" : "the name still exists (attributes 0x" + attrs.ToString("X") + ")");
        IntPtr again = Open(p2, GENERIC_READ, SHARE_R | SHARE_W | SHARE_D, OPEN_EXISTING, 0, out err);
        Say("  CreateFile(path) again: {0}", again == INVALID_HANDLE_VALUE ? "failed, GetLastError=" + err : "succeeded");
        if (again != INVALID_HANDLE_VALUE) CloseHandle(again);
        Say("  reading through the handle that was open before the delete: {0}", ReadText(b, 10));
        Say("  File.Exists before closing that handle: {0}", File.Exists(p2));
        CloseHandle(b);
        Say("  File.Exists after closing it: {0}", File.Exists(p2));
    }

    static void RunChild(string exe, bool inherit, IntPtr h1, IntPtr h2, string report)
    {
        STARTUPINFO si = new STARTUPINFO(); si.cb = Marshal.SizeOf(typeof(STARTUPINFO));
        PROCESS_INFORMATION pi;
        StringBuilder cmd = new StringBuilder("\"" + exe + "\" child " + h1.ToInt64() + " " + h2.ToInt64() + " \"" + report + "\"");
        bool ok = CreateProcessW(null, cmd, IntPtr.Zero, IntPtr.Zero, inherit, 0, IntPtr.Zero, null, ref si, out pi);
        if (!ok) { Say("  CreateProcess failed, GetLastError={0}", Marshal.GetLastWin32Error()); return; }
        WaitForSingleObject(pi.hProcess, 10000);
        CloseHandle(pi.hThread); CloseHandle(pi.hProcess);
        Say("  child started with bInheritHandles={0} reports:", inherit);
        foreach (string line in File.ReadAllLines(report)) Say("    " + line);
        File.Delete(report);
    }

    // Runs in the child process: tries to use the two handle values it was given.
    static int Child(string[] args)
    {
        StringBuilder sb = new StringBuilder();
        for (int i = 1; i <= 2; i++)
        {
            IntPtr h = new IntPtr(long.Parse(args[i]));
            string type = ObjectInfo(h, 2);
            // Read only when the value names a disk file in this process: the same number could by chance be
            // another object of the child (a console, a pipe), and reading from that could block.
            if (type == "File" && GetFileType(h) == 1)
            {
                byte[] buf = new byte[4]; uint got;
                bool ok = ReadFile(h, buf, 4, out got, IntPtr.Zero);
                int err = Marshal.GetLastWin32Error();
                sb.AppendLine(string.Format("value {0}: a File object here; ReadFile {1}", Hex(h), ok ? "read \"" + Encoding.ASCII.GetString(buf, 0, (int)got) + "\"" : "failed, GetLastError=" + err));
            }
            else
            {
                sb.AppendLine(string.Format("value {0}: not a disk file in this process (object type query: {1}; 0xC0000008 = STATUS_INVALID_HANDLE)", Hex(h), type));
            }
        }
        File.WriteAllText(args[3], sb.ToString());
        return 0;
    }

    static void T8_Inheritance()
    {
        Title("T8 which handles a child process gets");
        string path = TempPath("t8");
        File.WriteAllText(path, "ABCDEFGHIJKLMNOP");
        int err; uint flags;
        IntPtr inheritable = Open(path, GENERIC_READ, SHARE_R | SHARE_W | SHARE_D, OPEN_EXISTING, 0, out err);
        IntPtr priv = Open(path, GENERIC_READ, SHARE_R | SHARE_W | SHARE_D, OPEN_EXISTING, 0, out err);
        GetHandleInformation(inheritable, out flags);
        Say("two handles from CreateFile with no security attributes: {0} and {1}; flags of the first: {2} (1 = HANDLE_FLAG_INHERIT)", Hex(inheritable), Hex(priv), flags);
        SetHandleInformation(inheritable, 1, 1);
        GetHandleInformation(inheritable, out flags);
        Say("after SetHandleInformation(first, HANDLE_FLAG_INHERIT): flags {0}; the second handle is left as it was", flags);
        string exe = Process.GetCurrentProcess().MainModule.FileName;
        RunChild(exe, true, inheritable, priv, TempPath("t8-report-1"));
        Say("  in the parent, the first handle's file pointer is now {0}", Position(inheritable));
        RunChild(exe, false, inheritable, priv, TempPath("t8-report-2"));
        CloseHandle(inheritable); CloseHandle(priv); File.Delete(path);
    }

    static void T9_HandleCount()
    {
        Title("T9 the process's handle count");
        uint before, during, after;
        GetProcessHandleCount(GetCurrentProcess(), out before);
        IntPtr[] h = new IntPtr[1000];
        for (int i = 0; i < h.Length; i++) h[i] = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero);
        GetProcessHandleCount(GetCurrentProcess(), out during);
        Say("before: {0} handles; after creating 1000 events: {1}; the last value handed out: {2}", before, during, Hex(h[999]));
        foreach (IntPtr x in h) CloseHandle(x);
        GetProcessHandleCount(GetCurrentProcess(), out after);
        Say("after closing them: {0}", after);
    }

    static void Kind(string what, IntPtr h, bool withName)
    {
        uint type = GetFileType(h);
        Say("  {0}: handle {1}, object type \"{2}\", GetFileType={3}{4}", what.PadRight(34), Hex(h), ObjectInfo(h, 2), type, withName ? ", name " + ObjectInfo(h, 1) : "");
    }

    static void T10_WhatIsBehindAHandle()
    {
        Title("T10 the kernel object type behind different handles (GetFileType: 0 unknown, 1 disk, 2 character, 3 pipe)");
        string path = TempPath("t10");
        File.WriteAllText(path, "x");
        int err;
        IntPtr file = Open(path, GENERIC_READ, SHARE_R | SHARE_W | SHARE_D, OPEN_EXISTING, 0, out err);
        IntPtr dir = Open(Path.GetTempPath(), GENERIC_READ, SHARE_R | SHARE_W | SHARE_D, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS, out err);
        IntPtr nul = Open("NUL", GENERIC_READ | GENERIC_WRITE, SHARE_R | SHARE_W, OPEN_EXISTING, 0, out err);
        IntPtr pr, pw; CreatePipe(out pr, out pw, IntPtr.Zero, 0);
        Socket sock = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
        IntPtr ev = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero);
        IntPtr mx = CreateMutexW(IntPtr.Zero, false, IntPtr.Zero);
        IntPtr sem = CreateSemaphoreW(IntPtr.Zero, 0, 1, IntPtr.Zero);
        IntPtr map = CreateFileMappingW(INVALID_HANDLE_VALUE, IntPtr.Zero, 4 /* PAGE_READWRITE */, 0, 4096, IntPtr.Zero);
        IntPtr port = CreateIoCompletionPort(INVALID_HANDLE_VALUE, IntPtr.Zero, UIntPtr.Zero, 0);
        IntPtr thread; DuplicateHandle(GetCurrentProcess(), GetCurrentThread(), GetCurrentProcess(), out thread, 0, false, DUPLICATE_SAME_ACCESS);
        Kind("a disk file", file, true);
        Kind("a directory", dir, true);
        Kind("the NUL device", nul, true);
        Kind("an anonymous pipe, read end", pr, false);
        Kind("a TCP socket", sock.Handle, true);
        Kind("an event", ev, false);
        Kind("a mutex", mx, false);
        Kind("a semaphore", sem, false);
        Kind("a file mapping", map, false);
        Kind("an I/O completion port", port, false);
        Kind("the current thread (real handle)", thread, false);
        CloseHandle(file); CloseHandle(dir); CloseHandle(nul); CloseHandle(pr); CloseHandle(pw); sock.Close();
        CloseHandle(ev); CloseHandle(mx); CloseHandle(sem); CloseHandle(map); CloseHandle(port); CloseHandle(thread);
        File.Delete(path);
    }

    static void T11_SynchronousAndOverlappedPointer()
    {
        Title("T11 the file pointer on a synchronous handle and on a handle opened with FILE_FLAG_OVERLAPPED");
        string path = TempPath("t11");
        File.WriteAllText(path, "ABCDEFGHIJKLMNOPQRSTUVWXYZ");
        int err;
        IntPtr sync = Open(path, GENERIC_READ, SHARE_R | SHARE_W | SHARE_D, OPEN_EXISTING, 0, out err);
        Say("synchronous handle: read 4: {0}, pointer {1}; read 4: {2}, pointer {3}", ReadText(sync, 4), Position(sync), ReadText(sync, 4), Position(sync));
        IntPtr ov = Marshal.AllocHGlobal(32);
        for (int i = 0; i < 32; i += 8) Marshal.WriteInt64(ov, i, 0);
        Marshal.WriteInt32(ov, 16, 20); // OVERLAPPED.Offset = 20
        byte[] buf = new byte[3]; uint got;
        bool ok = ReadFile(sync, buf, 3, out got, ov);
        Say("synchronous handle, ReadFile with an OVERLAPPED whose Offset is 20: returned {0}, read \"{1}\", pointer now {2}", ok, Encoding.ASCII.GetString(buf, 0, (int)got), Position(sync));

        IntPtr over = Open(path, GENERIC_READ, SHARE_R | SHARE_W | SHARE_D, OPEN_EXISTING, FILE_FLAG_OVERLAPPED, out err);
        ok = ReadFile(over, buf, 3, out got, IntPtr.Zero);
        Say("overlapped handle, ReadFile without an OVERLAPPED: returned {0}, GetLastError={1} (87 = ERROR_INVALID_PARAMETER)", ok, ok ? 0 : Marshal.GetLastWin32Error());
        IntPtr ev = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero);
        for (int i = 0; i < 32; i += 8) Marshal.WriteInt64(ov, i, 0);
        Marshal.WriteInt32(ov, 16, 5);
        Marshal.WriteIntPtr(ov, 24, ev);
        IntPtr nbuf = Marshal.AllocHGlobal(8); // the kernel may fill it after the call returned, so not a managed array
        Marshal.WriteInt64(nbuf, 0, 0);
        ok = ReadFileNative(over, nbuf, 3, IntPtr.Zero, ov);
        int e = Marshal.GetLastWin32Error();
        WaitForSingleObject(ev, 5000);
        byte[] copy = new byte[3];
        Marshal.Copy(nbuf, copy, 0, 3);
        Say("overlapped handle, ReadFile with Offset 5: returned {0}, GetLastError={1} (997 = ERROR_IO_PENDING); buffer \"{2}\"; pointer reported for the handle: {3}", ok, ok ? 0 : e, Encoding.ASCII.GetString(copy), Position(over));
        Marshal.FreeHGlobal(nbuf);
        CloseHandle(sync); CloseHandle(over); CloseHandle(ev); Marshal.FreeHGlobal(ov); File.Delete(path);
    }

    public static int Main(string[] args)
    {
        if (args.Length > 0 && args[0] == "child") return Child(args);
        Say("HandleLab: pointer size {0}, CLR {1}, process id {2}", IntPtr.Size, Environment.Version, Process.GetCurrentProcess().Id);
        Action[] tests = { T1_HandleValues, T2_PseudoHandles, T3_CloseErrors, T4_FileObjectAndFilePointer, T5_AccessIsPerHandle, T6_ShareModes, T7_DeleteWhileOpen, T8_Inheritance, T9_HandleCount, T10_WhatIsBehindAHandle, T11_SynchronousAndOverlappedPointer };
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
