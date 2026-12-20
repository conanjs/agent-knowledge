// CritSecLab.cs: small tests of the Windows critical section (CRITICAL_SECTION), next to a mutex and an SRW lock.
// Written in C# 5 so that the compiler that ships with every Windows (.NET Framework 4, csc.exe) can build it:
//   C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /platform:x64 /out:CritSecLab.exe CritSecLab.cs
//   CritSecLab.exe > critsec-output-1.txt 2>&1     (every test; 'CritSecLab.exe 3 5' runs only tests 3 and 5)
// Each test prints what it did and what came back. Nothing is asserted: the output is the result.
//
// The program reads the fields of the structure only to show them. Windows documents the structure as opaque:
// programs must not depend on these fields. Layout assumed here (64-bit): DebugInfo at byte 0 (8 bytes),
// LockCount at 8 (4), RecursionCount at 12 (4), OwningThread at 16 (8), LockSemaphore at 24 (8), SpinCount at 32 (8).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security;
using System.Threading;

public static class CritSecLab
{
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void InitializeCriticalSection(IntPtr cs);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern bool InitializeCriticalSectionAndSpinCount(IntPtr cs, uint spinCount);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern uint SetCriticalSectionSpinCount(IntPtr cs, uint spinCount);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void EnterCriticalSection(IntPtr cs);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern bool TryEnterCriticalSection(IntPtr cs);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void LeaveCriticalSection(IntPtr cs);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void DeleteCriticalSection(IntPtr cs);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void InitializeSRWLock(IntPtr srw);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void AcquireSRWLockExclusive(IntPtr srw);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern void ReleaseSRWLockExclusive(IntPtr srw);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll")] static extern IntPtr GetCurrentThread();
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateMutexW(IntPtr sa, bool initialOwner, IntPtr name);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll", SetLastError = true)] static extern bool ReleaseMutex(IntPtr h);
    [SuppressUnmanagedCodeSecurity, DllImport("kernel32.dll", SetLastError = true)] static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetThreadTimes(IntPtr thread, out long creation, out long exit, out long kernel, out long user);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetProcessHandleCount(IntPtr process, out uint count);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateIoCompletionPort(IntPtr fileHandle, IntPtr existingPort, UIntPtr key, uint concurrentThreads);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetQueuedCompletionStatus(IntPtr port, out uint bytes, out UIntPtr key, out IntPtr overlapped, uint ms);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool PostQueuedCompletionStatus(IntPtr port, uint bytes, UIntPtr key, IntPtr overlapped);

    const uint INFINITE = 0xFFFFFFFF;
    static readonly object gate = new object();
    static void Say(string format, params object[] args) { lock (gate) { Console.WriteLine(args.Length == 0 ? format : string.Format(format, args)); } }
    static void Title(string s) { Say(""); Say("=== " + s); }

    static IntPtr NewBlock(int size, byte fill)
    {
        IntPtr p = Marshal.AllocHGlobal(size);
        for (int i = 0; i < size; i++) Marshal.WriteByte(p, i, fill);
        return p;
    }

    static IntPtr NewCs(uint spin)
    {
        IntPtr cs = NewBlock(64, 0);
        InitializeCriticalSectionAndSpinCount(cs, spin);
        return cs;
    }

    // The raw fields, and LockCount read the way Microsoft's debugger page describes it for Windows Server 2003 SP1
    // and later: lowest bit 1 = not locked; next bit 1 = no thread has been woken; the other bits are the
    // ones-complement of the number of waiting threads.
    static string Dump(IntPtr cs)
    {
        int lockCount = Marshal.ReadInt32(cs, 8);
        int recursion = Marshal.ReadInt32(cs, 12);
        long owner = Marshal.ReadInt64(cs, 16);
        long sem = Marshal.ReadInt64(cs, 24);
        long spin = Marshal.ReadInt64(cs, 32);
        bool locked = (lockCount & 1) == 0;
        bool woken = (lockCount & 2) == 0;
        int waiters = (~lockCount) >> 2;
        return string.Format("LockCount={0} ({1}, {2}, {3} waiting) RecursionCount={4} OwningThread={5} LockSemaphore=0x{6:X} SpinCount=0x{7:X}",
            lockCount, locked ? "locked" : "not locked", woken ? "a thread has been woken" : "no thread woken", waiters, recursion, owner, sem, spin);
    }

