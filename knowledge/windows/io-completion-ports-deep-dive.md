---
schema: deep-dive/v1
topic: windows
status: verified
applies-to: ["Windows 8.1 and newer (the documented behaviour; older versions are named where they differ)", "Windows 11 Pro 10.0.26300 x64 for the lab results", "ReactOS 0.4.15 source for the kernel code walk"]
last-verified: 2026-12-21
last-updated: 2026-12-21
synthesized-into: []
ranked-sources: true
tags: [windows, iocp, io-completion-port, overlapped, completion-packet, completion-key, concurrency-value, getqueuedcompletionstatus, postqueuedcompletionstatus, createiocompletionport, kqueue, irp, thread-pool, winsock, acceptex, wsarecv, cancelioex, wait-completion-packet, reactos]
---

# I/O completion ports on Windows: the queue, the packets, the threads, and what happens inside

## Summary
**TL;DR:** An I/O completion port (IOCP) is one kernel queue that many handles report to and a few threads wait on. A handle is attached to the port once, with a number of your choice (the completion key). Every asynchronous operation that finishes on that handle becomes a **completion packet** in the queue: the key, the address of the `OVERLAPPED` structure you passed, a status and a byte count. Packets are queued first-in-first-out. Threads that wait with `GetQueuedCompletionStatus` are woken last-in-first-out, and the kernel lets only a set number of them (the **concurrency value**, by default the number of processors) run at the same time; when one of them blocks somewhere else, the kernel wakes another. The port is not tied to I/O: any thread can post a packet by hand, a job object posts its messages there, and any waitable object can be turned into a packet. Inside, the port is the kernel's general queue object, and an I/O request that completes is linked into that queue directly.
**Use this when:** writing or reading a server loop on Windows, debugging "the call returned success and I still got a completion", sizing the worker threads of a port, porting an epoll or kqueue design, or reading how libuv, the Windows thread pool or .NET sit on top of a port.
**Depth:** the problem and the three older ways to learn that an operation finished; every component (port, association, request, packet, waiting thread) and every option with its default; the life of one operation from the call to the dequeue; the four results of `GetQueuedCompletionStatus`; the thread rules (association, wake order, concurrency value, what happens when a thread blocks); the kernel queue object from Microsoft's driver documentation; a code walk through ReactOS, an open-source system that implements the same interface; posted packets, job messages and wait completion packets; cancellation and closing; sockets (`WSARecv`, `AcceptEx`, `ConnectEx`, the zero-byte read); the thread pool on top; a lab of ten tests run on Windows 11; a matrix of outcomes and a list of pitfalls.

## 1. Mental model

### The problem a port solves
A server holds thousands of open handles (sockets, pipes, files) and wants to do work only when one of them has a result. Windows lets a program start an operation and return at once: this is *asynchronous* or *overlapped* I/O ✅[^ms-syncasync]. The question is how the program learns that the operation finished. Windows has four answers.

| Way | How the program learns the result | Limit |
|---|---|---|
| Wait on the handle or on an event in `OVERLAPPED.hEvent`, then `GetOverlappedResult` | a wait function returns | with one handle and several operations "there is no way to know which operation caused the object's state to be signaled" ✅[^ms-gor] |
| Completion routine (`ReadFileEx`, `WriteFileEx`): alertable I/O | the system calls your function on the thread that started the operation, when that thread is in an alertable wait | "alertable I/O returns the result of the I/O request only to the thread that initiated it. I/O completion ports do not have this limitation." ✅[^ms-alertable] |
| **I/O completion port** | a packet appears in a queue that any of your threads can take from | you manage the threads yourself |
| Thread pool I/O (`CreateThreadpoolIo`) | the pool calls your callback on one of its threads | less control; the pool "uses IOCP internally" ✅[^ms-iocp] |

Microsoft's own summary: "I/O completion ports provide an efficient threading model for processing multiple asynchronous I/O requests on a multiprocessor system." ✅[^ms-iocp]

