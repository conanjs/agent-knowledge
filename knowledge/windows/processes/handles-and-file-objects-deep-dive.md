---
schema: deep-dive/v1
topic: windows/processes
status: verified
applies-to: ["Windows 10 and Windows 11 (the documented behaviour; older versions are named where they differ)", "Windows 11 Pro 10.0.26300 x64 for the lab results", "macOS 26.1 and Linux 7.2 (arm64) for the Unix comparison"]
last-verified: 2026-12-21
last-updated: 2026-12-21
synthesized-into: []
ranked-sources: true
tags: [windows, handle, file-handle, file-object, handle-table, object-manager, createfile, duplicatehandle, closehandle, share-mode, file-pointer, handle-inheritance, pseudo-handle, delete-on-close, posix-delete, socket, file-descriptor, irp-mj-cleanup]
---

# Handles and file objects on Windows: what a file handle is, from the handle table to the file

## Summary
**TL;DR:** A Windows handle is a small number that is valid in one process only. It is an index into that process's handle table, and the table entry holds a pointer to a kernel object, the access rights granted through this handle, and two flags. For a file there are three layers, not two: the **handle** (per process), the **file object** (one per successful open; it holds the file pointer, the open's flags and its sharing declaration) and the **file** itself (the data on disk, or a device, pipe or socket). `CreateFile` always makes a new file object; only `DuplicateHandle` and inheritance give two handles to the same file object, and then they share the file pointer. Rights and inheritance belong to the handle, the position and the "synchronous or overlapped" choice belong to the file object, and sharing conflicts and deletion are decided at the file. The object behind "file handles" is the same kernel type for disk files, directories, devices, pipes and sockets.
**Use this when:** debugging `ERROR_SHARING_VIOLATION`, a file that cannot be deleted or that is "gone but still open", a handle leak, two parts of a program fighting over one file position, a child process that holds a file open, or porting code that thinks in Unix file descriptors.
**Depth:** the three layers and what lives in each; the object manager and the handle table; every `CreateFile` choice that matters for handles; access rights; the sharing table; the file pointer; duplication and inheritance; what closing does (handle count, reference count, the two close steps a file system sees); deletion in the classic and the POSIX way; pseudo handles; sockets and C runtime descriptors; eleven tests measured on Windows 11; a comparison with Unix descriptors; pitfalls.

## 1. Mental model

### Three layers
A cloakroom explains it. The **ticket** in your hand is the handle: a number that means something only at this cloakroom (this process). The ticket points to a **hanger record**: which coat, who may take it or only look at it, and a bookmark saying how far you have read in the book that is in its pocket. That record is the file object. The **coat** is the file. Two people can each hold a ticket for the *same* hanger record (a duplicated or inherited handle): they share the bookmark. Or the same coat can be recorded on *two* hanger records (two opens): each has its own bookmark.

```
 process A                         kernel                                   volume or device
┌──────────────────┐   ┌───────────────────────────────┐   ┌────────────────────────────────────┐
│ handle 0x2C4 ────┼──►│ file object 1                 │──►│ file "report.txt"                  │
│  rights: read    │   │  file pointer: 8              │   │  data, size, timestamps            │
│ handle 0x2D0 ────┼──►│  synchronous, share R+W       │   │  who has it open with which access │
│  (a duplicate)   │   └───────────────────────────────┘   │  and which sharing; delete pending │
│ handle 0x2D8 ────┼──►┌───────────────────────────────┐   │                                    │
│  rights: read    │   │ file object 2                 │──►│                                    │
└──────────────────┘   │  file pointer: 2              │   └────────────────────────────────────┘
                       └───────────────────────────────┘
```

Microsoft states the split in one sentence each: "Whenever an application creates a new file handle, the system creates a new file object. Therefore, more than one file object can refer to a single file on disk", and "Only through duplication or inheritance can more than one file handle refer to the same file object" ✅[^ms-kernel-objects].

### Words used in this doc

| Word | Plain meaning | Concrete example |
|---|---|---|
| **Object** | "a data structure that represents a system resource, such as a file, thread, or graphic image" ✅[^ms-handles] | a file object, an event, a process |
| **Handle** | The number a program uses to name an object; the program "can't directly access object data" ✅[^ms-handles] | `0x2C4` from `CreateFile` |
| **Handle table** | The per-process table behind the numbers: "Each handle has an entry in an internally maintained table. Those entries contain the addresses of the resources, and the means to identify the resource type." ✅[^ms-handles] | — |
| **File object** | The kernel's record of one open: "an open instance of a file, device, directory, or volume" ✅[^ms-fileobject] | what two duplicated handles share |
| **Access rights** | What may be done through one handle; a program states them when it creates an object or opens an existing one ✅[^ms-kernel-objects] | `GENERIC_READ` |
| **Sharing mode** | What the opener allows *other* opens of the same file to ask for | `FILE_SHARE_READ` |
| **File pointer** | "a 64-bit offset value that specifies the next byte to be read or the location to receive the next byte written" ✅[^ms-file-pointers] | 8 after reading 8 bytes |
| **Pseudo handle** | A fixed value that means "myself"; not an entry in the table ✅[^ms-getcurrentprocess] | `GetCurrentProcess()` returns -1 |
| **IRP** | I/O request packet: the kernel's record of one request sent to a driver | the "cleanup" request of §3.8 |

