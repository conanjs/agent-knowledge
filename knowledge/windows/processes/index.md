---
schema: topic-index/v1
kind: subtopic
topic: windows/processes
last-updated: 2026-12-21
---

# Windows processes and scheduling

Processes, threads, handles and job objects (and why there is no fork), and the 0–31 priority scheduler with priority classes, base and dynamic priorities and boosts. Not covered: fibers and user-mode scheduling in depth.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [processes-threads-and-handles.md](processes-threads-and-handles.md) | concept | A Windows **process** is a container of resources — virtual address space, code, open **handles** to kernel objects, a security context (access token), a process ID, environment, priority class and working-set limits — with at least one **thread**; threads are what the scheduler runs | verified |
| [scheduling-and-priorities.md](scheduling-and-priorities.md) | concept | Windows schedules **threads**, not processes, by a priority from 0 to 31 (0 is reserved for the zero-page thread) | verified |
| [handles-and-file-objects-deep-dive.md](handles-and-file-objects-deep-dive.md) | deep-dive | What a file handle is, in three layers: the handle (per process: object pointer, rights, flags), the file object (per open: file pointer, sharing, flags) and the file; the handle table and handle values; sharing modes as a rule and a measured matrix; duplication and inheritance; what closing sends to the file system; classic and POSIX delete; pseudo handles, sockets and C descriptors; eleven tests measured on Windows 11 | verified |
| [critical-sections-deep-dive.md](critical-sections-deep-dive.md) | deep-dive | `CRITICAL_SECTION` in full: a lock in the process's own memory with no handle; the fields and how `LockCount` encodes locked, woken and waiters; the free path, recursion, spinning and sleeping; no order, no time-out, no abandoned-owner detection; next to a mutex and an SRW lock; a code walk through ReactOS; eight tests measured on Windows 11 (about 19 ns per uncontended pair against 375 ns for a mutex) | verified |

## References
- [Win32 apps documentation](https://learn.microsoft.com/en-us/windows/win32/) — Microsoft Learn, living. Backs: topic scope.

## Related
- `windows/learning-path.md` — where this subtopic sits in the learning order.
- `linux/` — the Linux counterpart of each Windows mechanism.
