---
schema: topic-index/v1
kind: subtopic
topic: dotnet/io
last-updated: 2026-12-03
---

# Input and output in .NET

How .NET 10 code reads and writes bytes and text: the `Stream` contract and its partial reads, buffering, the `File` helpers, text encodings and byte-order marks, paths on different operating systems, and the high-performance pipeline types (`System.IO.Pipelines`, `ReadOnlySequence<T>`, `IBufferWriter<T>`) used by servers and parsers; starting child processes, reading their output and exit codes, and handling operating-system signals in your own process. Not covered: sockets and TLS (Transport Layer Security) streams in depth, serialization formats (see `dotnet/app-model/system-text-json.md`), and `Span<T>` itself (see `dotnet/performance/span-and-memory.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [streams-files-and-encodings.md](streams-files-and-encodings.md) | concept | Partial reads and `ReadExactly`, the pooled `CopyTo` buffer, BOMs (`File.WriteAllText` versus `Encoding.UTF8`), invalid bytes and code pages, `leaveOpen`, `MemoryStream` buffers, `Path.Combine`/`Join`, case sensitivity on macOS versus Linux, temp files, `EnumerationOptions`, `FileShare.None`, `RandomAccess` | verified |
| [pipelines-and-buffers.md](pipelines-and-buffers.md) | concept | `PipeReader`/`PipeWriter` and the two-position `AdvanceTo` (the busy-loop and out-of-memory traps), back-pressure thresholds, `ReadOnlySequence<T>` segments and `SequenceReader<T>`, `PipeReader.Create` and `LeaveOpen`, `IBufferWriter<T>`/`ArrayBufferWriter<T>` with `Utf8JsonWriter`, and allocations against `StreamReader.ReadLine` | verified |
| [processes-and-signals.md](processes-and-signals.md) | concept | `ArgumentList` against `Arguments`, no shell by default, the redirection deadlock (a 64 KiB default pipe, though the exact point depends on the child), exit codes (128 + signal on Unix), `Kill` with and without the process tree, `WaitForExitAsync` timeouts, `PosixSignalRegistration` (`Cancel`, handler threads, reverse order, `SIGTERM` without `ProcessExit`, `SIGKILL`, raw signal numbers), .NET 11's `Process.Signal` and `StandardErrorHandle`, on macOS and Linux | verified |

## References
- [File and stream I/O](https://learn.microsoft.com/en-us/dotnet/standard/io/) — Microsoft, living. Backs: subtopic scope.
- [System.IO.Pipelines in .NET](https://learn.microsoft.com/en-us/dotnet/standard/io/pipelines) — Microsoft, living. Backs: subtopic scope.
- [Process Class](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process) — Microsoft, living. Backs: subtopic scope (child processes).

## Related
- `dotnet/performance/span-and-memory.md` — the span types the pipeline APIs (application programming interfaces) hand out.
- `dotnet/errors-and-resources/disposal-and-finalization.md` — disposing streams and file handles.