## 2. Concept architecture

### What lives in which layer

| Layer | Holds | Shared by | Source |
|---|---|---|---|
| **Handle** (table entry, per process) | pointer to the object; the access rights granted; the flags "inheritable" and "protected from close" | nobody: a handle value is private to its process | ✅[^ms-handles] ✅[^ms-kernel-objects] ✅[^ms-sethandleinfo] |
| **File object** (one per open) | the file pointer (`CurrentByteOffset`); flags of the open such as "synchronous I/O", "delete on close", "named pipe"; the access and sharing this open asked for (`SharedRead`, `DeleteAccess` …); the link to an I/O completion port (`CompletionContext`); a pointer to the file system's own record of the file (`FsContext`) | every handle that was duplicated or inherited from the opening handle | ✅[^ms-fileobject] |
| **File** (stream on a volume, or a device, pipe, socket) | the data; which opens exist with which access and sharing; whether a delete is pending | every file object opened on it, in any process | ✅[^ms-creating] ✅[^ms-deletefile] |

### The choices at `CreateFile` that decide handle behaviour

| Parameter | Default or "zero" | Effect |
|---|---|---|
| `dwDesiredAccess` | 0 is allowed: "the application can query certain metadata such as file, directory, or device attributes without accessing that file or device" ✅[^ms-createfile] | the rights stored in the handle; a write through a read-only handle failed with error 5 in the lab ✅[^ms-creating] ✅[^lab] |
| `dwShareMode` | 0: the "file or device cannot be shared and cannot be opened again until the handle to the file or device is closed" ✅[^ms-createfile] | what later opens may ask for: `FILE_SHARE_READ`, `FILE_SHARE_WRITE`, `FILE_SHARE_DELETE` ("Enables subsequent open operations on a file or device to request delete access.") ✅[^ms-createfile] |
| `lpSecurityAttributes.bInheritHandle` | `NULL` or `FALSE`: not inheritable | whether a child process can receive the handle ✅[^ms-inherit] |
| `FILE_FLAG_OVERLAPPED` | not set: synchronous handle | set: "The file or device is being opened or created for asynchronous I/O." ✅[^ms-createfile] Every read and write must then carry an `OVERLAPPED` structure, and the file pointer is not kept (§3.6) |
| `FILE_FLAG_DELETE_ON_CLOSE` | not set | "The file is to be deleted immediately after all of its handles are closed" ✅[^ms-createfile] |
| Return value on failure | — | `INVALID_HANDLE_VALUE` "(not NULL)" ✅[^ms-creating] |

## 3. How it works

### 3.1 Objects and the object manager
In the kernel, "Files, devices, synchronization mechanisms, registry keys, and so on, are all represented as objects". Each object has a header (name, type, location) and a body in the format of its type ✅[^ms-objmgr]. The object manager creates and destroys objects, keeps the namespace of object names, tracks the resources of each process and the access rights for objects, and decides when an object is destroyed ✅[^ms-objmgr]. Windows has three categories of objects: user (windows), GDI (graphics) and kernel; this doc is about kernel objects, the ones `CloseHandle` closes ✅[^ms-categories].

### 3.2 The handle table and handle values
1. "Kernel object handles are process specific." A process gets one by creating the object or by opening an existing one ✅[^ms-kernel-objects].
2. Values are multiples of four: "the bottom two bits of kernel HANDLEs are always zero". The system ignores those two bits, so a program may use them as tag bits ✅[^ont-four].
3. "The per-process limit on kernel handles is 2^24. However, handles are stored in the paged pool, so the actual number of handles you can create is based on available memory." ✅[^ms-kernel-objects]
4. `GetProcessHandleCount` gives the number of open handles of a process ✅[^ms-handlecount].
5. Two handles can be compared without any access right: `CompareObjectHandles` tells whether they "refer to the same underlying kernel object" ✅[^ms-compare]. Comparing the numbers tells nothing.

### 3.3 Opening
Every `CreateFile` that succeeds creates a file object and returns a handle to it ✅[^ms-kernel-objects]. The same function gives "handles to files, console input buffers, console screen buffers, named pipes, serial communication devices, and mailslots" ✅[^ms-proc-inherit]; a socket made by `socket` is a file handle as well (§3.10). A file handle stays associated with the file "until either the process terminates or the handle is closed" ✅[^ms-file-handles].

### 3.4 Access rights belong to the handle
"Kernel object handles include access rights that indicate the actions that can be granted or denied to a process." ✅[^ms-kernel-objects] Because the rights sit in the table entry and not in the object, one object can be reached through handles with different rights: "Handle 1 might have set and wait access to the event, and Handle 2 might have only wait access." ✅[^ms-kernel-objects] `DuplicateHandle` can make a duplicate with fewer rights than the source (`dwDesiredAccess` without `DUPLICATE_SAME_ACCESS`) ✅[^ms-dup].

