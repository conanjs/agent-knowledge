# net-concepts fixes, third review (2026-12-02)

Worktree: agent-knowledge-dotnet-bp. Only owned files were edited and nothing was committed. Paths below are relative to `knowledge/dotnet/`.

Every re-run is recorded as a `[^rerun]` local-artifact entry under `dotnet/lab-setup.md` in the References. Each entry gives:
- what ran, in short form;
- the SDK, runtime and OS, or the image;
- the date (2026-12-02);
- the result.

No /tmp or ~/.copilot paths were cited. Changed timings are given as ranges and marked as varying between runs.

### Applied

| Finding | Where | What changed |
|---|---|---|
| NC-1 | `app-model/tracing-metrics-and-diagnostic-tools.md:76` | `dotnet-sampled-thread-time` now samples "about 1,000 times per second (every 1 ms)", and `DOTNET_EventPipeThreadSamplingRate` is named ✅[^dotnet-trace][^sample-profiler-src]. The tool 10.0.750501 text "~100 Hz" is kept as the tool's own wording ✅[^lab]. |
| NC-1 | same doc, References | `[^dotnet-trace]` Backs extended. New Rank 1 entry `[^sample-profiler-src]`: `ep-sample-profiler.c`, release/10.0 (GitHub blob). |
| NC-2 | tracing:16 | Added the condition "and nothing listening to `HttpClient`'s own `System.Net.Http` activity source", plus ✅[^diaghandler]. |
| NC-2 | tracing:59 | Explains that no probe listener existed. `HttpClient` also starts an activity when that source has a listener ✅[^diaghandler], and a .NET 11 run sent `traceparent` with no current activity ✅[^rerun]. |
| NC-2 | same doc, References | `[^diaghandler]` Backs gains the listener case. New `[^rerun]` (`sdk:11.0`, the loopback `HttpClient` probe). |
| NC-3 | `app-model/caching.md:55` | `GetOrCreate` returns the caller's own `Lazy`, so the number of runs is a race: 8 in the lab run ✅[^lab] and 1–8 over ten repeats ✅[^rerun]. |
| NC-3 | caching:100 | The row reads "8 in this run; 1–8 over ten repeats, varying by run", and the reason is rewritten. |
| NC-3 | caching, References | New `[^rerun]` with the per-round counts on .NET 10.0.15 (macOS) and 11.0.0 (`sdk:11.0`). |
| NC-4 | `io/streams-files-and-encodings.md:49` | `CopyTo`/`CopyToAsync` ask `ArrayPool<byte>.Shared` for 81,920 bytes (fewer on a seekable stream with fewer bytes left) and read into the whole rented array ✅[^stream-src]; a non-seekable source got 131,072-byte reads ✅[^rerun]. |
| NC-4 | same doc, References | `[^stream-src]` Backs extended. New `[^rerun]` (the spy-stream probe, plus `io.cs` re-run on 10.0.15 and 11.0.0). |
| NC-4 | `io/index.md:15` | "the 81,920-byte copy buffer" became "the pooled `CopyTo` buffer". |
| NC-5 | `fundamentals/regular-expressions.md:49` | NonBacktracking "can't be combined with the `RightToLeft` or `ECMAScript` options" ✅[^options]; `ECMAScript \| NonBacktracking` threw `ArgumentOutOfRangeException` ✅[^rerun]. |
| NC-5 | regex:91 | The takeaway now says `[0-9]`; `ECMAScript` also narrows `\d` but can't be combined with `NonBacktracking`. |
| NC-6 | regex:50 | Added: both defenses cover expensive input, not hostile patterns; never use user text as a pattern; `Regex.Escape` it ✅[^best-practices]. |
| NC-6 | regex:92 | Now "patterns your code builds at run time from trusted parts … never build one from user input". |
| NC-9 | regex:16, :36, :49, :65–66, :76 | The lab numbers are kept. Rerun ranges are added and marked as varying:
- NonBacktracking: about 1 ms (0.7–1.0 and 0.9–1.2 ms), or 25–29 ms as the first NonBacktracking regex in a process.
- Construction: 13.9–25.1 / 6.5–9.7 ms against 3.1–5.2 ms.
- First-built interpreter: 3.1–3.5 ms against `Compiled` 4.4–5.2 ms. |
| NC-9 | regex, References | New `[^rerun]`: `regex.cs` re-run on 10.0.15 and 11.0.0, a fresh-process NonBacktracking app, and the `ECMAScript` app. |
| NC-10 | regex:16, :49, References | The linear-time guarantee now cites `[^best-practices]`, which says it. `[^options]` Backs no longer claims it and adds `RightToLeft`/`ECMAScript`. |
| NC-7 | `fundamentals/dates-times-and-time-zones.md:55` | Added: IANA IDs on Windows work from .NET 6, only without NLS and invariant mode ✅[^findbyid]. In invariant mode on Linux, the Windows ID threw `TimeZoneNotFoundException` and the conversion returned `false` ✅[^rerun]. |
| NC-7 | dates:81 | The Why cell adds "in globalization invariant mode it did not ✅[^rerun]". |
| NC-7 | dates, References | New Rank 1 `[^findbyid]` (FindSystemTimeZoneById page) and new `[^rerun]` (the `sdk:11.0` invariant-mode probe). |
| NC-8 | dates:56, References | The skipped/repeated-hour claim now cites the new Rank 1 `[^tz-toutc]` (ConvertTimeToUtc page). `[^tzi]` Backs is cut down to the ID-conversion methods. |
| NC-11 | `learning-path.md:58–60` | `runtime/`, `performance/` and `metaprogramming/` now say "(first 3 docs)", matching the index order. |
| NC-12 | tracing:60 | Meter names: unique dotted hierarchical names (assembly or namespace, for example `HatCo.Store`). Instrument and tag names: OpenTelemetry lowercase dotted names with `_` ✅[^metrics-instr]. |
| NC-13 | streams:16 | Now "File-name case sensitivity follows the file system … the Mac's case-insensitive APFS volume". |
| NC-14 | `concurrency/signaling-and-coordination.md:107` | The row is labelled `Monitor.Wait`/`Pulse` (or `PulseAll`), "measured with `Pulse` and a turn flag". |
| NC-15 | `metaprogramming/expression-trees-and-dynamic.md:113` | Now "Runs interpreted ✅[^aot]; the lab built no Native AOT app, but the interpreter it measured on the JIT (`Compile(true)`) was 50–100 times slower per call ✅[^lab]". |
| All | edited docs | `last-updated` set to 2026-12-02 in the 7 edited concept docs, `io/index.md` and `learning-path.md`. Verification counts set to the real ✅ numbers: caching 68, tracing 76, dates 51, regex 55, streams 52 (signaling 68 and expression trees 68 unchanged). 0 ⚠️ everywhere. `last-verified` and front-matter keys unchanged. |

### Not applied
- No finding was left out.
- `pipelines-and-buffers.md`, `simd-and-vectorization.md`, `assembly-loading-and-unloading.md`, `dotnet/index.md`, `knowledge/index.md` and the six other subtopic indexes needed no change; my review confirmed them.

### Notes
- New URLs:
  - The two Learn pages answered HTTP 200.
  - The `ep-sample-profiler.c` GitHub blob URL answered 503 to curl, like other blob URLs already in these docs. The file exists at release/10.0: `gh api repos/dotnet/runtime/contents/src/native/eventpipe/ep-sample-profiler.c?ref=release/10.0` returned the path and 8,998 bytes.
- Validator: `FAIL (6)`, with no message for any file I own. All six FAILs are KD-9 "last verified 2026-12-01, front-matter says 2026-12-02" in `dotnet/best-practices/` (api-and-type-design, async-and-tasks, naming-and-code-style, performance-strings-and-collections, secure-coding, threads-and-synchronization). That folder is owned by another agent and was mid-edit.
