---
schema: knowledge-doc/v1
type: concept
topic: dotnet/io
status: verified
applies-to: [".NET 10 (runtime 10.0.12), macOS 26.1 arm64", "C# 14"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [dotnet, csharp, io, system-io-pipelines, pipe, pipereader, pipewriter, advanceto, back-pressure, readonlysequence, sequencereader, ibufferwriter, arraybufferwriter, utf8jsonwriter]
ranked-sources: true
---

# System.IO.Pipelines and buffer types

## Summary
**TL;DR:** `System.IO.Pipelines` is a library for high-performance I/O (input/output) that ships in the shared framework of modern .NET ✅[^pipelines]. On .NET 10 the lab found `System.IO.Pipelines.dll` in `Microsoft.NETCore.App` 10.0.12 ✅[^lab].

**Reading.** A `PipeReader` hands out pooled memory as a `ReadOnlySequence<byte>` that can span several segments. After each `ReadAsync`, you must call `AdvanceTo(consumed, examined)` ✅[^pipelines]:
- **Correct for a partial message.** `AdvanceTo(buffer.Start, buffer.End)` made the next read wait for new data: 1 completed read in 50 ms ✅[^lab].
- **The trap.** `AdvanceTo(buffer.Start)` returned the same data immediately, again and again: 1,116,316 completed reads in 50 ms ✅[^lab] ✅[^pipelines].

**Writing.** A writer's `FlushAsync` pauses once the unconsumed data reaches `PauseWriterThreshold`, 65,536 bytes by default ✅[^lab] ✅[^pipe-src].

**Allocations.** Counting 100,000 lines through a pipe with `SequenceReader<byte>` allocated 560 bytes, where `StreamReader.ReadLine` allocated 7,122,544 bytes ✅[^lab].
**Use this when:** you parse a network or file protocol (lines, length-prefixed frames), see a CPU (central processing unit) spin or memory growth in a reader loop, adapt a `Stream` to a pipe, or write output through `IBufferWriter<T>` (for example `Utf8JsonWriter`).
**Not this doc:** the `Stream` read contract and encodings → `dotnet/io/streams-files-and-encodings.md`; `Span<T>`, `Memory<T>` and `ArrayPool<T>` → `dotnet/performance/span-and-memory.md` and `dotnet/performance/measuring-and-reducing-allocations.md`; Kestrel, which runs on pipes → `dotnet/app-model/aspnet-core-pipeline.md`; JSON (JavaScript Object Notation) options → `dotnet/app-model/system-text-json.md`.

## Problem
- A line parser built on `StreamReader.ReadLine` allocates a string per line and dominates the GC (garbage collection) profile.
- A frame header arrives split across two reads, and a span-based parser cannot see both halves at once.
- A pipe reader loop uses 100% of a core while waiting for the rest of a message.
- A server's memory grows when one client sends a message that never completes.
- After switching to `PipeReader.Create(stream)`, the caller's stream is unexpectedly closed.

## Mental model
**Analogy:** a pipe is a conveyor belt between a packer (the writer) and an inspector (the reader). The inspector looks at everything on the belt, then says two things:
- **"I'm done with up to here" (consumed).** That part of the belt can be recycled.
- **"I've looked up to here" (examined).** Don't wake me until something new arrives.

If the inspector says "I've looked at nothing", the belt operator wakes them again at once, forever. If the belt holds more than a set amount, the packer is told to wait (back-pressure) until the inspector has cleared enough.

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```csharp
try
{
    while (true)
    {
        ReadResult result = await reader.ReadAsync();
        ReadOnlySequence<byte> buffer = result.Buffer;
        try
        {
            while (TryReadLine(ref buffer, out ReadOnlySequence<byte> line)) Process(line);
            if (result.IsCompleted)
            {
                if (!buffer.IsEmpty) throw new InvalidDataException("The input ended inside a line.");
                break;
            }
        }
        finally
        {
            reader.AdvanceTo(buffer.Start, buffer.End);   // consumed: parsed lines; examined: everything
        }
    }
}
finally
{
    await reader.CompleteAsync();                       // also when parsing throws
}

static bool TryReadLine(ref ReadOnlySequence<byte> buffer, out ReadOnlySequence<byte> line)
{
    var r = new SequenceReader<byte>(buffer);
    if (r.TryReadTo(out line, (byte)'\n')) { buffer = buffer.Slice(r.Position); return true; }
    line = default; return false;
}
```

## How it works
Four kinds of actor take part:
- **The writer**: `PipeWriter`, or `IBufferWriter<T>` in general. Its job: borrow memory, fill it, advance, flush.
- **The pipe**: it holds a linked list of pooled segments and applies back-pressure.
- **The reader**: `PipeReader`. Its job: hand out the unconsumed data as a `ReadOnlySequence<byte>` and track consumed and examined positions.
- **Parsing helpers**: `SequenceReader<T>` and `SequencePosition`. Their job: walk across segments without copying.

1. **Read, then always advance.** Call `AdvanceTo` after every `ReadAsync`, so the reader knows when you are done with the memory ✅[^pipelines].
   - **Two positions.** The first argument marks what was consumed, which returns memory to the pool. The second marks what was examined: when everything is examined, the next `ReadAsync` waits for more data ✅[^pipelines].
   - **No second read without advancing.** A second `ReadAsync` without `AdvanceTo` threw `InvalidOperationException: Reading is already in progress.` ✅[^lab]
2. **The spin and the leak.** `AdvanceTo(buffer.Start)` with an unchanged start makes the next `ReadAsync` return immediately, before new data: an infinite loop ✅[^pipelines]. Passing `buffer.End` as examined without ever consuming can buffer forever and run out of memory ✅[^pipelines].
   - **In the lab**, a pipe held 3 bytes of an incomplete message for 50 ms. `AdvanceTo(start, end)` completed 1 read in that time, and `AdvanceTo(start)` completed 1,116,316 ✅[^lab].
   - **Stale buffers.** Using a `ReadResult.Buffer` after `AdvanceTo` or after completing the reader can read memory that was already reused ✅[^pipelines].
3. **Data across segments.** A `ReadOnlySequence<T>` can be a linked list of segments. On that form, `Length` is O(1) (constant time), while `GetPosition(long)` and `Slice(int, int)` are O(number of segments) (time that grows with the segment count). That is why positions are opaque `SequencePosition` values ✅[^buffers].
   - **In the lab**, a pipe with `minimumSegmentSize: 16` received `"alpha\nbravo-is-a-"`, then `"longer-line\ncharl"`, then `"ie\n"`. It produced buffers of up to 3 segments, and `SequenceReader<byte>.TryReadTo` returned the three whole lines `alpha`, `bravo-is-a-longer-line` and `charlie` in 4 `ReadAsync` calls ✅[^lab].
4. **Back-pressure.** `FlushAsync` returns an incomplete `ValueTask<FlushResult>` once the buffered data crosses `PauseWriterThreshold` ✅[^pipelines]; in the runtime source the test is unconsumed bytes greater than or equal to the threshold ✅[^pipe-src]. It completes when the data drops below `ResumeWriterThreshold` ✅[^pipelines]. `PipeOptions.Default` printed `PauseWriterThreshold=65536`, `ResumeWriterThreshold=32768`, `MinimumSegmentSize=4096` and `UseSynchronizationContext=True` ✅[^lab]. With thresholds 64 and 32, the flush stayed pending through these steps ✅[^lab]:

   | Step | Bytes still in the pipe | Flush completed |
   |---|---|---|
   | Writer wrote 100 bytes | 100 | No |
   | Reader consumed 50 | 50 | No |
   | Reader consumed the rest | 0 | Yes |
5. **Adapting streams.** `PipeReader.Create(stream)` and `PipeWriter.Create(stream)` close the stream when they complete, unless the options set `LeaveOpen = true` ✅[^pipelines]. In the lab, `CompleteAsync` left the `MemoryStream` with `CanRead=False`. With `new StreamPipeReaderOptions(leaveOpen: true)` it stayed `True` ✅[^lab].
6. **Writing through `IBufferWriter<T>`.** `GetSpan` and `GetMemory` return at least the requested size, so do not assume an exact size ✅[^buffers]. `ArrayBufferWriter<T>` keeps its data in one contiguous array ✅[^buffers]. In the lab:
   - `new ArrayBufferWriter<byte>(16).GetSpan(100)` returned 116 bytes.
   - Writing `hello ` and then a `Utf8JsonWriter` over the same writer produced `hello {"id":1}` (14 bytes).
   - `Advance` past the free capacity threw `InvalidOperationException: Cannot advance past the end of the buffer, which has a size of 372.` ✅[^lab]
   - A `PipeWriter` needs a new buffer after each `Advance`; the old one can't be written to ✅[^pipelines].
7. **Why bother.** On the same 2,373,015-byte input of 100,000 lines, measured with `GC.GetTotalAllocatedBytes(true)` on the second of two rounds ✅[^lab]:

   | Reader | Lines counted | Bytes allocated |
   |---|---|---|
   | `StreamReader.ReadLine` | 100,000 | 7,122,544 (a string per line plus buffers) |
   | `PipeReader.Create` + `SequenceReader<byte>` | 100,000 | 560 |

## Worked example
A reader loop is waiting for the end of a line, and the client has sent only `abc` ✅[^lab]:

| Variant | Code after parsing finds no complete line | Next `ReadAsync` | Completed reads in 50 ms |
|---|---|---|---|
| Correct | `reader.AdvanceTo(buffer.Start, buffer.End)` | Waits for new bytes | 1 |
| Spin | `reader.AdvanceTo(buffer.Start)` | Returns the same 3 bytes at once ✅[^pipelines] | 1,116,316 |
| No advance | call `ReadAsync` again | Throws "Reading is already in progress." | — |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Message that never ends, examined to the end each time | Memory grows, eventually running out ✅[^pipelines] | Nothing is ever consumed; cap the size of a pending message |
| Input that ends inside a message | The artifact's loop parsed `alpha` from `alpha\nbrav`, then threw `InvalidDataException: The input ended inside a line.` ✅[^lab] | `IsCompleted` with data left in the buffer means the writer stopped mid-message; a loop without this check would drop it silently |
| `ReadResult.Buffer` kept after `AdvanceTo` | Possible use after free ✅[^pipelines] | The memory returned to the pool |
| Writer keeps writing after the reader completed | Wasted work ✅[^pipelines] | Check `FlushResult.IsCompleted` and stop ✅[^pipelines] |
| `PipeReader.Create` over a caller-owned stream | The stream is closed on completion ✅[^lab] | `LeaveOpen` defaults to `false` ✅[^pipelines] |
| `GetSpan(n)` assumed to be exactly `n` | `span.Length` was 116 for `GetSpan(100)` ✅[^lab] | At least `n` ✅[^buffers]; advance by what you wrote |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `StreamReader.ReadLine` | Simple; strings ready to use | A string per line (7.1 MB for 2.4 MB of input here) |
| `Stream.ReadExactly` with your own buffer | No pipe; good for fixed-size frames | You manage buffer growth and partial messages |
| `PipeReader` + `SequenceReader<T>` | Pooled memory, back-pressure, messages across segments, 560 bytes here | Two-position `AdvanceTo` rules; multi-segment parsing |

## Takeaways
- After every `ReadAsync`, call `AdvanceTo`. For an incomplete message, pass `(buffer.Start, buffer.End)`, never `(buffer.Start)` alone. [rule-candidate]
- Never touch `ReadResult.Buffer` after `AdvanceTo` or completion, and cap how large an unfinished message may grow. [rule-candidate]
- Parse with `SequenceReader<T>` so messages may cross segment boundaries.
- Set `LeaveOpen = true` when wrapping a stream you do not own.
- Write with `GetSpan`/`Advance` by the bytes actually written, and check `FlushResult.IsCompleted`.

## Verification status
- Verified: 42 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64). Every behaviour marked with this note ran there on 2026-12-01: the file-based apps `pipes.cs`, run with `-c Release`, and `robust.cs` (the artifact's loop, on complete and truncated input), and a listing of the runtime's shared-framework folders. Outputs are quoted in each section. [^lab]
- [System.IO.Pipelines in .NET](https://learn.microsoft.com/en-us/dotnet/standard/io/pipelines) — Microsoft, updated 2026-03-26. Rank 1. Backs: in the shared framework; always call `AdvanceTo`; consumed and examined; the infinite loop, out-of-memory and use-after-free problems; pause and resume thresholds; `LeaveOpen` defaults to `false`; new buffer after `Advance`; `FlushResult.IsCompleted`. [^pipelines]
- [Pipe.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.IO.Pipelines/src/System/IO/Pipelines/Pipe.cs) — .NET runtime team, 2025. Rank 1. Backs: the writer pauses when unconsumed bytes are greater than or equal to `PauseWriterThreshold`. [^pipe-src]
- [Work with buffers in .NET](https://learn.microsoft.com/en-us/dotnet/standard/io/buffers) — Microsoft, living. Rank 1. Backs: `GetSpan`/`GetMemory` return at least the size asked for; `ArrayBufferWriter<T>`; `ReadOnlySequence<T>` segment costs and `SequencePosition`. [^buffers]

## Related
- `dotnet/io/streams-files-and-encodings.md` — streams, partial reads and encodings.
- `dotnet/performance/span-and-memory.md` — spans the parser works on.
- `dotnet/performance/measuring-and-reducing-allocations.md` — counting the allocated bytes quoted here.
- `dotnet/app-model/aspnet-core-pipeline.md` — Kestrel, the main user of pipes.