### 3.5 Sharing is decided at the file, between opens
The rule: when a file is already open, "the system compares the requested access and sharing modes to those specified when the file was opened. If you specify an access or sharing mode that conflicts with the modes specified in the previous call, CreateFile fails." ✅[^ms-creating] Each open states two things: what it wants to do (access) and what it tolerates from others (sharing). A new open succeeds when both sides fit both ways.

| An earlier open has | A later open succeeds only if | In Microsoft's words, for the later open's `dwShareMode` |
|---|---|---|
| read access | the later one shares read | "If this flag is not specified, but the file or device has been opened for read access, the function fails." |
| write access | the later one shares write | the same sentence for write access |
| delete access | the later one shares delete | the same sentence for delete access |
| *not* shared read | the later one does not ask for read access | "Otherwise, no process can open the file or device if it requests read access." |
| *not* shared write | the later one does not ask for write access | the same sentence for write access |
| *not* shared delete | the later one does not ask for delete access | the same sentence for delete access |

All six sentences are in the description of `dwShareMode` ✅[^ms-createfile]. "It does not matter in which order the CreateFile calls are made." ✅[^ms-creating] The failure is `ERROR_SHARING_VIOLATION` ✅[^ms-creating]. The measured matrix is in §4.2 (T6); a real case (log rotation) is in [ntfs-and-io.md](../storage/ntfs-and-io.md).

### 3.6 The file pointer lives in the file object
1. "Each time a file is opened, the system places the file pointer at the beginning of the file, which is offset zero. Each read and write operation advances the file pointer by the number of bytes being read and written." ✅[^ms-file-pointers]
2. "File objects contain the file pointer" ✅[^ms-kernel-objects]. So two opens of one file have two pointers, and two handles to one file object have one: "if you duplicate a file handle, the current file position is always the same for both handles. For file handles to have different file positions, use the CreateFile function to create file handles that share access to the same file." ✅[^ms-dup]
3. On a synchronous handle a read with no `OVERLAPPED` "starts at the current file position"; with an `OVERLAPPED` it "starts at the offset that is specified in the OVERLAPPED structure", and "the system updates the OVERLAPPED offset and the file pointer before ReadFile returns" ✅[^ms-readfile].
4. On a handle opened with `FILE_FLAG_OVERLAPPED`: "The system does not maintain the file pointer on asynchronous handles to files and devices that support file pointers (that is, seeking devices), therefore the file position must be passed to the read and write functions" ✅[^ms-syncasync].

### 3.7 Two handles to one file object: duplication and inheritance
- **`DuplicateHandle`** makes a new handle, in the same or another process, to the object of an existing handle: "The duplicate handle refers to the same object as the original handle. Therefore, any changes to the object are reflected through both handles." ✅[^ms-dup]
- **Inheritance** takes two steps: create the handle as inheritable (`bInheritHandle` in the security attributes, or the flag `HANDLE_FLAG_INHERIT` set later), and "Create the child process using the CreateProcess function, with the bInheritHandles parameter set to TRUE." ✅[^ms-inherit] ✅[^ms-sethandleinfo] The child then "inherits all open handles from the process that started it if the handles were created as inheritable" ✅[^ms-creating].
- "A duplicated or inherited handle is a unique value, but it refers to the same object as the original handle." ✅[^ms-inherit]
- Not every object type can travel this way: files, pipes, events, mutexes, processes, threads, sockets, registry keys and some more can; "All other objects are private to the process that created them" ✅[^ms-inherit].

### 3.8 Closing: two counts, and two messages to the file system
1. "CloseHandle invalidates the specified object handle, decrements the object's handle count, and performs object retention checks. After the last handle to an object is closed, the object is removed from the system." ✅[^ms-close]
2. The kernel keeps **two** counts per object: "In addition to the reference count, the object manager maintains a count of the number of open handles to an object. Each routine that opens a handle increases both the object reference count and the object handle count by one." ✅[^ms-lifecycle] Kernel code can hold a reference without a handle (`ObReferenceObjectByHandle` "receives an object handle and supplies a pointer to the underlying object. It too increases the reference count by one") ✅[^ms-lifecycle]. That is how an operation in progress keeps its object alive while a handle is being closed.
3. A file system hears about the two counts as two requests.

   | Request | Sent when | Meaning |
   |---|---|---|
   | `IRP_MJ_CLEANUP` | "the handle reference count on a file object has reached zero. (In other words, all handles to the file object have been closed.)" ✅[^ms-cleanup] | user code is done with this open |
   | `IRP_MJ_CLOSE` | "the reference count on a file object has reached zero" ✅[^ms-irpclose] | nothing in the system uses the file object any more: free its memory |

   Between the two, "the file object might still be being used": "System components, such as the Cache Manager and the Memory Manager, might hold outstanding references to the file object." ✅[^ms-cleanup]
4. Closing a process or thread handle does not end the process or thread ✅[^ms-close].
5. The flag `HANDLE_FLAG_PROTECT_FROM_CLOSE` makes `CloseHandle` leave the handle open ✅[^ms-sethandleinfo].

