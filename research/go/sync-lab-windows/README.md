# Go synchronization timing lab, native Windows (tracker item T-80)

Timed benchmarks for a quiet-machine re-run of `knowledge/go/concurrency/synchronization-deep-dive.md` §4 and of `GB-P15` in `knowledge/go/best-practices/performance-and-memory.md`.

**What this is not.** The deep dive's numbers come from lab programs run on 2026-12-01 in `golang:1.27.4` (linux/arm64, Apple M2, GOMAXPROCS 8) on a busy machine (load average 4.7 to 15.7). Those programs were not kept. The benchmarks here were rebuilt from the docs' descriptions on 2026-12-03, starting from the review programs of 2026-12-02 (`research/_audit/windows-review-2026-12-02/go-sync.md`), so they measure what each section describes, not necessarily the original program line by line.

## Versions

| Item | Value |
|---|---|
| Go | 1.27.4, official `go1.27.4.windows-amd64` build (`go version go1.27.4 windows/amd64`), `GOTOOLCHAIN=local` |
| Module | `synclab`, `go 1.27.4`, `golang.org/x/sync` v0.25.0 (errgroup), as in the original lab |
| Machine | Windows 11 Pro 10.0.26300 x64 native, Smart App Control off, Intel Core i7-10750H (6 cores, 12 threads), power plan "Performance" |

## What each benchmark rebuilds

| Benchmark | Doc section | `-cpu` | Notes on the rebuild |
|---|---|---|---|
| `BenchmarkCounter/{Mutex,Atomic,CAS,Channel,Shards8,Shards128,Local}` | §4.1 | 1,2,4,8 | b.N increments by GOMAXPROCS goroutines; fails on a lost update; `CAS` reports `retries/op`; each goroutine picks its shard with a shared atomic id |
| `BenchmarkMapMix/reads={50,90,99,100}/{Mutex,RWMutex,SyncMap,Shards64}` | §4.2 | 1,8 | 1,024 int keys, writes overwrite existing keys, xorshift per goroutine; 64 shards of mutex plus map, padded to 128 bytes |
| `BenchmarkReadSection/cs={1,16,256,4096}/{Mutex,RWMutex}` | §4.3 | 1,8 | 100% reads; the section sums `cs` integers |
| `BenchmarkQueue/pairs={1,4}/{Cond,Channel}` | §4.7, last paragraph | 8 | Capacity 64; the `Cond` queue is a ring buffer with one `sync.Cond`, and both `Put` and `Get` call `Broadcast`; ns/op is per item |
| `BenchmarkTinyTasks/{Sequential,GoroutinePerTask,ErrgroupSetLimit,WorkersOneIndex,WorkersBatch256}` | §4.8 | 1,8 | 10,000 tasks that each sum 16 integers; `ns/task` is the doc's "per task"; `allocs/op` is per 10,000 tasks |
| `BenchmarkChanBuffer/cap={0,1,64,1024}` | §4.9 | 1,8 | One producer (the benchmark loop), one consumer goroutine |
| `BenchmarkConfigRead/{AtomicPointer,RWMutex,Mutex}` | §4.12 | 1,2,4,8 | GOMAXPROCS readers; one background goroutine replaces the 64-byte config in a loop with `runtime.Gosched()` (the doc does not give the write rate) |
| `BenchmarkConfigWrite/{CopyOnWrite,InPlaceRWMutex}` | §4.12, §6.2 | 8 | One goroutine; copy-on-write allocates the 64-byte copy |
| `BenchmarkDeferUnlock/{Defer,Direct}` | §6.1, "`defer mu.Unlock()` is slow" | 8 | One lock/unlock pair per call of a `//go:noinline` function |
| `BenchmarkJSON/v1API/{Marshal,Unmarshal}`, `BenchmarkJSONv2/{Marshal,Unmarshal}` | `GB-P15` | 8 | A 453-byte order with a nested customer, three items and tags (`TestOrderSize` prints the size and SHA-256); built twice: with Go 1.27's defaults, and with `GOEXPERIMENT=nojsonv2` (only `BenchmarkJSON` exists there, because `encoding/json/v2` needs the `jsonv2` experiment) |

The `-cpu` lists follow the columns of the doc's tables. Single-goroutine benchmarks run with `-cpu 8`, the GOMAXPROCS of the original lab.

Not rebuilt here: §4.4 (lock wait under contention), §4.5 (a lock held across a 2 ms call), §4.6 and §4.7's broadcast checks (behaviour, not timing), §4.10 (rate limiting), §4.11 (profiles). They are not in T-80's list.

## How to run

```powershell
$go = "$env:LOCALAPPDATA\Programs\go-lab\1.27.4\go\bin\go.exe"
pwsh -File research/go/sync-lab-windows/run-quiet.ps1 -Go $go -Smoke   # every benchmark once, -benchtime 1x
pwsh -File research/go/sync-lab-windows/run-quiet.ps1 -Go $go          # quiet pass: -count 10, -benchtime 1s
```

`run-quiet.ps1` builds two test binaries into `%TEMP%\sync-lab-windows-bin` (the default build and a `GOEXPERIMENT=nojsonv2` build), then runs eleven groups, one after another, with `-test.benchmem`. Before each group it logs the processor load (`\Processor(_Total)\% Processor Time` and `\System\Processor Queue Length`, 5 one-second samples) to `out/quiet-run.log`: Windows has no load average. The quiet pass writes `out/quiet-<group>.txt`; compare them with the doc's medians using benchstat (`golang.org/x/perf/cmd/benchstat`, the doc used `v0.0.0-20261117185222-4febdb082b2c`).

The quiet pass runs 120 benchmark configurations × 10 counts at about 1.2 s each (the native defer benchmark of 2026-12-03 took 60.95 s for 50), so expect about 25 minutes, plus about 1 minute of load sampling and building; the quiet pass below took 1,664 s (28 minutes).

## Smoke test (2026-12-03, not a timing)

`out/smoke.txt`: all 120 configurations ran once with `-benchtime 1x` and exit code 0, on both binaries, in 57 s including 55 s of load sampling. A run with `-benchtime 2000x` of the counter, queue, configuration and tiny-task benchmarks on 1 and 8 CPUs also passed: no lost update or item. `go vet ./...` passed with and without `GOEXPERIMENT=nojsonv2`; `TestOrderSize` and `TestV2SameBytes` passed: v1 and v2 marshal the order to the same 453 bytes, and the `nojsonv2` build printed the same SHA-256 (`574a2995…`) as the default build. benchstat at the doc's version is installed natively for the comparison (`go install golang.org/x/perf/cmd/benchstat@v0.0.0-20261117185222-4febdb082b2c`).

## Quiet pass (2026-12-03)

Run alone on a quiet machine, 2026-12-02 18:47:07 to 19:14:51 UTC (2026-12-03 local time): 1,664 s in all, every group exit 0, processor time 9.4 to 13.3% and processor queue 0 to 0.2 before each group (`out/quiet-run.log`). Raw outputs: `out/quiet-<group>.txt`; benchstat medians with their spread over the 10 runs: `out/benchstat.txt`. The results, next to the Apple M2 ones, are recorded in `knowledge/go/concurrency/synchronization-deep-dive.md` §4 and §6, `knowledge/go/best-practices/concurrency-and-synchronization.md` and `knowledge/go/best-practices/performance-and-memory.md` (`GB-P15`).