    static void Spin(int ms) { Stopwatch sw = Stopwatch.StartNew(); while (sw.ElapsedMilliseconds < ms) { } }

    // ---- tests --------------------------------------------------------------------------------------------------
    static void T1_SizeAndFreshState()
    {
        Title("T1 the structure in memory: how many bytes initialising touches, and the fresh state");
        IntPtr block = NewBlock(64, 0xCC);
        InitializeCriticalSection(block);
        int lastChanged = -1;
        for (int i = 0; i < 64; i++) if (Marshal.ReadByte(block, i) != 0xCC) lastChanged = i;
        Say("64 bytes filled with 0xCC, then InitializeCriticalSection: the last byte that changed is at offset {0} (so the structure is at most {1} bytes)", lastChanged, lastChanged + 1);
        Say("  InitializeCriticalSection:                      " + Dump(block));
        DeleteCriticalSection(block);
        IntPtr cs = NewCs(4000);
        Say("  InitializeCriticalSectionAndSpinCount(4000):    " + Dump(cs));
        uint previous = SetCriticalSectionSpinCount(cs, 100);
        Say("  SetCriticalSectionSpinCount(100) returned {0}:  {1}", previous, Dump(cs));
        DeleteCriticalSection(cs);
        Say("  after DeleteCriticalSection:                    " + Dump(cs));
    }

    static void T2_OwnershipAndRecursion()
    {
        Title("T2 ownership and recursion");
        IntPtr cs = NewCs(0);
        Say("this thread's id is {0}", GetCurrentThreadId());
        EnterCriticalSection(cs);
        Say("  after 1 Enter:  " + Dump(cs));
        EnterCriticalSection(cs);
        bool again = TryEnterCriticalSection(cs);
        Say("  after a 2nd Enter and a TryEnter by the same thread (TryEnter returned {0}): {1}", again, Dump(cs));
        bool other = true; uint otherId = 0;
        Thread t = new Thread(delegate () { otherId = GetCurrentThreadId(); other = TryEnterCriticalSection(cs); });
        t.Start(); t.Join();
        Say("  TryEnter from another thread (id {0}) while it is owned: returned {1}", otherId, other);
        LeaveCriticalSection(cs); LeaveCriticalSection(cs);
        Say("  after 2 Leave:  " + Dump(cs));
        LeaveCriticalSection(cs);
        Say("  after the 3rd Leave: " + Dump(cs));
        DeleteCriticalSection(cs);
    }

    static void T3_WaitersAndOrder()
    {
        Title("T3 three threads wait for an owned critical section: the count of waiters, and who gets it first");
        IntPtr cs = NewCs(0);
        uint before, after;
        GetProcessHandleCount(GetCurrentProcess(), out before);
        EnterCriticalSection(cs);
        Say("owner holds it, nobody waits:  " + Dump(cs));
        List<Thread> threads = new List<Thread>();
        List<string> order = new List<string>();
        for (int n = 1; n <= 3; n++)
        {
            string name = "W" + n;
            Thread t = new Thread(delegate ()
            {
                EnterCriticalSection(cs);
                lock (order) order.Add(name);
                Spin(20);
                LeaveCriticalSection(cs);
            });
            t.Start(); threads.Add(t);
            Thread.Sleep(150);
            Say("  {0} called Enter and blocks:  {1}", name, Dump(cs));
        }
        GetProcessHandleCount(GetCurrentProcess(), out after);
        Say("process handle count before the test {0}, now with three threads blocked {1}", before, after);
        LeaveCriticalSection(cs);
        foreach (Thread t in threads) t.Join();
        Say("the owner left; order in which the waiters got the critical section: " + string.Join(", ", order.ToArray()));
        Say("  all done:  " + Dump(cs));
        DeleteCriticalSection(cs);
    }

    static void T4_BlockedThreadSleeps()
    {
        Title("T4 a thread blocked in EnterCriticalSection for 500 ms: how much processor time it uses");
        foreach (uint spin in new uint[] { 0, 4000 })
        {
            IntPtr cs = NewCs(spin);
            EnterCriticalSection(cs);
            long cpu100ns = 0, waitedMs = 0;
            Thread t = new Thread(delegate ()
            {
                long c, e, k0, u0, k1, u1;
                GetThreadTimes(GetCurrentThread(), out c, out e, out k0, out u0);
                Stopwatch sw = Stopwatch.StartNew();
                EnterCriticalSection(cs);
                waitedMs = sw.ElapsedMilliseconds;
                GetThreadTimes(GetCurrentThread(), out c, out e, out k1, out u1);
                cpu100ns = (k1 - k0) + (u1 - u0);
                LeaveCriticalSection(cs);
            });
            t.Start();
            Thread.Sleep(500);
            LeaveCriticalSection(cs);
            t.Join();
            Say("spin count {0}: blocked for {1} ms, processor time used while blocked {2:F1} ms", spin, waitedMs, cpu100ns / 10000.0);
            DeleteCriticalSection(cs);
        }
    }