### 3.9 Deleting a file that is open
1. `DeleteFile` needs delete access, so it "fails if an application attempts to delete a file that has other handles open for normal I/O or as a memory-mapped file (FILE_SHARE_DELETE must have been specified when other handles were opened)" ✅[^ms-deletefile].
2. **Classic delete:** the function "marks a file for deletion on close. Therefore, the file deletion does not occur until the last handle to the file is closed. Subsequent calls to CreateFile to open the file fail with ERROR_ACCESS_DENIED." ✅[^ms-deletefile]
3. **POSIX delete:** "The use of POSIX delete causes the file to be deleted while handles remain open. Subsequent calls to CreateFile to open the file fail with ERROR_FILE_NOT_FOUND." ✅[^ms-deletefile] At the driver level this is the flag `FILE_DISPOSITION_POSIX_SEMANTICS`: "the link is removed from the visible namespace as soon as the POSIX delete handle has been closed, but the file's data streams remain accessible by other existing handles until the last handle has been closed" ✅[^ms-disposition]. Which of the two a plain `DeleteFile` used on the lab machine is in §4.2 (T7).

### 3.10 Other numbers that are, or are not, kernel handles
| Number | What it is | Rule |
|---|---|---|
| Pseudo handle | "a special constant, currently (HANDLE)-1, that is interpreted as the current process handle"; "Calling the CloseHandle function with a pseudo handle has no effect"; "Pseudo handles are not inherited by child processes" ✅[^ms-getcurrentprocess] | to give another process a handle to yourself, duplicate the pseudo handle into a real one ✅[^ms-getcurrentprocess] |
| `SOCKET` | "A socket handle can optionally be a file handle in Windows Sockets 2", usable with `ReadFile` and `WriteFile` ✅[^ms-socket] | "A socket handle should not be used with the DuplicateHandle function"; Winsock offers `WSADuplicateSocket` for that ✅[^ms-socket] |
| C runtime file descriptor (`int fd`) | a small integer of the C library that maps to a handle: `_open_osfhandle` "associates this file descriptor with the operating system file handle", and `_get_osfhandle` goes the other way ✅[^ms-open-osf] ✅[^ms-get-osf] | a second table inside the process, on top of the kernel's |
| Window, menu, bitmap handles | user and GDI objects, a different category ✅[^ms-categories] | not closed with `CloseHandle` |

## 4. Worked examples

### 4.1 One file, three handles, step by step
A file holds the 26 letters `A` to `Z`. This is test T4 of the lab, with the values it printed ✅[^lab].

| # | Call | File object 1 | File object 2 |
|---|---|---|---|
| 1 | `h1 = CreateFile(read)` | created, pointer 0 | — |
| 2 | read 5 bytes through `h1` | pointer 5 | — |
| 3 | `dup = DuplicateHandle(h1)` | now two handles, pointer still 5 | — |
| 4 | read 3 bytes through `dup` | pointer 8, also when asked through `h1` | — |
| 5 | `h2 = CreateFile(read)` | pointer 8 | created, pointer 0 |
| 6 | read 2 bytes through `h2` | pointer 8 | pointer 2 |
| 7 | `CloseHandle(h1)` | one handle left (`dup`); the object lives on | — |
| 8 | read 4 bytes through `dup` | pointer 12 | — |

**Is it the same file?** A second program (the fix-up lab) asked `GetFileInformationByHandle` through each handle; the values were the same in three runs ✅[^lab-fix].

| Handle | Volume serial number | File index | Links |
|---|---|---|---|
| file A, first open | `02427B37` | `00AB00000000FC07` | 1 |
| file A, duplicate handle | `02427B37` | `00AB00000000FC07` | 1 |
| file A, second open | `02427B37` | `00AB00000000FC07` | 1 |
| file B | `02427B37` | `023500000000FCD0` | 1 |
| file A, opened through a second name (a hard link made with `CreateHardLink`) | `02427B37` | `00AB00000000FC07` | 2 |

The identifier and the volume serial number "uniquely identify a file on a single computer" ✅[^ms-byhandle]. So this pair answers "is it the same **file**?" across handles, opens and names. It does not answer "is it the same **file object**?": the duplicate and the second open give the same pair, yet only the duplicate shares the pointer (rows 3 to 6 above). That question is for `CompareObjectHandles`.

### 4.2 The lab: eleven tests on Windows 11
`HandleLab.cs` is one C# file that calls the Win32 functions directly. It ran three times on Windows 11 Pro 10.0.26300 x64; its temporary files were on an NTFS volume ✅[^lab]. The three runs agree except where the table says so.

