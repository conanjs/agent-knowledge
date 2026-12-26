// IocpLab.cs: small tests of the Windows I/O completion port (IOCP) mechanism, written against the Win32 API.
// Written in C# 5 so that the compiler that ships with every Windows (.NET Framework 4, csc.exe) can build it:
//   C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:IocpLab.exe IocpLab.cs
//   IocpLab.exe > output-1.txt 2>&1        (every test; 'IocpLab.exe 7 9' runs only tests 7 and 9)
// Each test prints what it did and what came back. Nothing is asserted: the output is the result.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class IocpLab
{
    // ---- Win32 declarations -------------------------------------------------------------------------------------
    [StructLayout(LayoutKind.Sequential)]
    struct OVERLAPPED_ENTRY { public UIntPtr lpCompletionKey; public IntPtr lpOverlapped; public UIntPtr Internal; public uint dwNumberOfBytesTransferred; }
    [StructLayout(LayoutKind.Sequential)]
    struct WSABUF { public uint len; public IntPtr buf; }

    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateIoCompletionPort(IntPtr fileHandle, IntPtr existingPort, UIntPtr key, uint concurrentThreads);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetQueuedCompletionStatus(IntPtr port, out uint bytes, out UIntPtr key, out IntPtr overlapped, uint ms);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetQueuedCompletionStatusEx(IntPtr port, [Out] OVERLAPPED_ENTRY[] entries, uint count, out uint removed, uint ms, bool alertable);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool PostQueuedCompletionStatus(IntPtr port, uint bytes, UIntPtr key, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sa, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool WriteFile(IntPtr h, IntPtr buf, uint n, IntPtr written, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool ReadFile(IntPtr h, IntPtr buf, uint n, IntPtr read, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetFileCompletionNotificationModes(IntPtr h, byte flags);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateEventW(IntPtr sa, bool manualReset, bool initialState, IntPtr name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetEvent(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetOverlappedResult(IntPtr h, IntPtr overlapped, out uint bytes, bool wait);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CancelIoEx(IntPtr h, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateNamedPipeW(string name, uint openMode, uint pipeMode, uint maxInstances, uint outBuf, uint inBuf, uint defaultTimeout, IntPtr sa);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool ConnectNamedPipe(IntPtr h, IntPtr overlapped);
    [DllImport("ws2_32.dll", SetLastError = true)] static extern int WSARecv(IntPtr s, ref WSABUF buffers, uint bufferCount, out uint bytes, ref uint flags, IntPtr overlapped, IntPtr completionRoutine);
    [DllImport("ws2_32.dll")] static extern int WSAGetLastError();
    [DllImport("ntdll.dll")] static extern int NtCreateWaitCompletionPacket(out IntPtr packet, uint desiredAccess, IntPtr objectAttributes);
    [DllImport("ntdll.dll")] static extern int NtAssociateWaitCompletionPacket(IntPtr packet, IntPtr port, IntPtr target, IntPtr keyContext, IntPtr apcContext, int ioStatus, UIntPtr ioStatusInformation, out byte alreadySignaled);

    static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);
    const uint INFINITE = 0xFFFFFFFF;
    const uint GENERIC_READ = 0x80000000, GENERIC_WRITE = 0x40000000;
    const uint CREATE_ALWAYS = 2, OPEN_EXISTING = 3;
    const uint FILE_FLAG_OVERLAPPED = 0x40000000, FILE_FLAG_DELETE_ON_CLOSE = 0x04000000;
    const uint PIPE_ACCESS_DUPLEX = 3;
    const int OVERLAPPED_SIZE = 32; // on x64: Internal 8, InternalHigh 8, Offset 4, OffsetHigh 4, hEvent 8

    // ---- helpers ------------------------------------------------------------------------------------------------
    static readonly object gate = new object();
    static void Say(string format, params object[] args) { lock (gate) { Console.WriteLine(args.Length == 0 ? format : string.Format(format, args)); } }
    static void Title(string s) { Say(""); Say("=== " + s); }
    static string Hex(IntPtr p) { return p == IntPtr.Zero ? "NULL" : "0x" + p.ToInt64().ToString("X"); }

    static IntPtr NewPort(uint concurrency)
    {
        IntPtr port = CreateIoCompletionPort(INVALID_HANDLE_VALUE, IntPtr.Zero, UIntPtr.Zero, concurrency);
        if (port == IntPtr.Zero) throw new Exception("CreateIoCompletionPort failed, error " + Marshal.GetLastWin32Error());
        return port;
    }

    static IntPtr NewOverlapped()
    {
        IntPtr ov = Marshal.AllocHGlobal(OVERLAPPED_SIZE);
        for (int i = 0; i < OVERLAPPED_SIZE; i += 8) Marshal.WriteInt64(ov, i, 0);
        return ov;
    }

    static string OvState(IntPtr ov)
    {
        return string.Format("OVERLAPPED.Internal=0x{0:X} InternalHigh={1}", Marshal.ReadInt64(ov, 0), Marshal.ReadInt64(ov, 8));
    }

    // One GetQueuedCompletionStatus call, described as text.
    static string Dequeue(IntPtr port, uint ms)
    {
        uint bytes; UIntPtr key; IntPtr ov;
        Stopwatch sw = Stopwatch.StartNew();
        bool ok = GetQueuedCompletionStatus(port, out bytes, out key, out ov, ms);
        int err = Marshal.GetLastWin32Error();
        sw.Stop();
        if (ok) return string.Format("TRUE  key={0} bytes={1} lpOverlapped={2} (waited {3} ms)", key.ToUInt64(), bytes, Hex(ov), sw.ElapsedMilliseconds);
        if (ov == IntPtr.Zero) return string.Format("FALSE lpOverlapped=NULL GetLastError={0} (waited {1} ms): no packet was dequeued", err, sw.ElapsedMilliseconds);
        return string.Format("FALSE key={0} bytes={1} lpOverlapped={2} GetLastError={3} (waited {4} ms): a packet of a failed operation", key.ToUInt64(), bytes, Hex(ov), err, sw.ElapsedMilliseconds);
    }

    static void Spin(int ms) { Stopwatch sw = Stopwatch.StartNew(); while (sw.ElapsedMilliseconds < ms) { } }

    // ---- tests --------------------------------------------------------------------------------------------------
    static void T1_FifoAndTimeout()
    {
        Title("T1 packets posted by hand come out first-in-first-out; an empty port times out");
        IntPtr port = NewPort(0);
        for (uint i = 1; i <= 5; i++) PostQueuedCompletionStatus(port, 10 * i, new UIntPtr(i), IntPtr.Zero);
        Say("posted keys 1,2,3,4,5 (bytes 10,20,30,40,50, lpOverlapped NULL)");
        for (int i = 0; i < 5; i++) Say("  dequeue, timeout 0: " + Dequeue(port, 0));
        Say("  dequeue, timeout 0, port empty: " + Dequeue(port, 0));
        Say("  dequeue, timeout 200, port empty: " + Dequeue(port, 200));
        PostQueuedCompletionStatus(port, 777, new UIntPtr(9), new IntPtr(0x1234));
        Say("posted key 9, bytes 777, lpOverlapped 0x1234 (not a real address)");
        Say("  dequeue: " + Dequeue(port, 0));
        CloseHandle(port);
    }

    static void T2_Batch()
    {
        Title("T2 GetQueuedCompletionStatusEx takes several packets in one call");
        IntPtr port = NewPort(0);
        for (uint i = 1; i <= 5; i++) PostQueuedCompletionStatus(port, i, new UIntPtr(100 + i), IntPtr.Zero);
        Say("posted keys 101..105");
        OVERLAPPED_ENTRY[] entries = new OVERLAPPED_ENTRY[3];
        for (int round = 1; round <= 3; round++)
        {
            uint removed;
            bool ok = GetQueuedCompletionStatusEx(port, entries, 3, out removed, 0, false);
            int err = Marshal.GetLastWin32Error();
            StringBuilder sb = new StringBuilder();
            if (ok) for (int i = 0; i < removed; i++) sb.Append(entries[i].lpCompletionKey.ToUInt64()).Append(' ');
            Say("  call {0} (room for 3, timeout 0): returned {1}, entries removed={2}, keys: {3}{4}", round, ok ? "TRUE" : "FALSE", ok ? removed.ToString() : "-", sb.ToString(), ok ? "" : "GetLastError=" + err);
        }
        CloseHandle(port);
    }

    static void T3_WhichThreadWakes()
    {
        Title("T3 four threads wait on one port; which thread gets each packet");
        IntPtr port = NewPort(0);
        List<Thread> threads = new List<Thread>();
        for (int n = 1; n <= 4; n++)
        {
            string name = "W" + n;
            Thread t = new Thread(delegate ()
            {
                uint bytes; UIntPtr key; IntPtr ov;
                GetQueuedCompletionStatus(port, out bytes, out key, out ov, INFINITE);
                Say("  packet key={0} was given to thread {1}", key.ToUInt64(), name);
            });
            t.Start();
            threads.Add(t);
            Thread.Sleep(150); // so that W1 starts waiting first, W4 last
        }
        Say("threads began to wait in the order W1, W2, W3, W4; now posting keys 1..4, one every 150 ms");
        for (uint k = 1; k <= 4; k++) { PostQueuedCompletionStatus(port, 0, new UIntPtr(k), IntPtr.Zero); Thread.Sleep(150); }
        foreach (Thread t in threads) t.Join();
        CloseHandle(port);
    }

    // Three waiting threads, three packets posted at once. Each thread logs when it got its packet, works, and exits.
    static void ConcurrencyRun(string label, uint concurrency, bool blockInsteadOfSpin)
    {
        IntPtr port = NewPort(concurrency);
        Stopwatch clock = new Stopwatch();
        List<Thread> threads = new List<Thread>();
        for (int n = 1; n <= 3; n++)
        {
            string name = "W" + n;
            Thread t = new Thread(delegate ()
            {
                uint bytes; UIntPtr key; IntPtr ov;
                GetQueuedCompletionStatus(port, out bytes, out key, out ov, INFINITE);
                long at = clock.ElapsedMilliseconds;
                if (blockInsteadOfSpin) Thread.Sleep(300); else Spin(300);
                Say("  {0}: got key={1} at {2} ms, finished at {3} ms", name, key.ToUInt64(), at, clock.ElapsedMilliseconds);
            });
            t.Start();
            threads.Add(t);
            Thread.Sleep(100);
        }
        Say("{0}: concurrency value {1}, each thread then {2} for 300 ms; 3 packets posted at 0 ms", label, concurrency, blockInsteadOfSpin ? "sleeps (blocks)" : "computes (stays runnable)");
        clock.Start();
        for (uint k = 1; k <= 3; k++) PostQueuedCompletionStatus(port, 0, new UIntPtr(k), IntPtr.Zero);
        foreach (Thread t in threads) t.Join();
        CloseHandle(port);
    }

    static void T4_ConcurrencyValue()
    {
        Title("T4 the concurrency value limits how many threads of a port run at once");
        ConcurrencyRun("T4a", 1, false);
        ConcurrencyRun("T4b", 1, true);
        ConcurrencyRun("T4c", 3, false);
    }

    static void T5_SameThreadKeepsWorking()
    {
        Title("T5 concurrency value 1, three threads that loop: who handles 6 packets posted at once");
        IntPtr port = NewPort(1);
        List<Thread> threads = new List<Thread>();
        Stopwatch clock = new Stopwatch();
        for (int n = 1; n <= 3; n++)
        {
            string name = "W" + n;
            Thread t = new Thread(delegate ()
            {
                for (;;)
                {
                    uint bytes; UIntPtr key; IntPtr ov;
                    GetQueuedCompletionStatus(port, out bytes, out key, out ov, INFINITE);
                    if (key.ToUInt64() == 0) { Say("  {0}: got the quit packet at {1} ms", name, clock.ElapsedMilliseconds); return; }
                    long at = clock.ElapsedMilliseconds;
                    Spin(50);
                    Say("  {0}: handled key={1} (got it at {2} ms)", name, key.ToUInt64(), at);
                }
            });
            t.Start();
            threads.Add(t);
            Thread.Sleep(100);
        }
        clock.Start();
        for (uint k = 1; k <= 6; k++) PostQueuedCompletionStatus(port, 0, new UIntPtr(k), IntPtr.Zero);
        Say("posted keys 1..6 at 0 ms; each takes 50 ms of computing");
        Thread.Sleep(600);
        for (int i = 0; i < 3; i++) PostQueuedCompletionStatus(port, 0, UIntPtr.Zero, IntPtr.Zero);
        foreach (Thread t in threads) t.Join();
        CloseHandle(port);
    }

    static void T6_ClosePortWhileWaiting()
    {
        Title("T6 the port handle is closed while a thread waits on it");
        IntPtr port = NewPort(0);
        Thread t = new Thread(delegate () { Say("  waiting thread: " + Dequeue(port, INFINITE)); });
        t.Start();
        Thread.Sleep(200);
        Say("main thread: CloseHandle(port) returned {0}", CloseHandle(port));
        if (!t.Join(3000)) Say("  waiting thread did not return within 3 s");
    }

    static void T7_File()
    {
        Title("T7 a file opened for overlapped I/O and associated with a port");
        IntPtr port = NewPort(0);
        string path = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "iocp-lab-" + Process.GetCurrentProcess().Id + ".bin");
        IntPtr file = CreateFileW(path, GENERIC_READ | GENERIC_WRITE, 3, IntPtr.Zero, CREATE_ALWAYS, FILE_FLAG_OVERLAPPED | FILE_FLAG_DELETE_ON_CLOSE, IntPtr.Zero);
        Say("CreateFile with FILE_FLAG_OVERLAPPED: handle {0}", Hex(file));
        IntPtr r = CreateIoCompletionPort(file, port, new UIntPtr(42), 0);
        Say("associate with the port, key 42: returned {0} (the port is {1}), GetLastError={2}", Hex(r), Hex(port), r == IntPtr.Zero ? Marshal.GetLastWin32Error() : 0);

        int size = 1024 * 1024;
        IntPtr buf = Marshal.AllocHGlobal(size);
        for (int i = 0; i < size; i += 8) Marshal.WriteInt64(buf, i, 0x4141414141414141);
        IntPtr ov1 = NewOverlapped();
        bool ok = WriteFile(file, buf, (uint)size, IntPtr.Zero, ov1);
        int err = Marshal.GetLastWin32Error();
        Say("WriteFile 1 MiB at offset 0, lpOverlapped={0}: returned {1}, GetLastError={2} (997 = ERROR_IO_PENDING)", Hex(ov1), ok, ok ? 0 : err);
        Say("  dequeue: " + Dequeue(port, 5000));
        Say("  " + OvState(ov1));

        IntPtr ov2 = NewOverlapped();
        ok = ReadFile(file, buf, 4096, IntPtr.Zero, ov2);
        err = Marshal.GetLastWin32Error();
        Say("ReadFile 4096 bytes at offset 0, lpOverlapped={0}: returned {1}, GetLastError={2}", Hex(ov2), ok, ok ? 0 : err);
        Say("  dequeue (is there a packet although the call may have returned TRUE?): " + Dequeue(port, 2000));

        // The same file through a second handle, with FILE_SKIP_COMPLETION_PORT_ON_SUCCESS.
        IntPtr file2 = CreateFileW(path, GENERIC_READ, 7, IntPtr.Zero, OPEN_EXISTING, FILE_FLAG_OVERLAPPED, IntPtr.Zero);
        r = CreateIoCompletionPort(file2, port, new UIntPtr(43), 0);
        bool modeOk = SetFileCompletionNotificationModes(file2, 1);
        Say("second handle {0}, key 43, SetFileCompletionNotificationModes(FILE_SKIP_COMPLETION_PORT_ON_SUCCESS) returned {1}", Hex(file2), modeOk);
        IntPtr ov3 = NewOverlapped();
        ok = ReadFile(file2, buf, 4096, IntPtr.Zero, ov3);
        err = Marshal.GetLastWin32Error();
        Say("ReadFile 4096 bytes on it, lpOverlapped={0}: returned {1}, GetLastError={2}", Hex(ov3), ok, ok ? 0 : err);
        Say("  dequeue, timeout 500: " + Dequeue(port, 500));
        Say("  " + OvState(ov3));

        // A handle can be associated once.
        IntPtr port2 = NewPort(0);
        r = CreateIoCompletionPort(file, port2, new UIntPtr(99), 0);
        Say("associate the first handle with a second port: returned {0}, GetLastError={1} (87 = ERROR_INVALID_PARAMETER)", Hex(r), Marshal.GetLastWin32Error());
        r = CreateIoCompletionPort(file, port, new UIntPtr(98), 0);
        Say("associate the first handle with the same port again, other key: returned {0}, GetLastError={1}", Hex(r), Marshal.GetLastWin32Error());

        // A handle that was not opened for overlapped I/O.
        string path2 = path + ".sync";
        IntPtr sync = CreateFileW(path2, GENERIC_READ | GENERIC_WRITE, 3, IntPtr.Zero, CREATE_ALWAYS, FILE_FLAG_DELETE_ON_CLOSE, IntPtr.Zero);
        r = CreateIoCompletionPort(sync, port, new UIntPtr(97), 0);
        Say("associate a handle opened WITHOUT FILE_FLAG_OVERLAPPED: returned {0}, GetLastError={1}", Hex(r), Marshal.GetLastWin32Error());

        // An event handle with its lowest bit set in OVERLAPPED.hEvent stops the packet.
        IntPtr ev = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero);
        IntPtr ov4 = NewOverlapped();
        Marshal.WriteIntPtr(ov4, 24, new IntPtr(ev.ToInt64() | 1));
        ok = WriteFile(file, buf, 4096, IntPtr.Zero, ov4);
        err = Marshal.GetLastWin32Error();
        Say("WriteFile 4096 bytes on the first handle with hEvent = event handle | 1: returned {0}, GetLastError={1}", ok, ok ? 0 : err);
        Say("  WaitForSingleObject(event, 5000) = {0} (0 = signaled)", WaitForSingleObject(ev, 5000));
        Say("  dequeue, timeout 500: " + Dequeue(port, 500));

        CloseHandle(sync); CloseHandle(file2); CloseHandle(file); CloseHandle(ev); CloseHandle(port2); CloseHandle(port);
    }

    static void T8_PipeAndCancel()
    {
        Title("T8 a pending read on a named pipe: cancel it, then complete one");
        IntPtr port = NewPort(0);
        string name = @"\\.\pipe\iocp-lab-" + Process.GetCurrentProcess().Id;
        IntPtr server = CreateNamedPipeW(name, PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED, 0, 1, 4096, 4096, 0, IntPtr.Zero);
        IntPtr client = CreateFileW(name, GENERIC_READ | GENERIC_WRITE, 0, IntPtr.Zero, OPEN_EXISTING, FILE_FLAG_OVERLAPPED, IntPtr.Zero);
        IntPtr ovc = NewOverlapped();
        bool ok = ConnectNamedPipe(server, ovc);
        Say("pipe server {0}, client {1}; ConnectNamedPipe returned {2}, GetLastError={3} (535 = ERROR_PIPE_CONNECTED)", Hex(server), Hex(client), ok, Marshal.GetLastWin32Error());
        CreateIoCompletionPort(client, port, new UIntPtr(77), 0);

        IntPtr buf = Marshal.AllocHGlobal(100);
        IntPtr ov1 = NewOverlapped();
        ok = ReadFile(client, buf, 100, IntPtr.Zero, ov1);
        Say("ReadFile on the client (no data yet), lpOverlapped={0}: returned {1}, GetLastError={2}", Hex(ov1), ok, Marshal.GetLastWin32Error());
        Say("  " + OvState(ov1) + "  (0x103 = STATUS_PENDING)");
        Say("  dequeue, timeout 300: " + Dequeue(port, 300));
        Say("CancelIoEx(client, that OVERLAPPED) returned {0}", CancelIoEx(client, ov1));
        Say("  dequeue: " + Dequeue(port, 2000) + "  (995 = ERROR_OPERATION_ABORTED)");
        Say("  " + OvState(ov1));

        IntPtr ov2 = NewOverlapped();
        ok = ReadFile(client, buf, 100, IntPtr.Zero, ov2);
        Say("ReadFile again, lpOverlapped={0}: returned {1}, GetLastError={2}", Hex(ov2), ok, Marshal.GetLastWin32Error());
        byte[] hello = Encoding.ASCII.GetBytes("hello");
        IntPtr wbuf = Marshal.AllocHGlobal(hello.Length);
        Marshal.Copy(hello, 0, wbuf, hello.Length);
        IntPtr ovw = NewOverlapped();
        IntPtr ev = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero);
        Marshal.WriteIntPtr(ovw, 24, ev);
        ok = WriteFile(server, wbuf, (uint)hello.Length, IntPtr.Zero, ovw);
        uint written;
        GetOverlappedResult(server, ovw, out written, true);
        Say("the server wrote {0} bytes (\"hello\") into the pipe", written);
        Say("  dequeue: " + Dequeue(port, 2000));
        byte[] got = new byte[5];
        Marshal.Copy(buf, got, 0, 5);
        Say("  the client's buffer now holds \"{0}\"; {1}", Encoding.ASCII.GetString(got), OvState(ov2));
        CloseHandle(client); CloseHandle(server); CloseHandle(ev); CloseHandle(port);
    }

    static string ZeroRecv(IntPtr sock, IntPtr ov)
    {
        WSABUF b = new WSABUF(); b.len = 0; b.buf = IntPtr.Zero;
        uint bytes; uint flags = 0;
        int rc = WSARecv(sock, ref b, 1, out bytes, ref flags, ov, IntPtr.Zero);
        int err = rc == 0 ? 0 : WSAGetLastError();
        return string.Format("WSARecv with a 0-byte buffer and lpOverlapped={0}: returned {1}, WSAGetLastError={2}{3}", Hex(ov), rc, err, err == 997 ? " (WSA_IO_PENDING)" : "");
    }

    static void T9_SocketZeroByteRead()
    {
        Title("T9 a TCP socket: a zero-byte overlapped read as a 'tell me when data is here' request");
        IntPtr port = NewPort(0);
        Socket listener = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
        listener.Bind(new IPEndPoint(IPAddress.Loopback, 0));
        listener.Listen(1);
        Socket client = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
        client.Connect(listener.LocalEndPoint);
        Socket server = listener.Accept();
        IntPtr s = server.Handle;
        IntPtr r = CreateIoCompletionPort(s, port, new UIntPtr(55), 0);
        Say("accepted socket {0} associated with the port, key 55: returned {1}", Hex(s), Hex(r));
        byte[] data = new byte[16];

        IntPtr ov1 = NewOverlapped();
        Say("1. no data yet. " + ZeroRecv(s, ov1));
        Say("   dequeue, timeout 300: " + Dequeue(port, 300));
        client.Send(Encoding.ASCII.GetBytes("ping"));
        Say("   the client sent 4 bytes");
        Say("   dequeue: " + Dequeue(port, 2000));
        Say("   a normal recv() now returns {0} bytes without waiting", server.Receive(data));

        client.Send(Encoding.ASCII.GetBytes("abcd"));
        Thread.Sleep(200);
        IntPtr ov2 = NewOverlapped();
        Say("2. data is already there. " + ZeroRecv(s, ov2));
        Say("   dequeue, timeout 500: " + Dequeue(port, 500));
        server.Receive(data);

        bool modeOk = SetFileCompletionNotificationModes(s, 1);
        Say("3. SetFileCompletionNotificationModes(socket, FILE_SKIP_COMPLETION_PORT_ON_SUCCESS) returned {0}", modeOk);
        client.Send(Encoding.ASCII.GetBytes("efgh"));
        Thread.Sleep(200);
        IntPtr ov3 = NewOverlapped();
        Say("   data is already there. " + ZeroRecv(s, ov3));
        Say("   dequeue, timeout 500: " + Dequeue(port, 500));
        server.Receive(data);
        IntPtr ov4 = NewOverlapped();
        Say("4. same mode, no data yet. " + ZeroRecv(s, ov4));
        client.Send(Encoding.ASCII.GetBytes("ijkl"));
        Say("   the client sent 4 bytes");
        Say("   dequeue: " + Dequeue(port, 2000));
        client.Close(); server.Close(); listener.Close(); CloseHandle(port);
    }

    static void T10_WaitCompletionPacket()
    {
        Title("T10 an event object signals through the port (NtAssociateWaitCompletionPacket)");
        IntPtr port = NewPort(0);
        IntPtr ev = CreateEventW(IntPtr.Zero, true, false, IntPtr.Zero);
        IntPtr packet;
        int st = NtCreateWaitCompletionPacket(out packet, 0x02000000 /* MAXIMUM_ALLOWED */, IntPtr.Zero);
        Say("NtCreateWaitCompletionPacket: NTSTATUS 0x{0:X}, handle {1}", st, Hex(packet));
        if (st != 0) { CloseHandle(ev); CloseHandle(port); return; }
        byte already;
        st = NtAssociateWaitCompletionPacket(packet, port, ev, new IntPtr(0x501), new IntPtr(0x502), 0, new UIntPtr(0x503), out already);
        Say("NtAssociateWaitCompletionPacket(event, key 0x501, apc context 0x502, information 0x503): NTSTATUS 0x{0:X}, already signaled={1}", st, already);
        Say("  dequeue, timeout 300, event not set: " + Dequeue(port, 300));
        SetEvent(ev);
        Say("  SetEvent, then dequeue: " + Dequeue(port, 2000) + "  (0x501 = 1281, 0x503 = 1283)");
        Say("  dequeue again, timeout 300 (the event is still set): " + Dequeue(port, 300));
        CloseHandle(packet); CloseHandle(ev); CloseHandle(port);
    }

    // IocpLab.exe            runs every test
    // IocpLab.exe 7 9        runs only tests 7 and 9
    public static int Main(string[] args)
    {
        Say("IocpLab: {0} logical processors, pointer size {1}, CLR {2} (the Windows version is in the README: a program built this way is told an older version number)", Environment.ProcessorCount, IntPtr.Size, Environment.Version);
        Action[] tests = { T1_FifoAndTimeout, T2_Batch, T3_WhichThreadWakes, T4_ConcurrencyValue, T5_SameThreadKeepsWorking, T6_ClosePortWhileWaiting, T7_File, T8_PipeAndCancel, T9_SocketZeroByteRead, T10_WaitCompletionPacket };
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