    static void T5_UncontendedCost()
    {
        Title("T5 cost of taking and releasing a lock that nobody else wants (one thread)");
        const int N = 5000000, NMutex = 500000;
        Stopwatch sw = Stopwatch.StartNew();
        for (int i = 0; i < N; i++) { GetCurrentThreadId(); GetCurrentThreadId(); }
        double baseline = sw.Elapsed.TotalMilliseconds * 1e6 / N;
        IntPtr cs = NewCs(0);
        sw.Restart();
        for (int i = 0; i < N; i++) { EnterCriticalSection(cs); LeaveCriticalSection(cs); }
        double csNs = sw.Elapsed.TotalMilliseconds * 1e6 / N;
        IntPtr srw = NewBlock(8, 0);
        InitializeSRWLock(srw);
        sw.Restart();
        for (int i = 0; i < N; i++) { AcquireSRWLockExclusive(srw); ReleaseSRWLockExclusive(srw); }
        double srwNs = sw.Elapsed.TotalMilliseconds * 1e6 / N;
        IntPtr mutex = CreateMutexW(IntPtr.Zero, false, IntPtr.Zero);
        sw.Restart();
        for (int i = 0; i < NMutex; i++) { WaitForSingleObject(mutex, INFINITE); ReleaseMutex(mutex); }
        double mutexNs = sw.Elapsed.TotalMilliseconds * 1e6 / NMutex;
        Say("two calls that do almost nothing (GetCurrentThreadId twice), the cost of calling from C#: {0:F1} ns per pair", baseline);
        Say("critical section, Enter + Leave:                 {0:F1} ns per pair ({1} pairs)", csNs, N);
        Say("SRW lock, AcquireExclusive + ReleaseExclusive:   {0:F1} ns per pair ({1} pairs)", srwNs, N);
        Say("mutex, WaitForSingleObject + ReleaseMutex:       {0:F1} ns per pair ({1} pairs)", mutexNs, NMutex);
        CloseHandle(mutex); DeleteCriticalSection(cs);
    }

    delegate void LockAction();

    static void Contend(string label, LockAction take, LockAction release)
    {
        const int THREADS = 4;
        long[] counts = new long[THREADS];
        bool stop = false;
        long shared = 0;
        ManualResetEvent go = new ManualResetEvent(false);
        Thread[] ts = new Thread[THREADS];
        for (int n = 0; n < THREADS; n++)
        {
            int me = n;
            ts[n] = new Thread(delegate ()
            {
                go.WaitOne();
                while (!Volatile.Read(ref stop)) { take(); shared++; counts[me]++; release(); }
            });
            ts[n].Start();
        }
        go.Set();
        Thread.Sleep(1000);
        Volatile.Write(ref stop, true);
        foreach (Thread t in ts) t.Join();
        long total = 0; foreach (long c in counts) total += c;
        Say("{0}: total {1:N0} in 1 s; per thread {2:N0} / {3:N0} / {4:N0} / {5:N0}; shared counter {6}", label.PadRight(34), total, counts[0], counts[1], counts[2], counts[3], shared == total ? "equals the total" : "DIFFERS: " + shared);
    }

    static void T6_Contention()
    {
        Title("T6 four threads take the same lock in a tight loop for 1 second");
        IntPtr cs0 = NewCs(0), cs4000 = NewCs(4000);
        IntPtr srw = NewBlock(8, 0); InitializeSRWLock(srw);
        IntPtr mutex = CreateMutexW(IntPtr.Zero, false, IntPtr.Zero);
        Contend("critical section, spin count 0", delegate () { EnterCriticalSection(cs0); }, delegate () { LeaveCriticalSection(cs0); });
        Contend("critical section, spin count 4000", delegate () { EnterCriticalSection(cs4000); }, delegate () { LeaveCriticalSection(cs4000); });
        Contend("SRW lock, exclusive", delegate () { AcquireSRWLockExclusive(srw); }, delegate () { ReleaseSRWLockExclusive(srw); });
        Contend("mutex", delegate () { WaitForSingleObject(mutex, INFINITE); }, delegate () { ReleaseMutex(mutex); });
        Say("the critical sections afterwards:  spin 0: " + Dump(cs0));
        Say("                                spin 4000: " + Dump(cs4000));
        CloseHandle(mutex); DeleteCriticalSection(cs0); DeleteCriticalSection(cs4000);
    }