| Test | What it does | Result |
|---|---|---|
| T1 | creates 8 events; closes the 3rd and the 6th; creates 2 more | values `0x318`, `0x31C`, … `0x334`: steps of 4. The two new handles got the two closed values, the one closed last first (`0x32C`, then `0x320`). `SetEvent` on the first handle with its two lowest bits set (`0x31B`) worked |
| T2 | pseudo handles | `GetCurrentProcess()` is -1, `GetCurrentThread()` is -2. `CloseHandle` on the pseudo handle returned true and did nothing. Its duplicate was a real handle to an object of type `Process`, and `CompareObjectHandles(pseudo, real)` was true |
| T3 | closes a handle twice; closes a number that is no handle; closes a protected handle | second close: false, error 6 (`ERROR_INVALID_HANDLE`). Made-up value: false, error 6. Handle with `HANDLE_FLAG_PROTECT_FROM_CLOSE`: false, error 6, and the handle stayed usable; after clearing the flag the close succeeded |
| T4 | §4.1 | the pointer through `h1` was 5, then 8 after a read through `dup`; `h2` started at 0. `CompareObjectHandles(h1, dup)` true, `(h1, h2)` false. After `CloseHandle(h1)`, `dup` read on ("IJKL") |
| T5 | writes through a read-only handle; duplicates a read-write handle with read access only | both writes failed with error 5 (`ERROR_ACCESS_DENIED`); the write through the original succeeded; the two handles were the same object |
| T6 | the sharing matrix | table below |
| T7 | deletes an open file | without `FILE_SHARE_DELETE` on the open handle: `DeleteFile` failed with error 32. With it: `DeleteFile` succeeded, and at once the name was gone (`GetFileAttributes` and a new `CreateFile` failed with error 2, `ERROR_FILE_NOT_FOUND`), while the handle opened before still read the content ("still here") |
| T8 | starts a child process with two handle values, one inheritable | with `bInheritHandles` true, the inheritable value (`0x338`) was a file handle in the child **with the same number**, and the child's read of 4 bytes moved the parent's file pointer to 4. The other value was not a handle of the file in the child. With `bInheritHandles` false, neither was |
| T9 | counts handles | 198 before (192 in runs 2 and 3), 1,198 with 1,000 events open, 198 after closing them |
| T10 | asks the kernel for the type of the object behind 11 handles | table below |
| T11 | file pointer with and without `FILE_FLAG_OVERLAPPED` | synchronous handle: pointer 4, then 8 after two reads; a read with an `OVERLAPPED` offset of 20 returned "UVW" and left the pointer at 23. Overlapped handle: a read without an `OVERLAPPED` failed with error 87; a read at offset 5 returned "FGH" (pending, error 997), and the pointer reported for the handle was 0 |

**T6: a second open while a first handle is open** (ok, or error 32 `ERROR_SHARING_VIOLATION`) ✅[^lab].

| First open: access, sharing | read, share R | read, share R+W | write, share R | write, share R+W |
|---|---|---|---|---|
| read, share R | ok | ok | 32 | 32 |
| read, share W | 32 | 32 | ok | ok |
| read, share R+W | ok | ok | ok | ok |
| write, share R | 32 | ok | 32 | 32 |
| write, share R+W | 32 | ok | 32 | ok |
| read+write, share none | 32 | 32 | 32 | 32 |

Every cell follows from the six rules of §3.5. Example, row 4, column 1: the first open has write access, and the second does not share write, so the second fails.

**T10: one object type for everything file-like** ✅[^lab].

| Handle to | Kernel object type | `GetFileType` | Kernel name |
|---|---|---|---|
| a disk file | `File` | 1 (disk) | `\Device\HarddiskVolume3\…\handle-lab-11412-t10.txt` |
| a directory | `File` | 1 | `\Device\HarddiskVolume3\…\Temp` |
| the `NUL` device | `File` | 2 (character) | `\Device\Null` |
| an anonymous pipe | `File` | 3 (pipe) | not asked |
| a TCP socket | `File` | 3 | `\Device\Afd` |
| an event | `Event` | 0 | — |
| a mutex | `Mutant` | 0 | — |
| a semaphore | `Semaphore` | 0 | — |
| a file mapping | `Section` | 0 | — |
| an I/O completion port | `IoCompletion` | 0 | — |
| a thread | `Thread` | 0 | — |

Two things T8 showed beyond the plan. In runs 2 and 3 the number of the handle that was *not* inherited did name an object in the child: an `EtwRegistration` object in one case, an `Event` in another, objects the child had created for itself. A handle number carried into another process is not just invalid there; it can be a valid handle to something unrelated. And the delete in T7 is the POSIX kind of §3.9: the name disappeared while a handle was open.

One line of this program's output is not used: the "file identity" numbers printed by T4 are wrong, because the program declared the structure for `GetFileInformationByHandle` with a wrong layout. The fix-up lab measured them again with the right layout; its values are in §4.1.

## 5. Reference & invariants

### Where each property lives

| Property | Layer | Consequence |
|---|---|---|
| The number itself | process | meaningless in another process ✅[^ms-kernel-objects] |
| Access rights | handle | a duplicate can have fewer ✅[^ms-dup] |
| Inheritable, protected from close | handle | set per handle with `SetHandleInformation` ✅[^ms-sethandleinfo] |
| File pointer | file object | shared by duplicates and inherited handles ✅[^ms-dup] |
| Synchronous or overlapped | file object | fixed at open ✅[^ms-createfile] |
| Completion port association | file object | shared by duplicates ✅[^ms-fileobject] |
| Sharing conflicts | file | across all opens in all processes ✅[^ms-creating] |
| Delete pending | file | name and data go when the last handle closes (classic) ✅[^ms-deletefile] |

