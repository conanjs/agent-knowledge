---
schema: knowledge-doc/v1
type: concept
topic: dotnet/io
status: verified
applies-to: [".NET 10 (runtime 10.0.12), macOS 26.1 arm64 on APFS", "C# 14", ".NET 11.0.0 in the official linux/arm64 SDK container for the case-sensitivity and FileShare checks"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [dotnet, csharp, io, stream, readexactly, filestream, file, encoding, utf8, bom, path, enumerationoptions, randomaccess, memorystream]
ranked-sources: true
---

# Streams, files and encodings in .NET

## Summary
**TL;DR:** `Stream.Read` returns the bytes that are available, which can be fewer than asked for, and 0 only at the end of the stream or when asked for zero bytes ✅[^stream]: on a stream that delivered 3 bytes at a time, `Read` of 10 returned 3, while `ReadExactly` (.NET 7) filled all 10 and threw `EndOfStreamException` when fewer remained ✅[^lab]. Text is bytes plus an encoding: `File.WriteAllText(path, text)`, the overload without an encoding, writes UTF-8 (the 8-bit Unicode encoding) without a byte-order mark (BOM) ✅[^file], but a `StreamWriter` given `Encoding.UTF8` wrote the bytes `EF BB BF` (hexadecimal) first ✅[^lab]; invalid UTF-8 bytes become U+FFFD, the Unicode replacement character `�`, unless the encoding is told to throw ✅[^lab]. File-name case sensitivity follows the file system: the same `File.Exists` call with a different letter case was `True` on the Mac's case-insensitive APFS volume and `False` in the Linux container ✅[^lab] ✅[^lab11]. Disposing a `StreamReader` disposes its stream unless `leaveOpen: true` ✅[^lab].
**Use this when:** you read binary formats or network data, write or read text files that other programs consume, see `ï»¿` or `�` in text, compare paths or file names, create temporary files, enumerate directories, or read and write at file offsets.
**Not this doc:** how path traversal is validated → `dotnet/best-practices/secure-coding.md`; disposing streams and `using` → `dotnet/errors-and-resources/disposal-and-finalization.md`; `Span<T>` and `Memory<T>` → `dotnet/performance/span-and-memory.md`; high-throughput parsing with `PipeReader` → `dotnet/io/pipelines-and-buffers.md`; JSON (JavaScript Object Notation) over streams → `dotnet/app-model/system-text-json.md`; strings and UTF-16 → `dotnet/fundamentals/strings-and-text.md`.

## Problem
- A binary header parser works on files and fails on sockets, because one `Read` call returned only part of the header.
- A CSV (comma-separated values) file written by a .NET service opens in another tool with `ï»¿` before the first column name.
- Text from an old system shows `�` characters, or `Encoding.GetEncoding(1252)` throws on .NET.
- A file lookup works on a developer's Mac and fails in production on Linux, because the name's case differs.
- A `StreamReader` is wrapped around a stream that the caller still needs, and the caller's next read throws `ObjectDisposedException`.
- `MemoryStream.GetBuffer()` returns 256 bytes when 5 were written.

## Mental model
**Analogy:** a stream is a water tap, not a bucket. Each `Read` gets what is flowing right now, which may be less than your glass holds; you keep filling until the glass is full or the tap is dry. An encoding is the alphabet used to write the bytes down; a BOM is a label stuck on the first page that says which alphabet was used, and some readers print the label as if it were text.

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```csharp
var s = new ChunkStream(Encoding.ASCII.GetBytes("0123456789ABCDEF"), chunk: 3);  // a MemoryStream that gives ≤ 3 bytes per Read
s.Read(buf, 0, 10);                         // 3
s.Position = 0; s.ReadExactly(buf, 0, 10);  // fills "0123456789"
s.Position = 0; s.ReadAtLeast(buf, 5);      // 6 (two chunks)
File.WriteAllText(p1, "héllo");                                                // 68 C3 A9 …  (no BOM)
using (var w = new StreamWriter(p2, false, Encoding.UTF8)) w.Write("héllo");  // EF BB BF …  (BOM first)
```

## How it works
Four kinds of actor take part:
- **Streams** — `FileStream`, `MemoryStream`, network streams; their job: move bytes, a piece at a time.
- **Readers and writers** — `StreamReader`, `StreamWriter`, the `File` helpers; their job: turn bytes into text and back with an `Encoding`.
- **`Path` and the file system** — their job: build path strings and resolve them by the operating system's rules.
- **Handles and offsets** — `File.OpenHandle` and `RandomAccess`; their job: read and write at a position without a shared cursor.

1. **The read contract.** `Read` returns the number of bytes read, which can be less than requested if that many are not currently available, and 0 when the end of the stream has been reached ✅[^stream]. `ReadExactly` keeps reading until the buffer is filled ✅[^stream]; in the lab it threw `EndOfStreamException` when only 4 of 10 bytes remained, and `ReadAtLeast(buffer, 5)` returned 6 ✅[^lab].
2. **Copying.** Without a buffer size, `Stream.CopyTo`/`CopyToAsync` ask `ArrayPool<byte>.Shared` for 81,920 bytes (`DefaultCopyBufferSize`, or fewer when a seekable stream has fewer bytes left) and read into the whole rented array, which the pool may return larger ✅[^stream-src]. On a non-seekable source both read 131,072 bytes per call, the size the pool returned ✅[^rerun].
3. **BOMs.** `File.WriteAllText` without an encoding argument writes UTF-8 without a BOM ✅[^file]. `Encoding.GetPreamble()` returns the bytes of an encoding's BOM ✅[^encoding]; in the lab `Encoding.UTF8.GetPreamble()` had 3 bytes and `new UTF8Encoding(false)` none, and `File.ReadAllText` returned the same text for both files ✅[^lab].
4. **Invalid bytes.** By default, decoding replaced the invalid sequence `C3 28` with U+FFFD; `new UTF8Encoding(false, throwOnInvalidBytes: true)` threw `DecoderFallbackException` instead ✅[^lab].
5. **Code pages.** `Encoding.GetEncoding(1252)` threw `NotSupportedException` until `CodePagesEncodingProvider.Instance` was registered with `Encoding.RegisterProvider`; after that it returned `windows-1252`, which encodes `é` as the single byte `E9` ✅[^lab] ✅[^codepages].
6. **Ownership of the stream.** Disposing a `StreamReader` disposed the `MemoryStream` it wrapped (`ObjectDisposedException` on the next use); the constructor's `leaveOpen: true` kept it usable ✅[^lab].
7. **`MemoryStream` buffers.** `ToArray()` omits the unused bytes of the internal buffer, while `GetBuffer()` returns all of it ✅[^memorystream]: after 5 bytes, `GetBuffer().Length` was 256 and `ToArray().Length` 5 ✅[^lab].
8. **Paths.** `Path.Combine("a", "/b")` returned `/b`, `Path.Join("a", "/b")` returned `a/b`, and `Path.GetFullPath("/srv/files/../etc")` returned `/srv/etc` ✅[^lab]: `Combine` restarts at an absolute part, `Join` does not ✅[^path]. Case sensitivity is the file system's: a file created as `CaseTest.txt` was found as `casetest.txt` on macOS APFS (Apple File System; this volume case-insensitive) and not in the Linux container ✅[^lab] ✅[^lab11].
9. **Temporary files.** `Path.GetTempFileName()` creates a zero-byte file, while `Path.GetRandomFileName()` does not create one ✅[^path]; `Directory.CreateTempSubdirectory()` (.NET 7) creates a unique folder, which the lab used ✅[^lab].
10. **Enumeration.** `EnumerationOptions` defaults: `IgnoreInaccessible` `true`, `AttributesToSkip` `Hidden | System` ✅[^enumoptions]; the lab also printed `RecurseSubdirectories` `False` and `MatchCasing` `PlatformDefault`, and with `MatchCasing.CaseSensitive` the pattern `*.TXT` found 0 of the `.txt` files ✅[^lab].
11. **Sharing and offsets.** A second `FileStream` on a file opened with `FileShare.None` threw `IOException` on macOS and in the Linux container ✅[^lab] ✅[^lab11]. `RandomAccess` offers offset-based, thread-safe reads and writes on a handle ✅[^randomaccess]: writing 5 bytes at offset 100 of an empty file made it 105 bytes long, and reading them back returned `HELLO` ✅[^lab].

## Worked example
A protocol message starts with a 10-byte header. The lab's stream delivers at most 3 bytes per call, as a socket under load may ✅[^lab]:

| Step | Code | Bytes in the header buffer | Outcome |
|---|---|---|---|
| 1 | `n = stream.Read(header, 0, 10)` | 3 | A parser that trusts `n == 10` reads garbage from bytes 3–9 |
| 2 | loop until 10, or `stream.ReadExactly(header)` | 3 → 6 → 9 → 10 | The full header, `0123456789` |
| 3 | `stream.ReadExactly(header)` with 4 bytes left | 4 | `EndOfStreamException`: a truncated message is reported, not parsed |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `Read` returns fewer bytes than asked | Normal, even before the end ✅[^stream] | Only 0 means the end, for a request of at least one byte; use `ReadExactly`/`ReadAtLeast` |
| CSV for another tool written with `Encoding.UTF8` | Starts with `EF BB BF` ✅[^lab] | `Encoding.UTF8` has a 3-byte preamble; use `new UTF8Encoding(false)` or the `File.WriteAllText` overload without an encoding ✅[^file] |
| Legacy code page on .NET | `NotSupportedException` until the provider is registered ✅[^lab] | Register `CodePagesEncodingProvider` once at start-up ✅[^codepages] |
| Same name, different case | Found on macOS, not on Linux ✅[^lab] ✅[^lab11] | Case sensitivity belongs to the file system |
| `Path.Combine` with a rooted second part | The first part is discarded ✅[^path] | See `dotnet/best-practices/secure-coding.md` for untrusted input |
| `GetBuffer()` on a `MemoryStream` | 256 bytes after writing 5 ✅[^lab] | It returns the whole internal buffer ✅[^memorystream], and throws `UnauthorizedAccessException` when the stream was not created with a publicly visible buffer ✅[^getbuffer]; `TryGetBuffer` reports that case with `false` ✅[^trygetbuffer] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `File.ReadAllText`/`WriteAllText` | One call; UTF-8 without BOM by default ✅[^file] | Whole file in memory |
| `StreamReader`/`StreamWriter` | Constant memory for large files | Must choose the encoding and the stream ownership (`leaveOpen`) |
| `RandomAccess` with a handle | Thread-safe offset reads and writes ✅[^randomaccess] | No buffering; you manage offsets |
| `PipeReader` (`dotnet/io/pipelines-and-buffers.md`) | Parsing without copying | More complex reading loop |

## Takeaways
- Never assume one `Read` fills the buffer: use `ReadExactly` or `ReadAtLeast`, or loop until 0. [rule-candidate]
- Choose the encoding and its BOM explicitly when another program reads the text; `new UTF8Encoding(false)` writes no BOM. [rule-candidate]
- Decode untrusted bytes with `throwOnInvalidBytes: true` when silent U+FFFD replacement would hide corruption.
- Treat file-name case as significant: the Linux container's file system was case-sensitive while the Mac's volume was not ✅[^lab] ✅[^lab11], and case behaviour belongs to each file system, not to the operating system's name. [rule-candidate]
- Pass `leaveOpen: true` when a reader or writer must not dispose the caller's stream.

## Verification status
- Verified: 52 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, APFS) where every behaviour marked with this note ran on 2026-12-01: the file-based app `io.cs`, working in a folder from `Directory.CreateTempSubdirectory`; outputs are quoted in each section. [^lab]
- `dotnet/lab-setup.md` Step 13 — the `mcr.microsoft.com/dotnet/sdk:11.0` container (SDK 11.0.100, runtime 11.0.0, linux arm64), where `io.cs` ran on 2026-12-01 for the case and `FileShare` checks. [^lab11]
- `dotnet/lab-setup.md` — re-run on 2026-12-02 on .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64): a `Stream` subclass that records the `count` of each `Read` call wrapped a `MemoryStream`. Non-seekable over 1,000,000 bytes, `CopyTo(Stream.Null)` and `CopyToAsync(Stream.Null)` both asked for 131,072 bytes per read; seekable over 1,000 bytes, `CopyTo` asked for 1,024 (the pool's size for a 1,000-byte request). The same day `io.cs` re-ran unchanged on this runtime and in `mcr.microsoft.com/dotnet/sdk:11.0` (runtime 11.0.0, linux/arm64) with the outputs quoted here. [^rerun]
- [Stream Class](https://learn.microsoft.com/en-us/dotnet/api/system.io.stream) — Microsoft, living. Rank 1. Backs: `Read` may return fewer bytes, 0 at the end; `ReadExactly` reads until the buffer is filled. [^stream]
- [Stream.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.CoreLib/src/System/IO/Stream.cs) — .NET runtime team, 2025. Rank 1. Backs: `DefaultCopyBufferSize = 81920`, capped at the remaining length when `CanSeek`; `CopyTo` rents the buffer from `ArrayPool<byte>.Shared` and reads `buffer.Length` bytes at a time. [^stream-src]
- [File.WriteAllText Method](https://learn.microsoft.com/en-us/dotnet/api/system.io.file.writealltext) — Microsoft, living. Rank 1. Backs: UTF-8 without a BOM. [^file]
- [Encoding.GetPreamble Method](https://learn.microsoft.com/en-us/dotnet/api/system.text.encoding.getpreamble) — Microsoft, living. Rank 1. Backs: the preamble is the BOM. [^encoding]
- [CodePagesEncodingProvider Class](https://learn.microsoft.com/en-us/dotnet/api/system.text.codepagesencodingprovider) — Microsoft, living. Rank 1. Backs: register with `Encoding.RegisterProvider` to make its encodings available to `GetEncoding`. [^codepages]
- [MemoryStream.GetBuffer Method](https://learn.microsoft.com/en-us/dotnet/api/system.io.memorystream.getbuffer) — Microsoft, living. Rank 1. Backs: `UnauthorizedAccessException` when the buffer is not publicly visible. [^getbuffer]
- [MemoryStream.TryGetBuffer(ArraySegment<Byte>) Method](https://learn.microsoft.com/en-us/dotnet/api/system.io.memorystream.trygetbuffer) — Microsoft, living. Rank 1. Backs: returns whether the buffer could be obtained. [^trygetbuffer]
- [MemoryStream.ToArray Method](https://learn.microsoft.com/en-us/dotnet/api/system.io.memorystream.toarray) — Microsoft, living. Rank 1. Backs: `ToArray` omits unused bytes; `GetBuffer` returns the whole buffer. [^memorystream]
- [Path Class](https://learn.microsoft.com/en-us/dotnet/api/system.io.path) — Microsoft, living. Rank 1. Backs: `Combine` restarts at an absolute path, `Join` does not; `GetTempFileName` creates a zero-byte file, `GetRandomFileName` does not. [^path]
- [EnumerationOptions Class](https://learn.microsoft.com/en-us/dotnet/api/system.io.enumerationoptions) — Microsoft, living. Rank 1. Backs: defaults of `IgnoreInaccessible` and `AttributesToSkip`. [^enumoptions]
- [RandomAccess Class](https://learn.microsoft.com/en-us/dotnet/api/system.io.randomaccess) — Microsoft, living. Rank 1. Backs: offset-based, thread-safe reads and writes. [^randomaccess]

## Related
- `dotnet/io/pipelines-and-buffers.md` — parsing streams without copying.
- `dotnet/best-practices/secure-coding.md` — paths and archives from untrusted input.
- `dotnet/errors-and-resources/disposal-and-finalization.md` — closing streams.
- `dotnet/fundamentals/strings-and-text.md` — UTF-16 strings and runes.