    static void T7_OwnerThreadExits()
    {
        Title("T7 a thread ends while it owns the lock: critical section against mutex");
        IntPtr cs = NewCs(0);
        uint deadId = 0;
        Thread t = new Thread(delegate () { deadId = GetCurrentThreadId(); EnterCriticalSection(cs); });
        t.Start(); t.Join();
        Say("thread {0} entered the critical section and ended without leaving it", deadId);
        Say("  the structure now:  " + Dump(cs));
        Say("  TryEnterCriticalSection from the main thread returned {0}", TryEnterCriticalSection(cs));
        Say("  (EnterCriticalSection is not called here: it would wait for ever)");

        IntPtr mutex = CreateMutexW(IntPtr.Zero, false, IntPtr.Zero);
        Thread m = new Thread(delegate () { WaitForSingleObject(mutex, INFINITE); });
        m.Start(); m.Join();
        uint r = WaitForSingleObject(mutex, 1000);
        Say("a thread took the mutex and ended without releasing it; WaitForSingleObject from the main thread returned 0x{0:X} (0x80 = WAIT_ABANDONED, 0x102 = WAIT_TIMEOUT)", r);
        uint r2 = WaitForSingleObject(mutex, 0);
        Say("  the main thread now owns the mutex; a second wait by it returned 0x{0:X}", r2);
        ReleaseMutex(mutex); ReleaseMutex(mutex); CloseHandle(mutex);
    }

    static void T8_BlockedOnLockFreesPortSlot()
    {
        Title("T8 a completion port thread blocks on a critical section: does the port let another thread run");
        IntPtr port = CreateIoCompletionPort(new IntPtr(-1), IntPtr.Zero, UIntPtr.Zero, 1);
        IntPtr cs = NewCs(0);
        EnterCriticalSection(cs); // the main thread owns it
        Stopwatch clock = new Stopwatch();
        List<Thread> threads = new List<Thread>();
        for (int n = 1; n <= 2; n++)
        {
            string name = "W" + n;
            Thread t = new Thread(delegate ()
            {
                uint bytes; UIntPtr key; IntPtr ov;
                GetQueuedCompletionStatus(port, out bytes, out key, out ov, INFINITE);
                long gotAt = clock.ElapsedMilliseconds; // nothing is printed here: printing could block, and a blocked thread frees its place
                EnterCriticalSection(cs);
                long enteredAt = clock.ElapsedMilliseconds;
                LeaveCriticalSection(cs);
                Say("  {0}: got packet {1} at {2} ms, then called EnterCriticalSection and entered at {3} ms", name, key.ToUInt64(), gotAt, enteredAt);
            });
            t.Start(); threads.Add(t);
            Thread.Sleep(100);
        }
        Say("port with concurrency value 1, two waiting threads; the main thread owns the critical section; 2 packets posted at 0 ms");
        clock.Start();
        PostQueuedCompletionStatus(port, 0, new UIntPtr(1), IntPtr.Zero);
        PostQueuedCompletionStatus(port, 0, new UIntPtr(2), IntPtr.Zero);
        Thread.Sleep(400);
        Say("main thread leaves the critical section at {0} ms", clock.ElapsedMilliseconds);
        LeaveCriticalSection(cs);
        foreach (Thread t in threads) t.Join();
        CloseHandle(port); DeleteCriticalSection(cs);
    }

    public static int Main(string[] args)
    {
        Say("CritSecLab: {0} logical processors, pointer size {1}, CLR {2}", Environment.ProcessorCount, IntPtr.Size, Environment.Version);
        if (IntPtr.Size != 8) { Say("this program assumes the 64-bit layout of the structure; build it with /platform:x64"); return 1; }
        Action[] tests = { T1_SizeAndFreshState, T2_OwnershipAndRecursion, T3_WaitersAndOrder, T4_BlockedThreadSleeps, T5_UncontendedCost, T6_Contention, T7_OwnerThreadExits, T8_BlockedOnLockFreesPortSlot };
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