### Invariants
- One successful `CreateFile`, one new file object ✅[^ms-kernel-objects].
- Two handles reach one file object only through duplication or inheritance ✅[^ms-kernel-objects].
- A file object's cleanup is sent when its last handle closes; its close is sent when its last reference goes ✅[^ms-cleanup] ✅[^ms-irpclose].
- A kernel handle value is a multiple of four ✅[^ont-four].
- `CreateFile` fails with `INVALID_HANDLE_VALUE`, not with `NULL` ✅[^ms-creating].

## 6. Trade-offs, pitfalls & misconceptions

| Case | What happens | Why |
|---|---|---|
| `if (h == NULL)` after `CreateFile` | the failure is missed | the failure value is `INVALID_HANDLE_VALUE` ✅[^ms-creating] |
| Closing a handle twice | under a debugger an exception; without one, error 6, or worse: the value may have been given to a new object in between, and the second close closes that one | a closed value was handed out again by the very next create (T1); `CloseHandle` "will throw an exception if it receives either a handle value that is not valid or a pseudo-handle value" when a debugger is attached ✅[^ms-close] ✅[^lab] |
| Two threads, or a parent and a child, read "the same file" through one file object | they move each other's position: the child's read moved the parent's pointer (T8) | one file object, one pointer (§3.6) ✅[^lab] |
| A child process keeps a file or a pipe end open | the parent cannot delete the file, or a pipe never reports end-of-file | the child inherited every inheritable handle (§3.7) |
| Passing a handle number to another process | the number means nothing there, or names an unrelated object (an `Event`, an `EtwRegistration` in T8) | handles are per process; use duplication or inheritance ✅[^ms-kernel-objects] ✅[^lab] |
| `DuplicateHandle` on a socket | can fail | "there is no way for the destination process to import the socket handle"; use `WSADuplicateSocket` ✅[^ms-socket] |
| "The file is deleted, so the disk space is free" | not while a handle is open: the open handle still read the content after the delete (T7) | data stays until the last handle closes, in both delete styles (§3.9) ✅[^lab] |
| A handle count that only grows | a leak: every object behind those handles stays alive | "An object remains in memory as long as at least one object handle exists." ✅[^ms-kernel-objects] |
| Comparing two handle values to see whether they are the same object | wrong | duplicates have different values for one object (`0x338` and `0x33C` in T4); use `CompareObjectHandles` ✅[^ms-compare] ✅[^lab] |

### Compared with Unix file descriptors
The Unix column was measured with a small C program (`fd-lab.c`) on macOS 26.1 and on Linux 7.2; both printed the same lines apart from device and inode numbers ✅[^lab-unix]. The quotes are from the Linux manual pages.

| Windows | Unix | Same or different | Measured on Unix |
|---|---|---|---|
| handle (per process) | file descriptor | same idea; Windows uses one handle space for every kernel object type | three opens gave 3, 4, 5 ✅[^lab-unix] |
| which number a new handle gets: not documented; the lab saw a closed value given out again (§4.2, T1) | "the lowest-numbered file descriptor not currently open for the process" ✅[^man-open] | Unix promises a rule, Windows does not | closed 4; the next open gave 4 ✅[^lab-unix] |
| file object | open file description: it "records the file offset and the file status flags" ✅[^man-open] | same | a second `open` of the same file started at offset 0 while the first was at 8 ✅[^lab-unix] |
| `DuplicateHandle` | `dup`, `dup2`: the two descriptors "share file offset and file status flags" ✅[^man-dup] | same sharing of the offset | 3 bytes read through the copy moved the original's offset from 5 to 8; after the original was closed the copy read on from 8 ✅[^lab-unix] |
| inheritance by a child, opt-in per handle | a child made by `fork` "inherits copies of the parent's set of open file descriptors" ✅[^man-fork]; a new descriptor is "set to remain open across an execve(2)" unless `O_CLOEXEC` is given ✅[^man-open] | opposite default | the child read 4 bytes and the parent's offset went from 0 to 4; the close-on-exec flag read 0 after `open`, 1 with `O_CLOEXEC` ✅[^lab-unix] |
| sharing mode at open | none | Windows only | `open` for read and write, for write only and for read only, all at once, all succeeded ✅[^lab-unix] |
| delete with open handles: the classic delete keeps the name, the POSIX delete removes it (§3.9) | `unlink` removes the name; "the file will remain in existence until the last file descriptor referring to it is closed" ✅[^man-unlink] | POSIX delete behaves like `unlink` | `unlink` returned 0; the path was gone at once (error "No such file or directory"); the open descriptor still read the first 10 bytes and reported a link count of 0 ✅[^lab-unix] |
| file identity: volume serial number and file index (§4.1) | device number and inode number from `fstat` | same idea | the same pair through two separate opens ✅[^lab-unix] |