### Analogy
A restaurant kitchen has one shelf, **the pass**, where every finished dish is put, in the order it was finished. Each dish carries a ticket: the table number (the completion key), the order slip the waiter wrote (the `OVERLAPPED` address), whether it came out right (the status) and how much is on the plate (the byte count). Waiters with nothing to do stand in a line at the pass. The head waiter follows two rules. First, send the waiter who came back **last**: he is still warm and knows the floor (his data is still in the processor's cache). Second, never have more waiters on the floor than there are aisles (the concurrency value): more would only bump into each other. If a waiter on the floor gets stuck talking to a guest (a thread blocks), the head waiter sends one more out.

### Words used in this doc

| Word | Plain meaning | Concrete example |
|---|---|---|
| **Handle** | The number by which a process names one of its open kernel objects | the value `CreateFile` or `socket` returns |
| **File object** | The kernel's record of one open of a file, pipe or socket; a handle points to it. "File handle" in this topic means any "overlapped I/O endpoint, not only a file on disk" ✅[^ms-iocp] | a TCP socket, a named pipe |
| **Overlapped** | Asynchronous: the call returns before the work is done ✅[^ms-syncasync] | `ReadFile` returning `FALSE` with `ERROR_IO_PENDING` |
| **`OVERLAPPED` structure** | A small block of memory you give to each asynchronous call. It carries the file position in, and the status and byte count out; its address is how you recognise the operation later ✅[^ms-overlapped] | `&req->u.io.overlapped` in libuv |
| **I/O request packet (IRP)** | The kernel's own record of one I/O operation, passed from driver to driver ✅[^ms-iocomplete] | one `ReadFile` call is one IRP |
| **I/O status block** | Two fields in every IRP: a status code, and "the number of bytes actually transferred after a read or write operation" ✅[^ms-iosb] | status `0`, information `5` |
| **Completion packet** | One entry in a port's queue: key, `OVERLAPPED` address, status, byte count ✅[^ms-entry] | what `GetQueuedCompletionStatus` hands back |
| **Completion key** | A pointer-sized number you choose when you attach a handle; it comes back in every packet of that handle ✅[^ms-ciocp] | a pointer to your connection record |
| **Concurrency value** | The largest number of a port's threads the kernel lets run at once ✅[^ms-iocp] | 12 on a 12-processor machine by default |
| **APC** (asynchronous procedure call) | A function the kernel runs on one given thread the next time that thread can take it | a completion routine of `ReadFileEx` |
| **NTSTATUS** | The kernel's status code type; Win32 turns it into an error code | `0x103` (`STATUS_PENDING`) in `OVERLAPPED.Internal` while a read waits |

For the other side of the same idea, a readiness interface (epoll on Linux, kqueue on macOS), and for how libuv puts one model on both, see [libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](../js-runtime/libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md).

## 2. Concept architecture

### 2.1 The components

```
 handles of the process                 the port (one kernel object)                 threads of the process
┌────────────────────────┐       ┌───────────────────────────────────────┐       ┌───────────────────────────┐
│ socket A ── key 1 ─────┼──┐    │ packet queue, first in first out      │       │ T1 running   (counts)     │
│ socket B ── key 2 ─────┼──┤    │  [key 2, &ov7, ok, 512 bytes]         │  ───► │ T2 waiting   ◄─ woken     │
│ pipe  C  ── key 3 ─────┼──┼──► │  [key 1, &ov3, error, 0 bytes]        │       │ T3 waiting      last in,  │
│ file  D  ── key 4 ─────┼──┘    │  [key 9, 0x1234, ok, 777] (posted)    │       │ T4 waiting      first out │
└────────────────────────┘       │ concurrency value: 2    running: 1    │       └───────────────────────────┘
   each handle is attached       │ waiting threads, last in first out    │        each thread belongs to at
   once, to one port             └───────────────────────────────────────┘        most one port
```

| Component | What it is | Lives | Rules |
|---|---|---|---|
| **Port** | A queue of packets plus the list of threads that wait on it and a count of how many of its threads are running | kernel; the process holds a handle to it | "associated with the process that created it and is not sharable between processes" ✅[^ms-iocp] |
| **Association** | A record on the file object: which port, which key | kernel, on the file object | one port per handle, set once: "the handle remains associated with that I/O completion port until it is closed" ✅[^ms-ciocp] |
| **Operation** | One started call (`ReadFile`, `WSARecv`, `AcceptEx` …) with its `OVERLAPPED` | an IRP in the kernel; the `OVERLAPPED` and the data buffer in your memory | both must stay valid and unchanged until the operation completes ✅[^ms-syncasync] |
| **Packet** | The result of one operation, or four values somebody posted | in the port's queue | queued in FIFO order ✅[^ms-iocp] |
| **Thread** | Any thread of the process that calls `GetQueuedCompletionStatus` on the port | user mode | from its first call it is counted as one of the port's threads; "a single thread can be associated with, at most, one I/O completion port" ✅[^ms-iocp] |

### 2.2 Three layers of the same interface

| Layer | Create | Attach a handle | Take packets | Put a packet |
|---|---|---|---|---|
| Win32 (`kernel32`) | `CreateIoCompletionPort(INVALID_HANDLE_VALUE, NULL, 0, n)` ✅[^ms-ciocp] | `CreateIoCompletionPort(handle, port, key, 0)` ✅[^ms-ciocp] | `GetQueuedCompletionStatus`, `GetQueuedCompletionStatusEx` ✅[^ms-gqcs] ✅[^ms-gqcsex] | `PostQueuedCompletionStatus` ✅[^ms-post] |
| Native system calls (`ntdll`) | `NtCreateIoCompletion` ✅[^reactos-k32] | `NtSetInformationFile` with the class `FileCompletionInformation` and a `FILE_COMPLETION_INFORMATION {Port, Key}` ✅[^ms-fci] ✅[^ms-fic] | `NtRemoveIoCompletion` ✅[^ms-wcp] | `NtSetIoCompletion` ✅[^reactos-k32] |
| Kernel queue object | `KeInitializeQueue(queue, count)` ✅[^ms-kq-init] | — | `KeRemoveQueue` ✅[^ms-kq-remove] | `KeInsertQueue` ✅[^ms-kq-insert] |

Microsoft documents the first and the third layer and names the second in passing (its page on wait completion packets speaks of "an IO completion object" and of values "returned during a call to NtRemoveIoCompletion" ✅[^ms-wcp]). How the first layer calls the second is shown here from ReactOS's `kernel32`, which implements the same Win32 functions ✅[^reactos-k32]; that is ReactOS's code, not Microsoft's.

### 2.3 Every option, its default, and what "unset" means

| Option | Where | Default or unset | Effect |
|---|---|---|---|
| `NumberOfConcurrentThreads` | `CreateIoCompletionPort`, only when the port is created | 0 means "as many concurrently running threads as there are processors in the system" ✅[^ms-ciocp] | the concurrency value (§3.6). Ignored when you attach a handle to an existing port |
| `CompletionKey` | `CreateIoCompletionPort`, per handle | whatever you pass, also 0 | returned in every packet of that handle; "not used by CreateIoCompletionPort for functional control" ✅[^ms-ciocp] |
| `FILE_FLAG_OVERLAPPED` | `CreateFile` | not set: the handle is synchronous | a handle must be "opened for overlapped I/O completion" to be attached ✅[^ms-ciocp] |
| `dwMilliseconds` | `GetQueuedCompletionStatus(Ex)` | 0: return at once if the queue is empty; `INFINITE`: "the function will never time out" ✅[^ms-gqcs] | how long the thread may sleep |
| `ulCount` | `GetQueuedCompletionStatusEx` | — | "The maximum number of entries to remove" in one call ✅[^ms-gqcsex] |
| `fAlertable` | `GetQueuedCompletionStatusEx` | `FALSE` | `TRUE`: the wait also ends when an APC is queued to the thread ✅[^ms-gqcsex] |
| `FILE_SKIP_COMPLETION_PORT_ON_SUCCESS` | `SetFileCompletionNotificationModes`, per handle | not set: a packet is queued even when the call succeeded at once | set: no packet for a request that "returns success immediately without returning ERROR_PENDING"; once set "it cannot be removed" ✅[^ms-sfcnm] |
| `FILE_SKIP_SET_EVENT_ON_HANDLE` | the same call | not set: the file object's own event is signalled at each completion | set: that step is skipped; an event you passed yourself "is still signaled" ✅[^ms-sfcnm] |
| Low bit of `OVERLAPPED.hEvent` | per operation | 0 | 1: this one operation queues no packet (§3.3) ✅[^ms-gqcs] |

## 3. How it works

### 3.1 Creating a port
`CreateIoCompletionPort` has three uses in one function: create a port only (`FileHandle` is `INVALID_HANDLE_VALUE`, `ExistingCompletionPort` is `NULL`), attach a handle to an existing port, or do both at once ✅[^ms-ciocp]. "When a process creates an I/O completion port, the system creates an associated queue object for threads whose sole purpose is to service these requests." ✅[^ms-iocp]

### 3.2 Attaching a handle
1. The handle must support overlapped I/O; for `CreateFile` that means `FILE_FLAG_OVERLAPPED` ✅[^ms-ciocp]. A socket made by `socket` qualifies too ✅[^ms-ciocp].
2. The call stores the port and your key on the file object. At the native level this is `NtSetInformationFile` with a `FILE_COMPLETION_INFORMATION` structure holding "the port handle and key" ✅[^ms-fci].
3. "A handle can be associated with only one I/O completion port" ✅[^ms-ciocp]. The Win32 API has no call to detach. Since Windows 8.1 the native class `FileReplaceCompletionInformation` can "change or remove the completion port associated with a file handle" ✅[^ms-fic]: "To remove an existing completion port for a file handle, Port is set to NULL." ✅[^ms-fci]
4. A duplicated or inherited handle shares the association: "Operations performed with such duplicate handles generate completion notifications." ✅[^ms-ciocp] In ReactOS the reason is visible: the record is stored on the file object (`FileObject->CompletionContext`), and both handles name that one object ✅[^reactos-iofunc].
5. A handle attached to a port can no longer be used with `ReadFileEx` or `WriteFileEx` ✅[^ms-ciocp].

### 3.3 Starting an operation, and which outcomes queue a packet
You call an I/O function with the attached handle and an `OVERLAPPED` structure. The functions that complete through a port are `ReadFile`, `WriteFile`, `DeviceIoControl`, `ConnectNamedPipe`, `TransactNamedPipe`, `LockFileEx`, `ReadDirectoryChangesW`, `WaitCommEvent`, `AcceptEx`, `WSARecv`, `WSARecvFrom`, `WSARecvMsg`, `WSASend`, `WSASendTo` and `WSASendMsg` ✅[^ms-iocp]. When the request is issued, the system sets `OVERLAPPED.Internal` to `STATUS_PENDING`; at completion it holds the status code, and `InternalHigh` the number of bytes ✅[^ms-overlapped].

The call can end in three ways, and one of them surprises people ✅[^ms-syncasync] ✅[^ms-iocp].

| The call returns | Meaning | Packet in the port? |
|---|---|---|
| `FALSE`, `GetLastError()` = `ERROR_IO_PENDING` | started; the result comes later | yes, when it completes |
| `TRUE` | it finished before the call returned | **yes, also**: "a completion packet will also be sent even though the I/O operation completed immediately" ✅[^ms-syncasync] |
| `FALSE`, any other error | it never started | no. Winsock's wording: "the overlapped operation was not successfully initiated and … no completion indication will be forthcoming" ✅[^ms-winsock-ov]; the thread pool's: the callback "might not be executed" when "the request returns immediately with an error code other than ERROR_IO_PENDING" ✅[^ms-bind] |

So code that handles the result both after the call returned `TRUE` and again when the packet arrives processes it twice; Microsoft's page names the classic damage, "a double-free error condition" ✅[^ms-syncasync]. The system may finish any asynchronous request at once: "the system reserves the right to make an operation synchronous if it needs to" ✅[^ms-asyncdisk].

Two switches change the second row.
- **Per handle:** `FILE_SKIP_COMPLETION_PORT_ON_SUCCESS`. With it, an immediate success queues no packet, and the caller must use the result on the spot ✅[^ms-sfcnm].
- **Per operation:** an event handle in `OVERLAPPED.hEvent` with its lowest bit set. "A valid event handle whose low-order bit is set prevents the completion of the overlapped I/O from enqueing a completion packet to the completion port." ✅[^ms-gqcs] The event is still signalled, so that one operation can be waited for in the old way.

### 3.4 Completion: from the driver to the queue
1. The driver that finishes the request stores the result in the IRP's status block and calls `IoCompleteRequest`, which "indicates that the caller has completed all processing for a given I/O request and is returning the given IRP to the I/O manager" ✅[^ms-iocomplete].
2. "When all drivers have completed a given IRP, the I/O manager returns status to the original requester of the operation." ✅[^ms-iocomplete] For a file object that has a port, returning the status means queueing a packet: "an I/O completion packet is queued in first-in-first-out (FIFO) order to the associated I/O completion port" ✅[^ms-iocp].
3. The `OVERLAPPED` structure in your memory is filled in only then: "the status block passed in will not be updated until the packet is removed from the completion port" ✅[^ms-iocp].

### 3.5 Taking packets: the four results of `GetQueuedCompletionStatus`
Microsoft describes the function in two sentences: "Attempts to dequeue an I/O completion packet from the specified I/O completion port. If there is no completion packet queued, the function waits for a pending I/O operation associated with the completion port to complete." ✅[^ms-gqcs]

| Return value | `*lpOverlapped` | `GetLastError()` | Meaning |
|---|---|---|---|
| `TRUE` | the operation's `OVERLAPPED` address (or whatever was posted) | — | a packet of a successful operation; key and byte count are filled in ✅[^ms-gqcs] |
| `FALSE` | **not** `NULL` | the operation's error | a packet of a **failed** operation was dequeued; key and byte count are filled in ✅[^ms-gqcs] |
| `FALSE` | `NULL` | `WAIT_TIMEOUT` (258, measured) | no packet within `dwMilliseconds` ✅[^ms-gqcs] ✅[^lab] |
| `FALSE` | `NULL` | `ERROR_ABANDONED_WAIT_0` | the port handle was closed while the thread waited (not on Windows XP and Server 2003, where the wait went on) ✅[^ms-gqcs] |

`GetQueuedCompletionStatusEx` fills an array of `OVERLAPPED_ENTRY` (key, `OVERLAPPED` address, byte count) with up to `ulCount` packets ✅[^ms-gqcsex] ✅[^ms-entry]. It "returns TRUE when at least one pending I/O is completed, but it is possible that one or more I/O operations failed": the caller must read each operation's status in the `Internal` member of its `OVERLAPPED` ✅[^ms-gqcsex] ✅[^ms-overlapped].

One note on order: "while the packets are queued in FIFO order they may be dequeued in a different order" when several threads take from one port ✅[^ms-iocp]. Per socket, Winsock adds that with completion ports "the order of calls made to WSARecv is also the order in which the buffers are populated", so two threads must not call `WSARecv` on one socket at the same time ✅[^ms-wsarecv].

### 3.6 The thread rules
1. **A thread joins a port by waiting on it.** Its first `GetQueuedCompletionStatus` call associates it with the port "until one of three things occurs: The thread exits, specifies a different I/O completion port, or closes the I/O completion port" ✅[^ms-iocp].
2. **Waiting threads are woken last in, first out.** "Threads that block their execution on an I/O completion port are released in last-in-first-out (LIFO) order, and the next completion packet is pulled from the I/O completion port's FIFO queue for that thread." ✅[^ms-iocp] The newest waiter gets the oldest packet.
3. **The concurrency value caps running threads, not waiting ones.** "This value limits the number of runnable threads associated with the completion port." When the cap is reached the system "blocks the execution of any subsequent threads associated with that completion port until the number of runnable threads drops below the concurrency value" ✅[^ms-iocp].
4. **A queued packet wakes a thread only if there is room.** "If the number of threads running is less than the concurrency value … one of the waiting threads (the most recent one) is allowed to process the completion packet." ✅[^ms-iocp]
5. **A busy port keeps one thread hot.** With a concurrency value of one and packets always waiting, the running thread's next call returns at once with the next packet: "No thread context switches will occur, because the running thread is continually picking up completion packets and the other threads are unable to run." ✅[^ms-iocp]
6. **A thread that blocks elsewhere frees its place.** The system lets another waiting thread take a packet "if another running thread associated with the same I/O completion port enters a wait state for other reasons" ✅[^ms-iocp]. When the first thread wakes again, "there may be a brief period when the number of active threads exceeds the concurrency value" ✅[^ms-iocp].
7. **So create more threads than the concurrency value.** Rule 6 is "one reason to have your application create more threads in its thread pool than the concurrency value"; Microsoft's rule of thumb is "a minimum of twice as many threads in the thread pool as there are processors on the system", with the concurrency value itself at "the number of CPUs on the computer" ✅[^ms-iocp].

### 3.7 Inside the kernel: the queue object
Microsoft documents the kernel's queue object for driver writers. Its structure has exactly the parts §2.1 lists ✅[^ms-kq-init].

| `KQUEUE` field | Microsoft's description | Role in a completion port |
|---|---|---|
| `Header` | "Queue header" (a dispatcher header: the part every waitable kernel object has) | what makes the port something a thread can wait on |
| `EntryListHead` | "Pointer to the first entry in the queue" | the packets |
| `MaximumCount` | "Maximum number of concurrent threads the queue can satisfy waits for" | the concurrency value; `KeInitializeQueue` uses the number of processors when none is given |
| `CurrentCount` | "Current number of threads waiting on the queue" | see §6: ReactOS uses this field as the number of *active* threads |
| `ThreadListHead` | "Pointer to the first entry in the thread list" | the threads that belong to the port |

The two operations match the Win32 behaviour one to one.
- `KeInsertQueue` "inserts an entry at the tail of the given queue if it cannot immediately use the entry to satisfy a thread wait". "If any threads are waiting on the queue object when KeInsertQueue is called, a single thread's wait is satisfied by this call." ✅[^ms-kq-insert]
- `KeRemoveQueue` returns an entry, or `STATUS_TIMEOUT`, or `STATUS_USER_APC` "if a user-mode APC was delivered in the context of the calling thread", or `STATUS_ABANDONED` "if the queue has been run down" ✅[^ms-kq-remove]. Those are the timeout, the alertable return of `GetQueuedCompletionStatusEx`, and the closed-port case of §3.5.

### 3.8 A code walk through one implementation: ReactOS
ReactOS is an open-source operating system that implements the Windows interfaces. Its code is **not** Windows' code; it is shown here because it is readable and implements the documented behaviour above. Its file for completion ports opens with the purpose line "I/O Wrappers (called Completion Ports) for Kernel Queues" ✅[^reactos-iocomp].

| Step | ReactOS function | What the code does |
|---|---|---|
| Create | `NtCreateIoCompletion` | creates an object of type `IoCompletionType` whose body is a `KQUEUE`, and calls `KeInitializeQueue(Queue, NumberOfConcurrentThreads)` ✅[^reactos-iocomp]; a count of 0 becomes the number of processors ✅[^reactos-queue] |
| Attach | `NtSetInformationFile`, class `FileCompletionInformation` | fails with `STATUS_INVALID_PARAMETER` if the file object is synchronous or already has a port; otherwise allocates a small record `{Port, Key}` and stores its address in `FileObject->CompletionContext` with one atomic compare-and-swap ✅[^reactos-iofunc] |
| Start | `ReadFile` in `kernel32` | sets `lpOverlapped->Internal = STATUS_PENDING` and passes the `OVERLAPPED` address to the kernel as the request's context value, or `NULL` when the low bit of `hEvent` is set ✅[^reactos-rw] |
| Complete | the I/O manager's completion code | if the file object has a port and the request has a context value, the IRP itself becomes the packet: `Irp->Tail.CompletionKey = Key`, the packet type is set to "IRP", and `KeInsertQueue(Port, &Irp->Tail.Overlay.ListEntry)` links it into the queue. No memory is allocated at that moment ✅[^reactos-irp] |
| Post | `NtSetIoCompletion` → `IoSetIoCompletion` | takes a small "mini packet" from a per-processor lookaside list (a cache of ready blocks), fills in key, context, status and information, and calls `KeInsertQueue` ✅[^reactos-iocomp] |
| Take | `NtRemoveIoCompletion` | calls `KeRemoveQueue(Queue, PreviousMode, Timeout)`; for an IRP packet it reads key, context and status block out of the IRP and frees the IRP; for a mini packet it reads the four stored values ✅[^reactos-iocomp] |
| Win32 result | `GetQueuedCompletionStatus` in `kernel32` | a timeout gives `FALSE`, `*lpOverlapped = NULL`, `WAIT_TIMEOUT`; otherwise it copies the key and the information (byte count), and returns `FALSE` with the converted error when the packet's status is a failure ✅[^reactos-k32] |
| Close | the object's delete routine | runs the queue down and frees every packet still in it ✅[^reactos-iocomp] |

The queue code shows the thread rules of §3.6 as arithmetic ✅[^reactos-queue].
- **Insert:** if `CurrentCount < MaximumCount` and a thread is waiting, the entry is handed to the thread at the **tail** of the wait list (the one that began to wait last), `CurrentCount` goes up by one and the thread is made ready. Otherwise the entry is appended to the entry list.
- **Remove:** a thread that already belongs to the queue first gives its place back (`CurrentCount--`). If `CurrentCount < MaximumCount` and an entry is queued, it takes the entry and counts as running again, without sleeping. Otherwise it is appended to the tail of the wait list.
- **Blocking elsewhere:** the kernel's wait functions test whether the thread belongs to a queue (`if (Thread->Queue) KiActivateWaiterQueue(Thread->Queue)`). That function lowers `CurrentCount` and, if an entry is queued and a thread waits, wakes the waiter at the tail. When the blocked thread's wait ends, the count is raised again ✅[^reactos-wait].

### 3.9 Packets that are not I/O
1. **Posted by hand.** `PostQueuedCompletionStatus` queues a packet with three values of your choice. "The system does not use or validate these values. In particular, the lpOverlapped parameter need not point to an OVERLAPPED structure." ✅[^ms-post] Uses: wake a worker, pass it a task, tell it to exit ✅[^ms-iocp].
2. **Job objects.** A job can be given one port: "All messages are sent directly from the job as if the job had called the PostQueuedCompletionStatus function." The byte-count slot carries the message identifier and the `OVERLAPPED` slot a value such as a process identifier ✅[^ms-job].
3. **Any waitable object.** `NtAssociateWaitCompletionPacket` ties an event, a process, a timer or another waitable object to a port: "When the object is signaled, a packet is queued to the supplied completion port". It fires once: "When the packet is picked up, the association must be reestablished by calling this function again." ✅[^ms-wcp] The packet object itself comes from `NtCreateWaitCompletionPacket` ✅[^ms-wcp-create]. Both are exported from `ntdll.dll` without a header file ✅[^ms-wcp].

### 3.10 Cancelling and closing
- `CancelIoEx(handle, lpOverlapped)` marks pending operations of the process on that handle for cancellation, one of them or all (`NULL`) ✅[^ms-cancelioex]. "For asynchronous operations still pending, the cancel operation will queue an I/O completion packet" ✅[^ms-cancelioex]; the packet's error is `ERROR_OPERATION_ABORTED`, unless the operation finished first ✅[^ms-cancelioex]. Until that packet arrives the `OVERLAPPED` must not be freed or reused ✅[^ms-cancelioex].
- The port lives as long as anything refers to it: "The I/O completion port handle and every file handle associated with that particular I/O completion port are known as references to the I/O completion port. The I/O completion port is released when there are no more references to it." ✅[^ms-iocp]
- A thread waiting on a port whose handle is closed returns with `ERROR_ABANDONED_WAIT_0` (§3.5) ✅[^ms-gqcs].

### 3.11 Sockets
A socket is a file handle for this purpose, and Winsock's overlapped calls follow §3.3 with their own return convention: 0 means "the I/O operation was completed immediately and that the corresponding completion indication already occurred", `SOCKET_ERROR` with `WSA_IO_PENDING` means it was started, and "Any other error code indicates that the overlapped operation was not successfully initiated and that no completion indication will be forthcoming." ✅[^ms-winsock-ov].

| Operation | Particular to sockets |
|---|---|
| Receive (`WSARecv`) | completes "whenever the incoming data is exhausted, regardless of whether the buffers are full" on a byte-stream socket ✅[^ms-winsock-ov]. A receive with a buffer of length 0 therefore completes when data has arrived and copies nothing: a way to ask "tell me when there is something to read" (measured in §4.2, test T9) |
| Accept (`AcceptEx`) | the caller creates the socket for the new connection beforehand and passes it in; it "must not be bound or connected" ✅[^ms-acceptex]. With `dwReceiveDataLength` 0 the operation completes on connection, without waiting for the first data ✅[^ms-acceptex]. Afterwards `SO_UPDATE_ACCEPT_CONTEXT` must be set so that the new socket inherits the listening socket's properties ✅[^ms-acceptex] |
| Connect (`ConnectEx`) | needs "an unconnected, previously bound socket"; the result arrives as a completion, and `SO_UPDATE_CONNECT_CONTEXT` must be set afterwards ✅[^ms-connectex] |

How one event loop uses these three calls is in [libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](../js-runtime/libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) §3.5.

### 3.12 The thread pool on top
The Windows thread pool owns a port and the worker threads for it. `BindIoCompletionCallback` "associates the I/O completion port owned by the thread pool with the specified file handle" ✅[^ms-bind]; the newer `CreateThreadpoolIo` binds a file handle to a callback, and `StartThreadpoolIo` must be called "before initiating each asynchronous I/O operation on the file handle" ✅[^ms-tpio] ✅[^ms-starttp]. The rule of §3.3 shows through: with `FILE_SKIP_COMPLETION_PORT_ON_SUCCESS`, when an operation "returns immediately with success, the I/O completion callback function is not called and threadpool I/O notifications must be canceled" ✅[^ms-tpio]. Since Windows Vista the pool has "a single worker thread type (supports both I/O and non-I/O)" ✅[^ms-threadpools].

## 4. Worked examples

### 4.1 One read on a pipe, step by step
A process has a port `P` with concurrency value 2, three threads `T1`, `T2`, `T3` waiting on it (they began to wait in that order), and a pipe handle `H` attached with key 77.

| # | Who | What happens | Source |
|---|---|---|---|
| 1 | main thread | `ReadFile(H, buf, 100, NULL, &ov)` with no data in the pipe: returns `FALSE`, `ERROR_IO_PENDING`; `ov.Internal` is `STATUS_PENDING` | §3.3 |
| 2 | kernel | the request waits in the pipe driver; the port's queue is empty; nothing wakes | §3.4 |
| 3 | other end | writes 5 bytes into the pipe | — |
| 4 | pipe driver | copies the 5 bytes into `buf`, sets status success and information 5, completes the IRP | §3.4 |
| 5 | I/O manager | the file object has a port: a packet `{key 77, &ov, success, 5}` goes into `P`'s queue | §3.4 |
| 6 | kernel queue | running threads of `P`: 0, below the concurrency value 2; the newest waiter, `T3`, is woken with the packet | §3.6 rules 2 and 4 |
| 7 | `T3` | `GetQueuedCompletionStatus` returns `TRUE`, key 77, 5 bytes, `&ov`; `ov.Internal` is now 0 and `ov.InternalHigh` 5 | §3.5 |
| 8 | `T3` | handles the data, calls `GetQueuedCompletionStatus` again; the queue is empty, so it goes to the tail of the wait list and will again be the first one woken | §3.6 rules 2 and 5 |

The lab ran this case as test T8 (§4.2), with a cancelled read before it.

### 4.2 The lab: ten tests on Windows 11
`IocpLab.cs` is one C# file that calls the Win32 functions directly. It was built with the compiler that ships with Windows and run three times on Windows 11 Pro 10.0.26300 x64 with 12 logical processors ✅[^lab]. The three runs gave the same results; only wait times, addresses and the print order of threads that woke at the same moment differed.

| Test | What it does | What §3 predicts | Measured |
|---|---|---|---|
| T1 | posts keys 1 to 5, dequeues one at a time; then an empty port; then a packet with a made-up `lpOverlapped` value `0x1234` | first in, first out; an empty port times out; posted values are not checked | keys 1, 2, 3, 4, 5. Empty port: `FALSE`, `lpOverlapped` `NULL`, error 258, after 0 ms with timeout 0 and after 205 to 208 ms with timeout 200. The made-up packet came back as key 9, 777 bytes, `0x1234` |
| T2 | posts 5 packets, calls `GetQueuedCompletionStatusEx` with room for 3 | 3, then 2, then nothing | `TRUE` with 3 entries (101, 102, 103), `TRUE` with 2 (104, 105), then `FALSE` with error 258 |
| T3 | threads W1 to W4 start waiting in that order; 4 packets posted one every 150 ms | last in, first out | packet 1 went to W4, 2 to W3, 3 to W2, 4 to W1 |
| T4a | concurrency value 1; 3 waiting threads; 3 packets at once; each thread computes for 300 ms | one at a time | W3 got its packet at 0 ms, W2 at 300 ms, W1 at 600 ms |
| T4b | the same, but each thread sleeps for 300 ms | a sleeping thread frees its place | all three got their packets at 0 ms |
| T4c | concurrency value 3, computing | all at once | all three at 0 ms |
| T5 | concurrency value 1; 3 threads that loop; 6 packets at once, 50 ms of computing each | one thread keeps working | W3 handled all six, at 0, 50, 100, 150, 200 and 250 ms; W1 and W2 woke only for their quit packets |
| T6 | closes the port handle while a thread waits | the wait ends with an error | `FALSE`, `lpOverlapped` `NULL`, error 735 |
| T7 | a file opened with `FILE_FLAG_OVERLAPPED`, key 42: a 1 MiB write, a read, a second handle with the skip mode, a second association, a handle opened without the flag, the low bit of `hEvent` | see the rows below | see the rows below |
| T8 | a named pipe, key 77: a pending read is cancelled, a second one is completed by a 5-byte write | a packet with the abort error; then a normal packet | pending: `OVERLAPPED.Internal` was `0x103`, no packet in 300 ms. After `CancelIoEx`: `FALSE`, key 77, 0 bytes, the same `OVERLAPPED` address, error 995, `Internal` now `0xC0000120`. Second read: `TRUE`, key 77, 5 bytes, the buffer held "hello" |
| T9 | a TCP socket, key 55: a zero-byte `WSARecv` in four situations | see the rows below | see the rows below |
| T10 | an event tied to the port with `NtAssociateWaitCompletionPacket` (key `0x501`, context `0x502`, information `0x503`) | one packet per association | no packet before `SetEvent`; then `TRUE`, key 1281 (`0x501`), 1283 bytes (`0x503`), `lpOverlapped` `0x502`; no second packet although the event stayed set |

**T7, the file** ✅[^lab].

| Step | Call returned | Port |
|---|---|---|
| `WriteFile`, 1 MiB | `FALSE`, error 997 (pending) | packet: key 42, 1,048,576 bytes; afterwards `Internal` 0 and `InternalHigh` 1,048,576 |
| `ReadFile`, 4,096 bytes | `FALSE`, error 997 | packet: key 42, 4,096 bytes |
| `ReadFile` on a second handle with the skip mode, key 43 | `FALSE`, error 997 | packet: key 43, 4,096 bytes (the call was pending, so the skip mode does not apply) |
| attach the first handle to a second port | `NULL`, error 87 | — |
| attach the first handle to the same port with another key | `NULL`, error 87 | — |
| attach a handle opened without `FILE_FLAG_OVERLAPPED` | `NULL`, error 87 | — |
| `WriteFile` with `hEvent` = event handle with the low bit set | `FALSE`, error 997; the event became signalled | no packet in 500 ms |

On this machine no file call completed at once: all of them returned "pending" in all three runs, so the file does not show the "success and still a packet" case. The socket does. A second program tried harder: 200 overlapped reads of 4,096 bytes from a 1 MiB file that had just been written and read (so its content was in the file cache). Not one of them returned `TRUE` at once: 200 "pending" and 200 packets, without and with the skip mode, in three runs ✅[^lab-fix].

**T9, the socket: the zero-byte receive** ✅[^lab].

| # | Situation | `WSARecv` with a 0-byte buffer returned | Port |
|---|---|---|---|
| 1 | no data yet | -1 with error 997 (pending) | nothing for 300 ms; after the other side sent 4 bytes: `TRUE`, key 55, **0 bytes**. A plain `recv` then returned the 4 bytes without waiting |
| 2 | 4 bytes already waiting | **0 (success at once)** | **a packet all the same**: `TRUE`, key 55, 0 bytes |
| 3 | 4 bytes already waiting, skip mode set on the socket | 0 (success at once) | **no packet** in 500 ms |
| 4 | skip mode set, no data yet | -1 with error 997 | after the other side sent: `TRUE`, key 55, 0 bytes |

Rows 2 and 3 are the rule of §3.3 in one picture: without the skip mode an immediate success is reported twice, by the return value and by a packet; with it, once. Row 1 is why a zero-byte receive works as a readiness question on a completion interface.

## 5. Reference & invariants

### Outcome matrix: one operation on a handle attached to a port

| The call returned | Skip mode set | Low bit of `hEvent` set | Packet queued | Where the result must be read |
|---|---|---|---|---|
| pending (`ERROR_IO_PENDING` / `WSA_IO_PENDING`) | either | no | yes, at completion | from the packet ✅[^ms-iocp] |
| success at once | no | no | yes | from the packet only: do not also use the return value ✅[^ms-syncasync] |
| success at once | yes | no | no | from the return value and the `OVERLAPPED` ✅[^ms-sfcnm] |
| pending, then cancelled | either | no | yes, with `ERROR_OPERATION_ABORTED` | from the packet ✅[^ms-cancelioex] |
| error at once | either | either | no | from the return value ✅[^ms-winsock-ov] |
| any | either | yes | no | wait on the event, then `GetOverlappedResult` ✅[^ms-gqcs] ✅[^ms-gor] |

### Invariants
- One handle, one port, set once; the association ends when the handle is closed ✅[^ms-ciocp].
- One thread, at most one port at a time ✅[^ms-iocp].
- Packets enter the queue in completion order; waiting threads leave in reverse order of arrival ✅[^ms-iocp].
- The concurrency value is fixed when the port is created ✅[^ms-ciocp].
- A packet carries four values and nothing else: key, `OVERLAPPED` address, status, byte count ✅[^ms-entry] ✅[^ms-post].
- A port belongs to one process ✅[^ms-iocp].

### Error codes that mean something specific here

| Code | Name | Where |
|---|---|---|
| 258 | `WAIT_TIMEOUT` | no packet in time ✅[^lab] |
| 735 | `ERROR_ABANDONED_WAIT_0` | the port was closed under a waiting thread ✅[^ms-gqcs] ✅[^lab] |
| 995 | `ERROR_OPERATION_ABORTED` | the packet of a cancelled operation ✅[^ms-cancelioex] ✅[^lab] |
| 997 | `ERROR_IO_PENDING` (`WSA_IO_PENDING`) | the operation was started; not a failure ✅[^ms-syncasync] ✅[^lab] |
| 87 | `ERROR_INVALID_PARAMETER` | a second association, or a handle not opened for overlapped I/O ✅[^lab] |
| — | `ERROR_NOT_FOUND` | `CancelIoEx` found nothing to cancel ✅[^ms-cancelioex] |

## 6. Trade-offs, pitfalls & misconceptions

| Case | What happens | Why |
|---|---|---|
| The call returned `TRUE`, the code used the result, then a packet arrived | the result is processed twice; buffers get freed twice | §3.3: an immediate success still queues a packet unless the skip mode is set ✅[^ms-syncasync] |
| `GetQueuedCompletionStatus` returned `FALSE`, so the code assumed "nothing arrived" | a failed operation's packet is dropped, and its buffers leak | §3.5: `FALSE` with a non-`NULL` `lpOverlapped` is a real packet ✅[^ms-gqcs] |
| An `OVERLAPPED` on the stack, or reused for the next call | memory is written after it is gone, or two results mix | it must live and stay untouched until the operation completes: "A common mistake is to reuse an OVERLAPPED structure before the previous asynchronous operation has been completed." ✅[^ms-overlapped] |
| Worker count equal to the concurrency value | when one worker blocks (a lock, a database call), a packet waits although a processor is free | §3.6 rules 6 and 7 ✅[^ms-iocp] |
| "A bigger concurrency value is faster" | more threads run at once and switch more | "the best overall maximum value … is the number of CPUs"; raise it only for long computations ✅[^ms-iocp] |
| Expecting packets of one port in strict order across threads | two threads can finish in the other order | "they may be dequeued in a different order" ✅[^ms-iocp] |
| Trying to move a handle to another port, or to detach it | `CreateIoCompletionPort` fails with error 87, also for the same port with another key (measured) | §3.2; the native replace class exists since Windows 8.1 ✅[^ms-fic] ✅[^lab] |
| Passing the port handle to a child process | the child cannot use it | a port "is not sharable between processes" ✅[^ms-iocp] |
| Job object messages treated as guaranteed | some can be lost | "their delivery to the completion port is not guaranteed", except the notification-limit messages ✅[^ms-job] |
| `CurrentCount` in `KQUEUE` | Microsoft's page calls it the "current number of threads waiting on the queue"; ReactOS's code raises it when a thread is given an entry and lowers it when a thread starts to wait, and compares it with `MaximumCount`: there it is the number of active threads | two different systems are described: the page documents Windows ✅[^ms-kq-init], the code is ReactOS's ✅[^reactos-queue]. Which meaning the Windows kernel uses was not checked here |
| "IOCP is only for sockets" or "only for I/O" | files, pipes, directory changes, job messages, hand-posted packets and any waitable object use it | §3.3 and §3.9 |
| A wait completion packet used like a level trigger | after the first packet no further packet comes, although the object stays signalled (measured, T10) | it fires once per association ✅[^ms-wcp] ✅[^lab] |
| A timeout of 200 ms | the call returned after 205 to 208 ms in three runs | measured ✅[^lab]; the cause of the extra time was not examined |
| Readiness thinking ("is the socket writable?") | a completion port has no such question; you start the write and get told when it is done | the zero-byte receive is the one common way to ask a readiness question (§3.11) |

### Compared with the Linux interfaces
An epoll loop asks "which descriptors are ready?" and then reads; a port answers "which operations are done?". `io_uring` on Linux and the newer I/O ring on Windows (`CreateIoRing` creates "an I/O ring submission/completion queue pair") are both completion interfaces built on a pair of shared queues ✅[^ms-ioring]. The readiness side, with system-call traces, is in [libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](../js-runtime/libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md).

### What this doc does not show
- The Windows kernel's own code: §3.7 is Microsoft's driver documentation, §3.8 is ReactOS. No Windows kernel symbol or debugger session was used.
- The driver under sockets (the ancillary function driver) and its private control codes.
- Performance numbers: nothing here measures throughput or compares a port with other designs.
- The "success at once" case on a file: every file call in the labs returned "pending", also 200 reads of a file in the cache. It is shown on a socket only (§4.2, T9). Why this machine never completed a cached read at once was not found out.
- One machine, one Windows build; the lab was not run on Windows Server or on older versions.

### Takeaways
- Think "one queue of results, a few threads": handles report in, threads take out, and the kernel decides who runs.
- Treat the packet as the only place a result arrives, unless you set the skip mode on purpose.
- Size the port's concurrency value to the processors and the thread count above it.
- `FALSE` from `GetQueuedCompletionStatus` has three meanings; look at `lpOverlapped` first.

## References
- [I/O Completion Ports](https://learn.microsoft.com/en-us/windows/win32/fileio/i-o-completion-ports) — Microsoft Learn, living (page dated 2026-07-17). Rank 1. Backs: what a port is, the queue object, FIFO packets, LIFO threads, thread association, the concurrency value and its rules, posted packets, references and release, the list of functions, the thread pool note. [^ms-iocp]
- [CreateIoCompletionPort function (ioapiset.h)](https://learn.microsoft.com/en-us/windows/win32/api/ioapiset/nf-ioapiset-createiocompletionport) — Microsoft Learn, living. Rank 1. Backs: the three modes, parameters and defaults, one port per handle, duplicated handles, `ReadFileEx` exclusion. [^ms-ciocp]
- [GetQueuedCompletionStatus function (ioapiset.h)](https://learn.microsoft.com/en-us/windows/win32/api/ioapiset/nf-ioapiset-getqueuedcompletionstatus) — Microsoft Learn, living. Rank 1. Backs: the result cases, the time-out values, `ERROR_ABANDONED_WAIT_0`, the low bit of `hEvent`. [^ms-gqcs]
- [GetQueuedCompletionStatusEx function (IoAPI.h)](https://learn.microsoft.com/en-us/windows/win32/fileio/getqueuedcompletionstatusex-func) — Microsoft Learn, living. Rank 1. Backs: several entries per call, `ulCount`, `fAlertable`, TRUE with failed entries. [^ms-gqcsex]
- [PostQueuedCompletionStatus function (ioapiset.h)](https://learn.microsoft.com/en-us/windows/win32/api/ioapiset/nf-ioapiset-postqueuedcompletionstatus) — Microsoft Learn, living. Rank 1. Backs: three free values, not validated. [^ms-post]
- [OVERLAPPED (minwinbase.h)](https://learn.microsoft.com/en-us/windows/win32/api/minwinbase/ns-minwinbase-overlapped) — Microsoft Learn, living. Rank 1. Backs: `Internal`, `InternalHigh`, offsets, `hEvent`, the reuse mistake. [^ms-overlapped]
- [OVERLAPPED_ENTRY (minwinbase.h)](https://learn.microsoft.com/en-us/windows/win32/api/minwinbase/ns-minwinbase-overlapped_entry) — Microsoft Learn, living. Rank 1. Backs: the fields of one returned entry. [^ms-entry]
- [SetFileCompletionNotificationModes function (winbase.h)](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-setfilecompletionnotificationmodes) — Microsoft Learn, living. Rank 1. Backs: the two modes and that a mode cannot be removed. [^ms-sfcnm]
- [Synchronous and Asynchronous I/O](https://learn.microsoft.com/en-us/windows/win32/fileio/synchronous-and-asynchronous-i-o) — Microsoft Learn, living. Rank 1. Backs: overlapped means asynchronous, the lifetime of `OVERLAPPED` and buffer, a packet after an immediate success, the double-free warning. [^ms-syncasync]
- [Asynchronous disk I/O appears synchronous - Application Developer](https://learn.microsoft.com/en-us/troubleshoot/windows/win32/asynchronous-disk-io-synchronous) — Microsoft Learn, living. Rank 1. Backs: the system may complete an asynchronous request synchronously. [^ms-asyncdisk]
- [GetOverlappedResult function (ioapiset.h)](https://learn.microsoft.com/en-us/windows/win32/api/ioapiset/nf-ioapiset-getoverlappedresult) — Microsoft Learn, living. Rank 1. Backs: waiting on the handle or the event, and its ambiguity. [^ms-gor]
- [Alertable I/O](https://learn.microsoft.com/en-us/windows/win32/fileio/alertable-i-o) — Microsoft Learn, living. Rank 1. Backs: completion routines reach only the starting thread. [^ms-alertable]
- [CancelIoEx function (IoAPI.h)](https://learn.microsoft.com/en-us/windows/win32/fileio/cancelioex-func) — Microsoft Learn, living. Rank 1. Backs: what is cancelled, the packet after a cancel, the three end states, `ERROR_NOT_FOUND`. [^ms-cancelioex]
- [Overlapped I/O and Event Objects](https://learn.microsoft.com/en-us/windows/win32/winsock/overlapped-i-o-and-event-objects-2) — Microsoft Learn, living. Rank 1. Backs: the return convention of Winsock's overlapped calls; completion of a byte-stream receive. [^ms-winsock-ov]
- [WSARecv function (winsock2.h)](https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsarecv) — Microsoft Learn, living. Rank 1. Backs: buffer order with completion ports. [^ms-wsarecv]
- [AcceptEx function (mswsock.h)](https://learn.microsoft.com/en-us/windows/win32/api/mswsock/nf-mswsock-acceptex) — Microsoft Learn, living. Rank 1. Backs: the pre-created accept socket, `dwReceiveDataLength` 0, `SO_UPDATE_ACCEPT_CONTEXT`. [^ms-acceptex]
- [LPFN_CONNECTEX (mswsock.h)](https://learn.microsoft.com/en-us/windows/win32/api/mswsock/nc-mswsock-lpfn_connectex) — Microsoft Learn, living. Rank 1. Backs: the bound socket, completion notification, `SO_UPDATE_CONNECT_CONTEXT`. [^ms-connectex]
- [JOBOBJECT_ASSOCIATE_COMPLETION_PORT (winnt.h)](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_associate_completion_port) — Microsoft Learn, living. Rank 1. Backs: job messages through a port and their delivery guarantee. [^ms-job]
- [NtAssociateWaitCompletionPacket function](https://learn.microsoft.com/en-us/windows/win32/devnotes/ntassociatewaitcompletionpacket) — Microsoft Learn, living. Rank 1. Backs: a waitable object queues a packet once; the names "IO completion object" and `NtRemoveIoCompletion`. [^ms-wcp]
- [NtCreateWaitCompletionPacket function](https://learn.microsoft.com/en-us/windows/win32/devnotes/ntcreatewaitcompletionpacket) — Microsoft Learn, living. Rank 1. Backs: creating the wait completion packet object. [^ms-wcp-create]
- [CreateThreadpoolIo function (threadpoolapiset.h)](https://learn.microsoft.com/en-us/windows/win32/api/threadpoolapiset/nf-threadpoolapiset-createthreadpoolio) — Microsoft Learn, living. Rank 1. Backs: binding a file handle to a callback; the skip-mode remark. [^ms-tpio]
- [StartThreadpoolIo function (threadpoolapiset.h)](https://learn.microsoft.com/en-us/windows/win32/api/threadpoolapiset/nf-threadpoolapiset-startthreadpoolio) — Microsoft Learn, living. Rank 1. Backs: the call before each operation. [^ms-starttp]
- [BindIoCompletionCallback function (winbase.h)](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-bindiocompletioncallback) — Microsoft Learn, living. Rank 1. Backs: the thread pool owns a completion port. [^ms-bind]
- [Thread Pools](https://learn.microsoft.com/en-us/windows/win32/procthread/thread-pools) — Microsoft Learn, living. Rank 1. Backs: one worker thread type since Windows Vista. [^ms-threadpools]
- [CreateIoRing](https://learn.microsoft.com/en-us/windows/win32/api/ioringapi/nf-ioringapi-createioring) — Microsoft Learn, living. Rank 1. Backs: an I/O ring is a submission and completion queue pair. [^ms-ioring]
- [KeInitializeQueue function (ntifs.h)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/ntifs/nf-ntifs-keinitializequeue) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: the `KQUEUE` structure and its field descriptions; the default count. [^ms-kq-init]
- [KeInsertQueue function (ntifs.h)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/ntifs/nf-ntifs-keinsertqueue) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: insert at the tail, or satisfy one waiting thread. [^ms-kq-insert]
- [KeRemoveQueue function (ntifs.h)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/ntifs/nf-ntifs-keremovequeue) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: the four return values. [^ms-kq-remove]
- [_FILE_COMPLETION_INFORMATION (ntifs.h)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/ntifs/ns-ntifs-_file_completion_information) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: port and key on a file handle; replacing or removing them. [^ms-fci]
- [FILE_INFORMATION_CLASS (wdm.h)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/wdm/ne-wdm-_file_information_class) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: `FileCompletionInformation`, and `FileReplaceCompletionInformation` since Windows 8.1. [^ms-fic]
- [IoCompleteRequest macro (wdm.h)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/wdm/nf-wdm-iocompleterequest) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: completing an IRP returns status to the requester. [^ms-iocomplete]
- [I/O Status Blocks](https://learn.microsoft.com/en-us/windows-hardware/drivers/kernel/i-o-status-blocks) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: status and information fields. [^ms-iosb]
- [`ntoskrnl/io/iomgr/iocomp.c` at 0.4.15-release](https://github.com/reactos/reactos/blob/0.4.15-release/ntoskrnl/io/iomgr/iocomp.c) — ReactOS project source. Rank 1. For claims about ReactOS only. Backs: `NtCreateIoCompletion`, `IoSetIoCompletion` and mini packets, `NtRemoveIoCompletion`, the delete routine, the file's purpose line. [^reactos-iocomp]
- [`ntoskrnl/io/iomgr/irp.c` at 0.4.15-release](https://github.com/reactos/reactos/blob/0.4.15-release/ntoskrnl/io/iomgr/irp.c) — ReactOS project source. Rank 1. For claims about ReactOS only. Backs: the completed IRP linked into the port's queue. [^reactos-irp]
- [`ntoskrnl/io/iomgr/iofunc.c` at 0.4.15-release](https://github.com/reactos/reactos/blob/0.4.15-release/ntoskrnl/io/iomgr/iofunc.c) — ReactOS project source. Rank 1. For claims about ReactOS only. Backs: the `FileCompletionInformation` branch of `NtSetInformationFile`. [^reactos-iofunc]
- [`ntoskrnl/ke/wait.c` at 0.4.15-release](https://github.com/reactos/reactos/blob/0.4.15-release/ntoskrnl/ke/wait.c) — ReactOS project source. Rank 1. For claims about ReactOS only. Backs: a thread of a queue that starts another wait calls `KiActivateWaiterQueue`; the count rises again when the wait ends. [^reactos-wait]
- [`ntoskrnl/ke/queue.c` at 0.4.15-release](https://github.com/reactos/reactos/blob/0.4.15-release/ntoskrnl/ke/queue.c) — ReactOS project source. Rank 1. For claims about ReactOS only. Backs: the count check on insert and remove, waking the waiter at the tail, the wake when a queue thread blocks, the default count. [^reactos-queue]
- [`dll/win32/kernel32/client/file/iocompl.c` at 0.4.15-release](https://github.com/reactos/reactos/blob/0.4.15-release/dll/win32/kernel32/client/file/iocompl.c) — ReactOS project source. Rank 1. For claims about ReactOS only. Backs: how the Win32 functions call `NtCreateIoCompletion`, `NtSetInformationFile`, `NtRemoveIoCompletion` and `NtSetIoCompletion`, and how results become `TRUE`, `FALSE` and error codes. [^reactos-k32]
- [`dll/win32/kernel32/client/file/rw.c` at 0.4.15-release](https://github.com/reactos/reactos/blob/0.4.15-release/dll/win32/kernel32/client/file/rw.c) — ReactOS project source. Rank 1. For claims about ReactOS only. Backs: `STATUS_PENDING` in `Internal`, and the low bit of `hEvent` turning the context value into `NULL`. [^reactos-rw]
- Lab [`research/windows/iocp-lab-windows/`](../../research/windows/iocp-lab-windows/README.md): `IocpLab.cs` (ten tests against the Win32 API; its source and the source list are in [`research/windows/iocp-2026-12-20/`](../../research/windows/iocp-2026-12-20/README.md)) and `output-1.txt` to `output-3.txt`; Windows 11 Pro 10.0.26300 x64, 12 logical processors, built with the .NET Framework C# compiler 14.8 (C# 5), three runs, 2026-12-20. Rank 1 (primary measurement). Backs: §4.2, the measured error codes of §3.5 and §5, and the measured rows of §6. [^lab]
- Lab [`research/windows/fixup-lab-windows/`](../../research/windows/fixup-lab-windows/README.md): `FixupLab.cs`, test T4, and `fixup-output-1.txt` to `fixup-output-3.txt`; Windows 11 Pro 10.0.26300 x64, NTFS, three runs, 2026-12-21. Rank 1 (primary measurement). Backs: the 200 cached reads of §4.2. [^lab-fix]

## Related
- [libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md](../js-runtime/libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md) — how one event loop (libuv inside Node.js) uses a port next to epoll and kqueue, with Windows 11 measurements.
- [processes/processes-threads-and-handles.md](processes/processes-threads-and-handles.md) — handles, threads, job objects and the thread pool.
- [processes/handles-and-file-objects-deep-dive.md](processes/handles-and-file-objects-deep-dive.md) — what the file handle attached to a port is: handle, file object and file.
- [processes/critical-sections-deep-dive.md](processes/critical-sections-deep-dive.md) — the lock a port thread can block on, which frees its place in the port (measured).
- [storage/ntfs-and-io.md](storage/ntfs-and-io.md) — the I/O path and IRP stacks under a file handle.
- [fundamentals/architecture-and-kernel-mode.md](fundamentals/architecture-and-kernel-mode.md) — user and kernel mode, the executive, objects and IRPs.
