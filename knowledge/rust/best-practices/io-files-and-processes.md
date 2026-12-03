---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Rust 1.100.0, edition 2024, std on Linux aarch64 (lab of 2026-12-01)", "Linux file systems with POSIX rename; the lab ran on overlay in a virtual machine", "RB-I7 crash test of 2026-12-02: x86-64, Rust 1.100.0, ext4 with default mount options in a QEMU guest (Ubuntu kernel 6.8.0-151)", "RB-I7 on Windows 11 x64 native (Smart App Control off), 2026-12-02: Rust 1.100.0 x86_64-pc-windows-msvc on NTFS"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [rust, best-practices, io, windows, ntfs, stdout, bufwriter, bufreader, fsync, durability, rename, atomic-write, create_new, toctou, io-copy, copy_file_range, command, exit-status, zombie]
derived-from: [rust/best-practices/best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Rust best practices: files, I/O and processes

## Summary
**TL;DR:** Eleven practices for standard streams, files and child processes, each tied to a system-call count or an observed failure. Printing 100,000 lines with `println!` made 100,000 `write` calls even into a pipe, and a `BufWriter` made 193 ✅[^lab]; dropping a `BufWriter` lost a "disk full" error that `flush()` reported ✅[^lab]. Overwriting a file in place let 18,930 of 22,909 concurrent reads see a torn file, and a temporary file plus `rename` let none ✅[^lab]. `flush()` on a `File` does nothing ✅[^file]; only `sync_all` and `sync_data` reach the disk.
**Use this when:** you write a command-line tool that prints a lot, read or write files in loops, need a file to survive a crash or a concurrent reader, create lock files, or run child processes.
**Not this doc:** a full command-line tool with `BrokenPipe` handling → `rust/project-structure/build-a-command-line-tool.md`; `Path`, `OsString` and UTF-8 → `rust/collections/strings-and-utf-8.md`; user-supplied paths and shell injection → [untrusted-input-and-secrets.md](untrusted-input-and-secrets.md); page cache and `fsync` in the kernel → `linux/`; the lab → [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.2.

## Scope
Eleven practices, `RB-I1` to `RB-I11`, for std I/O on Rust 1.100.0 on Linux ✅[^lab]. Counts of system calls come from `/proc/self/io` and `strace -c` and do not depend on load; times are single runs on an `overlay` file system inside a virtual machine, so only their ratio matters ✅[^lab]. Windows behaviour of `rename` differs ✅[^rename]; `RB-I7` was also run natively on Windows (NTFS), and its Lookup notes give the result ✅[^win].

How to read **Applies**: `always` (use by default), `hot path` (many small operations in a loop or per request), `large data` (files of megabytes and more), `durability` (only where data must survive a crash).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| System call | A request to the kernel, such as `read`, `write` or `fsync` | Ringing the front desk |
| Page cache | Kernel memory holding file data before it reaches the disk | A notepad you copy into the ledger later |
| Atomic replace | Readers see either the old file or the new one, never a mix | Swapping a whole sign instead of repainting it letter by letter |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-I1` | `println!` or `writeln!(stdout.lock(), …)` per line for thousands of lines | Wrap the locked handle in `BufWriter` | hot path | 100,000 lines: 100,000 `write` calls to a file and to a pipe, 193 with `BufWriter`; 113 against 5.1 ms to a file ✅[^lab] |
| `RB-I2` | A `BufWriter` left to be dropped at the end of a scope | Call `flush()` (or `into_inner()`) and handle its error | always | On a full device `write_all` returned `Ok`, drop lost the error, `flush` returned `StorageFull` ✅[^lab]; errors while dropping are ignored ✅[^bufwriter] |
| `RB-I3` | Byte-by-byte or line-by-line reads straight from a `File` or socket | Wrap it in `BufReader` | hot path | 1 MiB by bytes: 1,048,581 against 133 `read` calls ✅[^lab] |
| `RB-I4` | A whole file read through `BufReader` plus `read_to_end` | `fs::read` or `fs::read_to_string` | always | One exact allocation and 6 counted reads; `BufReader` added an 8 KiB buffer and saved no reads ✅[^lab] |
| `RB-I5` | `writeln!(file, "…{x}…")` on an unbuffered `File` | Write through `BufWriter`, or build the line first | hot path | 200 lines: 600 `write` calls for the records, one per piece of the format string (601 under `strace`, with the program's final `println!`) ✅[^lab] |
| `RB-I6` | `file.flush()` used to make data safe | `sync_data()` or `sync_all()` where a crash must not lose data; nothing where it may | durability | `flush`: no `fsync`; `sync_all`: one `fsync` each, 246 ms for 200 against 0.6 ms ✅[^lab]; `File::flush` is a no-op ✅[^file] |
| `RB-I7` | `fs::write(path, data)` on a file others read, or that must not be half-written | Write a temporary file in the same folder (one name per writer), sync it, `rename` it over the target | always | 18,930 of 22,909 reads torn in place, 0 of 20,328 with `rename` ✅[^lab]; `rename` replaces atomically on Linux ✅[^man-rename]; a killed VM: the full recipe intact 15 of 15 times, `rename` without the syncs torn once and rolled back 6 times ✅[^x64]; natively on Windows (NTFS): 0 torn reads with `rename` in three runs, and the folder sync needs a folder handle opened with `FILE_FLAG_BACKUP_SEMANTICS` and write access ✅[^win] |
| `RB-I8` | `if !path.exists() { File::create(path) }` | `OpenOptions::new().write(true).create_new(true)` | always | 2,627 of 5,000 races had two winners, 0 with `create_new` ✅[^lab]; the check and the creation are one atomic step ✅[^create-new] |
| `RB-I9` | A hand-written read/write loop that copies a file or socket | `io::copy` | large data | 64 MiB: 2 `copy_file_range` calls against 16,390 `read` and `write` calls ✅[^lab] ✅[^io-copy] |
| `RB-I10` | `Command::status()?` or `output()?` treated as success | Check `status.success()` (or `code()`) as well | always | `false` returned `Ok` with `success() == false` ✅[^lab]; `Ok` is returned when the child runs and fails ✅[^command] |
| `RB-I11` | A `Child` from `spawn()` dropped without `wait()` | `wait()` (or `try_wait` in a loop, or `output()`) on every child | always | The dropped child stayed a zombie (`Z`) ✅[^lab]; `Child` has no `Drop` ✅[^child] |

## Lookup notes
### `RB-I1` Buffer stdout; locking alone is not enough
**Prefer:**
```rust
use std::io::{self, BufWriter, Write};
let mut out = BufWriter::new(io::stdout().lock());
for row in rows { writeln!(out, "{row}")?; }
out.flush()?;
```
**Why:** stdout is line-buffered when it is a terminal ✅[^stdout]; in the lab it stayed line-buffered for a file and a pipe too, so every line was one `write` call ✅[^lab]. Locking once did not reduce the system calls ✅[^lab]; the Performance Book notes that `println!` locks stdout on every call and recommends locking and buffering together ✅[^perf-io]. **Evidence:** `println!` 100,000 calls (113 ms to a file, 28 ms to a pipe); `lock()` plus `writeln!` 100,000; `BufWriter` 193 (5.1 ms and 3.4 ms) ✅[^lab]. **Exceptions:** interactive output that must appear line by line; then flush at the prompt. Handling `BrokenPipe` when the reader goes away: `rust/project-structure/build-a-command-line-tool.md`.

### `RB-I2` Flush a `BufWriter` yourself
**Why:** dropping a `BufWriter` tries to flush, but errors during the drop are ignored ✅[^bufwriter]. **Evidence:** on `/dev/full`, `write_all` returned `Ok(())` (the data sat in the buffer), dropping reported nothing, `flush()` returned `Err(StorageFull)` and `into_inner()` returned the same error ✅[^lab]. **Check it:** write to `/dev/full` in a test and expect an error.

### `RB-I3` and `RB-I4` Buffer small reads, not whole-file reads
**Prefer:** `BufReader::new(file).lines()` for line or byte processing; `fs::read_to_string(path)?` for the whole file.
**Why:** each unbuffered `read` is a system call ✅[^bufreader]. A whole-file read already makes large calls, so a buffer in front only adds memory ✅[^lab]. **Evidence:** 1 MiB byte by byte: 1,048,581 calls and 270 to 296 ms without a buffer, 133 calls and about 3 ms with one; `fs::read`: one exact 1,048,576-byte allocation; a reader that hides the file size needed 16 reallocations ✅[^lab]. The exact first allocation is measured, not documented ✅[^fsread].

### `RB-I5` One `writeln!` is several writes on an unbuffered `File`
**Why:** a format string is written piece by piece, and a bare `File` sends each piece to the kernel ✅[^lab]. **Evidence:** `writeln!(f, "record {i}")` 200 times: 601 `write` calls under `strace`, 600 for the records and one for the program's final `println!` ✅[^lab].

### `RB-I6` `flush` is not `fsync`
**Prefer:** `file.sync_data()?` after the last write of a record that must survive a crash; `sync_all()` when metadata such as the length matters too.
**Why:** a `File` has no buffer of its own, so `flush` is a no-op on Unix and Windows ✅[^file]; `fsync` and `fdatasync` push the page cache to the device ✅[^man-fsync]. **Evidence:** 200 records: `flush` 0.6 ms and no sync call; `sync_data` 200 `fdatasync` in 406 ms; `sync_all` 200 `fsync` in 246 ms ✅[^lab]. **Exceptions:** caches, temporary files and data that can be rebuilt need no sync; the cost is one device round trip per call.

### `RB-I7` Replace files atomically
**Prefer:**
```rust
let tmp = dir.join(format!(".config.toml.{}.tmp", std::process::id())); // same folder; one name per writer
fs::write(&tmp, bytes)?;
File::open(&tmp)?.sync_all()?;                   // only where crashes matter
fs::rename(&tmp, dir.join("config.toml"))?;      // readers see old or new
File::open(dir)?.sync_all()?;                    // makes the rename itself durable
```
**Why:** `fs::write` truncates and then writes, so a reader in between sees an empty or partial file ✅[^lab]. `rename` over an existing file is atomic on Linux ✅[^man-rename], and the new directory entry is durable only after an `fsync` of the directory ✅[^man-fsync]. **Evidence:** 2,000 updates of a 64 KiB file with a reader in a loop: 18,930 of 22,909 reads torn in place; 0 of 20,328 with `rename` ✅[^lab]. The crash part (the two `sync_all` lines) was not tested by cutting power; it was tested on x86-64 by killing a whole QEMU virtual machine while the writer ran, 15 times per form, then booting it again (ext4 with its defaults): the recipe came back intact every time, at the last version it had reported synced or the one after; `rename` without the two `sync_all` calls came back torn once (65,536 zero bytes) and at version 0, every update lost, 6 times; writing in place came back torn (empty or zero-filled) 6 times and at version 0 the other 9 ✅[^x64]. ext4 commits its journal at least every 5 s and, with `auto_da_alloc` on by default, forces a renamed file's data out before the rename commits ✅[^ext4], which fits plain `rename` being torn only once; only the `sync_all` calls made "saved" mean saved. The kill ends the guest's kernel and loses its page cache, as a kernel panic or a hard reset would; the disk image is a file on a host that keeps running, so whatever QEMU had already written to it survives, and a disk that loses its own volatile write cache in a power cut was not modelled. Stopping a WSL 2 distribution with `wsl --terminate` is no substitute: the kernel log showed a clean unmount, and the results matched a killed process ✅[^x64]. **Exceptions:** the temporary name must be unique per writer (per process, and per thread when threads write too): with two writer threads sharing one fixed temporary name, 59 to 508 reads per run saw a partial or mixed file, because one writer renamed the other's half-written file into place; with one name per writer, 0 ✅[^rerun]. A temporary file on another file system makes `rename` fail; Windows semantics are listed in the std docs ✅[^rename].

**Windows (NTFS):** in Rust 1.100.0, `fs::rename` calls `MoveFileExW` with `MOVEFILE_REPLACE_EXISTING` and, when that fails with access denied, `SetFileInformationByHandle` with `FileRenameInfoEx` and POSIX semantics; `sync_all` calls `FlushFileBuffers` ✅[^win-fs-src]. Run natively on Windows 11 x64 (Smart App Control off) on 2026-12-02 ✅[^win]:
- **Concurrent reader:** in place, 61 to 162 reads per run were torn; with `rename`, 0 in three runs.
- **The folder sync as written fails:** `File::open(dir)` returned "Access is denied. (os error 5)". A folder handle needs `FILE_FLAG_BACKUP_SEMANTICS` ✅[^createfile], and `FlushFileBuffers` needs write access ✅[^flushfilebuffers]: a read-only folder handle also failed in `sync_all`. The form below opened and flushed ✅[^win].
  ```rust
  #[cfg(windows)]
  {
      use std::os::windows::fs::OpenOptionsExt;
      const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
      OpenOptions::new().read(true).write(true).custom_flags(FILE_FLAG_BACKUP_SEMANTICS).open(dir)?.sync_all()?;
  }
  ```
- **No documented durability:** the `FlushFileBuffers` page does not say whether flushing a folder handle makes a rename durable ✅[^flushfilebuffers], and no Windows crash test was run, so on Windows the crash-safety part of the recipe is untested ✅[^win].
- **Replacing a file that is still open:** a target that another handle (opened by `File::open`) still held could not be replaced by `MoveFileExW` ("Access is denied"), but `fs::rename` succeeded through its fallback, and the old handle kept reading the old content ✅[^win].

### `RB-I8` Create-if-absent is one call
**Why:** between `exists()` and `create()` another thread or process can create the file; `create_new` does both in one atomic step and fails with `AlreadyExists` otherwise ✅[^create-new]. **Evidence:** 5,000 races of two threads: 2,627 with two "winners" for `exists` plus `create`, 0 for `create_new` ✅[^lab].

### `RB-I9` Let `io::copy` pick the kernel's fast path
**Why:** on Linux `io::copy` uses `copy_file_range`, `sendfile` or `splice` when both ends allow it ✅[^io-copy]. **Evidence:** 64 MiB file to file: 2 `copy_file_range` calls; an 8 KiB loop: 8,197 reads and 8,193 writes ✅[^lab]. **Exceptions:** data that must be transformed on the way needs the loop (with a larger buffer).

### `RB-I10` and `RB-I11` Check the child's status, and always reap it
**Prefer:**
```rust
let status = Command::new("tar").args(["-czf", &out, &dir]).status()?; // Err: could not start
if !status.success() { return Err(format!("tar failed: {status}").into()); }
```
**Why:** `status` and `output` return `Ok` when the child ran, whatever its exit code ✅[^command]; `success()` is true only for exit code 0 ✅[^exitstatus]. A `Child` is not waited for on drop, and an unwaited finished child is a zombie ✅[^child]. **Evidence:** `false`: `Ok(ExitStatus(unix_wait_status(256)))`, `success() == false`; a missing program: `Err(NotFound)`; a dropped child in state `Z` after 300 ms, gone after `wait()` ✅[^lab].

## Takeaways
- Wrap stdout and files in `BufWriter` for any loop of writes, and call `flush()` yourself ✅[^lab]. [rule-candidate]
- Never treat `flush()` on a `File` as durable; use `sync_data`/`sync_all` where it matters ✅[^file]. [rule-candidate]
- Replace shared files with a temporary file and `rename` ✅[^lab]. [rule-candidate]
- Use `create_new` instead of checking `exists()` ✅[^create-new]. [rule-candidate]
- Check `ExitStatus::success()` and `wait()` every child ✅[^command]. [rule-candidate]

## Verification status
- Verified: 74 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: experiments I1 to I11 in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.2, run on 2026-12-01 in `rustlab-bp:1` (Rust 1.100.0, Linux 7.2.12 aarch64, overlay file system), with `/proc/self/io` and `strace -c`; scripts and raw output there. [^lab]
- Re-run: on 2026-12-02 in `rustlab-bp:1` (Rust 1.100.0), the lab's `run_io.sh` again (every count as in the lab), and a new program in which two threads each replace a 64 KiB file 1,000 times with `fs::write` to a temporary file plus `fs::rename` while a third reads it: three runs with one fixed temporary name, 338 of 8,057, 508 of 6,930 and 59 of 4,592 reads saw a partial or mixed file; with one temporary name per thread, 0 of 12,052, 10,320 and 9,852. [^rerun]
- x86-64 crash test: on 2026-12-02 (UTC+7) on Windows 11 Pro (Intel Core i7-10750H) under Docker Desktop 29.9.2, `i12_crash_replace` (Rust 1.100.0, a static binary) as the init program of a QEMU 8.2.2 guest (TCG, 256 MiB, Ubuntu kernel 6.8.0-151, ext4 on a virtio disk image): for each form, 10 kills 1 to 4 s and 5 kills 6 to 12 s after the writer started, each followed by a second boot that checked the file and printed the journal recovery; and 5 runs per form of `wsl --terminate` on a WSL 2 distribution imported from `debian:trixie-slim`; program, scripts and raw output in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.2 (I12). Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^x64]
- Windows 11 x64 native (Smart App Control off): on 2026-12-02 (UTC+7) on the same machine, Rust 1.100.0 for `x86_64-pc-windows-msvc` on an NTFS volume: I7 three times per form, the folder sync with `File::open` and with `FILE_FLAG_BACKUP_SEMANTICS` (read, then read and write access), `MoveFileExW` and `fs::rename` over a file another handle held, and `i12_crash_replace init`; Hyper-V state read in an unelevated shell; programs, script and output in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.2. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^win]
- [Stdout](https://doc.rust-lang.org/std/io/struct.Stdout.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-I1`. [^stdout]
- [BufWriter](https://doc.rust-lang.org/std/io/struct.BufWriter.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-I2`, Lookup notes. [^bufwriter]
- [BufReader](https://doc.rust-lang.org/std/io/struct.BufReader.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-I3`. [^bufreader]
- [fs::read](https://doc.rust-lang.org/std/fs/fn.read.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-I4`, no pre-allocation promise. [^fsread]
- [File: sync_all, sync_data, flush](https://doc.rust-lang.org/std/fs/struct.File.html#method.sync_all) — Rust standard library 1.100.1, living. Rank 1. Backs: Summary, Catalog `RB-I6`, Lookup notes, Takeaways. [^file]
- [fs::rename](https://doc.rust-lang.org/std/fs/fn.rename.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Scope, Lookup notes `RB-I7`. [^rename]
- [rename(2)](https://man7.org/linux/man-pages/man2/rename.2.html) — Linux man-pages project, living. Rank 1. Backs: Catalog `RB-I7`, Lookup notes. [^man-rename]
- [fsync(2)](https://man7.org/linux/man-pages/man2/fsync.2.html) — Linux man-pages project, living. Rank 1. Backs: Lookup notes `RB-I6`, `RB-I7`. [^man-fsync]
- [ext4 General Information](https://docs.kernel.org/admin-guide/ext4.html) — The Linux kernel documentation, living. Rank 1. Backs: Lookup notes `RB-I7`, the 5 s commit interval and `auto_da_alloc`. [^ext4]
- [library/std/src/sys/fs/windows.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/std/src/sys/fs/windows.rs) — Rust project, 2026. Rank 1. Backs: Lookup notes `RB-I7`, `rename` on Windows and `sync_all` calling `FlushFileBuffers`. [^win-fs-src]
- [CreateFileW function: Directories](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew) — Microsoft, living. Rank 1. Backs: Lookup notes `RB-I7`, a folder is opened with `FILE_FLAG_BACKUP_SEMANTICS`. [^createfile]
- [FlushFileBuffers function](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-flushfilebuffers) — Microsoft, living. Rank 1. Backs: Lookup notes `RB-I7`, the handle needs `GENERIC_WRITE`; folders are not described. [^flushfilebuffers]
- [OpenOptions::create_new](https://doc.rust-lang.org/std/fs/struct.OpenOptions.html#method.create_new) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-I8`, Lookup notes, Takeaways. [^create-new]
- [io::copy](https://doc.rust-lang.org/std/io/fn.copy.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-I9`, Lookup notes. [^io-copy]
- [Command](https://doc.rust-lang.org/std/process/struct.Command.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-I10`, Lookup notes, Takeaways. [^command]
- [ExitStatus::success](https://doc.rust-lang.org/std/process/struct.ExitStatus.html#method.success) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-I10`. [^exitstatus]
- [Child](https://doc.rust-lang.org/std/process/struct.Child.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-I11`, Lookup notes. [^child]
- [I/O](https://nnethercote.github.io/perf-book/io.html) — Nicholas Nethercote and others, The Rust Performance Book, living. Rank 3. Backs: Lookup notes `RB-I1`. [^perf-io]

## Related
- [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) — the experiments, scripts and outputs.
- [untrusted-input-and-secrets.md](untrusted-input-and-secrets.md) — paths and commands built from user input.
- `rust/project-structure/build-a-command-line-tool.md` — stdout, stderr, exit codes and `BrokenPipe` in a real tool.
- `rust/project-structure/build-a-single-threaded-web-server.md` — reads with timeouts and size caps on sockets.