### What this doc does not show
- The handle table's real data structure in the kernel: only its documented behaviour.
- Named kernel objects and the object namespace, security descriptors and access checks.
- File systems other than NTFS, and Windows versions other than the lab's: the delete behaviour of §4.2 (T7) in particular may differ.

### Takeaways
- Ask "which layer?" first: the handle, the file object, or the file. Most handle bugs are a property looked for in the wrong layer.
- Open twice when you need two positions; duplicate when you need one object in two places.
- Mark as inheritable only what a child must get.
- Close exactly once, and never reuse a variable that held a closed handle.

## References
- [Handles and objects](https://learn.microsoft.com/en-us/windows/win32/sysinfo/handles-and-objects) — Microsoft Learn, living. Rank 1. Backs: what an object and a handle are; the handle table entry. [^ms-handles]
- [Kernel Objects](https://learn.microsoft.com/en-us/windows/win32/sysinfo/kernel-objects) — Microsoft Learn, living. Rank 1. Backs: handles are per process; the 2^24 limit; rights per handle; one file object per `CreateFile`; sharing a file object only by duplication or inheritance; object lifetime. [^ms-kernel-objects]
- [Object Categories](https://learn.microsoft.com/en-us/windows/win32/sysinfo/object-categories) — Microsoft Learn, living. Rank 1. Backs: user, GDI and kernel objects. [^ms-categories]
- [Handle Inheritance](https://learn.microsoft.com/en-us/windows/win32/sysinfo/handle-inheritance) — Microsoft Learn, living. Rank 1. Backs: the two steps of inheritance; a duplicated or inherited handle is a new value for the same object; which object types can be inherited. [^ms-inherit]
- [Inheritance (Processes and Threads)](https://learn.microsoft.com/en-us/windows/win32/procthread/inheritance) — Microsoft Learn, living. Rank 1. Backs: what `CreateFile` handles cover; what a child can inherit. [^ms-proc-inherit]
- [File Handles](https://learn.microsoft.com/en-us/windows/win32/fileio/file-handles) — Microsoft Learn, living. Rank 1. Backs: how long a file handle lasts. [^ms-file-handles]
- [Creating and Opening Files](https://learn.microsoft.com/en-us/windows/win32/fileio/creating-and-opening-files) — Microsoft Learn, living. Rank 1. Backs: access and sharing modes, the comparison rule and its table, `INVALID_HANDLE_VALUE`, `ERROR_SHARING_VIOLATION`. [^ms-creating]
- [CreateFileW function (fileapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew) — Microsoft Learn, living. Rank 1. Backs: `dwShareMode` 0, `FILE_SHARE_DELETE`, `FILE_FLAG_OVERLAPPED`, `FILE_FLAG_DELETE_ON_CLOSE`. [^ms-createfile]
- [File Pointers](https://learn.microsoft.com/en-us/windows/win32/fileio/file-pointers) — Microsoft Learn, living. Rank 1. Backs: the 64-bit offset and how it moves. [^ms-file-pointers]
- [ReadFile function (fileapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-readfile) — Microsoft Learn, living. Rank 1. Backs: where a read starts with and without an `OVERLAPPED` on a synchronous handle. [^ms-readfile]
- [Synchronous and Asynchronous I/O](https://learn.microsoft.com/en-us/windows/win32/fileio/synchronous-and-asynchronous-i-o) — Microsoft Learn, living. Rank 1. Backs: no file pointer is kept on asynchronous handles. [^ms-syncasync]
- [DuplicateHandle function (handleapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/handleapi/nf-handleapi-duplicatehandle) — Microsoft Learn, living. Rank 1. Backs: a duplicate refers to the same object and shares the file position; access of the duplicate. [^ms-dup]
- [CloseHandle function (handleapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/handleapi/nf-handleapi-closehandle) — Microsoft Learn, living. Rank 1. Backs: what closing does; the exception under a debugger; process and thread handles. [^ms-close]
- [SetHandleInformation function (handleapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/handleapi/nf-handleapi-sethandleinformation) — Microsoft Learn, living. Rank 1. Backs: the two handle flags. [^ms-sethandleinfo]
- [CompareObjectHandles function (handleapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/handleapi/nf-handleapi-compareobjecthandles) — Microsoft Learn, living. Rank 1. Backs: comparing two handles for the same object. [^ms-compare]
- [GetProcessHandleCount function (processthreadsapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getprocesshandlecount) — Microsoft Learn, living. Rank 1. Backs: the handle count of a process. [^ms-handlecount]
- [GetCurrentProcess function (processthreadsapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getcurrentprocess) — Microsoft Learn, living. Rank 1. Backs: pseudo handles. [^ms-getcurrentprocess]
- [DeleteFileW function (fileapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-deletefilew) — Microsoft Learn, living. Rank 1. Backs: delete needs `FILE_SHARE_DELETE` on other handles; delete on close; POSIX delete. [^ms-deletefile]
- [Socket Handles](https://learn.microsoft.com/en-us/windows/win32/winsock/socket-handles-2) — Microsoft Learn, living. Rank 1. Backs: a socket handle as a file handle; not with `DuplicateHandle`. [^ms-socket]
- [_get_osfhandle](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/get-osfhandle) — Microsoft Learn (C runtime), living. Rank 1. Backs: from a C descriptor to a handle. [^ms-get-osf]
- [_open_osfhandle](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/open-osfhandle) — Microsoft Learn (C runtime), living. Rank 1. Backs: from a handle to a C descriptor. [^ms-open-osf]
- [Windows Kernel-Mode Object Manager](https://learn.microsoft.com/en-us/windows-hardware/drivers/kernel/windows-kernel-mode-object-manager) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: header and body of an object; the object manager's tasks. [^ms-objmgr]
- [Life Cycle of an Object](https://learn.microsoft.com/en-us/windows-hardware/drivers/kernel/life-cycle-of-an-object) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: reference count and handle count; references by pointer. [^ms-lifecycle]
- [FILE_OBJECT (wdm.h)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/wdm/ns-wdm-_file_object) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: what a file object represents and its fields. [^ms-fileobject]
- [IRP_MJ_CLEANUP (FS and FS Filters)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ifs/irp-mj-cleanup) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: sent when the last handle closes; the file object can still be in use. [^ms-cleanup]
- [IRP_MJ_CLOSE (FS and Filter Drivers)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ifs/irp-mj-close) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: sent when the last reference goes. [^ms-irpclose]
- [_FILE_DISPOSITION_INFORMATION_EX (ntddk.h)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/ntddk/ns-ntddk-_file_disposition_information_ex) — Microsoft Learn (Windows drivers), living. Rank 1. Backs: the POSIX delete flag and what it changes. [^ms-disposition]
- [BY_HANDLE_FILE_INFORMATION (fileapi.h)](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/ns-fileapi-by_handle_file_information) — Microsoft Learn, living. Rank 1. Backs: the file index and the volume serial number identify a file on one computer. [^ms-byhandle]
- [open(2) - Linux manual page](https://man7.org/linux/man-pages/man2/open.2.html) — Linux man-pages project, living. Rank 1. Backs: the lowest free descriptor number; the open file description holds the offset; a new descriptor stays open across `execve` by default. [^man-open]
- [dup(2) - Linux manual page](https://man7.org/linux/man-pages/man2/dup.2.html) — Linux man-pages project, living. Rank 1. Backs: duplicated descriptors share the offset. [^man-dup]
- [fork(2) - Linux manual page](https://man7.org/linux/man-pages/man2/fork.2.html) — Linux man-pages project, living. Rank 1. Backs: a child gets copies of the parent's descriptors. [^man-fork]
- [unlink(2) - Linux manual page](https://man7.org/linux/man-pages/man2/unlink.2.html) — Linux man-pages project, living. Rank 1. Backs: an unlinked file stays until the last descriptor closes. [^man-unlink]
- Lab [`research/windows/handles-and-critical-sections-lab-windows/`](../../../research/windows/handles-and-critical-sections-lab-windows/README.md): `HandleLab.cs` and `handle-output-1.txt` to `handle-output-3.txt` (the program's source and the source list are also in [`research/windows/handles-and-critical-sections-2026-12-21/`](../../../research/windows/handles-and-critical-sections-2026-12-21/README.md)); Windows 11 Pro 10.0.26300 x64, NTFS, .NET Framework C# compiler 14.8, three runs, 2026-12-21. Rank 1 (primary measurement). Backs: §4 and the measured rows of §2 and §6. [^lab]
- Lab [`research/windows/fixup-lab-windows/`](../../../research/windows/fixup-lab-windows/README.md): `FixupLab.cs`, test T1, and `fixup-output-1.txt` to `fixup-output-3.txt`; Windows 11 Pro 10.0.26300 x64, NTFS, three runs, 2026-12-21. Rank 1 (primary measurement). Backs: the file identity table of §4.1. [^lab-fix]
- Lab [`research/windows/handles-and-critical-sections-2026-12-21/unix/`](../../../research/windows/handles-and-critical-sections-2026-12-21/README.md): `fd-lab.c`, `macos-output.txt` (macOS 26.1 arm64, Apple clang 17) and `linux-output.txt` (Linux 7.2 arm64, Debian 12, gcc 12.2, in Docker), 2026-12-21. Rank 1 (primary measurement). Backs: the "Measured on Unix" column of §6. [^lab-unix]
- [Why are kernel HANDLEs always a multiple of four?](https://devblogs.microsoft.com/oldnewthing/20050121-00/?p=36633) — Raymond Chen, The Old New Thing (Microsoft developer blog), 2005. Rank 4. Backs: the two low bits of a kernel handle. [^ont-four]

## Related
- [processes-threads-and-handles.md](processes-threads-and-handles.md) — processes, threads and job objects; the short view of handles.
- [../storage/ntfs-and-io.md](../storage/ntfs-and-io.md) — the file system and the I/O path under a file handle; the log rotation case of sharing.
- [../io-completion-ports-deep-dive.md](../io-completion-ports-deep-dive.md) — what an overlapped file handle is attached to.
- [critical-sections-deep-dive.md](critical-sections-deep-dive.md) — the lock that has no handle.
