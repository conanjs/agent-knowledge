---
schema: deep-dive/v1
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 with V8 13.6.233.17-node.58, pointer compression off, image node:24.22.1-alpine, linux arm64 Docker VM with 8 CPUs and 8 GiB of memory on an Apple M2, no container memory limit", "Node.js documentation for v24.22.3; ECMAScript 2027 draft; V8 source at tag 13.6.233.17", "lab runs of 2026-11-26", "matrix re-run of 2026-11-27: macOS 26.1 arm64 with Node.js 24.22.1, 22.23.4 (V8 12.4) and 25.7.0 (V8 14.1), linux x64 emulated with Node.js 24.22.1, Electron 43.7.7 as Node (V8 15.0, pointer compression on), and an emulated linux x64 Node.js 24.22.3 build with pointer compression (V8 13.6)", "narrowing runs of 2026-11-27: Deno 2.9.8 (V8 15.0, linux arm64, pointer compression off) and Electron 38.8.6 as Node (V8 14.0, pointer compression on); Google Chrome 158.0.8127.89 (V8 15.8, macOS arm64, headless, pointer compression on)", "third run of the timing scripts (2026-11-28, evening, quiet machine)", "run of 2026-12-02: Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H, 31.8 GB) with Node.js 22.23.4, 24.22.1 and 25.7.0; Linux x64 in WSL 2 with Node.js 24.22.1, 24.22.3 and 24.22.3 with pointer compression (two timing scripts)", "run of 2026-12-03 (E7w): Electron 45.6.0 from npm (not Authenticode-signed; Node.js 24.23.0 API, V8 15.6.75.63) as Node on Windows 11 x64 native, Smart App Control off: the scripts that print no timing, and later that day the timing scripts and `pretenure-count.mjs` three times each"]
last-updated: 2026-12-03
last-verified: 2026-12-03
synthesized-into:
  - { path: javascript/best-practices/browser-rendering-and-interaction.md, on: 2026-12-03 }
  - { path: javascript/best-practices/measuring-performance.md, on: 2026-12-03 }
  - { path: javascript/best-practices/memory-and-garbage-collection.md, on: 2026-12-03 }
  - { path: javascript/best-practices/nodejs-heap-limits-and-containers.md, on: 2026-12-03 }
  - { path: javascript/best-practices/nodejs-startup.md, on: 2026-12-03 }
  - { path: javascript/best-practices/numbers-and-arrays.md, on: 2026-12-03 }
tags: [v8, nodejs, garbage-collection, scavenger, mark-compact, orinoco, heap, memory-leak, closures, weakref, finalizationregistry, weakmap, external-memory, startup, lazy-parsing, code-cache, startup-snapshot, compile-cache]
ranked-sources: true
---

# V8 memory management and startup in Node.js 24: the garbage collector, what keeps memory alive, and getting code ready to run

## Summary
**TL;DR:** V8 splits its heap into a small young generation, cleaned often by a copying collector (the scavenger), and an old generation, cleaned less often by mark-compact, with most marking done off the main thread. An object reaches the old generation after surviving two scavenges ✅[^lab]. Memory stays alive as long as something reachable points to it, and in this build that includes some surprising paths: a closure's shared context, a 13-character-or-longer `slice()` of a big string, timers and listeners, and a `WeakMap` value until a full collection ✅[^lab]. At startup, V8 only pre-parses most functions and compiles them on first call; a parenthesized function is compiled at once (in one test, a file loaded about twice as slowly when 1 % of its functions ran, measured here on Node.js 24.22.1); a `vm.Script` code cache, a startup snapshot or the Node.js module compile cache reuse earlier work ✅[^lab]. Two results correct common beliefs, each measured here on Node.js 24.22.1 under the conditions given in §3.10 and §4.5: `vm.Script` accepted a code cache whose source had the same length, and then ran the old code; and raising `--max-semi-space-size` changed nothing for a loop whose garbage dies at once ✅[^lab].

**Use this when:**
- you read `--trace-gc` output or `process.memoryUsage()` and want to know what each number means;
- you hunt a memory leak in Node.js and want to know which code shapes keep memory alive;
- you decide whether to tune `--max-semi-space-size` or `--max-old-space-size`, or to call `global.gc()`;
- you use `WeakMap`, `WeakRef` or `FinalizationRegistry` and need to know what they promise;
- you want a Node.js program or a tool to start faster: lazy compilation, parenthesized functions, `vm.Script` cached data, `--build-snapshot`, `module.enableCompileCache()`.

**Depth:** the heap's spaces in this build; the scavenger and promotion; mark-compact; parallel, incremental, concurrent and idle-time work (the Orinoco project); every field of a `--trace-gc` line; write barriers; allocation-site pretenuring; heap-limit flags and how they add up; external memory; what keeps memory alive, each with a measured example; what the ECMAScript specification does not promise about weak references; the scanner, the preparser and lazy compilation; eager-compilation hints; the code cache; startup snapshots; the module compile cache; twelve corrections of popular advice. Every claim about this build is checked by a script whose code and output are embedded. Compiler tiers and deoptimization are in `v8-compiler-pipeline-deep-dive.md`; how objects, arrays and strings are laid out is in `v8-object-and-value-representation-deep-dive.md`.

## 1. Mental model

**Two ideas carry the whole doc.**

1. **Memory is freed by reachability, in generations.** The collector keeps what can be reached from the roots (the stack, globals, handles held by Node.js) and frees the rest; [objects-references-and-this.md](../javascript/object-basics/objects-references-and-this.md) explains reachability itself. V8 adds a bet on age: most objects die young ✅[^trash], so new objects go to a small area that is cleaned often and cheaply, and only objects that keep surviving move to the large area that is cleaned rarely.
2. **Startup is work that can be skipped or reused.** V8 does not compile a function until it is called ✅[^lab]. What it did compile can be saved and reused: as a code cache (bytecode for one script), as a startup snapshot (a whole heap after your setup code ran), or as Node.js's on-disk compile cache ✅[^nodevm][^nodev8][^nodemodule].

**Analogy.** The young generation is the in-tray on a desk: new papers land there, and every so often you sweep it, keeping only the few papers still needed by moving them to a second tray. A paper kept twice goes to the filing cabinet (the old generation). The cabinet is tidied rarely, and mostly by an assistant working in the background while you keep working.

### Words first

| Term | Plain meaning | Analogy | Concrete example (this build) |
|---|---|---|---|
| Heap | The memory where V8 stores JavaScript objects | A warehouse | `v8.getHeapSpaceStatistics()` lists 13 spaces (§3.1) |
| GC (garbage collection) | Finding objects nothing can reach any more and reusing their memory | Throwing away mail nobody will read | `--trace-gc` prints one line per collection |
| Mutator | The program itself, which changes ("mutates") the object graph while the GC works | The office staff who keep adding papers while the cleaner works | `current mu = 0.702` means JavaScript ran 70.2 % of the time since the last major GC (§3.3) |
| Young generation (new space) | The small area where new objects are allocated | The in-tray | `new_space` used 546 KB at startup (§3.1) |
| Semi-space | One of the two halves of the young generation; the scavenger copies survivors from one half to the other | Two in-trays: sort from the full one into the empty one | With `--max-semi-space-size=1` the new space stayed at 2 MiB (§4.5) |
| Scavenge (minor GC) | The young-generation collection: copy the live objects out, drop the rest in one go | Moving the few papers you keep, then emptying the tray | `Scavenge 8.4 (13.1) -> 4.8 (13.6) MB` (§3.3) |
| Promotion | Moving an object that survived two scavenges into the old generation | Filing a paper that was kept twice | `young=false` after the second scavenge (§3.2) |
| Old generation (old space) | The large area for long-lived objects | The filing cabinet | `old_space` grew by 627 KB when 20,000 objects were promoted (§3.2) |
| Mark-compact (major GC) | The old-generation collection: mark what is reachable, sweep the rest, sometimes move objects together | A full office clean-up with defragmenting of shelves | `Mark-Compact 53.3 (74.0) -> 46.9 (112.0) MB` (§3.3) |
| Pause | Time the main thread is stopped for GC | The office closed while the cleaner works | `22.67 / 0.00 ms` in a `--trace-gc` line |
| Parallel / incremental / concurrent GC | Helper threads work during a pause / the main thread does small slices between JavaScript / helper threads work while JavaScript runs ✅[^trash] | Several cleaners at once / cleaning one drawer between tasks / a cleaner working beside you | `(+ 0.0 ms in 11 steps since start of marking ...)` (§3.3) |
| Write barrier | A few instructions V8 adds to every pointer store so the GC learns about the new pointer | A note left on the cabinet: "this file now points to a paper in the in-tray" | `holder.key = {}` stores a pointer and runs the barrier (§3.5) |
| Allocation site, memento | The place in code that creates objects, and a small tag V8 attaches to new objects to remember that place ✅[^memento] | A return address on each parcel | `AllocationSite(0x122eae39d9)` in `--trace-pretenuring-statistics` (§3.6) |
| Pretenuring | Allocating straight into the old generation when a site's objects almost always survive | Filing a paper directly when you know you keep that kind | `maybe tenure => tenure` (§3.6) |
| Large object space | A separate space for objects too big to copy cheaply | A pallet stored on the floor, not on a shelf | A 2,000,000-element array went to `new_large_object_space` (+15,625 KB) (§3.1) |
| External memory | Memory outside the V8 heap that a JavaScript object owns | A storage unit across town, rented by a paper in the cabinet | `new ArrayBuffer(64 MiB)`: `external +64`, `heapUsed 0` (§3.8) |
| RSS (resident set size) | The process memory actually held in RAM | The floor space the warehouse really occupies | An untouched 64 MiB `ArrayBuffer` added 0 MiB of RSS (§3.8) |
| Context (closure context) | A heap object holding the variables a closure captures; all closures of one scope share it | One shared locker for a whole team | 10 tiny closures kept 76.3 MiB alive (§4.1) |
| Sliced string | A string that points into a bigger parent string instead of copying ✅[^strh] | A bookmark that keeps the whole book on the shelf | A 20-character slice kept a 16 MiB string alive (§4.3) |
| `WeakMap`, `WeakRef`, `FinalizationRegistry` | A map whose keys do not keep values alive; a reference that does not keep its target alive; a callback request for after a target is collected | A coat-check ticket that becomes void if the coat is thrown away; a note "tell me when it is gone" | `deref()` turned `undefined` only after a GC in a later job (§4.4) |
| Scanner, parser | The scanner turns source text into tokens; the parser builds a syntax tree from them | Reading letters into words, then words into sentences | `function plain() { return 1; }` |
| Preparsing (lazy parsing) | A quick pass that checks a function's syntax and notes which outer variables it uses, without building its tree ✅[^preparse] | Skimming a chapter to see who it mentions, without reading it | `plain  preparse-resolution -> full-parse -> ...` (§3.9) |
| Lazy compilation | Turning a function into bytecode only when it is first called | Cooking a dish only when ordered | `neverCalled  preparse-resolution` and nothing else (§3.9) |
| PIFE (parenthesized function expression) | `(function () { ... })`; V8 guesses it is called at once and compiles it eagerly ✅[^preparse] | A dish ordered with the table booking | `wrapped  full-parse -> interpreter` (§3.9) |
| Bytecode | The compact instructions V8's interpreter runs | A recipe card | What a code cache stores |
| Code cache | Serialized bytecode of one script, reused to skip compiling | A stack of pre-written recipe cards | 2,516,608 bytes for a 3,000-function script (§4.7) |
| Startup snapshot | A serialized heap after setup code ran, loaded instead of running that code again | A photo of the set table, rebuilt instantly | An 8.5 MiB blob; start took 20.1 ms instead of 187.4 ms (§4.8) |
| Module compile cache | Node.js's on-disk code cache for every module it loads ✅[^nodemodule] | A shared recipe-card cabinet in the kitchen | `module.enableCompileCache('/tmp/ncc')` (§4.9) |

## 2. Concept architecture

**The heap, by space.** New objects go to the young generation (`new_space`), or to `new_large_object_space` when they are big; survivors move to `old_space` (or `large_object_space`); compiled machine code lives in `code_space`; `read_only_space` and the `trusted_*` and `shared_*` spaces hold V8's own data ✅[^lab]. Memory outside the heap that objects own (`ArrayBuffer` and `Buffer` contents) is "external" ✅[^nodeproc].

**The collectors.**

| Collector | Cleans | How | Threads in this build |
|---|---|---|---|
| Scavenger (minor GC) | young generation | copies survivors between two semi-spaces; promotes objects that survive twice ✅[^trash][^scav] | parallel: helper threads during the pause ✅[^trash]; `--parallel-scavenge` is on by default ✅[^lab] |
| Mark-compact (major GC) | whole heap | marks reachable objects, sweeps the rest, compacts some pages ✅[^trash] | marking starts incrementally and runs concurrently ✅[^cmark]; `--incremental-marking`, `--concurrent-marking`, `--concurrent-sweeping` and `--parallel-compaction` are on by default ✅[^lab] |

Orinoco is the code name of the V8 project that made these collectors parallel, incremental and concurrent ✅[^trash]. `--minor-ms` (a mark-sweep young-generation collector) exists in this build but is off by default ✅[^lab].

**What keeps memory alive** (§4): anything reachable from a root. The paths a developer creates without seeing them are closure contexts, timers and event listeners, sliced strings, and `WeakMap` values whose key is still waiting for a major GC ✅[^lab].

**Startup pipeline** (§3.9 to §3.12): source text → scanner → parser, which pre-parses most functions → bytecode for the top-level code and for eagerly compiled functions → run; every other function is compiled on its first call ✅[^lab]. Three caches can skip part of this: the `vm.Script` code cache, Node.js's module compile cache, and a startup snapshot that also skips running the setup code ✅[^nodevm][^nodemodule][^nodev8]. What happens after bytecode (the Sparkplug, Maglev and TurboFan tiers) is in [v8-compiler-pipeline-deep-dive.md](v8-compiler-pipeline-deep-dive.md).

## 3. How it works

All lab scripts in this doc ran with this command, from the folder holding the script, with the flags shown in each output block ✅[^lab]:

```sh
docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node [flags] <script>.mjs
```

Each script prints its Node.js and V8 versions first. The machine is a Docker VM on Apple silicon (arm64) with 8 CPUs and 8 GiB of memory and no container memory limit; heap limits and default sizes below depend on that.

**How to read the timings.** The machine is one Apple M2 laptop, macOS 26.1; the Linux builds ran in containers in a virtual machine on it, and the x64 builds are emulated ✅[^lab-matrix]. Every count of passes comes from one of two runs, and every timing from those two and, where marked, a third. The first run: the baseline on 2026-11-26 (Node.js 24.22.1 in a container, plus an independent re-run the same day), the other builds, Deno, Electron and headless Chrome 158 on 2026-11-27, before the lab machine was restarted; no script of this doc opened a visible browser window. The re-run (2026-11-28, after the restart): screen unlocked, one browser window at a time, one timing run at a time, every script extracted from this doc again ✅[^lab-matrix]. Machine load: for the first run, load not recorded, except the Chrome runs of `forced-gc.mjs` (a load average of 8 to 12 from other jobs) and the macOS snapshot timings ("with other jobs running", no figure); for the re-run, a load average of 20 or more from other jobs during the timing runs, 20 to 37 for the Chrome runs of `forced-gc.mjs`, as observed while the re-run went on (load not recorded per run: no load line was saved with any output of the re-run) ✅[^lab-matrix]. The re-run timed each timing script three times on the baseline and on the macOS builds, and once on the emulated builds; where this doc gives "re-run" values, they are the medians each of those runs printed. The third run (2026-11-28, evening, quiet machine), from 20:00 to 23:10, covered the timing scripts only, with exactly the commands of the re-run: three runs on each environment (the baseline, the three macOS Node.js builds and Electron 43; for `gc-major.mjs` also Deno 2.9.8 and Electron 38.8.6; for `forced-gc.mjs` also the headless Chrome 158 page), ordered round by round, one run at a time; each run started only when the one-minute load average was below 3.0; no other lab job, agent or container ran, while the owner's own desktop applications (a browser among them) stayed open and in use; mains power, screen unlocked, no visible browser window. For this doc: 93 runs, all completed, at a one-minute load average of 1.64 to 2.98 at the start of the runs (median 2.44) ✅[^lab-matrix]. Not in the third run: the scripts whose results are counts, bytes, heap limits or pretenuring passes (`spaces.mjs`, `promotion.mjs`, `pretenure.mjs`, `pretenure-count.mjs`, `heap-limit.mjs`, `external.mjs`, `alloc-rate.mjs`, `lazy-events.mjs`, `hint-variants.mjs`, the cache-check and retention scripts of §3.10 and §4.1 to §4.4, `null.mjs`, `weakmap-toplevel.mjs`), the Chrome probe of §3.8, `gc-trace.mjs` and `gc-major.mjs` on the builds whose times this doc does not quote, the emulated builds, and the 1,000- and 10,000-function variations of §4.6 and §4.7 (first run only). No third output block was added: the third run's values stand in a table row or a sentence, or in one comment line under the re-run's line of an output block. The third run is the only one made under a controlled load, so where the runs differ, its values are the ones to quote for a quiet machine; the earlier values stay as the record of what load and uncontrolled conditions do. The conclusions are the order of the alternatives and the ratio between them, which held in all three runs unless a part says otherwise; the absolute times are quoted as the machine printed them under that load and will differ on another machine or under another load.

### 3.1 The heap's spaces in this build

`v8.getHeapSpaceStatistics()` lists 13 spaces in Node.js 24.22.1. A thousand small objects land in `new_space`; one 2,000,000-element array (about 15 MiB) lands directly in `new_large_object_space` ✅[^lab]. The same 13 spaces were listed on V8 14.1 (Node.js 25.7.0) and V8 15.0 (Electron 43); V8 12.4 (Node.js 22.23.4) listed 11, without `shared_trusted_space` and `shared_trusted_large_object_space`. With pointer compression on, the array took 7,813 KB, half the size, both in Electron 43 (V8 15.0) and in a Node.js 24.22.3 build of the same V8 13.6 with compression on (emulated x64, where the official build gave 15,625 KB), so pointer compression is the cause ✅[^lab-matrix]. The Node.js docs warn that neither the order nor the presence of a space is guaranteed from one V8 version to the next ✅[^nodev8], so code should look a space up by name and tolerate its absence.

<details><summary>Lab: spaces.mjs</summary>

```js
import v8 from 'node:v8';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const used = () => Object.fromEntries(v8.getHeapSpaceStatistics().map((s) => [s.space_name, s.space_used_size]));
const before = used();
const small = Array.from({ length: 1000 }, (_, i) => ({ i }));   // many small objects
const big = new Array(2_000_000).fill(0);                         // one 15 MiB object
const after = used();
console.log('space name                         used KB   change after allocating');
for (const name of Object.keys(after))
  console.log(`${name.padEnd(34)} ${String(Math.round(after[name] / 1024)).padStart(7)}   ${String(Math.round((after[name] - before[name]) / 1024)).padStart(6)}`);
console.log(`heap_size_limit: ${Math.round(v8.getHeapStatistics().heap_size_limit / 2 ** 20)} MiB (kept ${small.length} + ${big.length})`);
```

```text
$ node spaces.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
space name                         used KB   change after allocating
read_only_space                          0        0
new_space                              546       61
old_space                             2911        3
code_space                              25        0
shared_space                             0        0
trusted_space                          780        1
shared_trusted_space                     0        0
new_large_object_space               15625    15625
large_object_space                     256        0
code_large_object_space                  0        0
shared_large_object_space                0        0
shared_trusted_large_object_space        0        0
trusted_large_object_space               0        0
heap_size_limit: 2240 MiB (kept 1000 + 2000000)
```
</details>

### 3.2 The young generation, the scavenger and promotion

**What the engine does.** New objects are allocated in the young generation, which uses a semi-space design ✅[^trash]. A scavenge copies the live objects from the full half ("From-Space") into the empty half ("To-Space") ✅[^trash]. An object that survives one scavenge is copied into the intermediate generation, and one that survives another is moved into the old generation ✅[^scav]. Dead objects cost nothing: they are simply not copied. Helper threads share the copying through a global work list ✅[^scav].

**Why it helps.** The cost of a scavenge follows the number of survivors, not the amount allocated, and most objects die young ✅[^trash]. Short-lived temporaries are therefore cheap, as long as they do die.

**See it yourself.** `%InYoungGeneration(obj)` (with `--allow-natives-syntax`) and `gc({ type: 'minor' })` (with `--expose-gc`) show promotion directly. `gc()` with no argument runs a major, synchronous GC; `{ type: 'minor' }` asks for a minor one ✅[^gcext]. Here 20,000 objects held by one array were still young after the first scavenge and in the old generation after the second; `old_space` grew by 627 KB at that moment ✅[^lab]. The two-scavenge result was the same on all seven builds of the matrix; with pointer compression on, `old_space` grew by 391 KB instead, in Electron 43 (V8 15.0) and in the Node.js 24.22.3 build of V8 13.6 with compression (the official x64 build of that V8: 627 KB), so pointer compression is the cause ✅[^lab-matrix].

<details><summary>Lab: promotion.mjs</summary>

```js
import v8 from 'node:v8';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const kb = (name) => Math.round(v8.getHeapSpaceStatistics().find((s) => s.space_name === name).space_used_size / 1024);
const show = (label, o) =>
  console.log(`${label.padEnd(26)} young=${%InYoungGeneration(o)}  new_space=${String(kb('new_space')).padStart(5)} KB  old_space=${String(kb('old_space')).padStart(5)} KB`);

globalThis.gc(); // start from a clean heap: a full GC empties the young generation
// 20,000 small objects held by one array (all allocated in the young generation)
const survivors = Array.from({ length: 20_000 }, (_, i) => ({ i }));
show('just allocated', survivors[0]);
globalThis.gc({ type: 'minor' });
show('after 1st scavenge', survivors[0]);
globalThis.gc({ type: 'minor' });
show('after 2nd scavenge', survivors[0]);
```

```text
$ node --expose-gc --allow-natives-syntax promotion.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
just allocated             young=true  new_space=  687 KB  old_space= 2933 KB
after 1st scavenge         young=true  new_space=  659 KB  old_space= 2934 KB
after 2nd scavenge         young=false  new_space=    1 KB  old_space= 3561 KB
```
</details>

**Since when.** The parallel scavenger was described by the V8 team on 29 November 2017 ✅[^scav]; the two-survival rule is in the 3 January 2019 overview ✅[^trash] and holds in this build ✅[^lab].

### 3.3 The old generation, mark-compact, and reading `--trace-gc`

**What the engine does.** A major GC runs in three phases: marking (finding the reachable objects), sweeping (turning the gaps into free lists) and compacting (moving objects off fragmented pages) ✅[^trash]. It covers the whole heap, so it costs more than a scavenge and runs less often.

**One `--trace-gc` line, field by field.** The format string is in `GCTracer::Print` ✅[^gctracer]. Taking the major GC that this build started on its own while a program kept 2,000,000 objects alive ✅[^lab]:

```text
[1:0xffffa0590000]       78 ms: Mark-Compact 53.3 (74.0) -> 46.9 (112.0) MB, pooled: 0 MB, 22.67 / 0.00 ms  (+ 0.0 ms in 11 steps since start of marking, biggest step 0.0 ms, walltime since start of marking 24 ms) (average mu = 0.702, current mu = 0.702) finalize incremental marking via stack guard; GC in old space requested
```

| Field | Value here | Meaning (from `gc-tracer.cc` ✅[^gctracer]) |
|---|---|---|
| `[1:0xffffa0590000]` | process 1, isolate address | process id and the V8 isolate (one per thread running JavaScript) |
| `78 ms` | | time since the isolate started |
| `Mark-Compact` | | the collector: `Scavenge` for a minor GC, `Mark-Compact` for a major one; the format can add ` (reduce)` when the GC was asked to reduce memory, and ` (interleaved)` when a young GC ran while a full GC was in progress (neither appeared in these runs) |
| `53.3 (74.0) -> 46.9 (112.0) MB` | | size of the objects on the heap when the GC started (`SizeOfObjects()`, which still includes garbage not yet freed) → when it ended; the number in parentheses is the size the memory allocator holds for heap pages, before → after. The source does not call either number "live" or "committed" |
| `pooled: 0 MB` | | memory in pooled pages: the pooled page count × the page size |
| `22.67 / 0.00 ms` | | length of this pause on the main thread / time spent in external callbacks within it (weak handles, GC prologue and epilogue callbacks) |
| `(+ 0.0 ms in 11 steps since start of marking, biggest step 0.0 ms, walltime since start of marking 24 ms)` | | only for a major GC that began with incremental marking: main-thread time in incremental steps, how many, the longest one, and the wall time from the start of marking to the end of this pause |
| `average mu = 0.702, current mu = 0.702` | | mutator utilization ("mu"): the share of the time since the previous mark-compact in which JavaScript ran, not the GC; `current` is for this cycle, `average` is `average_mutator_duration_ / average_total_duration` |
| `finalize incremental marking via stack guard` | | the reason for this GC |
| `GC in old space requested` | | the collector's own reason for picking this collector |

Reading the example: marking began 24 ms before the end of the pause (`end_time - incremental_marking_start_time`), the main thread spent 0.0 ms in its 11 incremental steps, and the 22.67 ms pause finished the work. The step figures vary: in three further runs the same script printed 12 to 19 steps and 0.1 ms, and the pause was 14.6 to 15.0 ms (first run, 2026-11-26). In the re-run (2026-11-28, after the restart; one run, under a load average of 20 or more from other jobs, load not recorded per run) the same line printed 12 steps taking 0.4 ms, a biggest step of 0.1 ms, 55 ms of wall time since the start of marking and a 49.23 ms pause, above the first run's 14.6 to 22.67 ms; the field layout and the reason were the same ✅[^lab-matrix]. In the third run (2026-11-28, evening, quiet machine; three runs at a load average of 2.76, 2.15 and 2.07) the pause was 14.10, 25.54 and 14.25 ms, after 6, 10 and 11 steps taking 0.1, 0.0 and 0.1 ms (biggest step 0.1, 0.0 and 0.0 ms) and 16, 27 and 15 ms of wall time since the start of marking, with the same layout and reason ✅[^lab-matrix]. Together the three runs put this pause at about 14 to 26 ms on a quiet machine, close to the first run; the re-run's 49.23 ms came with its load of 20 or more, and even quiet runs differed by a factor of 1.8. The rest of the marking ran on other threads, which `--concurrent-marking` (on by default here ✅[^lab]) allows ✅[^cmark].

A forced `gc()` looks different: `Mark-Compact 5.9 (13.6) -> 4.0 (13.1) MB, ... 1.81 / 0.00 ms ... testing; GC in old space requested`, with no incremental part, because it marks the whole heap inside one pause ✅[^lab]. Scavenges in the same run print `allocation failure` as their reason ✅[^lab]. That forced pause was 1.81 ms in the first run (2026-11-26) and 3.64 ms in the re-run (2026-11-28, after the restart, one run, load not recorded per run), with the same ten scavenges before it ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; loads 2.74, 2.17 and 1.91) gave 2.04, 1.48 and 1.69 ms, each after ten scavenges with the same reasons ✅[^lab-matrix]: the quiet runs agree with the first run, and the re-run's 3.64 ms was the highest of the five.

<details><summary>Lab: gc-trace.mjs (scavenges and one forced mark-compact)</summary>

```js
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
let keep = [];
// Short-lived garbage: 200,000 small objects, most dropped at once.
for (let i = 0; i < 200_000; i++) { const o = { i, s: 'item' + i }; if (i % 100 === 0) keep.push(o); }
console.log(`kept ${keep.length} objects; calling gc() for a full collection`);
globalThis.gc();
console.log('done');
```

```text
$ node --trace-gc --expose-gc gc-trace.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
[1:0xffff797a0000]       18 ms: Scavenge 4.8 (5.8) -> 4.1 (6.8) MB, pooled: 0 MB, 0.36 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffff797a0000]       19 ms: Scavenge 4.8 (6.8) -> 4.3 (7.1) MB, pooled: 0 MB, 0.46 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffff797a0000]       20 ms: Scavenge 5.1 (7.1) -> 4.5 (9.1) MB, pooled: 0 MB, 0.48 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffff797a0000]       21 ms: Scavenge 6.3 (9.1) -> 4.7 (9.1) MB, pooled: 0 MB, 0.33 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffff797a0000]       22 ms: Scavenge 6.3 (9.1) -> 4.7 (9.1) MB, pooled: 0 MB, 0.45 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffff797a0000]       23 ms: Scavenge 6.3 (9.1) -> 4.7 (9.1) MB, pooled: 0 MB, 0.32 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffff797a0000]       23 ms: Scavenge 6.3 (9.1) -> 4.8 (9.1) MB, pooled: 0 MB, 0.31 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffff797a0000]       24 ms: Scavenge 6.4 (9.1) -> 4.8 (13.1) MB, pooled: 0 MB, 0.54 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffff797a0000]       26 ms: Scavenge 8.4 (13.1) -> 4.8 (13.1) MB, pooled: 0 MB, 0.37 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffff797a0000]       27 ms: Scavenge 8.4 (13.1) -> 4.8 (13.6) MB, pooled: 0 MB, 0.36 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
kept 2000 objects; calling gc() for a full collection
[1:0xffff797a0000]       29 ms: Mark-Compact 5.9 (13.6) -> 4.0 (13.1) MB, pooled: 0 MB, 1.81 / 0.00 ms  (average mu = 0.931, current mu = 0.931) testing; GC in old space requested
done
# re-run, 2026-11-28, after the restart, one run (a load average of 20 or more from other jobs, load not recorded per run): the same 10 Scavenge
# lines and 1 Mark-Compact line with the same reasons; scavenge pauses 0.31 to 1.60 ms (above: 0.31 to 0.54), Mark-Compact 5.8 (13.3) -> 4.0 (13.3) MB, 3.64 ms (above: 1.81)
# third run (2026-11-28, evening, quiet machine), three runs (load 2.74, 2.17, 1.91): 10 Scavenge lines and 1 Mark-Compact line in each, the same reasons;
# scavenge pauses 0.27 to 0.72 ms; Mark-Compact 5.9 (13.3) -> 4.0 (13.3), 5.9 (13.1) -> 4.0 (13.1), 5.9 (13.1) -> 4.0 (13.1) MB; 2.04, 1.48, 1.69 ms
```
</details>

<details><summary>Lab: gc-major.mjs (a mark-compact started by V8 itself)</summary>

```js
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
// Keep growing a long-lived structure so the old generation fills and V8 starts a major GC on its own.
const keep = [];
for (let round = 0; round < 40; round++) {
  const chunk = [];
  for (let i = 0; i < 50_000; i++) chunk.push({ round, i });
  keep.push(chunk);
}
console.log(`kept ${keep.length} chunks`);
```

```text
$ node --trace-gc gc-major.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
[1:0xffffa0590000]       17 ms: Scavenge 4.8 (5.8) -> 4.3 (6.8) MB, pooled: 0 MB, 0.43 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffffa0590000]       18 ms: Scavenge 4.8 (6.8) -> 4.6 (9.1) MB, pooled: 0 MB, 0.57 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffffa0590000]       20 ms: Scavenge 7.1 (9.9) -> 6.4 (13.7) MB, pooled: 0 MB, 1.51 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffffa0590000]       23 ms: Scavenge 9.7 (14.5) -> 8.8 (15.6) MB, pooled: 0 MB, 1.90 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffffa0590000]       27 ms: Scavenge 11.6 (16.4) -> 10.8 (26.2) MB, pooled: 0 MB, 2.53 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffffa0590000]       35 ms: Scavenge 19.6 (28.7) -> 17.3 (44.9) MB, pooled: 0 MB, 5.53 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffffa0590000]       48 ms: Scavenge 31.4 (48.4) -> 27.9 (52.1) MB, pooled: 0 MB, 7.22 / 0.00 ms  (average mu = 1.000, current mu = 1.000) allocation failure; 
[1:0xffffa0590000]       78 ms: Mark-Compact 53.3 (74.0) -> 46.9 (112.0) MB, pooled: 0 MB, 22.67 / 0.00 ms  (+ 0.0 ms in 11 steps since start of marking, biggest step 0.0 ms, walltime since start of marking 24 ms) (average mu = 0.702, current mu = 0.702) finalize incremental marking via stack guard; GC in old space requested
kept 40 chunks
# re-run, 2026-11-28, after the restart, one run (a load average of 20 or more from other jobs, load not recorded per run): 7 Scavenge lines,
# 1.73 to 24.52 ms (above: 0.43 to 7.22), then Mark-Compact 61.2 (111.6) -> 52.4 (118.0) MB, 49.23 / 0.00 ms (+ 0.4 ms in 12 steps since start
# of marking, biggest step 0.1 ms, walltime since start of marking 55 ms) (average mu = 0.749, current mu = 0.749), the same reason
# third run (2026-11-28, evening, quiet machine), three runs (load 2.76, 2.15, 2.07): 7, 7 and 8 Scavenge lines, 0.42 to 7.02 ms; then Mark-Compact
# 50.1 (71.0) -> 44.4 (109.4), 55.6 (75.9) -> 48.3 (113.5), 50.0 (68.5) -> 45.6 (110.8) MB; 14.10, 25.54, 14.25 / 0.00 ms; 6, 10, 11 steps; mu 0.794, 0.662, 0.785; the same reason
```
</details>

The times in these lines change from run to run; the field layout does not. Across versions the fields stayed the same, but the spelling moved: V8 14.1 (Node.js 25.7.0) and V8 15.0 (Electron 43) print `pooled: 0.0 MB` and one space, not two, before `(average mu`, and V8 15.0 named the V8-started major GC `Incremental Mark-Compact`, where V8 13.6 and 14.1 print `Mark-Compact` ✅[^lab-matrix]. V8 13.6 with pointer compression on (Node.js 24.22.3) printed the V8 13.6 spelling and `Mark-Compact`, so neither change comes from compression ✅[^lab-matrix]. Deno 2.9.8 (V8 15.0) printed `Incremental Mark-Compact` too, and Electron 38.8.6 (V8 14.0) `Mark-Compact`; both printed `pooled:` with a decimal (`0.0 MB` in most lines, `0.5 MB` in one Deno line) and one space: the name was seen with V8 15.0 in two embedders, the spacing and decimal on V8 14.0, 14.1 and 15.0 ✅[^lab-matrix]. A parser of `--trace-gc` lines should not depend on that spacing or that name. `--trace-gc-verbose` adds a per-space table after each line, `--trace-gc-nvp` prints one `name=value` line per GC, and `--trace-gc-ignore-scavenger` hides scavenges ✅[^lab].

### 3.4 Parallel, incremental, concurrent and idle-time work (Orinoco)

| Technique | What it means ✅[^trash] | In this build |
|---|---|---|
| Parallel | the main thread and helper threads do about equal work at the same time, during a pause | scavenges, the marking pause (`--parallel-marking`) and compaction (`--parallel-compaction`) are parallel by default ✅[^lab] |
| Incremental | the main thread does small pieces of work between pieces of JavaScript | `--incremental-marking` on ✅[^lab]; the trace shows the steps (§3.3) |
| Concurrent | helper threads work while JavaScript keeps running | `--concurrent-marking` and `--concurrent-sweeping` on ✅[^lab] |
| Idle time | optional GC work done when the embedder reports that it is idle | described for Chrome's scheduler, which tells V8 when an idle period begins ✅[^idle] |

Concurrent marking happens mostly on worker threads while the application runs, and shipped by default in Chrome 64 and Node.js 10; the V8 team's benchmarks (11 June 2018) showed 60–70 % less marking time on the main thread ✅[^cmark]. Incremental marking splits the marking work into small chunks ✅[^cmark]. The idle-time post (7 August 2015) describes idle tasks that run "when the scheduler determines it is in an idle period" ✅[^idle]; the Node.js documentation read for this doc does not say whether Node.js reports idle periods to V8, so this doc makes no claim about idle-time GC in Node.js.

### 3.5 Write barriers, in one paragraph

A scavenge must find every old object that points into the young generation, without walking the whole old generation. V8 therefore runs a write barrier on pointer stores, which records old-to-new references ✅[^trash]; those references, kept in per-page remembered sets, are roots of the scavenge ✅[^scav]. During concurrent or incremental marking the barrier also keeps the invariant that no black (already scanned) object points to a white (not yet found) one, by marking the newly stored value ✅[^cmark]. How values are tagged as pointers or small integers is in [v8-object-and-value-representation-deep-dive.md](v8-object-and-value-representation-deep-dive.md).

### 3.6 Allocation sites and pretenuring

**What the engine does.** V8 tags new objects with an allocation memento that points back to the code that created them, and uses the share of tagged objects found alive in a scavenge to estimate the lifetime of each site's objects; one use is pretenuring, allocating a site's objects directly in the old generation ✅[^memento]. That skips copying objects that would be promoted anyway.

**See it yourself.** `--trace-pretenuring-statistics` prints the decision for each site: created and found mementos, their ratio, the threshold (0.85 here) and the state change, such as `maybe tenure => tenure` ✅[^lab]. In a loop that keeps 3,000,000 objects from one object literal, the last object allocated was already in the old generation in 10 of 10 runs; with `--no-allocation-site-pretenuring` it was young in 10 of 10 ✅[^lab]. On macOS with V8 13.6 and 14.1, on emulated x64 with the official build (E2) and with V8 15.0 (Electron 43) the default gave 10 of 10 when run alone (9 of 10 in some passes run beside other labs); on V8 12.4 (Node.js 22.23.4) it gave 0 of 10 in three passes, because the site stayed at `maybe tenure`; V8 15.0 printed `threshold=0.80`, not 0.85; V8 13.6 with pointer compression on (Node.js 24.22.3) printed 0.85, so the new threshold does not come from compression ✅[^lab-matrix]. Deno 2.9.8 (V8 15.0) printed 0.80 as well, and Electron 38.8.6 (V8 14.0) 0.85: 0.80 was seen with V8 15.0 in two embedders and not with V8 14.0 or 14.1 ✅[^lab-matrix]. That build, emulated on x64, gave 3 to 9 of 10 in fifteen passes with the default (first run (2026-11-27): 9, 9, 4, 6, 7 in the first session; 9, 7, 7, 4, 9 in a second, run in turn with the official build while the machine was busy; re-run (2026-11-28, after the restart): 6, 3, 7, 5, 4), never 10; the official build of the same V8 in the same VM gave 10 of 10 in twelve of thirteen passes and 9 once (seven of eight passes and 9 once in the first run, five of five in the re-run); with `--no-allocation-site-pretenuring` both gave 0 of 10 in every pass. The cause is not isolated (a compression build also differs in its Node.js patch version, and the counts may depend on timing under emulation) ✅[^lab-matrix]. The trace lines and their counts vary between runs, and in one of three traced runs the site was still at `maybe tenure` when the loop ended, so that run printed `young=true`; the 10-of-10 counts were the same in every pass of the first run (2026-11-26) ✅[^lab]. In ten passes on the baseline in the re-run (2026-11-28, after the restart), with other jobs loading the machine (a load average of 20 or more from other jobs; load not recorded per run), the default gave 10 of 10 in five, 9 of 10 in one and 8 of 10 in four, and `--no-allocation-site-pretenuring` 0 of 10 in every pass; five passes each on macOS with Node.js 24.22.1 and 25.7.0, in Electron 43 and on emulated x64 with the official build gave 10 of 10 every time, and Node.js 22.23.4 0 of 10 ✅[^lab-matrix]. So "10 of 10" is the usual count on a quiet machine, not a guarantee; the cause of the 8 and 9 is not isolated (timing under load is the likely one).

<details><summary>Lab: pretenure.mjs and pretenure-count.mjs</summary>

```js
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}; flags: ${process.execArgv.join(' ')}`);
// One allocation site (the object literal in makeNode) whose objects almost all survive.
const list = [];
function makeNode(i) { return { i, next: null }; }
for (let i = 0; i < 3_000_000; i++) list.push(makeNode(i));
const last = list[list.length - 1];   // allocated last, after the loop got hot and optimized
console.log(`last object pushed in the hot loop: young=${%InYoungGeneration(last)}`);
```

```js
// Runs pretenure.mjs in 10 fresh processes per setting and counts where its last object was allocated.
import { execFileSync } from 'node:child_process';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
for (const flags of [[], ['--no-allocation-site-pretenuring']]) {
  let old = 0;
  for (let i = 0; i < 10; i++) {
    const out = execFileSync(process.execPath, ['--allow-natives-syntax', ...flags, 'pretenure.mjs'], { encoding: 'utf8' });
    if (out.includes('young=false')) old++;
  }
  console.log(`${(flags.join(' ') || 'default (pretenuring on)').padEnd(34)} last object already in the old generation in ${old} of 10 runs`);
}
```

```text
$ node --allow-natives-syntax --trace-pretenuring-statistics pretenure.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64; flags: --allow-natives-syntax --trace-pretenuring-statistics
[1:0xffff8e0f0000] pretenuring: AllocationSite(0x122eae39d9): (created, found, ratio) (6658, 6658, 1.000000) undecided => maybe tenure
[1:0xffff8e0f0000] pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=6658 tenured=0 not_tenured=1
[1:0xffff8e0f0000] pretenuring: AllocationSite(0x122eae39d9): (created, found, ratio) (2816, 2816, 1.000000) maybe tenure => maybe tenure
[1:0xffff8e0f0000] pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=2816 tenured=0 not_tenured=1
[1:0xffff8e0f0000] pretenuring: AllocationSite(0x122eae39d9): (created, found, ratio) (4047, 4047, 1.000000) maybe tenure => tenure
[1:0xffff8e0f0000] pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=4047 tenured=1 not_tenured=0
[1:0xffff8e0f0000] pretenuring: AllocationSite(0x122eae39d9): (created, found, ratio) (2766, 2766, 1.000000) tenure => tenure
[1:0xffff8e0f0000] pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=2766 tenured=1 not_tenured=0
last object pushed in the hot loop: young=false

$ node pretenure-count.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
default (pretenuring on)           last object already in the old generation in 10 of 10 runs
--no-allocation-site-pretenuring   last object already in the old generation in 0 of 10 runs
```
</details>

**The code that keeps it working, and that defeats it.** The decision is per allocation site, so one factory function that creates both long-lived and short-lived objects gets one decision for both. `--trace-pretenuring` (decisions in optimized code) printed nothing in this run ✅[^lab]; the 2015 paper is the design reference ✅[^memento].

### 3.7 Heap limits and how the flags add up

`--max-old-space-size` sets the maximum size of the old generation in MiB, and V8 spends more time in GC as the heap approaches it ✅[^nodecli]. `--max-semi-space-size` sets the maximum semi-space size; the Node.js docs say the young generation is three times the semi-space, so 1 MiB more semi-space adds 3 MiB of heap ✅[^nodecli]. The V8 source computes the young-generation size as semi-space size × (number of semi-spaces + the new-large-object ratio), with two semi-spaces unless `--minor-ms` is on ✅[^heapcc].

The lab agrees: `heap_size_limit` was 704 MiB with `--max-old-space-size=512`, 608 MiB with a 32 MiB semi-space, and 515 MiB with a 1 MiB semi-space, that is, old space + 3 × semi-space each time ✅[^lab]. The 608 and 515 MiB rows were the same on all seven builds; with `--max-old-space-size=512` alone the limit was 704 MiB on V8 13.6 and 14.1, but 560 MiB on V8 12.4 (Node.js 22.23.4, so a 16 MiB default semi-space) and 608 MiB, so a 32 MiB default, with pointer compression on: in Electron 43 (V8 15.0) and in the Node.js 24.22.3 build of V8 13.6 with compression, where the official build of the same V8 in the same VM gave 704 MiB. Pointer compression is the cause ✅[^lab-matrix]. The same arithmetic puts this machine's default maximum semi-space at 64 MiB (704 − 512 = 192 = 3 × 64), and §4.5 shows the new space reaching 128 MiB (two semi-spaces of 64 MiB) with default flags ✅[^lab]. The default depends on the memory limit: per the docs, 1 MiB at a 512 MiB limit on 64-bit systems, and under 16 MiB for limits up to 2 GiB ✅[^nodecli]. The default `heap_size_limit` depends on the memory the process sees, so no one value is the default. Here it was 2240 MiB, worked out from the VM's 8 GiB ✅[^lab][^nodev8]. On the 16 GiB macOS host it was 4288 MiB with Node.js 24.22.1 and 25.7.0, 4144 MiB with Node.js 22.23.4 and 4192 MiB with Electron 43 (pointer compression on) ✅[^lab-matrix]. The 96 MiB gap matches the smaller semi-space (3 × 32 MiB), and the same gap appears in the 8 GiB VM: 2240 MiB for Node.js 24.22.1 and 2144 MiB for the Node.js 24.22.3 build with pointer compression, both emulated x64 ✅[^lab-matrix]. Measured in Chrome 158.0.8127.89 (V8 15.8), `performance.memory.jsHeapSizeLimit` gave the same arithmetic (three runs each; every V8 flag was passed through Chrome's `--js-flags`): 4,192 MiB by default, 608 MiB with `--max-old-space-size=512`, 608, 560 and 515 MiB with `--max-old-space-size=512` plus a 32, 16 and 1 MiB `--max-semi-space-size`, and 4,192 MiB with `--max-old-space-size=8192` ✅[^lab-matrix].

<details><summary>Lab: heap-limit.mjs</summary>

```js
import v8 from 'node:v8';
const h = v8.getHeapStatistics();
console.log(`flags: ${process.execArgv.join(' ') || '(none)'}  heap_size_limit ${Math.round(h.heap_size_limit / 2 ** 20)} MiB`);
```

```text
$ node heap-limit.mjs
flags: (none)  heap_size_limit 2240 MiB

$ node --max-old-space-size=512 heap-limit.mjs
flags: --max-old-space-size=512  heap_size_limit 704 MiB

$ node --max-old-space-size=512 --max-semi-space-size=32 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=32  heap_size_limit 608 MiB

$ node --max-old-space-size=512 --max-semi-space-size=1 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=1  heap_size_limit 515 MiB
```
</details>

How a container's memory limit sets the default heap of the main thread and of each worker thread is in [node-worker-default-heap-limit.md](node-worker-default-heap-limit.md).

### 3.8 External memory: `ArrayBuffer`, `Buffer` and `process.memoryUsage()`

**The fields.** `heapTotal` and `heapUsed` are V8's heap; `external` is memory of C++ objects bound to JavaScript objects; `arrayBuffers` is memory for `ArrayBuffer`s and `SharedArrayBuffer`s, including every `Buffer`, and is also counted in `external`; `rss` (resident set size) is the amount of space the process occupies in main memory, including C++ and JavaScript objects and code ✅[^nodeproc]. In the docs' wording `external` is "the memory usage of C++ objects bound to JavaScript objects managed by V8"; `arrayBuffers` may be `0` when Node.js is embedded as a library, and with `Worker` threads `rss` covers the whole process while the other fields cover the current thread ✅[^nodeproc]. `process.memoryUsage()` iterates over memory pages, which the docs say can be slow ✅[^nodeproc]. `process.memoryUsage.rss()` gives the same `rss` value faster ✅[^nodeproc].

**What moves when.** Measured after a full GC each time ✅[^lab]:

- `new ArrayBuffer(64 MiB)`: `external` and `arrayBuffers` +64 MiB at once; `heapUsed` and `rss` unchanged. The memory is reserved but not yet touched.
- writing every byte of it: `rss` +64 MiB, nothing else.
- `Buffer.alloc(64 MiB, 2)`: `external`, `arrayBuffers` and `rss` +64 MiB together, because the fill touches every page.
- `Buffer.allocUnsafe(100)`: a slice of a 65,536-byte shared pool. The Node.js 24 docs list that version 24.18.0 raised the default `Buffer.poolSize` from 8192 to 65536 bytes, and say the pool is used when the size is less than `Buffer.poolSize >>> 1` (the same page says "less than or equal to half" in one other sentence, so the exact boundary is unclear in the docs; this doc did not test it) ✅[^nodebuf]. Holding such a small `Buffer` for a long time keeps the whole pool chunk alive; the docs suggest `Buffer.allocUnsafeSlow()` plus a copy for that case ✅[^nodebuf]. The lab saw 65,536 bytes on Node.js 24.22.1 and in Electron 43 (Node.js 24.21.0 API), and 8,192 bytes on Node.js 22.23.4 and on Node.js 25.7.0 ✅[^lab-matrix].
- after dropping both buffers and a full GC, the counters fell in two steps, in the same job and after a later timer turn, and the split between the two steps differed between runs (in three runs: `arrayBuffers` −128 MiB then 0 twice, and −64 MiB then −64 MiB once, with `rss` falling by only 5 MiB in the first step of that run) ✅[^lab]. Those three runs are the first run (2026-11-26). In the re-run (2026-11-28, after the restart, one run per build), the baseline gave the first pattern again (`rss` and `arrayBuffers` −128 MiB and `external` 0 at the full GC in the same job, then `external` −128 MiB after the timer turn), while the emulated x64 build of the same Node.js (E2, §6.4) moved nothing at the first step and `rss`, `external` and `arrayBuffers` all −128 MiB after the timer turn; `heapTotal` and `heapUsed` stayed 0 in every row of both ✅[^lab-matrix]. Over both runs: the buffers are always gone after the timer turn, and how much of the drop shows at the first full GC is not fixed. The backing stores are released after the GC, not inside it, so a measurement taken right after `gc()` can still show them.
- on other builds (three runs each) ✅[^lab-matrix]: on macOS with Node.js 22.23.4, 24.22.1 and 25.7.0, `rss` did not fall in either step, while `external` and `arrayBuffers` fell as on linux; in Electron 43, `rss` fell by 127 MiB only after the timer turn, and `arrayBuffers` stayed 0 in every row, which the docs allow when Node.js is embedded as a library ✅[^nodeproc]. The Node.js 24.22.3 build with pointer compression reported `arrayBuffers` like the baseline (+64 MiB per buffer, −128 MiB in total once they were freed), so compression is not why ✅[^lab-matrix]. Electron 38.8.6 (V8 14.0) and Deno 2.9.8 (V8 15.0, its own `process.memoryUsage()`) also gave `arrayBuffers` 0 in every row, so it was seen in three embedders and not in any Node.js build run ✅[^lab-matrix]. Read `rss` per platform, and do not rely on `arrayBuffers` in an embedder. A page has no `process.memoryUsage()`. Measured in Chrome 158.0.8127.89 (V8 15.8), with `--expose-gc`, `performance.memory.usedJSHeapSize` read after `gc()` rose by 64.0 MiB right after one `new ArrayBuffer(64 MiB)` (untouched, and still +64.0 after every byte was written; the same in three runs in the first run (2026-11-27) and in 13 runs in the re-run (2026-11-28, after the restart)), by 64 MiB for a 64 MiB `Float64Array`, and stayed up after the buffers were dropped and `gc()` ran in the same task in all three runs of the first run and in 10 of the 13 runs of the re-run; it fell back (to +0.1 MiB) only after a 100 ms timer turn and another `gc()`, and in the other 3 runs of the re-run it fell by 128 MiB already at that first `gc()`, as the baseline's counters do in some runs. Over both runs: the counter includes the buffer, and when it falls again after the drop is not fixed. So in that build the counter included the buffer's 64 MiB (the cause is not examined here); `performance.measureUserAgentSpecificMemory` was not defined on the `file://` page, whose `crossOriginIsolated` was `false` ✅[^lab-matrix].

<details><summary>Lab: external.mjs</summary>

```js
import { setTimeout as tick } from 'node:timers/promises';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const fields = ['rss', 'heapTotal', 'heapUsed', 'external', 'arrayBuffers'];
let prev;
const step = (label) => {
  globalThis.gc();
  const m = process.memoryUsage();
  const d = fields.map((f) => `${f} ${String(Math.round((m[f] - (prev?.[f] ?? m[f])) / 2 ** 20) || 0).padStart(4)}`).join('  ');
  console.log(`${label.padEnd(36)} change in MiB: ${d}`);
  prev = m;
};
step('baseline');
let ab = new ArrayBuffer(64 * 2 ** 20);
step('new ArrayBuffer(64 MiB), untouched');
new Uint8Array(ab).fill(1);
step('same buffer, every byte written');
let buf = Buffer.alloc(64 * 2 ** 20, 2);
step('Buffer.alloc(64 MiB, 2)');
const small = Buffer.allocUnsafe(100);
console.log(`Buffer.allocUnsafe(100): length ${small.length}, underlying ArrayBuffer ${small.buffer.byteLength} bytes (Buffer.poolSize ${Buffer.poolSize})`);
ab = null; buf = null;
step('both dropped, full GC, same job');
await tick(100);
step('after a 100 ms timer and a full GC');
```

```text
$ node --expose-gc external.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
baseline                             change in MiB: rss    0  heapTotal    0  heapUsed    0  external    0  arrayBuffers    0
new ArrayBuffer(64 MiB), untouched   change in MiB: rss    0  heapTotal    0  heapUsed    0  external   64  arrayBuffers   64
same buffer, every byte written      change in MiB: rss   64  heapTotal    0  heapUsed    0  external    0  arrayBuffers    0
Buffer.alloc(64 MiB, 2)              change in MiB: rss   64  heapTotal    0  heapUsed    0  external   64  arrayBuffers   64
Buffer.allocUnsafe(100): length 100, underlying ArrayBuffer 65536 bytes (Buffer.poolSize 65536)
both dropped, full GC, same job      change in MiB: rss -128  heapTotal    0  heapUsed    0  external    0  arrayBuffers -128
after a 100 ms timer and a full GC   change in MiB: rss    0  heapTotal    0  heapUsed    0  external -128  arrayBuffers    0
```
</details>

`heapUsed` therefore says nothing about a service that holds large buffers; watch `external`, `arrayBuffers` and `rss` too. The Node.js docs also note that on glibc systems `rss` can keep growing while `heapTotal` is stable, because of `malloc` fragmentation ✅[^nodeproc]. How typed arrays and `ArrayBuffer` are represented is in [v8-object-and-value-representation-deep-dive.md](v8-object-and-value-representation-deep-dive.md).

### 3.9 Startup: the scanner, the preparser and lazy compilation

**What the engine does.** The parser either fully parses a function, building its syntax tree, or preparses it, checking its syntax and recording what its outer functions need ✅[^preparse]. The preparser must track which outer variables a function references, because that decides whether those variables live on the stack or in a heap-allocated context ✅[^preparse]; this is the root of the closure behaviour in §4.1. Since 2019, a function is at most preparsed once and fully parsed once ✅[^preparse]. A preparsed function gets its bytecode only when it is first called ✅[^lab].

**Eager-compilation hints.** A parenthesized function expression, `(function () { ... })`, is assumed to be called at once and compiled eagerly ✅[^preparse]. `--max-lazy` makes V8 ignore such hints, and `--no-lazy` turns lazy compilation off ✅[^lab].

**See it yourself.** `--log-function-events` writes, per function, the parse and compile events to the V8 log ✅[^lab]. On a four-line file:

- `plain` (a declaration, called): preparsed, then fully parsed and compiled on its call;
- `wrapped` (parenthesized, called): fully parsed and compiled at once;
- `neverCalled`: only preparsed;
- with `--max-lazy`, `wrapped` behaves like `plain`; with `--no-lazy`, all three are fully parsed up front ✅[^lab]. The event lists were the same in three runs. They were the same on V8 13.6 to 15.0 in the matrix; V8 12.4 (Node.js 22.23.4) logs one more event, `first-execution`, after `interpreter`, and the order of events is otherwise the same ✅[^lab-matrix].

The explicit compile hint `//# allFunctionsCalledOnLoad` as the first line, which the V8 blog (29 April 2025) describes for Chrome 136 ✅[^hints], changed nothing in Node.js 24.22.1 (V8 13.6.233.17): the event list of `plain`, `wrapped` and `neverCalled` was the same with and without the comment as the first line, when the file was run as the main CommonJS file, loaded with `require`, run as an ES module, or compiled with `vm.Script` ✅[^lab]. The V8 post says the comment makes V8 compile the whole file eagerly when placed at the top of a file, that it ships in Chrome 136, that individual functions are a future goal, and that it should be used sparingly; it does not mention Node.js or other embedders ✅[^hints]. This doc does not establish why Node.js 24 ignored it (for example whether Chrome's embedder, not V8 itself, acts on it); it only shows no effect in these four ways of loading, and `node --v8-options` lists no flag for it. The comment had no effect on any build of the matrix (V8 12.4 to 15.0). V8 12.4 (Node.js 22.23.4) does list `--compile-hints-magic`, off by default; with it on, the comment still changed nothing for a CommonJS main file; V8 13.6, 14.1 and 15.0 list no such flag ✅[^lab-matrix].

<details><summary>Lab: lazy-events.mjs</summary>

```js
// Runs a tiny script under three flag sets and prints, per function, the parse and compile
// events V8 logs with --log-function-events.
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; const tmp = (name) => join(tmpdir(), name);
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const lines = [
  'function plain() { return 1; }',
  'const wrapped = (function wrapped() { return 2; });',
  'function neverCalled() { return 3; }',
  'plain(); wrapped();',
];
writeFileSync(tmp('target.js'), lines.join('\n'));
// The same file with the explicit compile hint magic comment as its first line.
writeFileSync(tmp('hinted.js'), ['//# allFunctionsCalledOnLoad', ...lines].join('\n'));
for (const [flags, file] of [[[], 'target.js'], [['--max-lazy'], 'target.js'], [['--no-lazy'], 'target.js'], [[], 'hinted.js']]) {
  execFileSync(process.execPath, [...flags, '--log-function-events', `--logfile=${tmp('fe.log')}`, '--no-logfile-per-isolate', tmp(file)]);
  const events = {};
  for (const line of readFileSync(tmp('fe.log'), 'utf8').split('\n')) {
    const f = line.split(',');
    if (f[0] === 'function' && ['plain', 'wrapped', 'neverCalled'].includes(f[7])) (events[f[7]] ??= []).push(f[1]);
  }
  console.log(`${file}, flags: ${flags.join(' ') || '(default)'}`);
  for (const name of ['plain', 'wrapped', 'neverCalled']) console.log(`  ${name.padEnd(12)} ${events[name].join(' -> ')}`);
  rmSync(tmp('fe.log'));
}
```

```text
$ node lazy-events.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
target.js, flags: (default)
  plain        preparse-resolution -> full-parse -> parse-function -> interpreter
  wrapped      full-parse -> interpreter
  neverCalled  preparse-resolution
target.js, flags: --max-lazy
  plain        preparse-resolution -> full-parse -> parse-function -> interpreter
  wrapped      preparse-resolution -> full-parse -> parse-function -> interpreter
  neverCalled  preparse-resolution
target.js, flags: --no-lazy
  plain        full-parse -> interpreter
  wrapped      full-parse -> interpreter
  neverCalled  full-parse
hinted.js, flags: (default)
  plain        preparse-resolution -> full-parse -> parse-function -> interpreter
  wrapped      full-parse -> interpreter
  neverCalled  preparse-resolution
```
</details>

<details><summary>Lab: hint-variants.mjs (the compile-hint comment, four ways of loading)</summary>

```js
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; const tmp = (name) => join(tmpdir(), name);
const lines = ['function plain() { return 1; }','function neverCalled() { return 3; }','plain();'];
writeFileSync(tmp('h.js'), ['//# allFunctionsCalledOnLoad', ...lines].join('\n'));
writeFileSync(tmp('h.mjs'), ['//# allFunctionsCalledOnLoad', ...lines].join('\n'));
writeFileSync(tmp('n.js'), lines.join('\n'));
writeFileSync(tmp('viavm.js'), `const vm=require('vm');const fs=require('fs');new vm.Script(fs.readFileSync(process.argv[2],'utf8'),{filename:'/tmp/inner.js'}).runInThisContext();`);
writeFileSync(tmp('viareq.js'), `require(process.argv[2]);`);
function ev(args, label) {
  execFileSync(process.execPath, ['--log-function-events',`--logfile=${tmp('fe.log')}`,'--no-logfile-per-isolate',...args]);
  const e={}; for (const l of readFileSync(tmp('fe.log'),'utf8').split('\n')) { const f=l.split(','); if (f[0]==='function' && ['plain','neverCalled'].includes(f[7])) (e[f[7]]??=[]).push(f[1]); }
  console.log(label.padEnd(34), 'plain:', e.plain?.join('>'), '| neverCalled:', e.neverCalled?.join('>')); rmSync(tmp('fe.log'));
}
ev([tmp('n.js')], 'CJS main, no hint');
ev([tmp('h.js')], 'CJS main, hint');
ev([tmp('viareq.js'),tmp('h.js')], 'require(hinted)');
ev([tmp('h.mjs')], 'ESM main, hint');
ev([tmp('viavm.js'),tmp('h.js')], 'vm.Script, hint');
ev([tmp('viavm.js'),tmp('n.js')], 'vm.Script, no hint');
```

```text
$ node hint-variants.mjs
CJS main, no hint                  plain: preparse-resolution>full-parse>parse-function>interpreter | neverCalled: preparse-resolution
CJS main, hint                     plain: preparse-resolution>full-parse>parse-function>interpreter | neverCalled: preparse-resolution
require(hinted)                    plain: preparse-resolution>full-parse>parse-function>interpreter | neverCalled: preparse-resolution
ESM main, hint                     plain: preparse-resolution>full-parse>parse-function>interpreter | neverCalled: preparse-resolution
vm.Script, hint                    plain: preparse-no-resolution>full-parse>parse-function>interpreter | neverCalled: preparse-no-resolution
vm.Script, no hint                 plain: preparse-no-resolution>full-parse>parse-function>interpreter | neverCalled: preparse-no-resolution
```
</details>

**What it costs, measured here on Node.js 24.22.1** (§4.6 has the script). For generated files of 3,000 functions, lazy compilation was faster when 1 % of them ran and eager compilation was faster when all of them ran; the V8 post explains that a lazily compiled function is scanned twice ✅[^lab][^preparse]. The V8 team wrote in 2019 that V8 without lazy compilation "significantly regresses load time" ✅[^preparse]; that holds for code that is mostly not called.

### 3.10 The code cache and `v8.Script` cached data

**What the engine does.** A code cache is V8's serialized bytecode for one script. `script.createCachedData()` returns it as a `Buffer`; `new vm.Script(source, { cachedData })` tries to use it, and `script.cachedDataRejected` tells whether V8 accepted it ✅[^nodevm]. `produceCachedData` is deprecated in favour of `createCachedData()` ✅[^nodevm]. The cache holds what V8 knows when it is created: a function that was still lazy is not in it, and one compiled by then is ✅[^nodevm]. The V8 team's guidance (8 April 2019) is to make the cache after execution, to catch lazily compiled functions ✅[^ccdev].

**How V8 checks a cache.** Before using a cache, V8 compares its magic number, V8 version, flag hash, read-only snapshot checksum, payload length and checksum, and then a source hash ✅[^codeser]. The source hash is the source's length plus two bits: whether the code has wrapped arguments and whether it is a module ✅[^codeser]. The source text itself is not compared.

**See it yourself.** For a 3,000-function script ✅[^lab]:

- same source and flags: accepted;
- one character changed, same length: accepted, and a separate two-line test shows that V8 then runs the cached, old code (`r=111` for a source that sets `r = 222`);
- the same-length result held in three runs, for a cache made before and one made after running a function, and for a 100 KB script with the edit at its end (the variation script below);
- one character added: rejected;
- run with `--no-lazy`: rejected, because the flag hash differs;
- a cache made before running was 396,608 bytes, one made after running 2,516,608 bytes. The sizes depend on the build: the same on emulated x64, 363,616 and 2,513,616 bytes on V8 12.4, 396,608 and 2,539,096 on V8 14.1, 377,400 and 2,429,536 on V8 15.0 (Electron 43), 368,520 and 2,380,176 on V8 13.6 with pointer compression on (Node.js 24.22.3, emulated x64) ✅[^lab-matrix].

The accept and reject results above, `r=111` included, were the same on all seven builds of the matrix: V8 12.4, 13.6, 14.1 and 15.0, macOS and linux, arm64 and emulated x64, pointer compression off and on ✅[^lab-matrix].

<details><summary>Lab: cache-same-length.mjs</summary>

```js
import vm from 'node:vm';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const a = 'globalThis.r = 111;';
const b = 'globalThis.r = 222;';            // same length, different code
const cache = new vm.Script(a, { filename: 'a.js' }).createCachedData();
const s = new vm.Script(b, { filename: 'b.js', cachedData: cache });
s.runInThisContext();
console.log(`source b with the cache of source a: cachedDataRejected=${s.cachedDataRejected}, r=${globalThis.r}`);
```

```text
$ node cache-same-length.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
source b with the cache of source a: cachedDataRejected=false, r=111
```
</details>

<details><summary>Lab: cache-variants.mjs (same-length edit, cache made before or after running, 100 KB script)</summary>

```js
import vm from 'node:vm';
const mk = (v) => `function f(){ return ${v}; } globalThis.r = f();`;
const a = mk(111), b = mk(222);
// cache made after running (function f compiled) vs before
const s1 = new vm.Script(a); s1.runInThisContext();
const after = s1.createCachedData();
const before = new vm.Script(a).createCachedData();
for (const [label, c] of [['after-run cache', after], ['before-run cache', before]]) {
  globalThis.r = 0;
  const s = new vm.Script(b, { cachedData: c }); s.runInThisContext();
  console.log(label, 'rejected=', s.cachedDataRejected, 'r=', globalThis.r);
}
// same length, different filename; different position
const long = 'x'.repeat(100000);
const a2 = `var pad="${long}"; globalThis.r=1;`, b2 = `var pad="${long}"; globalThis.r=2;`;
const c2 = new vm.Script(a2).createCachedData();
globalThis.r=0; const s2 = new vm.Script(b2, {cachedData:c2}); s2.runInThisContext(); console.log('100KB script, same length edit: rejected=', s2.cachedDataRejected, 'r=', globalThis.r);
// different length by 1
const b3 = b2 + ' ';
const s3 = new vm.Script(b3, {cachedData:c2}); console.log('+1 char: rejected=', s3.cachedDataRejected);
// compileFunction? 
```

```text
$ node cache-variants.mjs
after-run cache rejected= false r= 111
before-run cache rejected= false r= 111
100KB script, same length edit: rejected= false r= 1
+1 char: rejected= true
```
</details>

**Scope of this finding.** The Node.js `vm` docs describe `cachedData` only as V8's code cache "for the supplied source", say `cachedDataRejected` is set to `true` or `false` "depending on acceptance of the data by V8", and do not say how V8 validates the source ✅[^nodevm]. The source-length rule comes from the V8 source at tag 13.6.233.17 ✅[^codeser] and was observed with `new vm.Script` on Node.js 24.22.1 for scripts of 19 characters, of 100 KB, and the 3,000-function script of §4.7. For `vm.compileFunction()` and `vm.SourceTextModule` the docs say the same `code` is required ✅[^nodevm]; this doc did not test those two. It is a behaviour of this V8 version, not a promise: a later V8 may compare more.

The code that keeps a cache safe: key it by a hash of the source content (and the Node.js version and flags), not by file name or length alone. The timing script and its output are in §4.7.

### 3.11 Startup snapshots: `--build-snapshot` and `--snapshot-blob`

**What the engine does.** A startup snapshot is a heap that was set up once and serialized; at start, V8 deserializes it directly into the heap instead of running the setup code ✅[^snap15]. In the 2015 post that turned context creation from 40 ms into under 2 ms on a desktop machine ✅[^snap15]. In Node.js, `node --snapshot-blob snap.blob --build-snapshot entry.js` runs `entry.js` and writes the heap to the blob when the process exits; `node --snapshot-blob snap.blob` starts from it ✅[^nodecli]. `v8.startupSnapshot.setDeserializeMainFunction(fn)` sets the code to run after deserialization ✅[^nodev8].

**Limits.** The building script is a single entry point that can load built-in modules but not other user-land modules ✅[^nodecli]. When loading, Node.js checks that the version, architecture and platform match exactly and that V8 flags and CPU features are compatible, and otherwise exits with status 1 ✅[^nodecli]. The 2015 post adds that the snapshot cannot capture interaction with the outside world, and that values like `Math.random()` are frozen at build time ✅[^snap15]. The snapshot build process is no longer experimental since Node.js 24.13.1, and the Startup Snapshot API is stable since 24.0.0 ✅[^nodecli][^nodev8].

Measured here on Node.js 24.22.1, a program that spends its start building a table of 300,000 primes took a median of 187.4 ms from source and 20.1 ms from an 8.5 MiB snapshot, against 13.0 ms for `node -e 0` (§4.8) ✅[^lab]. Those are the first run (2026-11-26); the re-run (2026-11-28, after the restart, three runs, load not recorded per run) gave 181.0, 182.8 and 181.0 ms from source, 19.2, 18.6 and 20.6 ms from the same 8.5 MiB blob, and 13.0, 15.3 and 14.0 ms for `node -e 0`, so the snapshot start was 8.8 to 9.8 times faster in the re-run and 9.3 times in the first ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; loads 2.42, 2.44 and 1.99) gave 178.4, 175.2 and 177.4 ms from source, 18.2, 17.9 and 18.0 ms from the same 8.5 MiB blob and 14.2, 13.1 and 13.8 ms for `node -e 0`: 9.8 to 9.9 times faster (9.80, 9.79 and 9.86 run by run, against 8.79 to 9.83 in the re-run and 9.3 in the first run), so its range lies at the top of the re-run's, with both starts a little faster than in either earlier run ✅[^lab-matrix]. Electron 43 run as Node (`ELECTRON_RUN_AS_NODE=1`) could not build the snapshot: it ran the entry file as a plain script, and `setDeserializeMainFunction` threw `ERR_NOT_BUILDING_SNAPSHOT` ✅[^lab-matrix]. The Node.js 24.22.3 build with pointer compression built and ran the snapshot (a 6.5 MiB blob, against 8.4 MiB for the official x64 build of Node.js 24.22.1), so compression is not why ✅[^lab-matrix]. Electron 38.8.6 run as Node failed with the same error, so both Electron builds run did; Deno has no `--build-snapshot` and could not run the script ✅[^lab-matrix]. On 2026-12-03 a third Electron build, 45.6.0 (V8 15.6) as Node natively on Windows 11 x64, failed with the same error in 3 of 3 runs (§6.5) ✅[^lab-windows-electron].

### 3.12 Module loading and the module compile cache

**What Node.js does.** With the compile cache on, Node.js keeps an on-disk V8 code cache for the modules it loads ✅[^nodemodule]. The code cache is generated from the compiled code at once, when the module is compiled, and written to disk only when the process is about to exit, or when `module.flushCompileCache()` is called ✅[^nodemodule]. Caches are invalidated when a module's absolute path changes (the `portable` option relaxes this), and are typically reusable only by the same Node.js version ✅[^nodemodule]. It is enabled by `module.enableCompileCache()` or the `NODE_COMPILE_CACHE=dir` environment variable, disabled by `NODE_DISABLE_COMPILE_CACHE=1`, and stable since Node.js 24.15.0 ✅[^nodemodule][^nodecli].

**Measured here on Node.js 24.22.1** (§4.9): importing a 3,000-function ES module took a median of 51.9 ms without the cache, 53.2 ms when the cache directory was empty (the run that fills it), and 42.8 ms with a filled cache ✅[^lab] (first run, 2026-11-26). The re-run (2026-11-28, after the restart, three runs, load not recorded per run) gave 46.5, 46.0 and 48.4 ms without the cache, 48.5, 53.5 and 49.9 ms for the run that fills it, and 39.3, 41.3 and 39.1 ms with a filled cache: the same order, the filled cache 10 to 19 % faster than none ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; loads 2.56, 2.47 and 1.97) gave 47.4, 48.1 and 48.6 ms without the cache, 49.6, 48.0 and 47.9 ms for the run that fills it, and 38.7, 38.9 and 39.1 ms with a filled cache: 18, 19 and 20 % faster than none, at the top of the earlier runs' 10 to 20 % ✅[^lab-matrix]. The gain is far smaller than that of a `vm.Script` cache made after running (§4.7). That fits the docs' statement that the cache is generated at compile time, before the module's lazy functions have run, though this doc did not inspect the cache contents.

What a re-export file (a "barrel") costs at load time is in [barrel-files.md](barrel-files.md).

## 4. Worked examples

Each example below shows the code shape, the measured result, and the fix. Memory figures are `heapUsed` after a full GC (`--expose-gc`), so they show retained memory, not garbage waiting to be collected. With pointer compression on (Electron 43, V8 15.0), every array and object of small integers in §4 and §6 took half the bytes (a 1,000,000-element array 3.8 MiB, not 7.6), so each retained size was halved; what was kept alive and what was freed was the same on all seven builds, and the 16 MiB sliced-string parent did not shrink ✅[^lab-matrix]. Pointer compression is the cause: a Node.js 24.22.3 build of V8 13.6 with compression on (emulated x64, V8 sandbox off) gave the same halved sizes, and the official build of the same V8 in the same VM gave the full ones ✅[^lab-matrix]. Not settled: the 3,000,000-object heap of `forced-gc.mjs` in §6.1 (76 MiB in Electron 43, 152 MiB here), because that timing script was not run on the emulated builds. Measured in Chrome 158.0.8127.89 (V8 15.8, pointer compression on), with `performance.memory.usedJSHeapSize` after `gc()` in place of `heapUsed`: the same halved sizes and the same kept-and-freed pattern for every script of §4.1 to §4.4 and `null.mjs`, the 16 MiB sliced-string parent, and 74 MiB for the 3,000,000 objects ✅[^lab-matrix].

### 4.1 A closure keeps a variable it never uses

**What the engine does.** Variables that some closure captures are stored in one context object for the scope, and every closure created in that scope points to that context ✅[^lab]. A closure that uses nothing therefore keeps alive everything its sibling closures captured.

**Measured here on Node.js 24.22.1** ✅[^lab] (the same on every matrix build without pointer compression; 38.1 MiB with it on, as said above ✅[^lab-matrix]): ten tiny closures kept 76.3 MiB alive (7.6 MiB each, the 1,000,000-element array) when a sibling closure in the same scope used the array; 0.0 MiB when no closure captured it; 0.0 MiB when the captured variable was set to `null` before returning. Variations, three runs each with the same figures: 20 closures over a 250,000-element array kept 38.1 MiB, and 2 closures over a 4,000,000-element array kept 61.0 MiB (each array's size times the number of closures), whether the sibling that uses the array is created before or after the tiny one; and a sibling that uses the array only inside an `if` that never runs still kept all ten arrays (76.3 MiB). All cases use `const` or `let` array variables and arrow functions in a plain function scope; classes, `eval` and generators were not tried.

<details><summary>Lab: closure-context.mjs</summary>

```js
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const usedMiB = () => { globalThis.gc(); return process.memoryUsage().heapUsed / 2 ** 20; };

// Case A: one closure uses `big`; a second closure in the same scope uses nothing.
function sharedContext() {
  const big = new Array(1_000_000).fill(0);      // about 8 MB on the heap
  const useBig = () => big.length;               // makes `big` a context variable
  useBig();
  return () => 'tiny';                          // long-lived, never touches `big`
}
// Case B: no closure in the scope uses `big`.
function noCapture() {
  const big = new Array(1_000_000).fill(0);
  big.length;                                    // used only on the stack
  return () => 'tiny';
}
// Case C: like A, but `big` is set to null before returning.
function nulledOut() {
  let big = new Array(1_000_000).fill(0);
  const useBig = () => big.length;
  useBig();
  big = null;
  return () => 'tiny';
}

for (const [name, make] of [['A shared context', sharedContext], ['B no capture', noCapture], ['C captured, then null', nulledOut]]) {
  const before = usedMiB();
  const kept = [];
  for (let i = 0; i < 10; i++) kept.push(make());   // keep 10 of the tiny closures
  const after = usedMiB();
  console.log(`${name.padEnd(22)} retained by 10 tiny closures: ${(after - before).toFixed(1)} MiB`);
  kept.length = 0;
}
```

```text
$ node --expose-gc closure-context.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
A shared context       retained by 10 tiny closures: 76.3 MiB
B no capture           retained by 10 tiny closures: 0.0 MiB
C captured, then null  retained by 10 tiny closures: 0.0 MiB
```
</details>

**The code that keeps memory low:** keep a large value out of a scope that creates long-lived closures; or set the captured variable to `null` once it is no longer needed; or compute what the long-lived closure needs (here `big.length`) into its own variable in a separate function.

### 4.2 Timers, listeners and handles

A `setInterval` callback and an event listener are reachable from Node.js's timer list and from the emitter, so whatever they capture stays alive until `clearInterval` and `off` ✅[^lab]. In the lab, a job whose handle the caller threw away still kept its 7.6 MiB cache, because the timer and the listener held it (3.8 MiB with pointer compression on, in Electron 43 and in the Node.js 24.22.3 build with compression, so compression is the cause ✅[^lab-matrix]). Measured in Chrome 158.0.8127.89 (V8 15.8) with a page variant that uses `EventTarget` and `addEventListener` in place of Node.js's `EventEmitter`: the discarded job kept 3.9 MiB through its interval and its listener, the stopped job kept its cache while its handle was held, and dropping the handle freed it ✅[^lab-matrix]. A stopped job also kept its cache while the caller held its handle, because the `stop()` closure shares the context that holds the cache (§4.1); dropping the handle freed it ✅[^lab].

<details><summary>Lab: closure-variants.mjs (other sizes, other order, a branch that never runs)</summary>

```js
const usedMiB = () => { globalThis.gc(); return process.memoryUsage().heapUsed / 2 ** 20; };
function mk(n, order) {
  const big = new Array(n).fill(0);
  let tiny, useBig;
  if (order === 'tiny-first') { tiny = () => 'tiny'; useBig = () => big.length; }
  else { useBig = () => big.length; tiny = () => 'tiny'; }
  useBig();
  return tiny;
}
// variant: the sibling that uses big is created inside a nested block / only on a branch never taken
function mkBranch(n) {
  const big = new Array(n).fill(0);
  const tiny = () => 'tiny';
  if (n < 0) { globalThis.f = () => big.length; }   // never runs, but big is still a context variable
  return tiny;
}
// variant: eval in scope
function mkEval(n) {
  const big = new Array(n).fill(0);
  const tiny = () => 'tiny';
  return tiny;
}
for (const [label, f, n, c] of [
  ['A 250k x20 tiny-first', (n)=>mk(n,'tiny-first'), 250_000, 20],
  ['A 250k x20 used-first', (n)=>mk(n,'used-first'), 250_000, 20],
  ['A 4M x2 used-first', (n)=>mk(n,'used-first'), 4_000_000, 2],
  ['branch never taken 1M x10', mkBranch, 1_000_000, 10],
  ['no sibling at all 1M x10', mkEval, 1_000_000, 10]]) {
  const b = usedMiB(); const kept = [];
  for (let i = 0; i < c; i++) kept.push(f(n));
  const a = usedMiB();
  console.log(label.padEnd(30), (a - b).toFixed(1), 'MiB', 'array size MiB each ~', (n*8/2**20).toFixed(1));
  kept.length = 0;
}
```

```text
$ node --expose-gc closure-variants.mjs
A 250k x20 tiny-first          38.1 MiB array size MiB each ~ 1.9
A 250k x20 used-first          38.1 MiB array size MiB each ~ 1.9
A 4M x2 used-first             61.0 MiB array size MiB each ~ 30.5
branch never taken 1M x10      76.3 MiB array size MiB each ~ 7.6
no sibling at all 1M x10       0.0 MiB array size MiB each ~ 7.6
```
</details>

<details><summary>Lab: timers-listeners.mjs</summary>

```js
import { EventEmitter } from 'node:events';
import { setTimeout as tick } from 'node:timers/promises';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => { globalThis.gc(); return process.memoryUsage().heapUsed / 2 ** 20; };
const bus = new EventEmitter();

function startJob() {
  const cache = new Array(1_000_000).fill(0);          // about 8 MB
  const timer = setInterval(() => cache.length, 1000);  // the timer callback captures cache
  timer.unref();                                        // lets the process exit at the end
  const onEvent = () => cache.length;                   // so does the listener
  bus.on('tick', onEvent);
  return { stop() { clearInterval(timer); bus.off('tick', onEvent); } };
}
const base = mib();
const report = (label) => console.log(`${label.padEnd(44)} +${(mib() - base).toFixed(1)} MiB, listeners on bus: ${bus.listenerCount('tick')}`);

startJob();                                            // handle thrown away at once
await tick(0);
report('job 1 started, its handle discarded:');
let job2 = startJob();
await tick(0);
report('job 2 started, handle kept:');
job2.stop();
await tick(0);
report('job 2 stopped, handle still kept:');
job2 = null;
await tick(0);
report('job 2 handle dropped:');
```

```text
$ node --expose-gc timers-listeners.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
job 1 started, its handle discarded:         +7.6 MiB, listeners on bus: 1
job 2 started, handle kept:                  +15.3 MiB, listeners on bus: 2
job 2 stopped, handle still kept:            +15.3 MiB, listeners on bus: 1
job 2 handle dropped:                        +7.6 MiB, listeners on bus: 1
```
</details>

The same reachability rule (§1) covers detached structures in general: a removed DOM node in a browser, or an object dropped from your main data structure, stays alive while any cache, listener, timer or closure still points to it.

### 4.3 A short slice of a big string

A sliced string is a pointer to a parent sequential string plus an offset and a length, and the minimum length of a sliced string is 13 ✅[^strh]. Measured here: a 20-character `slice()` of a 16 MiB string kept all 16 MiB alive; a 12-character slice kept nothing, because it is copied; a copy rebuilt character by character kept nothing ✅[^lab].

<details><summary>Lab: sliced-string.mjs</summary>

```js
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => { globalThis.gc(); return process.memoryUsage().heapUsed / 2 ** 20; };

function keepPart(len, copy) {
  // A one-byte string of 16 MiB on the V8 heap; slice() flattens it first.
  const parent = 'ab'.repeat(8 * 2 ** 20);
  let part = parent.slice(1000, 1000 + len);
  if (copy) part = [...part].join('');  // builds a new string from single characters
  return part;
}
for (const [label, len, copy] of [['slice of 20 chars', 20, false], ['slice of 12 chars', 12, false], ['20 chars, rebuilt', 20, true]]) {
  const before = mib();
  let kept = keepPart(len, copy);
  const after = mib();
  console.log(`${label.padEnd(18)} -> heap retained after GC: ${(after - before).toFixed(1)} MiB (kept.length=${kept.length})`);
  kept = null;
}
```

```text
$ node --expose-gc sliced-string.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
slice of 20 chars  -> heap retained after GC: 16.0 MiB (kept.length=20)
slice of 12 chars  -> heap retained after GC: 0.0 MiB (kept.length=12)
20 chars, rebuilt  -> heap retained after GC: 0.0 MiB (kept.length=20)
```
</details>

When you keep a small part of a big input (a header line of a large file, an ID from a large JSON text) for a long time, build an independent copy. How V8 represents strings (one-byte and two-byte, cons-strings, flattening) is in [v8-object-and-value-representation-deep-dive.md](v8-object-and-value-representation-deep-dive.md).

### 4.4 `WeakMap`, `WeakRef` and `FinalizationRegistry`

**`WeakMap`.** A `WeakMap` does not keep its keys alive, and once a key is not live its value is not necessarily live either ✅[^tc39]. In V8 the entry is freed by a GC that covers the key. Measured here on Node.js 24.22.1, with key and value in the old generation: dropping the key changed nothing, a scavenge changed nothing, and the full GC freed the 15 MiB value ✅[^lab]. The same happened on all seven builds of the matrix, for every variation below; with pointer compression on the value was 7.6 MiB, in Electron 43 and in the Node.js 24.22.3 build with compression, so compression is the cause ✅[^lab-matrix]. The same held in three runs for a 4 MiB and a 31 MiB value, for a key that had only seen one full GC, for a key that had never been promoted, and for 2,000 small keys with 8 KB values: a scavenge freed none of them and a full GC freed all ✅[^lab]. Measured in Chrome 158.0.8127.89 (V8 15.8) with page variants: the same for every shape above (a 7.7 MiB value), and the same `WeakRef` and `FinalizationRegistry` order below ✅[^lab-matrix]. This is what these V8 builds did for these shapes; the specification only says an unreachable key's value is not necessarily live.

<details><summary>Lab: weakmap.mjs</summary>

```js
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
const wm = new WeakMap();
const holder = { key: null };

// The key is created inside a function, so no stale temporary of this frame can point at it.
function addEntry() {
  holder.key = {};
  wm.set(holder.key, new Array(2_000_000).fill(0)); // value: about 15 MiB
}
globalThis.gc();
console.log(`before the entry:               heapUsed ${mib()} MiB`);
addEntry();
globalThis.gc(); globalThis.gc();                    // key and value now live in the old generation
console.log(`WeakMap entry alive:            heapUsed ${mib()} MiB`);
holder.key = null;
console.log(`after key dropped, no GC yet:   heapUsed ${mib()} MiB`);
globalThis.gc({ type: 'minor' });
console.log(`after a scavenge (minor GC):    heapUsed ${mib()} MiB`);
globalThis.gc();
console.log(`after a full GC:                heapUsed ${mib()} MiB`);
```

```text
$ node --expose-gc weakmap.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
before the entry:               heapUsed 3.8 MiB
WeakMap entry alive:            heapUsed 19.1 MiB
after key dropped, no GC yet:   heapUsed 19.1 MiB
after a scavenge (minor GC):    heapUsed 19.1 MiB
after a full GC:                heapUsed 3.8 MiB
```
</details>

**`WeakRef` and `FinalizationRegistry`.** Creating a `WeakRef` or calling `deref()` adds the target to a kept-alive list until ClearKeptObjects runs ✅[^tc39], and implementations are expected to run it when a synchronous sequence of ECMAScript executions completes ✅[^tc39]. Cleanup callbacks may be made only after synchronous execution completes, and the host schedules them "at some future time, if possible" ✅[^tc39]. Measured here on Node.js 24.22.1, identical in three runs ✅[^lab]:

- in the job that created the `WeakRef`, a full GC did not clear it;
- in a later job, a full GC cleared it, and `deref()` returned `undefined`;
- the cleanup callback had not run at that point; it ran after a further timer turn.

<details><summary>Lab: weakmap-variants.mjs and weakmap-small.mjs</summary>

```js
const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
function run(label, n, oldKey) {
  const wm = new WeakMap(); const h = { key: null };
  (function add() { h.key = {}; wm.set(h.key, new Array(n).fill(0)); })();
  globalThis.gc();
  if (oldKey) globalThis.gc();      // oldKey: promote twice
  const alive = mib();
  h.key = null;
  globalThis.gc({ type: 'minor' }); const afterMinor = mib();
  globalThis.gc(); const afterFull = mib();
  console.log(label.padEnd(36), 'alive', alive, 'minor', afterMinor, 'full', afterFull);
}
run('old key (2 GCs), 500k value', 500_000, true);
run('old key, 4M value', 4_000_000, true);
run('young-ish key (1 full gc only)', 2_000_000, false);
// fully young: no gc before drop
(function(){
 const wm = new WeakMap(); const h={key:null};
 (function add(){ h.key={}; wm.set(h.key,new Array(2_000_000).fill(0)); })();
 const alive = mib(); h.key=null; globalThis.gc({type:'minor'}); console.log('never-collected young key: alive', alive, 'after minor', mib()); globalThis.gc(); console.log(' after full', mib());
})();
```

```js
const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
const wm = new WeakMap(); const keys = [];
(function add(){ for (let i=0;i<2000;i++){ const k={}; keys.push(k); wm.set(k,new Array(1000).fill(0)); } })();
globalThis.gc(); globalThis.gc();
console.log('old keys alive', mib()); keys.length=0;
globalThis.gc({type:'minor'}); console.log('after minor', mib()); globalThis.gc(); console.log('after full', mib());
// young keys, small values
const wm2 = new WeakMap(); let k2=[];
(function add(){ for (let i=0;i<2000;i++){ const k={}; k2.push(k); wm2.set(k,new Array(1000).fill(0)); } })();
console.log('young keys alive', mib()); k2.length=0;
globalThis.gc({type:'minor'}); console.log('after minor', mib()); globalThis.gc(); console.log('after full', mib());
```

```text
$ node --expose-gc weakmap-variants.mjs
old key (2 GCs), 500k value          alive 7.3 minor 7.3 full 3.5
old key, 4M value                    alive 34.4 minor 34.4 full 3.8
young-ish key (1 full gc only)       alive 19.1 minor 19.1 full 3.8
never-collected young key: alive 19.1 after minor 19.1
 after full 3.8

$ node --expose-gc weakmap-small.mjs
old keys alive 19.0
after minor 19.5
after full 3.9
young keys alive 19.8
after minor 19.7
after full 4.0
```
</details>

<details><summary>Lab: weakref.mjs</summary>

```js
import { setTimeout as tick } from 'node:timers/promises';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const log = [];
const registry = new FinalizationRegistry((held) => log.push(`cleanup callback ran for "${held}"`));
let ref;
function make() {
  const target = { payload: new Array(100_000).fill(0) };
  ref = new WeakRef(target);
  registry.register(target, 'target-1');
}
make();
globalThis.gc();
console.log(`same job, after full GC:     deref() is ${ref.deref() === undefined ? 'undefined' : 'the object'}`);
await tick(0);                                 // end of the job: the kept-alive list is cleared
console.log(`next job, before any GC:     deref() is ${ref.deref() === undefined ? 'undefined' : 'the object'}; callbacks so far: ${log.length}`);
await tick(0);
globalThis.gc();
console.log(`next job, after full GC:     deref() is ${ref.deref() === undefined ? 'undefined' : 'the object'}; callbacks so far: ${log.length}`);
await tick(10);
console.log(`after a timer turn:          callbacks so far: ${log.length} ${log.join('; ')}`);
```

```text
$ node --expose-gc weakref.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
same job, after full GC:     deref() is the object
next job, before any GC:     deref() is the object; callbacks so far: 0
next job, after full GC:     deref() is undefined; callbacks so far: 0
after a timer turn:          callbacks so far: 1 cleanup callback ran for "target-1"
```
</details>

**What the specification does not promise** (ECMAScript 2027 draft, §9.9 to §9.11 ✅[^tc39]):

- that any object will ever be collected;
- that every `WeakRef` to a dead object is emptied (implementations "are not obligated to empty WeakRefs for maximal sets" of dead objects);
- that a cleanup callback ever runs.

The V8 team's own guide (9 July 2019) says a finalizer "might not happen at all", and that weak references and finalizers work best when used sparingly ✅[^weakfeat]. Use `FinalizationRegistry` only to release resources that are also released some other way, never for program logic.

### 4.5 Allocation rate and the young generation's size

The number of scavenges follows how much a program allocates. Measured here on Node.js 24.22.1 (1,000-element arrays, 20,000 calls), 20,000 calls of `input.map(...)` on a 1,000-element array caused 158 or 159 scavenges; writing into one preallocated array instead caused none ✅[^lab].

The young generation's size matters only when it actually grows ✅[^lab]:

- With garbage that dies at once, the new space stayed at 2 MiB with default flags, and the count stayed at 158 or 159. `--min-semi-space-size=16` made it start at 32 MiB, and the count fell to 10. `--max-semi-space-size=1`, `=16` and `=64` each gave 158 or 159 scavenges and a 2 MiB new space in three runs (command lines in the block below).
- With a sliding window (each array kept for the next 2,000 calls), the default new space grew to 128 MiB, and the run had 13 scavenges. `--max-semi-space-size=64` gave the same 13. `--max-semi-space-size=1` capped it at 2 MiB, raising the count to about 310 and adding 2 major GCs.
- On other builds (three runs each on macOS) ✅[^lab-matrix]: with garbage that dies at once, `--max-semi-space-size` set to 16 or 64 changed nothing on any build (157 scavenges on V8 14.1, 161 on V8 12.4). With pointer compression on (Electron 43, V8 15.0) the default new space ended at 4 MiB with 193 to 195 scavenges, and `--max-semi-space-size=1` raised that to 228 or 229. In the sliding window, the default semi-space is smaller on V8 12.4 (16 MiB) and in Electron 43 (32 MiB, by `heap_size_limit` in §3.7): the new space stayed at 32 MiB (V8 12.4) or 51 to 59 MiB (Electron) with 27 or 18 to 19 scavenges and 1 major GC, and `--max-semi-space-size=64` cut them to 14 (V8 12.4) and 15 (Electron). On V8 14.1 the new space grew to 110 MiB, not 128. Pointer compression explains Electron's 32 MiB default; it does not give Electron's scavenge counts: the Node.js 24.22.3 build of V8 13.6 with compression made 79 scavenges at a 2 MiB new space for the dying garbage, half the 158 of the official build in the same VM, for every `--max-semi-space-size` value; in the window its new space ended at 64 MiB with 11 scavenges and no major GC, and `=64` changed nothing (11) ✅[^lab-matrix]. The 4 MiB new space was also seen on Electron 38.8.6 (V8 14.0, 110 to 114 scavenges in the first run (2026-11-27), 111 to 114 in the re-run (2026-11-28, after the restart)) and on Deno 2.9.8 (V8 15.0, no pointer compression, about 80 scavenges counted from `--trace-gc` lines), so on V8 14.0 and 15.0 builds of three embedders, and not on Node.js 25.7.0 (V8 14.1) ✅[^lab-matrix]. Electron 43's 193 to 195 scavenges were seen on it alone; the cause is not isolated (Electron 43's own build and its Node.js 24.21.0 layer remain). With `--max-semi-space-size=1`, Electron 38.8.6 gave 228 in the first run (2026-11-27) and 227 in three runs of the re-run (2026-11-28, after the restart), the same as or close to Electron 43's 228 or 229, and Deno 158 like the baseline ✅[^lab-matrix].

<details><summary>Lab: alloc-rate.mjs</summary>

```js
import { PerformanceObserver, constants } from 'node:perf_hooks';
import v8 from 'node:v8';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}; flags: ${process.execArgv.join(' ') || '(none)'}`);
const counts = { minor: 0, major: 0 };
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (e.detail.kind === constants.NODE_PERFORMANCE_GC_MINOR) counts.minor++;
    if (e.detail.kind === constants.NODE_PERFORMANCE_GC_MAJOR) counts.major++;
  }
}).observe({ entryTypes: ['gc'] });

const input = Array.from({ length: 1000 }, (_, i) => i);
let sink = 0;
function withTemporaries() {             // a new 1000-element array on every call
  for (let r = 0; r < 20_000; r++) { const doubled = input.map((x) => x * 2); sink += doubled[r % 1000]; }
}
const scratch = new Array(1000).fill(0);
function reusingBuffer() {               // writes into one array allocated once
  for (let r = 0; r < 20_000; r++) { for (let i = 0; i < 1000; i++) scratch[i] = input[i] * 2; sink += scratch[r % 1000]; }
}
const recent = [];
function slidingWindow() {               // each new array stays alive for the next 2,000 calls
  for (let r = 0; r < 20_000; r++) { recent.push(input.map((x) => x * 2)); if (recent.length > 2000) recent.shift(); }
}
const mode = process.argv[2];
({ temporaries: withTemporaries, reuse: reusingBuffer, window: slidingWindow })[mode]();
const newSpace = v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space').space_size / 2 ** 20;
setTimeout(() => console.log(`${mode.padEnd(11)} minor GCs: ${counts.minor}, major GCs: ${counts.major}, new_space size at the end: ${newSpace.toFixed(0)} MiB`), 200);
```

```text
$ node alloc-rate.mjs temporaries
node v24.22.1, V8 13.6.233.17-node.58, arm64; flags: (none)
temporaries minor GCs: 159, major GCs: 0, new_space size at the end: 2 MiB

$ node alloc-rate.mjs reuse
node v24.22.1, V8 13.6.233.17-node.58, arm64; flags: (none)
reuse       minor GCs: 0, major GCs: 0, new_space size at the end: 1 MiB

$ node --min-semi-space-size=16 alloc-rate.mjs temporaries
node v24.22.1, V8 13.6.233.17-node.58, arm64; flags: --min-semi-space-size=16
temporaries minor GCs: 10, major GCs: 0, new_space size at the end: 32 MiB

$ node alloc-rate.mjs window
node v24.22.1, V8 13.6.233.17-node.58, arm64; flags: (none)
window      minor GCs: 13, major GCs: 0, new_space size at the end: 128 MiB

$ node --max-semi-space-size=1 alloc-rate.mjs window
node v24.22.1, V8 13.6.233.17-node.58, arm64; flags: --max-semi-space-size=1
window      minor GCs: 314, major GCs: 2, new_space size at the end: 2 MiB

$ node --max-semi-space-size=64 alloc-rate.mjs window
node v24.22.1, V8 13.6.233.17-node.58, arm64; flags: --max-semi-space-size=64
window      minor GCs: 13, major GCs: 0, new_space size at the end: 128 MiB

$ node --max-semi-space-size=1 alloc-rate.mjs temporaries     (also =16 and =64)
temporaries minor GCs: 159, major GCs: 0, new_space size at the end: 2 MiB
```
</details>

The counts come from `PerformanceObserver` entries of type `gc`, whose `detail.kind` is one of the `NODE_PERFORMANCE_GC_*` constants ✅[^nodeperf]. Across five full runs the counts moved by a few (158 to 159; 308 to 314) and the major-GC count of the sliding-window rows by at most one (0 or 1 at the default; 2 with `--max-semi-space-size=1`) ✅[^lab]. Those are the first run (2026-11-26, and 2026-11-27 for the other builds). The re-run (2026-11-28, after the restart, one run per command and build) gave the same counts and sizes for every command of the block above (158 or 159, 0, 10, 13, 314 with 2 major GCs, 13; 158 or 159 for `=1`, `=16` and `=64`) and every count of the other-builds bullet; the only counts outside the first run's figures were those of the sliding window with `--max-semi-space-size=1` on three builds: 318 on Node.js 22.23.4 (first run 317), 364 in Electron 43 (first run 381) and 314 on emulated x64 (first run 316), each with the same number of major GCs ✅[^lab-matrix]. Whether optimized code can avoid such an allocation altogether (escape analysis) is covered in [v8-compiler-pipeline-deep-dive.md](v8-compiler-pipeline-deep-dive.md).

### 4.6 Lazy against eager compilation, timed

A generated CommonJS file of 3,000 functions, each with 20 statements, was loaded with `require` in fresh processes, with either 1 % or all of the functions called ✅[^lab]. Medians of 9 runs after one warm-up, measured here on Node.js 24.22.1; the first rows of each pair are the first run (2026-11-26), the "re-run" rows the three runs of 2026-11-28, after the restart, under a load average of 20 or more from other jobs (load not recorded per run; [How to read the timings](#3-how-it-works)), the "third run" rows the three runs of the third run (2026-11-28, evening, quiet machine; loads 2.50, 2.21 and 2.75) ✅[^lab-matrix]:

| Functions called | Declarations, default | Declarations, `--no-lazy` | Parenthesized, default | Parenthesized, `--max-lazy` |
|---|---|---|---|---|
| 1 % | 15.4 ms | 19.2 ms | 32.3 ms | 16.6 ms |
| same, re-run (2026-11-28, after the restart) | 15.7, 15.0, 16.0 ms | 20.4, 19.0, 19.9 ms | 31.8, 29.6, 30.4 ms | 16.2, 16.3, 16.2 ms |
| same, third run (2026-11-28, evening, quiet machine) | 15.1, 14.9, 15.2 ms | 22.0, 19.5, 21.2 ms | 29.6, 29.3, 30.9 ms | 16.2, 16.1, 16.2 ms |
| all | 45.2 ms | 31.4 ms | 31.8 ms | 51.8 ms |
| same, re-run (2026-11-28, after the restart) | 45.3, 45.2, 46.6 ms | 31.1, 30.6, 30.5 ms | 32.0, 31.5, 31.5 ms | 49.5, 49.4, 50.2 ms |
| same, third run (2026-11-28, evening, quiet machine) | 45.5, 45.3, 45.2 ms | 30.5, 30.2, 30.8 ms | 32.4, 32.0, 31.6 ms | 49.8, 50.0, 49.7 ms |

Reading it: in this generated file of 3,000 functions, wrapping every function in parentheses made the load about twice as slow when 1 % of them ran (first run (2026-11-26): medians 29.8 to 34.3 ms against 15.0 to 16.3 ms in three runs; re-run (2026-11-28, after the restart): 29.6 to 31.8 ms against 15.0 to 16.0 ms, 1.9 to 2.0 times, in three runs) and 11 to 32 % faster when all of them ran (first run: parenthesized 31.8 to 40.4 ms against 45.2 to 45.9 ms for declarations over four runs, the 11 % being the run with 40.4 ms; re-run: 31.5 to 32.0 ms against 45.2 to 46.6 ms, 29 to 32 % faster); `--max-lazy` undid the effect both ways in both runs ✅[^lab][^lab-matrix]. The third run (2026-11-28, evening, quiet machine) gave 29.3 to 30.9 ms against 14.9 to 15.2 ms with 1 % called (2.0 times in each run) and 31.6 to 32.4 ms against 45.2 to 45.5 ms with all called (29 to 30 % faster), and `--max-lazy` undid the effect again; on the macOS builds and Electron 43 (three runs each, loads 2.46 to 2.98) the order was the same, 1.9 to 2.0 times slower with 1 % called and 27 to 31 % faster with all called ✅[^lab-matrix]. For the all-called gain the quiet run agrees with the re-run (29 to 32 % over both); the 11 % stays a single first-run pass. Two other sizes in three runs each (first run only: these variations were not part of the re-run): 1,000 functions with 10 % called took 6.8 to 7.1 ms with declarations and 10.4 to 10.6 ms parenthesized; 10,000 functions with 1 % called took 51.2 to 54.2 ms against 107.2 to 118.2 ms, so the doubling held at all three sizes, with 20 statements per function. Smaller or larger function bodies were not tried. The best choice depends on how much of the file runs at startup, so measure both.

<details><summary>Lab: lazy-timing.mjs</summary>

```js
// Times loading (parse + compile + run) of a generated 3,000-function file in fresh processes.
// One warm-up run, then 9 measured runs per row; the median is printed.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; const tmp = (name) => join(tmpdir(), name);
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const N = 3000;
const body = (i) => Array.from({ length: 20 }, (_, k) => `  x = (x * ${k + 3} + ${i}) % 1000003;`).join('\n');
function source(wrap, calledShare) {
  const defs = Array.from({ length: N }, (_, i) =>
    wrap ? `const f${i} = (function (x) {\n${body(i)}\n  return x;\n});` : `function f${i}(x) {\n${body(i)}\n  return x;\n}`);
  const called = Math.round(N * calledShare);
  const calls = Array.from({ length: called }, (_, i) => `s += f${i}(${i});`);
  return `${defs.join('\n')}\nlet s = 0;\n${calls.join('\n')}\nmodule.exports = s;\n`;
}
writeFileSync(tmp('child.js'), `const t0 = performance.now(); require(process.argv[2]); console.log((performance.now() - t0).toFixed(2));`);
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const rows = [
  ['1% called, declarations', false, 0.01, []],
  ['1% called, declarations', false, 0.01, ['--no-lazy']],
  ['1% called, parenthesized', true, 0.01, []],
  ['1% called, parenthesized', true, 0.01, ['--max-lazy']],
  ['all called, declarations', false, 1, []],
  ['all called, declarations', false, 1, ['--no-lazy']],
  ['all called, parenthesized', true, 1, []],
  ['all called, parenthesized', true, 1, ['--max-lazy']],
];
for (const [label, wrap, share, flags] of rows) {
  const file = tmp(`gen-${wrap}-${share}.js`);
  writeFileSync(file, source(wrap, share));
  const run = () => +execFileSync(process.execPath, [...flags, tmp('child.js'), file], { encoding: 'utf8' });
  run(); // warm-up (file cache)
  const times = Array.from({ length: 9 }, run);
  console.log(`${label.padEnd(27)} ${(flags.join(' ') || '(default)').padEnd(11)} median ${median(times).toFixed(1).padStart(6)} ms  sorted runs [${times.map((t) => t.toFixed(1)).join(', ')}]`);
}
```

```text
$ node lazy-timing.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
1% called, declarations     (default)   median   15.4 ms  sorted runs [15.1, 15.1, 15.2, 15.4, 15.4, 15.6, 15.8, 16.1, 16.7]
1% called, declarations     --no-lazy   median   19.2 ms  sorted runs [19.0, 19.1, 19.1, 19.1, 19.2, 19.2, 19.3, 19.3, 21.4]
1% called, parenthesized    (default)   median   32.3 ms  sorted runs [31.7, 31.9, 32.1, 32.1, 32.3, 32.5, 32.9, 33.5, 49.6]
1% called, parenthesized    --max-lazy  median   16.6 ms  sorted runs [16.2, 16.2, 16.3, 16.5, 16.6, 16.6, 17.1, 17.3, 17.5]
all called, declarations    (default)   median   45.2 ms  sorted runs [45.0, 45.0, 45.1, 45.2, 45.2, 45.2, 45.5, 45.6, 52.2]
all called, declarations    --no-lazy   median   31.4 ms  sorted runs [30.3, 30.5, 30.7, 31.2, 31.4, 31.5, 32.4, 34.4, 35.6]
all called, parenthesized   (default)   median   31.8 ms  sorted runs [31.3, 31.5, 31.6, 31.6, 31.8, 31.9, 32.0, 35.7, 36.5]
all called, parenthesized   --max-lazy  median   51.8 ms  sorted runs [49.4, 50.4, 51.0, 51.0, 51.8, 53.4, 53.9, 54.1, 85.5]
```
</details>

### 4.7 `vm.Script` cached data, timed

The 3,000-function script with every function called, compiled and run in fresh processes; medians of 9 runs after one warm-up, measured here on Node.js 24.22.1: 53.0 ms without a cache, 39.9 ms with a cache made before running, 3.1 ms with a cache made after running ✅[^lab]. Three more runs gave 52.7 to 55.9 ms, 38.4 to 39.6 ms and 2.9 to 3.3 ms; with a 1,000-function script the three rows were 15.6 to 16.8 ms, 11.6 to 14.1 ms and 1.1 to 1.2 ms, so the order held but the gap from "before" to "none" is small (about 25 % here, 10 to 25 % for 1,000 functions) and the "after" gain is large in both ✅[^lab]. Those are the first run (2026-11-26). The re-run (2026-11-28, after the restart, three runs of the 3,000-function script, load not recorded per run; the 1,000-function variation was not re-run) gave 53.5, 52.3 and 52.2 ms without a cache, 38.4, 38.2 and 38.3 ms with a cache made before running and 2.9, 2.9 and 2.8 ms with one made after, with the same cache sizes (396,608 and 2,516,608 bytes): the same order, "before" 27 to 28 % faster than none and "after" 18 to 19 times faster ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; loads 2.75, 2.58 and 2.51) gave 53.1, 52.9 and 53.5 ms without a cache, 37.2, 38.0 and 38.4 ms with a cache made before running and 2.9, 2.9 and 2.8 ms with one made after, with the same cache sizes: "before" 28 to 30 % faster than none and "after" 18 to 19 times faster ✅[^lab-matrix]. On the macOS builds and Electron 43 (three runs each, loads 2.08 to 2.69) the order was the same, with a larger "before" gain: no cache 38.0 to 44.1 ms, "before" 24.7 to 29.3 ms (32 to 35 % faster), "after" 2.6 to 2.8 ms (14 to 16 times faster) ✅[^lab-matrix]. Over the three runs the "before" gain on the baseline was about 25 % in the first run and 27 to 30 % in the other two, so the quiet run agrees with the re-run. All of these are for scripts whose every function is called.

<details><summary>Lab: code-cache.mjs</summary>

```js
// vm.Script code cache: produce it, accept it, and get it rejected; then time compile + run with and without it.
// Each timed row: one warm-up, then 9 fresh processes; median printed.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; const tmp = (name) => join(tmpdir(), name);
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const N = 3000;
const body = (i) => Array.from({ length: 20 }, (_, k) => `  x = (x * ${k + 3} + ${i}) % 1000003;`).join('\n');
const defs = Array.from({ length: N }, (_, i) => `function f${i}(x) {\n${body(i)}\n  return x;\n}`).join('\n');
const calls = Array.from({ length: N }, (_, i) => `s += f${i}(${i});`).join('\n');
writeFileSync(tmp('app.js'), `${defs}\nvar s = 0;\n${calls}\n`);
writeFileSync(tmp('cc-child.mjs'), `
import vm from 'node:vm';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const [mode, cacheFile, srcFile] = process.argv.slice(2);
const src = readFileSync(srcFile, 'utf8');
const cachedData = mode === 'use' && existsSync(cacheFile) ? readFileSync(cacheFile) : undefined;
const t0 = performance.now();
const script = new vm.Script(src, { filename: 'app.js', cachedData });
script.runInThisContext();
const ms = performance.now() - t0;
if (mode === 'make-before-run') writeFileSync(cacheFile, new vm.Script(src, { filename: 'app2.js' }).createCachedData());
if (mode === 'make-after-run') writeFileSync(cacheFile, script.createCachedData());
console.log(JSON.stringify({ ms, rejected: script.cachedDataRejected, bytes: cachedData?.length }));
`);
const child = (flags, ...args) => JSON.parse(execFileSync(process.execPath, [...flags, tmp('cc-child.mjs'), ...args], { encoding: 'utf8' }));
child([], 'make-before-run', tmp('before.cache'), tmp('app.js'));
child([], 'make-after-run', tmp('after.cache'), tmp('app.js'));
const r1 = child([], 'use', tmp('after.cache'), tmp('app.js'));
console.log(`same source, same flags:   cachedDataRejected=${r1.rejected} (cache ${r1.bytes} bytes)`);
writeFileSync(tmp('app-edited.js'), `${defs}\nvar s = 1;\n${calls}\n`);
const r2 = child([], 'use', tmp('after.cache'), tmp('app-edited.js'));
console.log(`one character changed:     cachedDataRejected=${r2.rejected} (same length)`);
writeFileSync(tmp('app-longer.js'), `${defs}\nvar s = 10;\n${calls}\n`);
const r2b = child([], 'use', tmp('after.cache'), tmp('app-longer.js'));
console.log(`one character added:       cachedDataRejected=${r2b.rejected}`);
const r3 = child(['--no-lazy'], 'use', tmp('after.cache'), tmp('app.js'));
console.log(`run with --no-lazy:        cachedDataRejected=${r3.rejected}`);
const r4 = child([], 'use', tmp('before.cache'), tmp('app.js'));
console.log(`cache made before running: cachedDataRejected=${r4.rejected} (cache ${r4.bytes} bytes)`);
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [label, mode, file] of [['no cache', 'none', ''], ['cache made before running', 'use', tmp('before.cache')], ['cache made after running', 'use', tmp('after.cache')]]) {
  child([], mode, file, tmp('app.js'));
  const t = Array.from({ length: 9 }, () => child([], mode, file, tmp('app.js')).ms);
  console.log(`${label.padEnd(26)} compile + run median ${median(t).toFixed(1).padStart(5)} ms  sorted runs [${t.map((x) => x.toFixed(1)).join(', ')}]`);
}
```

```text
$ node code-cache.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
same source, same flags:   cachedDataRejected=false (cache 2516608 bytes)
one character changed:     cachedDataRejected=false (same length)
one character added:       cachedDataRejected=true
run with --no-lazy:        cachedDataRejected=true
cache made before running: cachedDataRejected=false (cache 396608 bytes)
no cache                   compile + run median  53.0 ms  sorted runs [51.9, 52.3, 52.3, 52.4, 53.0, 53.1, 53.1, 53.3, 56.2]
cache made before running  compile + run median  39.9 ms  sorted runs [37.0, 39.4, 39.7, 39.8, 39.9, 42.1, 42.1, 43.7, 44.3]
cache made after running   compile + run median   3.1 ms  sorted runs [3.1, 3.1, 3.1, 3.1, 3.1, 3.2, 3.4, 3.4, 3.6]
```
</details>

### 4.8 A startup snapshot, timed

<details><summary>Lab: snapshot.mjs</summary>

```js
// Startup snapshot: the same app started from source and from a snapshot blob built with --build-snapshot.
// Each row: one warm-up, then 9 fresh processes, wall time from spawn to exit; median printed.
import { execFileSync } from 'node:child_process';
import { writeFileSync, statSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; const tmp = (name) => join(tmpdir(), name);
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
// The app's start-up work: build a table of the first 300,000 primes.
const init = `
function buildTable() {
  const primes = [];
  for (let n = 2; primes.length < 300000; n++) {
    let isPrime = true;
    for (const p of primes) { if (p * p > n) break; if (n % p === 0) { isPrime = false; break; } }
    if (isPrime) primes.push(n);
  }
  return primes;
}
function main(table) { process.stdout.write(String(table[table.length - 1])); }
`;
writeFileSync(tmp('plain.js'), `${init}\nmain(buildTable());\n`);
writeFileSync(tmp('snap-entry.js'), `${init}
const v8 = require('node:v8');
const table = buildTable();                         // runs once, while the snapshot is built
v8.startupSnapshot.setDeserializeMainFunction(() => main(table));
`);
execFileSync(process.execPath, ['--snapshot-blob', tmp('snap.blob'), '--build-snapshot', tmp('snap-entry.js')]);
console.log(`snapshot blob: ${(statSync(tmp('snap.blob')).size / 2 ** 20).toFixed(1)} MiB`);
const wall = (args) => { const t0 = performance.now(); const out = execFileSync(process.execPath, args, { encoding: 'utf8' }); return [performance.now() - t0, out]; };
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [label, args] of [['empty script (node -e 0)', ['-e', '0']], ['from source', [tmp('plain.js')]], ['from snapshot', ['--snapshot-blob', tmp('snap.blob')]]]) {
  const [, out] = wall(args);
  const t = Array.from({ length: 9 }, () => wall(args)[0]);
  console.log(`${label.padEnd(25)} prints ${(out || '-').padEnd(8)} median ${median(t).toFixed(1).padStart(6)} ms  sorted runs [${t.map((x) => x.toFixed(1)).join(', ')}]`);
}
```

```text
$ node snapshot.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
snapshot blob: 8.5 MiB
empty script (node -e 0)  prints -        median   13.0 ms  sorted runs [12.0, 12.4, 12.7, 12.9, 13.0, 13.3, 13.6, 13.6, 14.6]
from source               prints 4256233  median  187.4 ms  sorted runs [179.1, 179.6, 185.9, 186.5, 187.4, 194.2, 201.9, 203.2, 204.1]
from snapshot             prints 4256233  median   20.1 ms  sorted runs [18.8, 19.9, 19.9, 19.9, 20.1, 21.1, 21.5, 21.9, 22.4]
```
</details>

Wall time from spawn to exit, medians of 9 runs after one warm-up, measured here on Node.js 24.22.1: 187.4 ms from source and 20.1 ms from the snapshot; an empty `node -e 0` took 13.0 ms ✅[^lab]. Three more runs gave 179.8 to 186.1 ms from source, 18.4 to 18.9 ms from the snapshot and 12.8 to 15.4 ms for `node -e 0` (first run, 2026-11-26). The re-run (2026-11-28, after the restart, three runs, load not recorded per run) gave 181.0, 182.8 and 181.0 ms from source, 19.2, 18.6 and 20.6 ms from the snapshot and 13.0, 15.3 and 14.0 ms for `node -e 0`, the same 8.5 MiB blob and the same order ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; loads 2.42, 2.44 and 1.99) gave 178.4, 175.2 and 177.4 ms from source, 18.2, 17.9 and 18.0 ms from the snapshot and 14.2, 13.1 and 13.8 ms for `node -e 0`, the same blob and order ✅[^lab-matrix]. These are for this one program (a 300,000-prime table) on this machine; the ratio depends on how much work the setup code does. Both paths printed the same last prime, 4256233. On the macOS host (three runs each of Node.js 22.23.4, 24.22.1 and 25.7.0) the snapshot still won, with a smaller ratio because a bare process start was slower there: 187 to 263 ms from source, 27 to 80 ms from the snapshot, 23 to 43 ms for `node -e 0` over both runs, measured here: 195 to 263 ms, 29 to 80 ms and 23 to 43 ms in the first run (2026-11-27, with other jobs running, load not recorded), and 187 to 197 ms, 27 to 36 ms and 23 to 33 ms in the re-run (2026-11-28, after the restart), three timed runs of each build, timed one at a time, under a load average of 20 or more from other jobs (load not recorded per run): from source 187.3, 188.9 and 187.3 ms on Node.js 22.23.4, 191.8, 190.8 and 191.2 ms on 24.22.1 and 195.8, 196.3 and 196.7 ms on 25.7.0; from the snapshot 26.8 to 27.3, 29.0 to 30.0 and 34.9 to 35.7 ms; `node -e 0` 22.7 to 25.8, 24.0 to 25.7 and 30.1 to 32.8 ms (corrected on 2026-11-28 from the saved outputs: the source range was printed as 187 to 196, but the largest median is 196.7 ms); the snapshot won in every run of both; the blob was 7.6 MiB on Node.js 22.23.4 and 8.1 MiB on 25.7.0 ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; three runs of each build, loads 1.97 to 2.92) gave from source 184.2, 182.4 and 184.3 ms on Node.js 22.23.4, 188.5, 184.0 and 187.5 ms on 24.22.1 and 193.8, 190.4 and 192.6 ms on 25.7.0; from the snapshot 26.0 to 26.6, 29.0 to 29.3 and 34.4 to 35.2 ms; `node -e 0` 21.6 to 22.2, 24.1 to 24.7 and 29.7 to 30.5 ms; the same blobs, and the snapshot won in every run (5.4 to 7.1 times faster) ✅[^lab-matrix]. Over the three runs: 182 to 263 ms, 26 to 80 ms and 22 to 43 ms; the quiet run agrees with the re-run, a little lower, so the first run's high values (up to 263, 80 and 43 ms) came with the other jobs running then.

### 4.9 The module compile cache, timed

<details><summary>Lab: compile-cache.mjs</summary>

```js
// Node.js module compile cache (module.enableCompileCache): import time of a generated 3,000-function
// ES module with no cache, with an empty cache directory, and with a filled one.
// Each timed row: 9 fresh processes; median printed (the "filled" row has one warm-up that fills the cache).
import { execFileSync } from 'node:child_process';
import { writeFileSync, rmSync, readdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; const tmp = (name) => join(tmpdir(), name); import { pathToFileURL } from 'node:url';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const N = 3000;
const body = (i) => Array.from({ length: 20 }, (_, k) => `  x = (x * ${k + 3} + ${i}) % 1000003;`).join('\n');
const defs = Array.from({ length: N }, (_, i) => `function f${i}(x) {\n${body(i)}\n  return x;\n}`).join('\n');
const calls = Array.from({ length: N }, (_, i) => `s += f${i}(${i});`).join('\n');
writeFileSync(tmp('big.mjs'), `${defs}\nlet s = 0;\n${calls}\nexport default s;\n`);
writeFileSync(tmp('entry.mjs'), `
import module from 'node:module';
const dir = process.argv[2];
const status = dir === 'off' ? null : module.enableCompileCache(dir);
const t0 = performance.now();
await import(${JSON.stringify(pathToFileURL(tmp('big.mjs')).href)});
const ms = performance.now() - t0;
console.log(JSON.stringify({ ms, status: status && Object.keys(module.constants.compileCacheStatus).find((k) => module.constants.compileCacheStatus[k] === status.status) }));
`);
const run = (dir) => JSON.parse(execFileSync(process.execPath, [tmp('entry.mjs'), dir], { encoding: 'utf8' }));
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const row = (label, fn) => { const r = Array.from({ length: 9 }, fn); const t = r.map((x) => x.ms);
  console.log(`${label.padEnd(24)} status ${String(r[0].status).padEnd(8)} median ${median(t).toFixed(1).padStart(5)} ms  sorted runs [${t.map((x) => x.toFixed(1)).join(', ')}]`); };
run('off');
row('no compile cache', () => run('off'));
row('empty cache each time', () => { rmSync(tmp('ncc'), { recursive: true, force: true }); return run(tmp('ncc')); });
rmSync(tmp('ncc'), { recursive: true, force: true });
run(tmp('ncc'));                                  // fills the cache
row('cache already filled', () => run(tmp('ncc')));
console.log(`cache directory holds ${readdirSync(tmp('ncc'), { recursive: true }).length} entries`);
```

```text
$ node compile-cache.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
no compile cache         status null     median  51.9 ms  sorted runs [48.4, 49.5, 50.4, 50.6, 51.9, 51.9, 53.4, 54.3, 58.5]
empty cache each time    status ENABLED  median  53.2 ms  sorted runs [49.5, 49.9, 50.3, 51.4, 53.2, 54.3, 55.7, 58.0, 62.4]
cache already filled     status ENABLED  median  42.8 ms  sorted runs [35.2, 36.8, 41.0, 42.6, 42.8, 43.0, 43.9, 44.1, 48.1]
cache directory holds 2 entries
```
</details>

Import time of the generated ES module, medians of 9 runs, measured here on Node.js 24.22.1: 51.9 ms without the cache, 53.2 ms for a run that fills an empty cache, 42.8 ms with a filled cache ✅[^lab]. Three more runs gave 46.9 to 48.6 ms, 48.1 to 55.2 ms and 38.8 to 42.1 ms; the filled cache was faster than no cache by about 10 to 20 % each time, for this one 3,000-function module (first run, 2026-11-26). The re-run (2026-11-28, after the restart, three runs, load not recorded per run) gave 46.5, 46.0 and 48.4 ms, 48.5, 53.5 and 49.9 ms, and 39.3, 41.3 and 39.1 ms: the filled cache 15, 10 and 19 % faster than none ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; loads 2.56, 2.47 and 1.97) gave 47.4, 48.1 and 48.6 ms, 49.6, 48.0 and 47.9 ms, and 38.7, 38.9 and 39.1 ms: 18, 19 and 20 % faster ✅[^lab-matrix]. The run that fills an empty cache was slower than no cache in most runs, but not in all: on the baseline it was 0.1 and 0.7 ms faster in two of the three third-run runs, and on Node.js 25.7.0 0.5 ms faster in one re-run run (45.1 against 45.6 ms), so its extra cost is small enough to vanish in the noise ✅[^lab-matrix]. On the macOS host (Node.js 22.23.4, 24.22.1, 25.7.0 and Electron 43, three runs each) the order was the same but the gain was larger: mostly 30 to 40 % (14 to 53 % over all twelve runs) in the first run (2026-11-27), and 33 to 36 % over all twelve runs in the re-run (2026-11-28, after the restart: no cache 37.9 to 45.6 ms, filled cache 25.2 to 29.4 ms; Electron 43 the fastest, 37.9 to 38.5 and 25.2 to 25.5 ms) ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; three runs of each of the four builds, loads 1.75 to 2.48) gave 33 to 35 % over all twelve runs: no cache 38.5 to 43.9 ms, filled cache 25.3 to 29.3 ms, Electron 43 again the fastest, 38.5 to 39.6 and 25.3 to 25.9 ms ✅[^lab-matrix]. The quiet run agrees with the re-run; the first run's spread of 14 to 53 % did not appear again.

## 5. Reference & invariants

### 5.1 Flags checked in this build

Every flag below is listed by `node --v8-options` in Node.js 24.22.1, with the default shown there ✅[^lab].

| Flag | Default here | What it does |
|---|---|---|
| `--trace-gc` | off | one line per GC (§3.3) |
| `--trace-gc-verbose`, `--trace-gc-nvp`, `--trace-gc-ignore-scavenger` | off | more detail; `name=value` form; hide scavenges |
| `--expose-gc` | off | adds `global.gc()`; `gc({ type: 'minor' })` asks for a scavenge ✅[^gcext] |
| `--max-old-space-size` | 0 (worked out from memory) | old-generation limit in MiB ✅[^nodecli] |
| `--max-semi-space-size`, `--min-semi-space-size` | 0 (worked out from memory) | semi-space limits in MiB ✅[^nodecli] |
| `--semi-space-growth-factor` | 2 | how fast the new space grows |
| `--max-heap-size` | 0 | whole-heap limit; the semi-space and old-space flags take precedence |
| `--minor-ms` | off | mark-sweep young-generation collector instead of the scavenger |
| `--parallel-scavenge`, `--incremental-marking`, `--concurrent-marking`, `--parallel-marking`, `--concurrent-sweeping`, `--parallel-compaction` | on | the Orinoco techniques (§3.4) |
| `--single-threaded-gc` | off | no background GC threads |
| `--allocation-site-pretenuring` | on | §3.6 |
| `--trace-pretenuring`, `--trace-pretenuring-statistics` | off | §3.6 |
| `--lazy` | on | lazy compilation; `--no-lazy` compiles every function up front |
| `--max-lazy` | off | ignore eager-compilation hints such as parentheses |
| `--log-function-events` | off | parse and compile events per function, to the V8 log |
| `--compilation-cache` | on | the in-memory cache of compiled scripts within one isolate |

### 5.2 How to measure memory and startup in Node.js 24

| Question | Tool | Note |
|---|---|---|
| Is GC running, and how long are the pauses? | `--trace-gc` (§3.3); `PerformanceObserver` with `entryTypes: ['gc']` ✅[^nodeperf] | the observer delivers entries later, not inside the allocating code ✅[^lab] |
| How big is each space? | `v8.getHeapSpaceStatistics()` ✅[^nodev8] | look spaces up by name |
| What is the heap limit? | `v8.getHeapStatistics().heap_size_limit` ✅[^nodev8] | |
| Is memory outside the heap growing? | `process.memoryUsage()` `external`, `arrayBuffers`, `rss` ✅[^nodeproc] | §3.8 |
| Is an object still retained? | `heapUsed` after `gc()` in a test build with `--expose-gc` ✅[^lab] | allocate inside functions (§6.2) |
| Which functions compile at startup? | `--log-function-events --logfile=<file> --no-logfile-per-isolate` ✅[^lab] | §3.9 |
| How long does start take? | wall time of fresh processes, warm-up plus several runs, median | §4.6 to §4.9 |

### 5.3 Invariants of this build

- An object leaves the young generation after its second scavenge, unless its allocation site is pretenured ✅[^lab][^scav].
- A forced `gc()` is a synchronous major GC ✅[^gcext]; a major GC started by V8 can be mostly concurrent ✅[^lab].
- Young-generation size = 3 × semi-space size while the scavenger is used ✅[^nodecli][^heapcc].
- A `slice()` or `substring()` result of 13 or more characters can keep its parent alive ✅[^strh][^lab].
- A V8 code cache is checked against the source's length, not its text ✅[^codeser].
- A code cache contains only the functions compiled when it was created ✅[^nodevm][^lab].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Corrections

<details><summary>Lab: null.mjs and forced-gc.mjs (the two rows below that cite them)</summary>

```js
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
globalThis.gc();
let big = new Array(2_000_000).fill(0);            // about 15 MiB
console.log(`array alive:                    heapUsed ${mib()} MiB`);
big = null;
console.log(`after big = null, no GC yet:    heapUsed ${mib()} MiB`);
globalThis.gc();
console.log(`after a full GC:                heapUsed ${mib()} MiB`);
```

```js
// What one global.gc() call costs on the main thread with a live heap of a given size.
// One warm-up call, then 9 timed calls; median printed.
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const live = [];
for (const target of [1e5, 1e6, 3e6]) {
  while (live.length < target) live.push({ id: live.length, tag: 'n' });
  globalThis.gc();
  const t = Array.from({ length: 9 }, () => { const t0 = performance.now(); globalThis.gc(); return performance.now() - t0; });
  const heap = process.memoryUsage().heapUsed / 2 ** 20;
  console.log(`${String(target).padStart(7)} live objects, heapUsed ${heap.toFixed(0).padStart(4)} MiB: gc() blocks for median ${median(t).toFixed(1).padStart(6)} ms`);
}
```

```text
$ node --expose-gc null.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
array alive:                    heapUsed 19.1 MiB
after big = null, no GC yet:    heapUsed 19.1 MiB
after a full GC:                heapUsed 3.8 MiB

$ node --expose-gc forced-gc.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
 100000 live objects, heapUsed    9 MiB: gc() blocks for median    2.8 ms
1000000 live objects, heapUsed   52 MiB: gc() blocks for median   15.8 ms
3000000 live objects, heapUsed  152 MiB: gc() blocks for median   50.9 ms
# re-run, 2026-11-28, after the restart, three runs (a load average of 20 or more from other jobs, load not recorded per run):
# the same heap sizes; median 2.8, 3.2, 3.3 ms at 9 MiB, 16.6, 17.5, 17.6 ms at 52 MiB, 46.5, 44.7, 46.2 ms at 152 MiB
# third run (2026-11-28, evening, quiet machine), three runs (load 2.90, 2.21, 1.69): the same heap sizes;
# median 3.4, 2.7, 2.6 ms at 9 MiB, 16.1, 16.9, 16.5 ms at 52 MiB, 45.3, 44.7, 44.5 ms at 152 MiB
```
</details>

| Belief | What the lab or the current source shows |
|---|---|
| "Setting a variable to `null` frees memory." | It only makes the value unreachable; in this lab (`null.mjs` below, a 15 MiB array, three runs) `heapUsed` stayed at 19.1 MiB after `big = null` and fell to 3.8 MiB only at the next GC ✅[^lab]. It matters only when the variable outlives its use, as in a closure's context (§4.1, case C). A local that goes out of scope anyway needs no `null`. |
| "A closure only keeps the variables it uses." | All closures of a scope share one context; a closure that used nothing kept a 7.6 MiB array alive (§4.1) ✅[^lab]. A 2012 blog by a then V8 engineer described the same sharing ✅[^mraleph]; it still holds in V8 13.6. |
| "Wrapping a function in parentheses makes it compile eagerly, so it is faster." | It does compile eagerly in V8 13.6 ✅[^lab][^preparse]. It is faster only when the function runs at startup: with 1 % of 3,000 functions called, load time went from 15.4 ms to 32.3 ms in the first run (2026-11-26) and from 15.0 to 16.0 ms to 29.6 to 31.8 ms in the re-run (2026-11-28, after the restart), and from 14.9 to 15.2 ms to 29.3 to 30.9 ms in the third run (2026-11-28, evening, quiet machine) ✅[^lab-matrix] (§4.6) ✅[^lab]. The V8 team itself called forcing functions into the code cache this way "somewhat of an abuse of heuristics" (2019) ✅[^ccdev]. |
| "`//# allFunctionsCalledOnLoad` compiles a file eagerly." | The V8 post of 29 April 2025 describes it for whole files in Chrome 136 ✅[^hints]; in Node.js 24.22.1 it changed nothing when loaded as the main file, with `require`, as an ES module or through `vm.Script` (§3.9) ✅[^lab]. |
| "`global.gc()` should be called in production to keep memory low." | It needs `--expose-gc`, for which the Node.js 24 CLI docs have only a heading and no description ✅[^nodecli]. It runs a synchronous major GC ✅[^gcext] that marks the whole heap inside one pause: the median pause of `gc()` was 2.7 to 4.1 ms at 9 MiB, 17.2 to 17.9 ms at 52 MiB and 51.2 to 63.7 ms at 152 MiB of live small objects, in three runs measured here on Node.js 24.22.1 (first run (2026-11-26): those three runs and an earlier one of the same script, which gave 2.6, 16.0 and 46.2 ms; re-run (2026-11-28, after the restart): three runs gave 2.8 to 3.3, 16.6 to 17.6 and 44.7 to 46.5 ms under a load average of 20 or more from other jobs (load not recorded per run); third run (2026-11-28, evening, quiet machine): 2.6 to 3.4, 16.1 to 16.9 and 44.5 to 45.3 ms at a load average of 1.69 to 2.90; in all three runs the pause grew with the heap; the script is below) ✅[^lab][^lab-matrix]. The quiet run agrees with the re-run, so load does not explain the re-run's lower pause at 152 MiB (it came again at a load of 1.69 to 2.90); the first run's 51.2 to 63.7 ms is the outlier of the three. V8's own major GCs mark mostly concurrently (§3.3). And it cannot free anything still reachable. |
| "`WeakMap` entries are collected as soon as the key is unreachable." | Only by a GC that covers the key: an old key's 15 MiB value survived a scavenge and was freed by the next full GC (§4.4) ✅[^lab]. The specification does not promise collection at all ✅[^tc39]. |
| "A `FinalizationRegistry` callback runs when the object is collected." | It ran on a later turn of the event loop, after the GC (§4.4) ✅[^lab]; the specification does not promise that it runs ✅[^tc39], and V8's guide says it might not happen at all ✅[^weakfeat]. |
| "Raising `--max-semi-space-size` reduces the number of scavenges." The Node.js memory guide says a larger new space "can reduce the frequency of minor garbage collection cycles" ✅[^nodelearn]. | It raises a ceiling. For the loop of §4.5 whose garbage dies at once, `--max-semi-space-size` set to 1, 16 and 64 left the new space at 2 MiB and the count at 158 or 159 in three runs; `--min-semi-space-size` did change it (§4.5) ✅[^lab]. Raising it changed nothing for that loop on all seven builds of the matrix ✅[^lab-matrix]. With many survivors, the default on this 8 GiB machine already allowed 64 MiB semi-spaces, so 64 changed nothing; lowering it to 1 MiB multiplied scavenges by about 24 ✅[^lab]. On Node.js 22.23.4 (V8 12.4) and Electron 43 (V8 15.0), whose default semi-space was smaller, 64 did cut the sliding-window scavenges, from 27 to 14 and from 18 or 19 to 15; on V8 13.6 with pointer compression on (Node.js 24.22.3), whose default is also 32 MiB, it did not (11 and 11) ✅[^lab-matrix]. These counts were the same in the re-run (2026-11-28, after the restart) ✅[^lab-matrix]. On a machine with a 512 MiB limit the default is 1 MiB ✅[^nodecli], and raising it can matter there. |
| "V8 rejects a code cache when the source has changed." | In V8 13.6.233.17 the source check is the source's length plus two flags (wrapped arguments, module) ✅[^codeser]. In `vm.Script` on Node.js 24.22.1 a same-length edit was accepted and the old code ran, in all variations tried (§3.10) ✅[^lab]. Treat it as this version's behaviour and key your cache by a hash of the content. |
| "A code cache makes startup fast." | Only for functions compiled when the cache was made: for a 3,000-function script whose functions all run, 39.9 ms with a cache made before running, 3.1 ms with one made after, 53.0 ms with none, measured here on Node.js 24.22.1 in the first run (2026-11-26); 38.2 to 38.4, 2.8 to 2.9 and 52.2 to 53.5 ms in the re-run (2026-11-28, after the restart); 37.2 to 38.4, 2.8 to 2.9 and 52.9 to 53.5 ms in the third run (2026-11-28, evening, quiet machine) ✅[^lab-matrix] (§4.7) ✅[^lab][^ccdev]. |
| "`heapUsed` is the memory my process uses." | `ArrayBuffer` and `Buffer` contents appear only in `external`, `arrayBuffers` and, once touched, `rss` (§3.8) ✅[^lab][^nodeproc]. |
| "`Buffer.allocUnsafe` slices an 8 KiB pool." | Since Node.js 24.18.0 the pool is 64 KiB ✅[^nodebuf]; the lab shows 65,536 bytes ✅[^lab]. Node.js 22.23.4 and 25.7.0 still used 8,192 bytes (§3.8) ✅[^lab-matrix]. A small long-lived pooled `Buffer` keeps that whole chunk alive. |

### 6.2 Pitfalls when measuring

- **Stale references in the measuring code itself.** The same `WeakMap` test written at module top level (`let key = {}; wm.set(key, value); key = null; gc()`) kept the 15 MiB value alive through a full GC; written with the key created inside a function, it was freed ✅[^lab]. The cause was not established here; a likely one is a temporary register of the top-level frame still holding the key, which is unconfirmed. Allocate the objects you measure inside functions.

<details><summary>Lab: weakmap-toplevel.mjs</summary>

```js
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
const wm = new WeakMap();
let key = {};
wm.set(key, new Array(2_000_000).fill(0));          // value: about 15 MiB
globalThis.gc();
console.log(`WeakMap entry alive:            heapUsed ${mib()} MiB`);
key = null;
globalThis.gc();
console.log(`after key = null and a full GC: heapUsed ${mib()} MiB`);
```

```text
$ node --expose-gc weakmap-toplevel.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
WeakMap entry alive:            heapUsed 19.1 MiB
after key = null and a full GC: heapUsed 19.1 MiB
```
</details>

- **Garbage counted as retained.** Read `heapUsed` after `gc()`, or the number includes garbage not yet collected (§6.1, first row).
- **External memory released late.** Backing stores were returned partly after a later timer turn (§3.8); wait a turn before reading `external`.
- **The in-isolate compilation cache.** Within one process, V8 caches compiled scripts by their source ✅[^ccdev], so compiling the same source twice in one process times the cache, not the compiler. Every startup timing here uses fresh processes.
- **Timer noise.** The lab ran on a shared machine; the medians of the same row differed by up to about 30 % between the first pass and the later ones, and by up to about 15 % between the last two (first run, 2026-11-26). In the re-run (2026-11-28, after the restart, under a load average of 20 or more from other jobs, load not recorded per run), the three runs of each timing script on the baseline differed by up to about 18 % (the `node -e 0` row of `snapshot.mjs`), and by at most 11 % in every other row ✅[^lab-matrix]; on macOS, the first `lazy-timing.mjs` pass ran under heavy load and its medians were 1.8 to 8.7 times those of the pass run alone later, with the same order. In the third run (2026-11-28, evening, quiet machine; loads 1.64 to 2.98), the three runs on the baseline differed by up to about 13 % (the 1 % called, `--no-lazy` row of `lazy-timing.mjs`), 8 % in the `node -e 0` row and at most 6 % in every other row of the four startup scripts; on macOS, Node.js 24.22.1's `lazy-timing.mjs` medians were 0.94 to 1.01 times those of the re-run's lone pass and within 0.9 ms of Node.js 22.23.4's, run by run, so the loaded pass's 1.8 to 8.7 times went with the load: it came in the pass run under heavy load and did not come back in the third run, at a load below 3 ✅[^lab-matrix]. Compare rows of one run, not numbers across machines.

### 6.3 Trade-offs

| Choice | Gains | Costs |
|---|---|---|
| Larger young generation | fewer scavenges when objects live a little while (§4.5) | 3 MiB of heap per 1 MiB of semi-space ✅[^nodecli]; nothing for pure garbage |
| Reusing buffers instead of allocating | no scavenges at all in the lab (§4.5) | shared mutable state; easy to leak data between uses |
| Eager compilation (parentheses, `--no-lazy`) | faster when the code runs at startup (§4.6) | slower and more memory when it does not ✅[^preparse] |
| `vm.Script` code cache | 53.0 → 3.1 ms here when made after running; 52.2 to 55.9 → 2.8 to 3.3 ms (three runs) (§4.7) | must match V8 version and flags; check by content yourself (§3.10) |
| Startup snapshot | 187.4 → 20.1 ms here; 175.2 to 187.4 → 17.9 to 20.6 ms (three runs) (§4.8) | one entry point; no user-land modules while building; same binary required ✅[^nodecli] |
| Module compile cache | 51.9 → 42.8 ms here; 46.0 to 51.9 → 38.7 to 42.8 ms (three runs); no code changes (§4.9) | cache written at exit; tied to Node.js version and module paths ✅[^nodemodule] |
| `WeakRef` / `FinalizationRegistry` | caches that do not keep their values alive | no timing guarantee, no guarantee at all for callbacks ✅[^tc39] |

### 6.4 Other builds and versions (2026-11-27)

Every embedded script was run again on five more builds on the same Apple M2 machine (16 GiB of memory, 8 CPUs) ✅[^lab-matrix]. A sixth, E9, was added later the same day to separate pointer compression from the rest of Electron: it differs from E2 in that one build option, so a result that changes between E2 and E9 is caused by compression on V8 13.6 ✅[^lab-matrix]. Then E6 and E8 re-ran only the scripts of the differences still seen on Electron 43 alone, and E10 ran every script that a page can run, in Google Chrome itself ✅[^lab-matrix]. On the macOS host the
scripts' `/tmp/` paths were moved to a private folder per build, so parallel runs could not overwrite each other's files; nothing else in them changed.

E10, reproducible without the lab's wrapper: the script is inlined in a local HTML page, a first inline script replaces `console.log` with a function that collects the lines into a `<pre>` element, and Chrome runs `--headless=new --user-data-dir=<an empty folder> --enable-precise-memory-info --js-flags="<V8 flags>" --virtual-time-budget=<ms> --dump-dom file://<page>`; the lines are read from the dumped page. Scripts with top-level `await` ran as module scripts. A page has no `process`, `require` or `node:` modules, and what V8 prints itself (`--trace-gc`, `--trace-pretenuring-statistics`) does not reach the dumped page, so the scripts that need either could not run there.

| Id | Build | What differs from the baseline |
|---|---|---|
| E0 | Node.js 24.22.1, V8 13.6.233.17-node.58, `node:24.22.1-alpine`, linux arm64 Docker VM (8 GiB) | the baseline: every ✅[^lab] result above |
| E1 | macOS 26.1 arm64, Node.js 24.22.1, same V8 | the operating system, and 16 GiB instead of 8 |
| E2 | linux x64 container, emulated on arm64, Node.js 24.22.1, same V8 | the CPU architecture; timings are meaningless under emulation |
| E3 | macOS arm64, Node.js 22.23.4, V8 12.4.254.21-node.57 | an older V8 and Node.js |
| E4 | macOS arm64, Node.js 25.7.0, V8 14.1.146.11-node.20 | a newer V8 and Node.js, pointer compression still off |
| E7 | macOS arm64, Electron 43.7.7 run as Node (`ELECTRON_RUN_AS_NODE=1`; Node.js 24.21.0 API, V8 15.0.245.31-electron.0) | pointer compression on, the V8 sandbox on, V8 15.0; a difference seen here and not on E9 has no isolated cause unless stated |
| E9 | linux x64 container, emulated on arm64, Node.js 24.22.3, V8 13.6.233.17-node.63, the Node.js project's unofficial build `node-v24.22.3-linux-x64-pointer-compression` | pointer compression on (`v8_enable_pointer_compression: 1`, small integers from −2³⁰ to 2³⁰ − 1), sandbox off; otherwise like E2, in the same VM; both emulated builds default to `--no-turbofan` there, and timings are meaningless |
| E6 | linux arm64 container (native), Deno 2.9.8, V8 15.0.245.2 | V8 15.0 without pointer compression, without the V8 sandbox, and not Electron; Deno's own Node.js compatibility layer; narrowing runs only |
| E8 | macOS arm64, Electron 38.8.6 run as Node (Node.js 22.22.0 API, V8 14.0.365.10-electron.0) | pointer compression on, the V8 sandbox on, V8 14.0: a second Electron build; narrowing runs only |
| E10 | macOS arm64, Google Chrome 158.0.8127.89 (V8 15.8.62.31), headless, a throwaway profile, the script in a `file://` page | pointer compression on (heap limit 4,192 MiB), V8 15.8, Chrome's embedder; only scripts a page can run, some as page variants |

`same` means every line that does not depend on time or addresses matched the baseline (sizes and `heapUsed` baselines that moved by under 0.5 MiB,
and the run-to-run spread the doc already reports, count as same); for a timing script it means the order and roughly the ratio held. `not run`: a timing
script on emulated E2 or E9 (its output was saved, not compared, or the script was not run). E2 ran each script once (`pretenure-count.mjs` three times); the hosts ran the scripts whose results vary, and every timing script, three times. E9 ran every script except the two pure timing scripts once (`pretenure-count.mjs` five times), and E2 was run again beside it with the same commands; on E9 only lines that do not depend on time were compared, against E2. On E10, `same (page variant)` and `differs (page variant)` mean a copy in which only the measurement calls changed (`process.memoryUsage().heapUsed` → `performance.memory.usedJSHeapSize`, read after `gc()`; `v8.getHeapStatistics().heap_size_limit` → `performance.memory.jsHeapSizeLimit`; the `process.version` header → `navigator.userAgent`; `node:timers/promises` → a `setTimeout` promise); each variant was also run on E1 with the Node.js memory call kept, and gave E1's original output there.

| Script | Claim it backs | E1 | E2 | E3 | E4 | E7 | E9 | E10 | W (Windows x64: 24 · 22 · 25) |
|---|---|---|---|---|---|---|---|---|---|
| spaces.mjs | 13 spaces; a big array goes to `new_large_object_space` | differs | same | differs | differs | differs | differs | cannot run: `node:v8` | as E1 (heap limit 4288 MiB) · as E3 · as E4 |
| promotion.mjs | promoted after the second scavenge | same | same | same | same | differs | differs | cannot run: `node:v8` | same · same · same |
| gc-trace.mjs | `--trace-gc` fields; forced `gc()` | same | same | same | differs | differs | same | cannot run: V8 trace | same · same · as E4 |
| gc-major.mjs | a V8-started major GC with incremental steps | same | same | same | differs | differs | same | cannot run: V8 trace | same · same · as E4 |
| pretenure.mjs | pretenuring trace | same | same | differs | same | differs | same | cannot run: V8 trace | same · as E3 · same |
| pretenure-count.mjs | 10 of 10 pretenured | same | same | differs | same | same | differs | cannot run: `node:child_process` | same · as E3 · same |
| heap-limit.mjs | limit = old space + 3 × semi-space | differs | same | differs | differs | differs | differs | differs (page variant) | as E1 (4288 MiB) · as E3 · as E4 |
| external.mjs | what `process.memoryUsage()` fields move | differs | same | differs | differs | differs | same | cannot run: `Buffer`, `process.memoryUsage()` | differs on all three (§6.5) |
| lazy-events.mjs | lazy, eager and `--max-lazy`/`--no-lazy` events | same | same | differs | same | same | same | cannot run: `node:child_process`, files | same · as E3 · same |
| hint-variants.mjs | the compile-hint comment changes nothing | same | same | differs | same | same | same | cannot run: `node:child_process`, files | same · as E3 · same |
| cache-same-length.mjs | same-length cache accepted, old code runs | same | same | same | same | same | same | cannot run: `node:vm` | same · same · same |
| cache-variants.mjs | same-length result in variations | same | same | same | same | same | same | cannot run: `node:vm` | same · same · same |
| closure-context.mjs | a shared context keeps the array | same | same | same | same | differs | differs | differs (page variant) | same · same · same |
| closure-variants.mjs | the same in other sizes and orders | same | same | same | same | differs | differs | differs (page variant) | same · same · same |
| timers-listeners.mjs | timers and listeners keep captures | same | same | same | same | differs | differs | differs (page variant) | same · same · same |
| sliced-string.mjs | a 13+ character slice keeps its parent | same | same | same | same | same | same | same (page variant) | same · same · same |
| weakmap.mjs | a `WeakMap` value waits for a full GC | same | same | same | same | differs | differs | differs (page variant) | same · same · same |
| weakmap-variants.mjs | the same for other keys and sizes | same | same | same | same | differs | differs | differs (page variant) | same · same · same |
| weakmap-small.mjs | the same for 2,000 small keys | same | same | same | same | differs | differs | differs (page variant) | same · same · same |
| weakref.mjs | `WeakRef` and cleanup timing | same | same | same | same | same | same | same (page variant) | same · same · same |
| alloc-rate.mjs | scavenge counts and semi-space flags | same | same | differs | differs | differs | differs | cannot run: `node:perf_hooks` GC entries, `node:v8` | same · as E3 · as E4 |
| lazy-timing.mjs | parentheses cost when little runs | same | not run | same | same | same | not run | cannot run: `node:child_process`, `require` | same · same · same |
| code-cache.mjs | cache checks, sizes, timings | same | same | differs | differs | differs | differs | cannot run: `node:vm`, `node:child_process` | same · as E3 · as E4 |
| snapshot.mjs | snapshot start time | differs | same | differs | differs | cannot run | differs | cannot run: `--build-snapshot`, `node:child_process` | differs on all three: slower start-up (§6.5) |
| compile-cache.mjs | module compile cache gain | differs | same | differs | differs | differs | same | cannot run: `node:module`, `node:child_process` | as E1: 26 to 32 % (§6.5) · same order · same order |
| null.mjs | `null` frees only at the next GC | same | same | same | same | differs | differs | differs (page variant) | same · same · same |
| forced-gc.mjs | `gc()` pause grows with the heap | same | not run | same | same | differs | not run | differs (page variant) | same · same · same |
| weakmap-toplevel.mjs | top-level key stays alive | same | same | same | same | differs | differs | differs (page variant) | same · same · same |

**Narrowing runs: E6 and E8** (the differences that E9 had left as Electron 43 only; one run each, `alloc-rate.mjs` temporaries three times on E8) ✅[^lab-matrix]:

| Difference seen on Electron 43.7.7 | E6 (Deno 2.9.8, V8 15.0) | E8 (Electron 38.8.6, V8 14.0) | What the runs show |
|---|---|---|---|
| `arrayBuffers` 0 in every row of `external.mjs` | 0 in every row | 0 in every row | seen on V8 14.0 and 15.0 builds of three embedders (Electron 38.8.6, Electron 43.7.7, Deno 2.9.8), and not on Node.js 25.7.0 (V8 14.1); no cause named |
| pretenuring `threshold=0.80` | 0.80 | 0.85 | comes with the V8 version: seen on V8 15.0 in Deno 2.9.8 and Electron 43.7.7, not on V8 14.0 (Electron 38.8.6) or 14.1 (Node.js 25.7.0) |
| `Incremental Mark-Compact` for the V8-started major GC | `Incremental Mark-Compact` | `Mark-Compact` | comes with the V8 version, as above; `pooled:` with a decimal and one space was printed by both (the value varies, for example 0.5 MB in the E6 line quoted below), so that spelling was seen on V8 14.0, 14.1 and 15.0 |
| a 4 MiB new space for garbage that dies at once | 4 MiB | 4 MiB | seen on V8 14.0 and 15.0 builds of three embedders, and not on Node.js 25.7.0 (V8 14.1: 2 MiB); no cause named |
| 193 to 195 scavenges for that garbage | about 80 (counted from `--trace-gc` lines: Deno has no GC performance entries) | 110 to 114; re-run 2026-11-28: 111 to 114 | specific to Electron 43.7.7 among the builds run; cause not isolated (remaining: Electron 43's own build and its Node.js 24.21.0 layer). With `--max-semi-space-size=1`, E8 gave 228 (first run, 2026-11-27; re-run 2026-11-28: 227 in three runs), the same as or close to Electron 43's 228 or 229, and E6 158 like the baseline: common to the two Electron builds |
| the startup snapshot does not build (`ERR_NOT_BUILDING_SNAPSHOT`) | cannot run: Deno has no `--build-snapshot` or `--snapshot-blob` | the same error | one run shows it on a second Electron build: common to Electron 38.8.6 and 43.7.7, and E9 already ruled out pointer compression; Electron 45.6.0 on Windows x64 (E7w, 2026-12-03) failed the same way (§6.5) |

**What Chrome 158 does differently from the baseline** (E10, Chrome 158.0.8127.89, V8 15.8) ✅[^lab-matrix]:

- Retained sizes are halved, as on the other pointer-compression builds: ten closures 38.1 MiB (baseline 76.3), a timer job's cache 3.9 MiB (7.6), a `WeakMap` value 7.7 MiB (15.2), 3,000,000 objects 74 MiB (152); what was kept alive and what was freed was the same.
- The heap limit is 4,192 MiB by default and stays 4,192 MiB with `--max-old-space-size=8192`; `--max-old-space-size=512` alone gives 608 MiB (a 32 MiB default semi-space), as in Electron 43; every flag was passed through `--js-flags`.
- `performance.memory.usedJSHeapSize` rose by 64.0 MiB for one untouched 64 MiB `ArrayBuffer` (three runs in the first run, 2026-11-27; 13 in the re-run (2026-11-28, after the restart)) and fell again after a timer turn (in all three runs of the first run and in 10 of 13 of the re-run; in 3 it fell already at the `gc()` right after the drop); in that build the counter included the buffer's size (Node.js's `heapUsed` does not move; its `external` does).

**Could not be checked in Chrome:** 16 of 28 scripts: 3 read V8's own trace output (`gc-trace.mjs`, `gc-major.mjs`, `pretenure.mjs`), and 13 need a Node.js API (`node:v8` heap spaces, `node:vm`, `node:child_process` with files, `node:module`, `node:perf_hooks` GC entries, `Buffer`, `--build-snapshot`).

**Held on every build:** the same-length code-cache result (`cachedDataRejected=false`, `r=111`, and every variation), the `WeakMap` results (a scavenge
freed nothing, a full GC freed the value), the `WeakRef` and `FinalizationRegistry` timing, the sliced-string result, promotion after two scavenges, lazy
compilation and the parenthesized-function heuristic, and, in every startup timing that could run, which path was fastest (timings were not compared on E9). Of these, Chrome 158 could run the `WeakMap`, `WeakRef`, `FinalizationRegistry` and sliced-string scripts, and they held there too.

**What differs:**

- **Heap spaces.** Baseline: 13 spaces. V8 12.4 (Node.js 22.23.4): 11, without `shared_trusted_space` and `shared_trusted_large_object_space`.
- **Default heap limit.** It depends on the memory the process sees. Baseline: 2240 MiB on the 8 GiB VM, and the same on E2 in that VM; E9 (pointer compression on): 2144 MiB. On the 16 GiB host: 4288 MiB (Node.js 24.22.1 and 25.7.0), 4144 MiB (22.23.4), 4192 MiB (Electron 43). Both gaps are 96 MiB, 3 × the 32 MiB smaller default semi-space below. The cap that pointer compression puts on the heap: with `--max-old-space-size=8192`, `heap_size_limit` was 8,384 MiB on E2 and 4,096 MiB on E9, so pointer compression is the cause ✅[^lab-matrix]. On the 16 GiB macOS host, with `--max-old-space-size=8192` and `--max-old-space-size=16384`, it followed the flag on Node.js 24.22.1 and 25.7.0 (8,384 and 16,576 MiB) and stayed at 4,192 MiB on Electron 43.7.7 (V8 15.0) and at 4,096 MiB on Electron 38.8.6 (V8 14.0), the two Electron builds with pointer compression on ✅[^lab-matrix]. Measured in Chrome 158.0.8127.89 (V8 15.8), with the flag passed through `--js-flags`: `performance.memory.jsHeapSizeLimit` 4,192 MiB by default and with `--max-old-space-size=8192` ✅[^lab-matrix]. Node.js's build option says pointer compression "limits max heap to 4GB" (see [v8-object-and-value-representation-deep-dive.md](v8-object-and-value-representation-deep-dive.md), §3.1).
- **Default semi-space.** Baseline: `--max-old-space-size=512` gave 704 MiB, so a 64 MiB semi-space. V8 12.4: 560 MiB (16 MiB); Electron 43: 608 MiB (32 MiB). E2: 704 MiB, E9: 608 MiB, so the 32 MiB default comes from pointer compression. Chrome 158: 608 MiB too, and, with `--max-old-space-size=512` added, 608, 560 and 515 MiB with a 32, 16 and 1 MiB semi-space (flags through `--js-flags`).
- **Pointer compression halves arrays and objects of small integers (E7 and E9).** Baseline: a 2,000,000-element array 15,625 KB, ten closures 76.3 MiB, a job's
  cache 7.6 MiB, a `WeakMap` value about 15 MiB, `old_space` +627 KB on promotion, 152 MiB for 3,000,000 objects. E7: 7,813 KB, 38.1 MiB, 3.8 MiB, 7.6 MiB,
  +391 KB, 76 MiB. E9: 7,813 KB, 38.1 MiB, 3.8 MiB, 7.6 MiB, +391 KB (the 3,000,000-object script is a timing script and was not run); E2: the baseline sizes.
  What was kept alive did not change. Pointer compression is the cause, isolated on V8 13.6 with the sandbox off. Chrome 158 (page variants): 38.1 MiB, 3.9 MiB, 7.7 MiB and 74 MiB for the 3,000,000 objects, the same halving.
- **`--trace-gc` spelling.** Baseline: `pooled: 0 MB,` and two spaces before `(average mu`; the V8-started major GC is `Mark-Compact`. V8 14.1 and 15.0:
  `pooled: 0.0 MB,` and one space; V8 15.0 prints `Incremental Mark-Compact`. E9 prints the baseline spelling, so neither is compression. Deno 2.9.8 (V8 15.0) printed both changes, Electron 38.8.6 (V8 14.0) only the first: the name comes with V8 15.0 in two embedders.
- **Pretenuring.** Baseline: 10 of 10 in every pass of the first run (2026-11-26), threshold 0.85; in the re-run (2026-11-28, after the restart), with other jobs loading the machine, 10 of 10 in five of ten passes, 9 in one and 8 in four. V8 12.4: 0 of 10 in three passes (the site stayed at `maybe tenure`). V8 15.0: threshold 0.80, still 10 of 10 when run alone. E9: threshold 0.85 (so 0.80 is not compression), but 3 to 9 of 10 in fifteen passes (first run, 2026-11-27: 9, 9, 4, 6, 7; then 9, 7, 7, 4, 9; re-run, 2026-11-28: 6, 3, 7, 5, 4), against 10 of 10 in twelve of thirteen passes (9 once) for E2 run in turn with it (first run: seven of eight, 9 once; re-run: five of five), cause not isolated; 0 of 10 on both with `--no-allocation-site-pretenuring`. Deno 2.9.8 (V8 15.0) printed `threshold=0.80`, Electron 38.8.6 (V8 14.0) 0.85: the 0.80 comes with V8 15.0 in two embedders.
- **`process.memoryUsage()` on macOS and in Electron.** Baseline (linux): `rss` fell by 128 MiB after the buffers were dropped. macOS with Node.js: `rss`
  did not fall in either step, in three runs per version. Electron 43: `rss` −127 MiB only after the timer turn, and `arrayBuffers` 0 in every row. E9: `arrayBuffers` +64 per buffer and −128 MiB in total once they were freed, like the baseline, so the 0 is not compression; where its `rss` fell (at the full GC or after the timer turn) changed between runs, as the baseline's did. Electron 38.8.6 and Deno 2.9.8 also reported `arrayBuffers` 0 in every row (and `rss` −126 to −128 MiB after the timer turn in the first run (2026-11-27); in the re-run (2026-11-28, after the restart, three runs each) −128 MiB in five of the six runs, and in one Deno run −10 MiB at the full GC and −118 MiB after the timer turn ✅[^lab-matrix]). Chrome 158 has no `process.memoryUsage()`; its `usedJSHeapSize` rose by 64 MiB per `ArrayBuffer` and fell (by 128 MiB for two) only after the timer turn in the three runs of the first run (2026-11-27) and in 10 of 13 runs of the re-run (2026-11-28, after the restart); in the other 3 it fell at the first `gc()`.
- **`Buffer.poolSize`.** Baseline: 65,536. Node.js 22.23.4 and 25.7.0: 8,192; also 8,192 in Electron 38.8.6 (Node.js 22.22.0 API) and Deno 2.9.8.
- **Function events.** Baseline: `... -> interpreter`. V8 12.4 adds `-> first-execution`. V8 12.4 also lists `--compile-hints-magic` (off by default); with it
  on, the hint comment still had no effect.
- **Scavenge counts.** Baseline: 158 or 159 for the dying garbage; the sliding window grew to 128 MiB with 13 scavenges, and `--max-semi-space-size=64` changed
  nothing. V8 12.4: 161; window 27 scavenges and 1 major GC at 32 MiB, 14 with `=64`. V8 14.1: 157; window at 110 MiB. Electron 43: 193 to 195 at a 4 MiB
  new space, 228 or 229 with `--max-semi-space-size=1`; window 18 or 19 and 1 major GC, 15 with `=64`. E9: 79 at a 2 MiB new space for every `--max-semi-space-size`, half of E2's 158; window 11 scavenges and no major GC at 64 MiB, 11 with `=64`, 156 and 1 major GC with `=1` (E2: 14 and 1 major GC at 128 MiB, 316 and 2 in the first run (2026-11-27), 314 and 2 in the re-run (2026-11-28, after the restart)). So compression halves the count. In the re-run the window with `=1` also gave 318 on V8 12.4 (first run 317) and 364 in Electron 43 (first run 381); every other count of this bullet was the same ✅[^lab-matrix]. Electron 38.8.6 (V8 14.0) and Deno 2.9.8 (V8 15.0) also ended at a 4 MiB new space, with 110 to 114 (first run, 2026-11-27; 111 to 114 in the re-run, 2026-11-28) and about 80 scavenges, so Electron 43's 193 to 195 was seen on it alone (cause not isolated); its 228 with `--max-semi-space-size=1` was matched by Electron 38.8.6 in the first run (228) and nearly matched in the re-run (227), not by Deno (158).
- **Code-cache sizes.** Baseline: 396,608 and 2,516,608 bytes (the same on emulated x64). V8 12.4: 363,616 and 2,513,616; V8 14.1: 396,608 and 2,539,096; V8 15.0: 377,400 and 2,429,536; E9: 368,520 and 2,380,176 (E2: the baseline sizes). The accept and reject lines were the same on E9.
- **Startup snapshot.** Baseline: 187.4 ms from source, 20.1 ms from an 8.5 MiB blob, 13.0 ms for `node -e 0` in the first run (2026-11-26); 181.0 to 182.8, 18.6 to 20.6 and 13.0 to 15.3 ms in the re-run (2026-11-28, after the restart); 175.2 to 178.4, 17.9 to 18.2 and 13.1 to 14.2 ms in the third run (2026-11-28, evening, quiet machine) ✅[^lab-matrix]. macOS (Node.js 22.23.4, 24.22.1, 25.7.0):
  187 to 263 ms, 27 to 80 ms and 23 to 43 ms over both runs (first run, 2026-11-27, a second review, with other jobs running: 195 to 263, 29 to 80 and 23 to 43 ms; re-run, 2026-11-28, after the restart, timed one at a time: 187 to 197, 27 to 36 and 23 to 33 ms, from medians of 187.3 to 196.7, 26.8 to 35.7 and 22.7 to 32.8 ms; corrected on 2026-11-28 from the saved outputs: was 187 to 196; third run (2026-11-28, evening, quiet machine): 182 to 194, 26 to 35 and 22 to 31 ms, from medians of 182.4 to 193.8, 26.0 to 35.2 and 21.6 to 30.5 ms ✅[^lab-matrix]; 182 to 263, 26 to 80 and 22 to 43 ms over the three runs), so a smaller ratio in all three; blob 7.6 MiB on 22.23.4 and 8.1 MiB on 25.7.0. Electron 43: cannot run, see §3.11. E9 built and ran it, with a 6.5 MiB blob (E2: 8.4 MiB), so pointer compression is not why Electron could not. Electron 38.8.6 failed with the same `ERR_NOT_BUILDING_SNAPSHOT`; Deno has no `--build-snapshot`, so it could not run there.
- **Module compile cache.** Baseline: a filled cache 10 to 20 % faster than none in the first run (2026-11-26), 10 to 19 % in the re-run (2026-11-28, after the restart), 18 to 20 % in the third run (2026-11-28, evening, quiet machine). macOS (all four host builds): mostly 30 to 40 % (14 to 53 %) in the first run (2026-11-27), 33 to 36 % in the re-run, 33 to 35 % in the third run ✅[^lab-matrix].


<details><summary>Matrix: spaces.mjs and heap-limit.mjs (spaces, default limits)</summary>

```text
# E3 (macOS, Node.js 22.23.4)
$ node spaces.mjs
node v22.23.4, V8 12.4.254.21-node.57, arm64
space name                         used KB   change after allocating
read_only_space                          0        0
new_space                              476       60
old_space                             2666        3
code_space                              30        6
shared_space                             0        0
trusted_space                          684        1
new_large_object_space               15625    15625
large_object_space                     256        0
code_large_object_space                  0        0
shared_large_object_space                0        0
trusted_large_object_space               0        0
heap_size_limit: 4144 MiB (kept 1000 + 2000000)

# E7 (Electron 43 as Node)
$ node spaces.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
space name                         used KB   change after allocating
read_only_space                          0        0
new_space                              389       31
old_space                             1500        2
code_space                              39        0
shared_space                             0        0
trusted_space                          652        1
shared_trusted_space                     0        0
new_large_object_space                7813     7813
large_object_space                       0        0
code_large_object_space                  0        0
shared_large_object_space                0        0
shared_trusted_large_object_space        0        0
trusted_large_object_space               0        0
heap_size_limit: 4192 MiB (kept 1000 + 2000000)

# E1 (macOS, Node.js 24.22.1), limit line only
$ node spaces.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
heap_size_limit: 4288 MiB (kept 1000 + 2000000)

# E4 (macOS, Node.js 25.7.0), limit line only
$ node spaces.mjs
node v25.7.0, V8 14.1.146.11-node.20, arm64
heap_size_limit: 4288 MiB (kept 1000 + 2000000)

# E3 (macOS, Node.js 22.23.4)
$ node heap-limit.mjs
flags: (none)  heap_size_limit 4144 MiB

$ node --max-old-space-size=512 heap-limit.mjs
flags: --max-old-space-size=512  heap_size_limit 560 MiB

$ node --max-old-space-size=512 --max-semi-space-size=32 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=32  heap_size_limit 608 MiB

$ node --max-old-space-size=512 --max-semi-space-size=1 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=1  heap_size_limit 515 MiB

# E7 (Electron 43 as Node)
$ node heap-limit.mjs
flags: (none)  heap_size_limit 4192 MiB

$ node --max-old-space-size=512 heap-limit.mjs
flags: --max-old-space-size=512  heap_size_limit 608 MiB

$ node --max-old-space-size=512 --max-semi-space-size=32 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=32  heap_size_limit 608 MiB

$ node --max-old-space-size=512 --max-semi-space-size=1 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=1  heap_size_limit 515 MiB
```
</details>

<details><summary>Matrix: pointer compression: promotion, closures, timers, WeakMap, null.mjs, forced-gc.mjs on E7</summary>

```text
# E7 (Electron 43 as Node)
$ node --expose-gc --allow-natives-syntax promotion.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
just allocated             young=true  new_space=  439 KB  old_space= 1544 KB
after 1st scavenge         young=true  new_space=  456 KB  old_space= 1545 KB
after 2nd scavenge         young=false  new_space=   32 KB  old_space= 1936 KB


$ node --expose-gc closure-context.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
A shared context       retained by 10 tiny closures: 38.1 MiB
B no capture           retained by 10 tiny closures: 0.0 MiB
C captured, then null  retained by 10 tiny closures: 0.0 MiB


$ node --expose-gc closure-variants.mjs
A 250k x20 tiny-first          19.1 MiB array size MiB each ~ 1.9
A 250k x20 used-first          19.1 MiB array size MiB each ~ 1.9
A 4M x2 used-first             30.5 MiB array size MiB each ~ 30.5
branch never taken 1M x10      38.1 MiB array size MiB each ~ 7.6
no sibling at all 1M x10       0.0 MiB array size MiB each ~ 7.6


$ node --expose-gc timers-listeners.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
job 1 started, its handle discarded:         +3.8 MiB, listeners on bus: 1
job 2 started, handle kept:                  +7.6 MiB, listeners on bus: 2
job 2 stopped, handle still kept:            +7.6 MiB, listeners on bus: 1
job 2 handle dropped:                        +3.8 MiB, listeners on bus: 1


$ node --expose-gc weakmap.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
before the entry:               heapUsed 2.1 MiB
WeakMap entry alive:            heapUsed 9.7 MiB
after key dropped, no GC yet:   heapUsed 9.7 MiB
after a scavenge (minor GC):    heapUsed 9.8 MiB
after a full GC:                heapUsed 2.1 MiB


$ node --expose-gc weakmap-toplevel.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
WeakMap entry alive:            heapUsed 9.7 MiB
after key = null and a full GC: heapUsed 9.7 MiB


$ node --expose-gc null.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
array alive:                    heapUsed 9.7 MiB
after big = null, no GC yet:    heapUsed 9.7 MiB
after a full GC:                heapUsed 2.1 MiB


$ node --expose-gc forced-gc.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
 100000 live objects, heapUsed    5 MiB: gc() blocks for median    2.2 ms
1000000 live objects, heapUsed   26 MiB: gc() blocks for median   11.2 ms
3000000 live objects, heapUsed   76 MiB: gc() blocks for median   34.0 ms
# re-run, 2026-11-28, after the restart, three runs, one timing run at a time (a load average of 20 or more from other jobs, load not recorded per run): median 1.3 to 1.4 ms at 5 MiB, 8.2 to 8.6 ms at 26 MiB, 22.6 to 22.9 ms at 76 MiB; the pause grew with the heap in both runs
# third run (2026-11-28, evening, quiet machine), three runs (load 2.74, 2.17, 1.91): the same heap sizes; median 1.6, 1.4, 1.4 ms at 5 MiB, 8.4, 8.4, 8.3 ms at 26 MiB, 22.6, 28.7, 22.7 ms at 76 MiB
```
</details>

<details><summary>Matrix: gc-trace.mjs and gc-major.mjs (line format; only the last GC line of each run shown)</summary>

```text
# E4 (macOS, Node.js 25.7.0)
$ node --trace-gc --expose-gc gc-trace.mjs
node v25.7.0, V8 14.1.146.11-node.20, arm64
[9969:0xae780c000]       60 ms: Mark-Compact 5.5 (8.4) -> 3.6 (8.4) MB, pooled: 0.0 MB, 1.22 / 0.00 ms (average mu = 0.978, current mu = 0.978) testing; GC in old space requested
# re-run, 2026-11-28, after the restart, one run (load not recorded per run): Mark-Compact 4.5 (8.6) -> 3.6 (8.6) MB, pooled: 0.0 MB, 2.86 / 0.00 ms, same spelling and reason
# third run (2026-11-28, evening, quiet machine), three runs (load 2.76, 2.15, 2.07): Mark-Compact 5.1 (8.4) -> 3.6 (8.4), 5.1 (8.4) -> 3.6 (8.4), 5.0 (8.4) -> 3.6 (8.6) MB; 0.90, 0.85, 0.91 ms, same spelling and reason

# E7 (Electron 43 as Node)
$ node --trace-gc gc-major.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
[9975:0x120008b0000]       87 ms: Incremental Mark-Compact 39.3 (53.8) -> 35.6 (53.2) MB, pooled: 0.0 MB, 23.99 / 0.00 ms (+ 0.4 ms in 12 steps since start of marking, biggest step 0.2 ms, walltime since start of marking 27 ms) (average mu = 0.713, current mu = 0.713) finalize incremental marking via stack guard; GC in old space requested
# re-run, 2026-11-28, after the restart, one run (load not recorded per run): Incremental Mark-Compact 40.0 (54.5) -> 36.3 (53.3) MB, pooled: 0.0 MB,
# 79.16 / 0.00 ms (+ 0.7 ms in 14 steps since start of marking, biggest step 0.2 ms, walltime since start of marking 82 ms), same spelling and reason
# third run (2026-11-28, evening, quiet machine), three runs (load 2.62, 2.14, 1.91): Incremental Mark-Compact 48.3 (61.2) -> 42.0 (59.5), 48.0 (61.2) -> 42.1 (59.7), 53.5 (65.5) -> 45.8 (63.4) MB;
# 20.34, 16.17, 14.14 / 0.00 ms; 6, 10, 10 steps; walltime since start of marking 21, 17, 15 ms; same spelling and reason
```
</details>

<details><summary>Matrix: pretenure.mjs and pretenure-count.mjs</summary>

```text
# E3 (macOS, Node.js 22.23.4)
$ node --allow-natives-syntax --trace-pretenuring-statistics pretenure.mjs
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: --allow-natives-syntax --trace-pretenuring-statistics
[9997:0x8a540c000] pretenuring: AllocationSite(0x700000daf1): (created, found, ratio) (7900, 7900, 1.000000) undecided => maybe tenure
[9997:0x8a540c000] pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=7900 tenured=0 not_tenured=1
[9997:0x8a540c000] pretenuring: AllocationSite(0x700000daf1): (created, found, ratio) (6089, 6089, 1.000000) maybe tenure => maybe tenure
[9997:0x8a540c000] pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=6089 tenured=0 not_tenured=1
[9997:0x8a540c000] pretenuring: AllocationSite(0x700000daf1): (created, found, ratio) (2383, 2383, 1.000000) maybe tenure => maybe tenure
[9997:0x8a540c000] pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=2383 tenured=0 not_tenured=1
last object pushed in the hot loop: young=true


$ node pretenure-count.mjs
node v22.23.4, V8 12.4.254.21-node.57, arm64
default (pretenuring on)           last object already in the old generation in 0 of 10 runs
--no-allocation-site-pretenuring   last object already in the old generation in 0 of 10 runs

# E7 (Electron 43 as Node), threshold lines only
$ node --allow-natives-syntax --trace-pretenuring-statistics pretenure.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: --allow-natives-syntax --trace-pretenuring-statistics
[9987:0x130008b0000] pretenuring: threshold=0.80 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=2832 tenured=0 not_tenured=1
[9987:0x130008b0000] pretenuring: threshold=0.80 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=10148 tenured=1 not_tenured=0
[9987:0x130008b0000] pretenuring: threshold=0.80 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=3682 tenured=1 not_tenured=0
last object pushed in the hot loop: young=false
```
</details>

<details><summary>Matrix: external.mjs</summary>

```text
# E1 (macOS, Node.js 24.22.1)
$ node --expose-gc external.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
baseline                             change in MiB: rss    0  heapTotal    0  heapUsed    0  external    0  arrayBuffers    0
new ArrayBuffer(64 MiB), untouched   change in MiB: rss    0  heapTotal    0  heapUsed    0  external   64  arrayBuffers   64
same buffer, every byte written      change in MiB: rss   64  heapTotal    0  heapUsed    0  external    0  arrayBuffers    0
Buffer.alloc(64 MiB, 2)              change in MiB: rss   64  heapTotal    0  heapUsed    0  external   64  arrayBuffers   64
Buffer.allocUnsafe(100): length 100, underlying ArrayBuffer 65536 bytes (Buffer.poolSize 65536)
both dropped, full GC, same job      change in MiB: rss    0  heapTotal    0  heapUsed    0  external    0  arrayBuffers -128
after a 100 ms timer and a full GC   change in MiB: rss    0  heapTotal    0  heapUsed    0  external -128  arrayBuffers    0

# E3 (macOS, Node.js 22.23.4), pool line only
$ node --expose-gc external.mjs
node v22.23.4, V8 12.4.254.21-node.57, arm64
Buffer.allocUnsafe(100): length 100, underlying ArrayBuffer 8192 bytes (Buffer.poolSize 8192)

# E4 (macOS, Node.js 25.7.0), pool line only
$ node --expose-gc external.mjs
node v25.7.0, V8 14.1.146.11-node.20, arm64
Buffer.allocUnsafe(100): length 100, underlying ArrayBuffer 8192 bytes (Buffer.poolSize 8192)

# E7 (Electron 43 as Node)
$ node --expose-gc external.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
baseline                             change in MiB: rss    0  heapTotal    0  heapUsed    0  external    0  arrayBuffers    0
new ArrayBuffer(64 MiB), untouched   change in MiB: rss    0  heapTotal    0  heapUsed    0  external   64  arrayBuffers    0
same buffer, every byte written      change in MiB: rss   64  heapTotal    0  heapUsed    0  external    0  arrayBuffers    0
Buffer.alloc(64 MiB, 2)              change in MiB: rss   64  heapTotal    0  heapUsed    0  external   64  arrayBuffers    0
Buffer.allocUnsafe(100): length 100, underlying ArrayBuffer 65536 bytes (Buffer.poolSize 65536)
both dropped, full GC, same job      change in MiB: rss    0  heapTotal    0  heapUsed    0  external    0  arrayBuffers    0
after a 100 ms timer and a full GC   change in MiB: rss -127  heapTotal    0  heapUsed    0  external -128  arrayBuffers    0
```
</details>

<details><summary>Matrix: lazy-events.mjs on V8 12.4, and the compile-hint flag</summary>

```text
# E3 (macOS, Node.js 22.23.4), first flag set only
$ node lazy-events.mjs
node v22.23.4, V8 12.4.254.21-node.57, arm64
target.js, flags: (default)
  plain        preparse-resolution -> full-parse -> parse-function -> interpreter -> first-execution
  wrapped      full-parse -> interpreter -> first-execution
  neverCalled  preparse-resolution

# E3 (macOS, Node.js 22.23.4): node --v8-options | grep -A1 compile-hints
  --compile-hints-magic (enable magic compile hints comments)
        type: bool  default: --no-compile-hints-magic

# E3 (macOS, Node.js 22.23.4): node --compile-hints-magic --log-function-events ... h.js (h.js starts with //# allFunctionsCalledOnLoad), then without the flag
plain preparse-resolution
neverCalled preparse-resolution
plain full-parse
plain parse-function
plain interpreter
plain first-execution
plain preparse-resolution
neverCalled preparse-resolution
plain full-parse
plain parse-function
plain interpreter
plain first-execution
```
</details>

<details><summary>Matrix: alloc-rate.mjs</summary>

```text
# E3 (macOS, Node.js 22.23.4)
$ node alloc-rate.mjs temporaries
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: (none)
temporaries minor GCs: 161, major GCs: 0, new_space size at the end: 2 MiB
$ node alloc-rate.mjs reuse
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: (none)
reuse       minor GCs: 0, major GCs: 0, new_space size at the end: 1 MiB
$ node --min-semi-space-size=16 alloc-rate.mjs temporaries
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: --min-semi-space-size=16
temporaries minor GCs: 10, major GCs: 0, new_space size at the end: 32 MiB
$ node alloc-rate.mjs window
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: (none)
window      minor GCs: 27, major GCs: 1, new_space size at the end: 32 MiB
$ node --max-semi-space-size=1 alloc-rate.mjs window
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: --max-semi-space-size=1
window      minor GCs: 317, major GCs: 2, new_space size at the end: 2 MiB
$ node --max-semi-space-size=64 alloc-rate.mjs window
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: --max-semi-space-size=64
window      minor GCs: 14, major GCs: 0, new_space size at the end: 128 MiB
$ node --max-semi-space-size=1 alloc-rate.mjs temporaries
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: --max-semi-space-size=1
temporaries minor GCs: 161, major GCs: 0, new_space size at the end: 2 MiB
$ node --max-semi-space-size=16 alloc-rate.mjs temporaries
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: --max-semi-space-size=16
temporaries minor GCs: 161, major GCs: 0, new_space size at the end: 2 MiB
$ node --max-semi-space-size=64 alloc-rate.mjs temporaries
node v22.23.4, V8 12.4.254.21-node.57, arm64; flags: --max-semi-space-size=64
temporaries minor GCs: 161, major GCs: 0, new_space size at the end: 2 MiB
# re-run, 2026-11-28, after the restart, one run per command: the same lines, except --max-semi-space-size=1 window: minor GCs: 318 (above: 317), major GCs: 2

# E7 (Electron 43 as Node)
$ node alloc-rate.mjs temporaries
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: (none)
temporaries minor GCs: 195, major GCs: 0, new_space size at the end: 4 MiB
$ node alloc-rate.mjs reuse
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: (none)
reuse       minor GCs: 0, major GCs: 0, new_space size at the end: 1 MiB
$ node --min-semi-space-size=16 alloc-rate.mjs temporaries
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: --min-semi-space-size=16
temporaries minor GCs: 14, major GCs: 0, new_space size at the end: 32 MiB
$ node alloc-rate.mjs window
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: (none)
window      minor GCs: 19, major GCs: 1, new_space size at the end: 59 MiB
$ node --max-semi-space-size=1 alloc-rate.mjs window
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: --max-semi-space-size=1
window      minor GCs: 381, major GCs: 3, new_space size at the end: 2 MiB
$ node --max-semi-space-size=64 alloc-rate.mjs window
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: --max-semi-space-size=64
window      minor GCs: 15, major GCs: 1, new_space size at the end: 128 MiB
$ node --max-semi-space-size=1 alloc-rate.mjs temporaries
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: --max-semi-space-size=1
temporaries minor GCs: 229, major GCs: 0, new_space size at the end: 2 MiB
$ node --max-semi-space-size=16 alloc-rate.mjs temporaries
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: --max-semi-space-size=16
temporaries minor GCs: 195, major GCs: 0, new_space size at the end: 4 MiB
$ node --max-semi-space-size=64 alloc-rate.mjs temporaries
node v24.21.0, V8 15.0.245.31-electron.0, arm64; flags: --max-semi-space-size=64
temporaries minor GCs: 194, major GCs: 0, new_space size at the end: 4 MiB
# re-run, 2026-11-28, after the restart, one run per command: temporaries 195; reuse 0; --min-semi-space-size=16 14 at 32 MiB; window 18 and 1 major GC
# at 51 MiB; --max-semi-space-size=1 window 364 (above: 381) and 3; =64 window 15 and 1 at 128 MiB; =1 temporaries 228; =16 and =64 temporaries 195 at 4 MiB
```
</details>

<details><summary>Matrix: code-cache.mjs (sizes) and snapshot.mjs</summary>

```text
# E3 (macOS, Node.js 22.23.4)
$ node code-cache.mjs
node v22.23.4, V8 12.4.254.21-node.57, arm64
same source, same flags:   cachedDataRejected=false (cache 2513616 bytes)
cache made before running: cachedDataRejected=false (cache 363616 bytes)

# E4 (macOS, Node.js 25.7.0)
$ node code-cache.mjs
node v25.7.0, V8 14.1.146.11-node.20, arm64
same source, same flags:   cachedDataRejected=false (cache 2539096 bytes)
cache made before running: cachedDataRejected=false (cache 396608 bytes)

# E7 (Electron 43 as Node)
$ node code-cache.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
same source, same flags:   cachedDataRejected=false (cache 2429536 bytes)
cache made before running: cachedDataRejected=false (cache 377400 bytes)
# re-run, 2026-11-28, after the restart, three runs each: the same sizes on E3, E4 and E7

# E3 (macOS, Node.js 22.23.4), sorted runs cut
$ node snapshot.mjs
node v22.23.4, V8 12.4.254.21-node.57, arm64
snapshot blob: 7.6 MiB
empty script (node -e 0)  prints -        median   33.7 ms
from source               prints 4256233  median  262.6 ms
from snapshot             prints 4256233  median   36.7 ms
# re-run, 2026-11-28, after the restart, three runs, one timing run at a time (load not recorded per run): blob 7.6 MiB;
# node -e 0 22.9, 25.8, 22.7 ms; from source 187.3, 188.9, 187.3 ms; from snapshot 26.8, 27.3, 27.2 ms; the same last prime
# third run (2026-11-28, evening, quiet machine), three runs (load 2.92, 2.59, 2.05): blob 7.6 MiB;
# node -e 0 22.1, 22.2, 21.6 ms; from source 184.2, 182.4, 184.3 ms; from snapshot 26.6, 26.1, 26.0 ms; the same last prime

# E7 (Electron 43 as Node), error lines only
$ node snapshot.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
Error [ERR_NOT_BUILDING_SNAPSHOT]: Operation cannot be invoked when not building startup snapshot
Error: Command failed: /Applications/Visual Studio Code.app/Contents/MacOS/Code --snapshot-blob <scratch>/h-E7/t/snap.blob --build-snapshot <scratch>/h-E7/t/snap-entry.js
```
</details>

<details><summary>Matrix: compile-cache.mjs</summary>

```text
# E1 (macOS, Node.js 24.22.1)
$ node compile-cache.mjs
node v24.22.1, V8 13.6.233.17-node.58, arm64
no compile cache         status null     median  47.6 ms  sorted runs [47.4, 47.4, 47.4, 47.5, 47.6, 48.0, 48.1, 48.2, 51.0]
empty cache each time    status ENABLED  median  49.6 ms  sorted runs [49.2, 49.2, 49.4, 49.4, 49.6, 49.8, 50.2, 50.4, 53.4]
cache already filled     status ENABLED  median  31.9 ms  sorted runs [31.5, 31.5, 31.6, 31.6, 31.9, 32.0, 33.4, 41.6, 43.9]
cache directory holds 2 entries
# re-run, 2026-11-28, after the restart, three runs (load not recorded per run): no cache 44.1, 43.8, 43.9 ms; empty cache 45.6 each time;
# filled 29.4, 29.3, 29.3 ms; 2 entries
# third run (2026-11-28, evening, quiet machine), three runs (load 2.44, 2.35, 1.89): no cache 43.8, 43.9, 43.7 ms; empty cache 45.5, 45.8, 45.6 ms;
# filled 29.2, 29.2, 29.3 ms; 2 entries

# E7 (Electron 43 as Node)
$ node compile-cache.mjs
node v24.21.0, V8 15.0.245.31-electron.0, arm64
no compile cache         status null     median  42.3 ms  sorted runs [41.5, 41.6, 41.7, 42.3, 42.3, 42.4, 45.1, 46.6, 60.4]
empty cache each time    status ENABLED  median  47.9 ms  sorted runs [45.6, 46.8, 47.7, 47.9, 47.9, 49.4, 58.7, 105.7, 107.7]
cache already filled     status ENABLED  median  27.9 ms  sorted runs [27.5, 27.6, 27.6, 27.8, 27.9, 30.3, 30.4, 36.7, 36.7]
cache directory holds 2 entries
# re-run, 2026-11-28, after the restart, three runs (load not recorded per run): no cache 38.4, 38.5, 37.9 ms; empty cache 40.4, 40.2, 40.1 ms;
# filled 25.2, 25.5, 25.2 ms; 2 entries
# third run (2026-11-28, evening, quiet machine), three runs (load 2.44, 2.15, 1.75): no cache 39.6, 38.5, 39.0 ms; empty cache 44.6, 40.2, 40.7 ms;
# filled 25.9, 25.4, 25.3 ms; 2 entries
```
</details>

<details><summary>Matrix: E9 against E2 (pointer compression on and off, Node.js 24.22, V8 13.6, emulated x64), selected lines</summary>

```text
# E9 (Node.js 24.22.3, pointer compression on)
$ node spaces.mjs
node v24.22.3, V8 13.6.233.17-node.63, x64
new_large_object_space                7813     7813
heap_size_limit: 2144 MiB (kept 1000 + 2000000)

$ node heap-limit.mjs
flags: (none)  heap_size_limit 2144 MiB
$ node --max-old-space-size=512 heap-limit.mjs
flags: --max-old-space-size=512  heap_size_limit 608 MiB
$ node --max-old-space-size=512 --max-semi-space-size=32 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=32  heap_size_limit 608 MiB
$ node --max-old-space-size=512 --max-semi-space-size=1 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=1  heap_size_limit 515 MiB

$ node --expose-gc --allow-natives-syntax promotion.mjs
node v24.22.3, V8 13.6.233.17-node.63, x64
just allocated             young=true  new_space=  548 KB  old_space= 1711 KB
after 1st scavenge         young=true  new_space=  424 KB  old_space= 1712 KB
after 2nd scavenge         young=false  new_space=    0 KB  old_space= 2103 KB

$ node --expose-gc closure-context.mjs
A shared context       retained by 10 tiny closures: 38.1 MiB

$ node --expose-gc timers-listeners.mjs
job 1 started, its handle discarded:         +3.8 MiB, listeners on bus: 1
job 2 started, handle kept:                  +7.6 MiB, listeners on bus: 2
job 2 stopped, handle still kept:            +7.6 MiB, listeners on bus: 1
job 2 handle dropped:                        +3.8 MiB, listeners on bus: 1

$ node --expose-gc weakmap.mjs
before the entry:               heapUsed 2.4 MiB
WeakMap entry alive:            heapUsed 10.0 MiB
after key dropped, no GC yet:   heapUsed 10.0 MiB
after a scavenge (minor GC):    heapUsed 10.0 MiB
after a full GC:                heapUsed 2.4 MiB

$ node --expose-gc null.mjs
array alive:                    heapUsed 10.0 MiB
after big = null, no GC yet:    heapUsed 10.0 MiB
after a full GC:                heapUsed 2.4 MiB

$ node --expose-gc external.mjs, rows with arrayBuffers changes
new ArrayBuffer(64 MiB), untouched   change in MiB: rss    0  heapTotal    0  heapUsed    0  external   64  arrayBuffers   64
Buffer.alloc(64 MiB, 2)              change in MiB: rss   64  heapTotal    0  heapUsed    0  external   64  arrayBuffers   64
both dropped, full GC, same job      change in MiB: rss    0  heapTotal    0  heapUsed    0  external    0  arrayBuffers    0
after a 100 ms timer and a full GC   change in MiB: rss -128  heapTotal   -1  heapUsed    0  external -128  arrayBuffers -128
# re-run, 2026-11-28, after the restart, one run: the same first two rows; then rss -128, arrayBuffers -128 at the full GC, external -128 after the timer, heapTotal 0

$ node alloc-rate.mjs: temporaries; window; window with --max-semi-space-size=1; window with --max-semi-space-size=64
temporaries minor GCs: 79, major GCs: 0, new_space size at the end: 2 MiB
window      minor GCs: 11, major GCs: 0, new_space size at the end: 64 MiB
window      minor GCs: 156, major GCs: 1, new_space size at the end: 2 MiB
window      minor GCs: 11, major GCs: 0, new_space size at the end: 64 MiB

$ node --allow-natives-syntax --trace-pretenuring-statistics pretenure.mjs, first threshold line
[1:0x7031000] pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=18726 tenured=0 not_tenured=1

$ node --trace-gc gc-major.mjs, the major GC only, line cut
[1:0x7031000]      819 ms: Mark-Compact 29.3 (60.3) -> 27.6 (60.8) MB, pooled: 0 MB, 113.06 / 0.00 ms  (+ 16.0 ms in 4 s
# re-run, 2026-11-28, after the restart, one run: Mark-Compact 27.1 (59.9) -> 26.8 (59.5) MB, pooled: 0 MB, 105.69 / 0.00 ms  (+ 0.9 ms in 1 s

$ node pretenure-count.mjs, default line of each pass
default (pretenuring on)           last object already in the old generation in 9 of 10 runs
default (pretenuring on)           last object already in the old generation in 9 of 10 runs
default (pretenuring on)           last object already in the old generation in 4 of 10 runs
default (pretenuring on)           last object already in the old generation in 6 of 10 runs
default (pretenuring on)           last object already in the old generation in 7 of 10 runs
--no-allocation-site-pretenuring   last object already in the old generation in 0 of 10 runs
# re-run, 2026-11-28, after the restart, five passes: default 6, 3, 7, 5 and 4 of 10; --no-allocation-site-pretenuring 0 of 10 in each

$ node code-cache.mjs, size lines
same source, same flags:   cachedDataRejected=false (cache 2380176 bytes)
cache made before running: cachedDataRejected=false (cache 368520 bytes)

$ node snapshot.mjs, blob line
snapshot blob: 6.5 MiB

# E2 (Node.js 24.22.1, pointer compression off), run beside E9
$ node spaces.mjs
node v24.22.1, V8 13.6.233.17-node.58, x64
new_large_object_space               15625    15625
heap_size_limit: 2240 MiB (kept 1000 + 2000000)

$ node heap-limit.mjs
flags: (none)  heap_size_limit 2240 MiB
$ node --max-old-space-size=512 heap-limit.mjs
flags: --max-old-space-size=512  heap_size_limit 704 MiB
$ node --max-old-space-size=512 --max-semi-space-size=32 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=32  heap_size_limit 608 MiB
$ node --max-old-space-size=512 --max-semi-space-size=1 heap-limit.mjs
flags: --max-old-space-size=512 --max-semi-space-size=1  heap_size_limit 515 MiB

$ node --expose-gc --allow-natives-syntax promotion.mjs
node v24.22.1, V8 13.6.233.17-node.58, x64
just allocated             young=true  new_space=  939 KB  old_space= 2980 KB
after 1st scavenge         young=true  new_space=  659 KB  old_space= 2980 KB
after 2nd scavenge         young=false  new_space=    1 KB  old_space= 3607 KB

$ node --expose-gc closure-context.mjs
A shared context       retained by 10 tiny closures: 76.3 MiB

$ node --expose-gc timers-listeners.mjs
job 1 started, its handle discarded:         +7.6 MiB, listeners on bus: 1
job 2 started, handle kept:                  +15.3 MiB, listeners on bus: 2
job 2 stopped, handle still kept:            +15.3 MiB, listeners on bus: 1
job 2 handle dropped:                        +7.6 MiB, listeners on bus: 1

$ node --expose-gc weakmap.mjs
before the entry:               heapUsed 4.1 MiB
WeakMap entry alive:            heapUsed 19.3 MiB
after key dropped, no GC yet:   heapUsed 19.3 MiB
after a scavenge (minor GC):    heapUsed 19.4 MiB
after a full GC:                heapUsed 4.1 MiB

$ node --expose-gc null.mjs
array alive:                    heapUsed 19.3 MiB
after big = null, no GC yet:    heapUsed 19.3 MiB
after a full GC:                heapUsed 4.1 MiB

$ node --expose-gc external.mjs, rows with arrayBuffers changes
new ArrayBuffer(64 MiB), untouched   change in MiB: rss    1  heapTotal    0  heapUsed    0  external   64  arrayBuffers   64
Buffer.alloc(64 MiB, 2)              change in MiB: rss   64  heapTotal    0  heapUsed    0  external   64  arrayBuffers   64
both dropped, full GC, same job      change in MiB: rss   -8  heapTotal    0  heapUsed    0  external    0  arrayBuffers  -64
after a 100 ms timer and a full GC   change in MiB: rss -120  heapTotal    0  heapUsed    0  external -128  arrayBuffers  -64
# re-run, 2026-11-28, after the restart, one run: the same first two rows; then 0 in every field at the full GC, rss, external and arrayBuffers -128 after the timer

$ node alloc-rate.mjs: temporaries; window; window with --max-semi-space-size=1; window with --max-semi-space-size=64
temporaries minor GCs: 158, major GCs: 0, new_space size at the end: 2 MiB
window      minor GCs: 14, major GCs: 1, new_space size at the end: 128 MiB
window      minor GCs: 316, major GCs: 2, new_space size at the end: 2 MiB
window      minor GCs: 14, major GCs: 1, new_space size at the end: 128 MiB
# re-run, 2026-11-28, after the restart, one run per command: the same four lines, except the third: minor GCs: 314 (above: 316), major GCs: 2

$ node --allow-natives-syntax --trace-pretenuring-statistics pretenure.mjs, first threshold line
[1:0x7fffe49be000] pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=6658 tenured=0 not_tenured=1

$ node --trace-gc gc-major.mjs, the major GC only, line cut
[1:0x7fffe49be000]      979 ms: Mark-Compact 38.5 (59.6) -> 35.6 (101.3) MB, pooled: 0 MB, 70.35 / 0.00 ms  (+ 14.9 ms i
# re-run, 2026-11-28, after the restart, one run: Mark-Compact 39.8 (57.9) -> 36.5 (102.8) MB, pooled: 0 MB, 130.49 / 0.00 ms  (+ 25.2 ms i

$ node pretenure-count.mjs, default line of each pass
default (pretenuring on)           last object already in the old generation in 10 of 10 runs
default (pretenuring on)           last object already in the old generation in 10 of 10 runs
default (pretenuring on)           last object already in the old generation in 9 of 10 runs
--no-allocation-site-pretenuring   last object already in the old generation in 0 of 10 runs
# re-run, 2026-11-28, after the restart, five passes: default 10 of 10 in each; --no-allocation-site-pretenuring 0 of 10 in each

$ node code-cache.mjs, size lines
same source, same flags:   cachedDataRejected=false (cache 2516608 bytes)
cache made before running: cachedDataRejected=false (cache 396608 bytes)

$ node snapshot.mjs, blob line
snapshot blob: 8.4 MiB

```
</details>

<details><summary>Matrix: narrowing runs on E6 (Deno 2.9.8) and E8 (Electron 38.8.6), selected lines</summary>

E6 runs `docker run --rm --network none -v "$PWD:/work" -w /work denoland/deno:alpine-2.9.8 deno run -A --no-remote --v8-flags=<flags, comma-separated> <script> [args]`; E8 runs `ELECTRON_RUN_AS_NODE=1 /Applications/Postman.app/Contents/MacOS/Postman <flags> <script> [args]`. Deno has no GC performance entries (`constants.NODE_PERFORMANCE_GC_MINOR` is `undefined`), so on E6 `alloc-rate.mjs` ran with `--trace-gc` added and its `Scavenge` lines were counted.

```text
# external.mjs (--expose-gc), E6: Deno 2.9.8, V8 15.0.245.2-rusty
new ArrayBuffer(64 MiB), untouched   change in MiB: rss    0  heapTotal    0  heapUsed    0  external   64  arrayBuffers    0
Buffer.alloc(64 MiB, 2)              change in MiB: rss   69  heapTotal    0  heapUsed    0  external   64  arrayBuffers    0
Buffer.allocUnsafe(100): length 100, underlying ArrayBuffer 8192 bytes (Buffer.poolSize 8192)
after a 100 ms timer and a full GC   change in MiB: rss -128  heapTotal    0  heapUsed    0  external -128  arrayBuffers    0
# re-run, 2026-11-28, after the restart, three runs: the same rows, except in one run rss -10 at the full GC and -118 after the timer
# external.mjs, E8: Electron 38.8.6, V8 14.0.365.10-electron.0
new ArrayBuffer(64 MiB), untouched   change in MiB: rss    0  heapTotal    0  heapUsed    0  external   64  arrayBuffers    0
Buffer.alloc(64 MiB, 2)              change in MiB: rss   64  heapTotal    0  heapUsed    0  external   64  arrayBuffers    0
Buffer.allocUnsafe(100): length 100, underlying ArrayBuffer 8192 bytes (Buffer.poolSize 8192)
after a 100 ms timer and a full GC   change in MiB: rss -128  heapTotal    0  heapUsed    0  external -128  arrayBuffers    0

# pretenure.mjs (--allow-natives-syntax --trace-pretenuring-statistics), threshold lines
E6: pretenuring: threshold=0.80 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=4424 tenured=0 not_tenured=1
E8: pretenuring: threshold=0.85 deopt_maybe_tenured=0 visited_sites=1 active_sites=1 mementos=11017 tenured=0 not_tenured=1
both: last object pushed in the hot loop: young=false

# gc-major.mjs (--trace-gc), the major GC line, cut
E6: 78 ms: Incremental Mark-Compact 39.2 (56.1) -> 38.3 (55.1) MB, pooled: 0.5 MB, 7.34 / 0.00 ms (+ 0.2 ms in 21 steps since start of marking, ...
E8: 100 ms: Mark-Compact 31.6 (41.0) -> 27.6 (40.2) MB, pooled: 0.0 MB, 22.29 / 0.00 ms (+ 0.6 ms in 20 steps since start of marking, ...
# re-run, 2026-11-28, after the restart, three runs each (load not recorded per run), the same names and spellings:
# E6 Incremental Mark-Compact 39.61, 47.80, 42.00 ms (above: 7.34), 40, 25 and 1 steps; E8 Mark-Compact 28.42, 22.62, 21.21 ms (above: 22.29), 15, 14 and 3 steps
# third run (2026-11-28, evening, quiet machine), three runs each, the same names and spellings (all pooled: 0.0 MB):
# E6 (load 2.62, 2.14, 1.91) Incremental Mark-Compact 11.14, 11.71, 6.17 ms, 17, 10 and 23 steps; E8 (load 2.41, 2.29, 2.23) Mark-Compact 11.08, 12.21, 12.71 ms, 9, 10 and 5 steps

# alloc-rate.mjs, E8 (minor GCs, major GCs, new space at the end)
# first run, 2026-11-27 (load not recorded)
temporaries 112, 110, 114; 0; 4 MiB      reuse 0; 0; 2 MiB      --min-semi-space-size=16 temporaries 14; 0; 32 MiB
window 17; 1; 64 MiB      --max-semi-space-size=1 window 368; 3; 2 MiB      --max-semi-space-size=64 window 12; 1; 128 MiB
--max-semi-space-size=1 temporaries 228; 0; 2 MiB      =16 and =64 temporaries 114; 0; 4 MiB
# re-run, 2026-11-28, after the restart, screen unlocked, one timing run at a time (a load average of 20 or more from other jobs; load not recorded per run)
temporaries 113, 112, 114; 0; 4 MiB      reuse 0; 0; 2 MiB      --min-semi-space-size=16 temporaries 14; 0; 32 MiB
window 17; 1; 64 MiB      --max-semi-space-size=1 window 360 to 361; 3; 2 MiB      --max-semi-space-size=64 window 12; 1; 128 MiB
--max-semi-space-size=1 temporaries 227; 0; 2 MiB      =16 and =64 temporaries 111 to 114; 0; 4 MiB
# alloc-rate.mjs with --trace-gc, E6 (Scavenge lines, Mark-Compact lines, new space at the end; counts include 1 or 2 start-up scavenges)
# first run, 2026-11-27 (load not recorded)
temporaries 80; 0; 4 MiB      reuse 1; 0; 2 MiB      --min-semi-space-size=16 temporaries 10; 0; 32 MiB
window 16; 1; 64 MiB      --max-semi-space-size=1 window 303; 2; 2 MiB      --max-semi-space-size=64 window 13; 1; 111 MiB
--max-semi-space-size=1 temporaries 158; 0; 2 MiB      =16 and =64 temporaries 80; 0; 4 MiB
# re-run, 2026-11-28, after the restart, screen unlocked, one timing run at a time (a load average of 20 or more from other jobs; load not recorded per run)
temporaries 80; 0; 4 MiB      reuse 1; 0; 2 MiB      --min-semi-space-size=16 temporaries 10; 0; 32 MiB
window 16; 1; 64 MiB      --max-semi-space-size=1 window 302 to 306; 2; 2 MiB      --max-semi-space-size=64 window 13; 1; 111 MiB
--max-semi-space-size=1 temporaries 158; 0; 2 MiB      =16 and =64 temporaries 80 to 81; 0; 4 MiB (corrected on 2026-11-28 from the saved outputs: was 80; one =16 run gave 81)

# snapshot.mjs, E8 (E6: cannot run, Deno has no --build-snapshot)
Error [ERR_NOT_BUILDING_SNAPSHOT]: Operation cannot be invoked when not building startup snapshot
    at throwIfNotBuildingSnapshot (node:internal/v8/startup_snapshot:27:11)
    at Object.setDeserializeMainFunction (node:internal/v8/startup_snapshot:93:3)
```
</details>

<details><summary>Matrix: E10 (Chrome 158.0.8127.89, V8 15.8) page variants and their output</summary>

Each variant was run with `--expose-gc` (in `--js-flags`) as a module script, and on E1 (`node --expose-gc`) with the Node.js memory call kept; E1 printed its original numbers. Changed lines, against the doc's scripts:

- every script with the header: line 1 `` console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`) `` → `` console.log(`page variant; ${navigator.userAgent}`) ``;
- `closure-context`, `closure-variants`, `sliced-string`, `timers-listeners`, `weakmap`, `weakmap-variants`, `weakmap-small`, `null`, `weakmap-toplevel`, `forced-gc`: `process.memoryUsage().heapUsed` → `performance.memory.usedJSHeapSize` (inside the helper that calls `gc()` first, or right after a `gc()`);
- `heap-limit`: lines 1 to 3 → `` console.log(`flags: see the command  heap_size_limit ${Math.round(performance.memory.jsHeapSizeLimit / 2 ** 20)} MiB`) ``;
- `weakref` and `timers-listeners`: `import { setTimeout as tick } from 'node:timers/promises'` → `const tick = (ms) => new Promise((resolve) => setTimeout(resolve, ms));`;
- `timers-listeners` only: line 1 (`import { EventEmitter } ...`) removed; `const bus = new EventEmitter();` → `const bus = new EventTarget(); let listenerCount = 0;`; `timer.unref();` → `timer.unref?.();` (a page's timer is a number); `bus.on('tick', onEvent);` → `bus.addEventListener('tick', onEvent); listenerCount++;`; `bus.off('tick', onEvent)` → `bus.removeEventListener('tick', onEvent); listenerCount--`; `bus.listenerCount('tick')` → `listenerCount`.

```text
# closure-context
A shared context       retained by 10 tiny closures: 38.1 MiB
B no capture           retained by 10 tiny closures: 0.0 MiB
C captured, then null  retained by 10 tiny closures: 0.0 MiB
# closure-variants: 19.1, 19.1, 30.5, 38.1, 0.0 MiB
# timers-listeners
job 1 started, its handle discarded:         +3.9 MiB, listeners on bus: 1
job 2 started, handle kept:                  +7.7 MiB, listeners on bus: 2
job 2 stopped, handle still kept:            +7.7 MiB, listeners on bus: 1
job 2 handle dropped:                        +3.9 MiB, listeners on bus: 1
# sliced-string: 16.0, 0.0, 0.0 MiB
# weakmap
before the entry:               heapUsed 0.4 MiB
WeakMap entry alive:            heapUsed 8.1 MiB
after key dropped, no GC yet:   heapUsed 8.1 MiB
after a scavenge (minor GC):    heapUsed 8.1 MiB
after a full GC:                heapUsed 0.4 MiB
# weakmap-variants: alive 2.3 / 15.7 / 8.1 / 8.1, after the scavenge the same, after the full GC 0.4 each
# weakmap-small: 8.2, 8.2, 0.5; young keys 8.4, 8.5, 0.5
# weakref
same job, after full GC:     deref() is the object
next job, before any GC:     deref() is the object; callbacks so far: 0
next job, after full GC:     deref() is undefined; callbacks so far: 0
after a timer turn:          callbacks so far: 1 cleanup callback ran for "target-1"
# null: 8.1, 8.1, 0.4      weakmap-toplevel: 8.1, 8.1 (the top-level key stays alive)
# heap-limit (V8 flags in --js-flags): (none) 4192; old=512 608; old=512 semi=32 608; semi=1 515; semi=16 560; old=8192 4192 MiB
#   E1 variant, same flags: 4288; 704; 608; 515; 560; 8384 MiB
# forced-gc, first run, 2026-11-27, three runs (load average 8 to 12 from other jobs)
 100000 live objects, heapUsed    3 MiB: gc() blocks for median 1.1 to 1.3 ms
1000000 live objects, heapUsed 24-25 MiB: gc() blocks for median 6.4 to 7.1 ms
3000000 live objects, heapUsed   74 MiB: gc() blocks for median 18.0 to 18.5 ms
#   E1 variant, three runs: 9, 52, 152 MiB; 1.6 to 1.7, 8.0 to 9.0, 21.7 to 25.3 ms
# forced-gc, re-run, 2026-11-28, after the restart, six runs, one browser window at a time, one timing run at a time (load average 20 to 37 from other jobs)
 100000 live objects, heapUsed    3 MiB: gc() blocks for median 1.1 to 1.7 ms
1000000 live objects, heapUsed 24-25 MiB: gc() blocks for median 6.8 to 8.5 ms
3000000 live objects, heapUsed   74 MiB: gc() blocks for median 18.3 to 21.6 ms
#   E1 variant, six runs: 9, 52, 152 MiB; 2.4 to 9.0, 11.3 to 23.0, 32.4 to 55.4 ms
# forced-gc, third run (2026-11-28, evening, quiet machine), three runs, no visible window (load 2.41, 2.29, 2.23): 3, 24-25, 74 MiB;
# median 1.2, 1.3, 1.2 ms; 6.9, 6.1, 6.4 ms; 17.2, 17.4, 17.2 ms
#   E1 (the same command as the E1 variant), three runs (load 2.96, 2.28, 1.69): 8, 52, 152 MiB; 1.4, 1.3, 1.3; 7.2, 6.6, 6.6; 20.1, 18.0, 18.0 ms

# a probe, not a doc script: a 64 MiB ArrayBuffer, then a 64 MiB Float64Array, read with usedJSHeapSize after gc()
new ArrayBuffer(64 MiB), untouched       usedJSHeapSize change   64.0 MiB  (totalJSHeapSize 65.5 MiB)
same buffer, every byte written          usedJSHeapSize change    0.0 MiB  (totalJSHeapSize 65.5 MiB)
new Float64Array(8 Mi) = 64 MiB          usedJSHeapSize change   64.0 MiB  (totalJSHeapSize 129.5 MiB)
both dropped, full GC, same task         usedJSHeapSize change    0.0 MiB  (totalJSHeapSize 129.5 MiB)
after a 100 ms timer and a full GC       usedJSHeapSize change -127.9 MiB  (totalJSHeapSize 1.5 MiB)
crossOriginIsolated=false, isSecureContext=true, typeof performance.measureUserAgentSpecificMemory: undefined, protocol file:
```
</details>

### 6.5 Windows x64 and native Linux x64 (2026-12-02)

The 28 scripts ran again on 2026-12-02 on Windows x64 with Node.js 24.22.1, 22.23.4 and 25.7.0 (W). `lazy-timing.mjs` and `forced-gc.mjs`, the timing scripts §6.4 leaves `not run` on E2 and E9, also ran on native Linux x64 in WSL 2: with E2's build (E2n), with E9's build (E9n), and with the official Node.js 24.22.3 as its control (E9c) ✅[^lab-windows]. The builds, the machine, the start criterion of the timing runs and the Windows copies of the scripts are described in [v8-compiler-pipeline-deep-dive.md](v8-compiler-pipeline-deep-dive.md) §6.5. That machine is an Intel Core i7-10750H laptop with 31.8 GB of memory, on AC power; WSL 2 sees 15.5 GiB and 12 CPUs. In column W of the matrix, the first result is Windows 24.22.1 against the baseline, the second 22.23.4 against E3, the third 25.7.0 against E4.

**On Windows** ✅[^lab-windows]:
- **`/tmp/` paths.** As printed on 2026-12-02, `lazy-events.mjs` and `hint-variants.mjs` stopped at their first write to `/tmp/`, which on Windows means `\tmp\` on the current drive, absent here. `code-cache.mjs`, `snapshot.mjs`, `compile-cache.mjs` and `lazy-timing.mjs` wrote there too and ran only as Windows copies, with a lab folder instead. In `compile-cache.mjs`, `import()` of an absolute Windows path fails (`ERR_UNSUPPORTED_ESM_URL_SCHEME`, "Received protocol 'd:'"), so its copy imports a `file:///` URL.
  - **Since 2026-12-03** (tracker item T-151) the six scripts write to `os.tmpdir()` through a `tmp()` helper on their `node:fs` import line ✅[^node-os], and `compile-cache.mjs` imports the `file:` URL that `pathToFileURL()` makes ✅[^node-url]. Run as printed on 2026-12-03, natively on Windows with Node.js 24.22.1 and in `node:24.22.1-alpine` on linux/amd64, `lazy-events.mjs` and `hint-variants.mjs` printed the baseline's lines on both (`x64` in place of `arm64`), the same lines as the 2026-12-02 Windows copies and as their earlier text in that image ✅[^lab-t151]. The four timing scripts were stopped at their first timing row, so no timing was taken: `code-cache.mjs` printed the baseline's five accept and reject lines with its cache sizes, `snapshot.mjs` built an 8.4 MiB blob (as on Windows on 2026-12-02; 8.5 MiB on the arm64 baseline), and `compile-cache.mjs` (which imports its generated module in each timed child) and `lazy-timing.mjs` reached their first timing row with no error ✅[^lab-t151].
- **Spaces and heap limits.**
  - 13 spaces (11 on 22.23.4, as on E3), and the 2,000,000-element array in `new_large_object_space` at 15,625 KB. `code_space` and `trusted_space` were larger at start (40 and 972 KB against 25 and 780).
  - The default `heap_size_limit` is 4,288 MiB on this 31.8 GB machine, as on the 16 GiB Mac (E1); 4,144 MiB on 22.23.4.
  - With `--max-old-space-size=512`: 704 MiB, a 64 MiB semi-space as on the baseline (560 MiB on 22.23.4, as E3).
- **`process.memoryUsage()`**, `external.mjs`, three runs per version:
  - as on the baseline, writing every byte of an untouched 64 MiB `ArrayBuffer` adds 64 MiB of `rss`;
  - after both 64 MiB buffers are dropped, a full GC in the same job moves `arrayBuffers` by −64 and `rss` by 0;
  - after a 100 ms timer and another full GC, `arrayBuffers` moves by the other −64, `external` by −128 and `rss` by −127 or −128 MiB.

  On the linux baseline, `rss` and `arrayBuffers` fall by 128 at the first full GC. On Windows, `rss` falls only after the timer turn, as in Electron 43 on macOS, while Node.js on macOS showed no fall at all. `Buffer.poolSize` is 65,536 on 24.22.1 and 8,192 on 22.23.4 and 25.7.0, as on E3 and E4.
- **Trace lines.** `--trace-gc` and `--trace-pretenuring-statistics` lines print the isolate address without `0x` (`[27784:0000025D5EE49000]`). V8 14.1 prints `pooled: 0.0 MB`, as on E4.
- **Pretenuring.** Threshold 0.85, and the site reached `tenure`. `pretenure-count.mjs` gave 10 of 10 in 3 of 3 runs on 24.22.1 and 25.7.0, 0 of 10 on 22.23.4 (as E3), and 0 of 10 with `--no-allocation-site-pretenuring`.
- **Code cache.** `code-cache.mjs` gave the baseline's accept and reject lines; cache sizes:
  - 396,608 and 2,516,608 bytes on 24.22.1;
  - 363,616 and 2,513,616 on 22.23.4;
  - 396,608 and 2,539,096 on 25.7.0;

  as on E0, E3 and E4.
- **Retention.** Every retention, `WeakMap`, `WeakRef`, closure and sliced-string result held, with `heapUsed` about 0.3 MiB higher in every line.

**Electron 45.6.0 on Windows (E7w, 2026-12-03)** ✅[^lab-windows-electron]. E7w is the npm Electron 45.6.0 run as Node (`ELECTRON_RUN_AS_NODE=1`; Node.js 24.23.0 API, V8 15.6.75.63) on the same laptop, Windows 11 x64 native, with the Windows copies of the scripts; the install and the build facts are in [v8-object-and-value-representation-deep-dive.md](v8-object-and-value-representation-deep-dive.md). It ran the 20 scripts of this doc that print no timing, once each (`external.mjs` three times): 19 gave E7's results, 1 differs.
- **As E7.**
  - 13 spaces, the 2,000,000-element array in `new_large_object_space` at 7,813 KB (pointer compression, as E7 and E9); `heap_size_limit` 4,192 MiB, 608 MiB with `--max-old-space-size=512` and 515 MiB with `--max-semi-space-size=1` added. As with Node.js on Windows, the spaces were larger at start (`new_space` 461 KB, `old_space` 1,664, `code_space` 51 and `trusted_space` 702, against E7's 389, 1,500, 39 and 652).
  - `promotion.mjs`: still young after the first scavenge, old after the second, `old_space` +391 KB from the first scavenge to the second (from 1,718 KB; E7 from 1,545).
  - Pretenuring: threshold 0.80, and the site reached `tenure` (memento counts differ from run to run); the trace prints addresses without `0x`, as W.
  - `external.mjs`, three runs: `arrayBuffers` 0 in every row; `rss` −128 MiB (E7 −127) and `external` −128 only after the timer turn; `Buffer.poolSize` 65,536.
  - Retention: closures 38.1 MiB, the timer job +3.8 and +7.6 MiB, the `WeakMap` entry about 7.7 MiB (E7 7.6); every `heapUsed` 0.2 or 0.3 MiB higher than E7's (10.0 for 9.7, 2.3 for 2.1), as with Node.js on Windows. `lazy-events.mjs`, `hint-variants.mjs`, the two cache checks, `closure-variants.mjs`, `sliced-string.mjs`, `weakmap-variants.mjs`, `weakmap-small.mjs` and `weakref.mjs` gave the result their row of the matrix table records for E7 (`same`), with pointer compression's halved sizes (`WeakMap` values of 10.0 MiB where the baseline prints 19.1).
- **Differs: `alloc-rate.mjs`, in its scavenge counts only.** 187 minor GCs for the dying temporaries (E7 193 to 195; E8 110 to 114), 186 with `--max-semi-space-size=16` and `=64`, 227 with `=1` (E7 228 and 229). The window: 18 minor GCs and 1 major at a 64 MiB new space (E7 18 or 19 and 1, at 51 or 59 MiB), 376 and 3 with `=1` (E7 364 and 381), 15 and 1 at 128 MiB with `=64`, as E7. `reuse` (0) and `--min-semi-space-size=16` (14 at 32 MiB) as E7. One run each, so E7w's own spread is not known.
- **Not run in that pass:** `gc-trace.mjs`, `gc-major.mjs`, `lazy-timing.mjs`, `code-cache.mjs`, `snapshot.mjs`, `compile-cache.mjs` and `forced-gc.mjs`, which print timings, and `pretenure-count.mjs`, which needs a quiet machine: other jobs ran on the machine. They ran later that day, below.

**E7w timings (2026-12-03, 15:41 to 15:50).** The eight scripts above on the same build: Windows 11 x64, Electron 45.6.0 (V8 15.6.75.63) as Node, three runs each, every run started on its first try when a one-second CPU sample was below 20 % (start CPU 4.2 to 15.4 % for these 24 runs); ranges are over the three runs' medians ✅[^lab-windows-electron]. W 24.22.1 (Node.js on the same laptop, 2026-12-02) compares in milliseconds; E7 (Electron 43.7.7 on macOS arm64) only in ratios and verdicts.
- **`gc-trace.mjs`, as E7.** E7's spelling (`pooled: 0.0 MB,` and one space before `(average mu`); the forced mark-compact paused 2.07 to 3.13 ms after 9 scavenges (W 24.22.1: 2.04 to 2.42 ms after 10) ✅[^lab-windows-electron].
- **`gc-major.mjs`, as E7.** The V8-started major GC is `Incremental Mark-Compact`, as on E7: 20.59 to 35.38 ms in 7 to 10 incremental steps (W 24.22.1: `Mark-Compact`, 22.29 to 33.74 ms in 7 to 9; E7's third run: 14.14 to 20.34 ms in 6 to 10) ✅[^lab-windows-electron].
- **`pretenure-count.mjs`, as E7.** 10 of 10 by default and 0 of 10 with `--no-allocation-site-pretenuring`, in 3 of 3 runs ✅[^lab-windows-electron].
- **`lazy-timing.mjs`, as E7 (the order held).** With 1 % called: declarations 24.6 to 25.7 ms, parenthesized 56.9 to 59.8 ms (2.30 to 2.33 times, per run), parenthesized with `--max-lazy` 29.5 to 31.2 ms. With all called: parenthesized 59.9 to 61.5 against declarations 78.2 to 79.2 ms (0.77 to 0.78 times, so 22 to 23 % faster) ✅[^lab-windows-electron]. The macOS builds and E7, third run (§4.6): 1.9 to 2.0 times slower and 27 to 31 % faster; W 24.22.1: 2.07 to 2.15 times and 0.71 to 0.73 times.
- **`code-cache.mjs`: the lines as E7, the sizes differ.** Every accept and reject line was E7's, and the caches were 366,464 and 2,032,992 bytes (V8 15.0 on E7: 377,400 and 2,429,536). Compile and run: no cache 77.7 to 80.9 ms, cache made before running 51.1 to 53.7 ms (0.66 to 0.68 times no cache, per run), cache made after running 4.3 to 4.6 ms (no cache took 17.6 to 18.1 times as long) ✅[^lab-windows-electron]; W 24.22.1: 0.67 to 0.68 and 17.2 to 17.8, the same ratios.
- **`snapshot.mjs`: cannot run, as E7.** Exit code 1 in 3 of 3 runs: the child started with `--snapshot-blob … --build-snapshot …` threw `Error [ERR_NOT_BUILDING_SNAPSHOT]: Operation cannot be invoked when not building startup snapshot` at `setDeserializeMainFunction (node:internal/v8/startup_snapshot:110:3)`, and the parent then printed `Error: Command failed:` with that command line ✅[^lab-windows-electron]. That is E7's and E8's error (§6.4), now on a third Electron build (45.6.0, V8 15.6) and on Windows.
- **`compile-cache.mjs`, as E7.** A filled cache was 28.5, 33.0 and 33.5 % faster than none, per run (28 to 34 % from the range ends: 53.1 to 57.4 against 79.8 to 80.4 ms), and an empty cache filled on every run was slower than none (82.7 to 86.4 ms) ✅[^lab-windows-electron]. E7's third run: 34.0 to 35.1 % per run, empty 40.2 to 44.6 against 38.5 to 39.6 ms; W 24.22.1: 26 to 32 %, empty slower too.
- **`forced-gc.mjs`, as E7.** `heapUsed` 5, 26 and 76 MiB, E7's sizes (W 24.22.1: 9, 52 and 152); `gc()` blocked for 2.7 to 3.3, 19.8 to 20.6 and 52.1 to 57.0 ms, so the pause grew with the heap ✅[^lab-windows-electron]. With half the heap, the pauses at 26 and 76 MiB were longer than W 24.22.1's at 52 and 152 MiB (13.7 to 15.8 and 37.9 to 38.8 ms), as E9n's against E9c's below; E7w differs from W in more than pointer compression, so this run does not isolate it (analysis, ours).
- **Against W 24.22.1, in milliseconds:** every row of `lazy-timing.mjs`, `code-cache.mjs` and `compile-cache.mjs` took 0.65 to 0.85 times W 24.22.1's time (from the range ends) ✅[^lab-windows-electron]; the cause was not examined.

**Timings on native x64** (three runs each, the range of their medians) ✅[^lab-windows]:
- **`forced-gc.mjs`.** `gc()` with 9, 52 and 152 MiB live:
  - W 24.22.1: 2.9 to 3.1, 13.7 to 15.8 and 37.9 to 38.8 ms;
  - E2n: 4.8 to 5.8, 19.4 to 20.5 and 52.7 to 53.8 ms;
  - E9c: 4.0 to 4.8, 17.0 to 19.8 and 47.3 to 48.8 ms;
  - W 22.23.4: 3.5 to 3.6, 30.3 to 48.4 and 93.9 to 147.1 ms.

  In every build, the pause grew with the heap.
- **`lazy-timing.mjs`**, W 24.22.1, 1 % called:
  - declarations 35.1 to 36.8 ms;
  - parenthesized 75.5 to 77.1 ms;
  - parenthesized with `--max-lazy` 39.7 to 40.6 ms.

  All called: parenthesized 79.8 to 81.5 against declarations 110.0 to 112.7 ms. The parentheses cost when little runs and pay off when everything runs, as on the baseline. The order was the same on every x64 build.
- **`gc-trace.mjs`.** The forced mark-compact paused 2.04 to 2.42 ms after the same ten scavenges, on W 24.22.1.
- **`gc-major.mjs`.** The V8-started major GC paused 22.29 to 33.74 ms (7 to 9 incremental steps) on W 24.22.1, and 17.44 to 21.88 ms on 25.7.0. The quiet arm64 baseline was 14.10 to 25.54 ms.
- **`code-cache.mjs`**, W 24.22.1, compile and run:
  - no cache 108.5 to 113.8 ms;
  - cache made before running 73.7 to 76.4 ms;
  - cache made after running 6.1 to 6.6 ms.
- **`snapshot.mjs`**, W 24.22.1:
  - from source 462.4 to 466.7 ms;
  - from an 8.4 MiB blob 55.5 to 59.7 ms;
  - `node -e 0` 45.3 to 48.3 ms;
  - quiet baseline: 175.2 to 178.4, 17.9 to 18.2 and 13.1 to 14.2 ms.

  Every path is about 2.6 to 3.7 times slower than the linux baseline, and the blob still saves about 8 times. The blob was 7.5 MiB on 22.23.4 and 8.0 MiB on 25.7.0.
- **`compile-cache.mjs`.** A filled cache was 26 to 32 % faster than none on W 24.22.1 (76.8 to 81.1 against 109.9 to 112.4 ms): 28 to 32 % on 22.23.4 and 27 to 35 % on 25.7.0. This is close to macOS's 30 to 40 %, not the linux baseline's 10 to 20 %. An empty cache filled on every run was slower than none (114.3 to 119.9 ms).

**The compute cost of pointer compression** (T-55): E9n against E9c, on native x64 ✅[^lab-windows]:
- `forced-gc.mjs`: pointer compression halved `heapUsed` (5, 26 and 76 MiB against 9, 52 and 152). The `gc()` pause was not shorter: 3.7 to 4.2, 18.4 to 20.7 and 54.7 to 57.6 ms, against 4.0 to 4.8, 17.0 to 19.8 and 47.3 to 48.8 ms.
- `lazy-timing.mjs`: 4 to 10 % faster with it on (1 % called, declarations 29.7 to 30.6 against 31.5 to 34.4 ms; all called, declarations 95.3 to 98.6 against 101.6 to 103.1 ms).

## Verification status

- **Measured on 2026-11-26**, Node.js 24.22.1 (V8 13.6.233.17-node.58) in `node:24.22.1-alpine` on an arm64 Docker VM with 8 CPUs and 8 GiB, `--network none`: every ✅[^lab] claim. Build facts read from the same image on 2026-11-27: `process.arch` is `arm64`, `process.platform` is `linux`, and `process.config.variables` gives `v8_enable_pointer_compression: 0`, `v8_enable_sandbox: 0`, `v8_enable_maglev: 1` and `v8_enable_lite_mode: 0`. A result that depends on the word size or on the tiers (the small-integer range, bytes per value, tier-up) may differ on a build with other values, on x64, or on another V8 version: none of those was run. Every script ran in three full passes (timings with 7 repetitions in the first pass, 9 in the other two); the embedded outputs are from the second, and the third was compared with it line by line. GC times, `--trace-gc` addresses and timings change between runs; the structural results (promotion after two scavenges, retained sizes, `cachedDataRejected` values, `r=111`, the 10-of-10 counts) were the same in every pass. The pretenuring trace, the steps in which external memory is released, and the major-GC count of the sliding-window run (0 or 1) varied. Timing medians of the second and third passes differed by at most about 15 %.
- **Independent re-run on 2026-11-26** (second reviewer): all 20 embedded scripts were re-run three more times with the doc's command; every structural result matched, and the timings are quoted with their range where they differ. Added: the variation scripts in §3.9, §3.10, §4.1, §4.4, §4.5 and §6.1, and the `null.mjs` and `forced-gc.mjs` scripts that earlier cited the lab without embedding it. The 46.2 ms `gc()` pause did not reproduce (51.2 to 63.7 ms in three runs).
- **Read on 2026-11-26** with WebFetch: the V8 blog posts (with their dates in the text), the V8 feature page on weak references, the Node.js v24.22.3 docs, the ECMAScript 2027 draft §9.9 to §9.11, the V8 source at tag 13.6.233.17 (`gc-tracer.cc`, `string.h`, `code-serializer.cc`, `gc-extension.cc`, `heap.cc`), and the abstract of the 2015 pretenuring paper.
- **Matrix re-run on 2026-11-27** (§6.4): 28 scripts from the 25 lab blocks on six more builds, 478 runs in all (90 each on E1, E4 and E7, 87 on E3, 41 on E2 and 39 more on E2 beside E9, 41 on E9); of the 168 script-and-build results, 104 were the same, 59 differed, 1 could not run (`snapshot.mjs` in Electron 43) and 4 were not run (the two pure timing scripts on emulated E2 and E9). E9 against E2 isolated pointer compression as the cause of the halved sizes, the 32 MiB default semi-space, the 96 MiB lower default heap limit and the 4 GiB cap, and ruled it out for Electron 43's `arrayBuffers` of 0, its `threshold=0.80`, its `--trace-gc` wording, its scavenge counts and its failed snapshot. Narrowing runs and Chrome, the same day: E6 (Deno 2.9.8, V8 15.0, 13 runs) and E8 (Electron 38.8.6 as Node, V8 14.0, 16 runs) ran the scripts of the six differences left as Electron 43 only; the threshold 0.80 and `Incremental Mark-Compact` came with V8 15.0 in two embedders, `arrayBuffers` 0 and the 4 MiB new space were seen on V8 14.0 and 15.0 builds of three embedders, the failed snapshot was common to the two Electron builds, and the 193 to 195 scavenges stayed specific to Electron 43.7.7. E10 (Chrome 158.0.8127.89, V8 15.8, 19 runs, and 19 runs of the same page variants on E1) added a column: 2 same and 10 differing (all 12 as page variants), 16 could not run (3 read V8's trace output, 13 need a Node.js API). Over the 196 script-and-build results of the matrix table: 106 the same, 69 differing, 17 could not run, 4 not run; 545 runs in all. Still not run on 2026-11-28: Windows; native x64 hardware (E2 and E9 are emulated, and both default to `--no-turbofan` there) (both run with Node.js on 2026-12-02: §6.5 and the bullet below); a pointer-compression build on arm64 other than Chrome and Electron; Firefox and Safari themselves, and this doc's own scripts on their engines (an engine-neutral cross-check of the rules on SpiderMonkey and JavaScriptCore, run on 2026-11-28, is in `v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md`); V8 versions outside 12.4 to 15.8.
- **Re-run on 2026-11-28**, after a restart of the lab machine: the scripts were extracted from this doc and run again (screen unlocked, one browser window at a time, timing runs one at a time, a machine load average of 20 or more from other jobs during the timing runs, as observed; load not recorded per run). Chrome 158 and the narrowing builds: E10 ran the 12 page variants three times each (forced-gc.mjs six times, the heap-limit page 19 times with each V8 flag passed as its own argument) and the 64 MiB `ArrayBuffer` probe 13 times, 68 runs, with the same page variants run on E1 (31 runs); E6 (37 runs) and E8 (39 runs) ran `external.mjs`, `pretenure.mjs`, `gc-major.mjs`, `alloc-rate.mjs` and `snapshot.mjs`. All 12 E10 cells and all 12 narrowing cells matched, and so did every conclusion drawn from them; what changed is below. (1) The probe: `usedJSHeapSize` stayed up after the drop and `gc()` in the same task in 10 of 13 runs, and fell right away in 3 (the doc had said three runs, all staying up). (2) `gc()` pause times in Chrome: 1.1 to 1.7, 6.8 to 8.5 and 18.3 to 21.6 ms (were 1.1 to 1.3, 6.4 to 7.1 and 18.0 to 18.5), and on E1 2.4 to 9.0, 11.3 to 23.0 and 32.4 to 55.4 ms (were 1.6 to 1.7, 8.0 to 9.0 and 21.7 to 25.3), because of the load (an association: see the third run); the order and the growth with the heap held. (3) E8 scavenge counts: 111 to 114 for the dying garbage (were 110 to 114), 227 with `--max-semi-space-size=1` (was 228) and 360 to 361 for the window with that flag (was 368). (4) The E8 snapshot error quote lacked its first stack frame, which is now there. Not run again here, and no script needed a change to reconstruct it from the doc; the probe is not a doc script and was rebuilt from the §3.8 description. Node.js builds (E0, E1, E2, E3, E4, E7 and E9, the 28 scripts extracted from this doc, 362 runs: 59 on E0, 57 on E1, 54 each on E3, E4 and E7, 42 each on E2 and E9; timing scripts three times each on E0, E1, E3, E4 and E7, one at a time, and once on E2 and E9 for sizes and outputs only): all 168 cells of the E1 to E9 columns matched the matrix table (164 results the same as before and 4 not run), and every baseline output matched §3 to §6.3. What changed is below. (5) `pretenure-count.mjs` on the baseline: 10 of 10 in five passes, 9 in one and 8 in four of ten passes (the doc had said 10 of 10 in every pass), with other jobs loading the machine; five passes each on E1, E4, E7 and E2 gave 10 of 10, E3 0 of 10, and E9 3 to 9 of 10 (the range was 4 to 9 over ten passes, now 3 to 9 over fifteen); the conclusion (pretenuring on gives mostly old, off gives 0) held. (6) `forced-gc.mjs` on the baseline at 152 MiB: 44.7 to 46.5 ms (the doc's range was 51.2 to 63.7, and it already quoted one run of 46.2); the growth with the heap held. (7) Snapshot start on the macOS builds: 187 to 197 ms from source (medians 187.3 to 196.7) and 27 to 36 ms from the snapshot (the doc's ranges were 195 to 263 and 29 to 80, widened to 187 and 27); the order held (corrected on 2026-11-28 from the saved outputs: was 187 to 196). The first `lazy-timing.mjs` pass on E1 ran under heavy load (medians 1.8 to 8.7 times those of the later lone pass, row by row and run by run, order unchanged) and was run again alone, when its medians matched E3's to within 2.2 ms, five of the eight rows within 1 ms (corrected on 2026-11-28 from the saved outputs: was "two to six times too high" and "to within 1 ms"). Wherever the doc quotes a timing or a count, the re-run's value as printed now stands next to the first run's (§3.3, §3.6, §3.8, §3.11, §3.12, §4.5 to §4.9, §6.1 to §6.4). Defaults that follow the machine's memory (`heap_size_limit` 2,240 and 2,144 MiB in the VM, 4,288, 4,144 and 4,192 MiB on the host) came out the same after the restart.
- **The third run (2026-11-28, evening, quiet machine)**, 20:00 to 23:10, the timing scripts only (conditions in [How to read the timings](#3-how-it-works)): for this doc 93 runs of 8 scripts (`lazy-timing.mjs`, `code-cache.mjs`, `compile-cache.mjs` and `forced-gc.mjs` on E0, E1, E3, E4 and E7; `snapshot.mjs` on E0, E1, E3 and E4; `gc-trace.mjs` on E0 and E4; `gc-major.mjs` on E0, E7, E6 and E8; the `forced-gc` page on E10), three each, all 93 completed with exit code 0, at a one-minute load average of 1.64 to 2.98 at the start of the runs (median 2.44) ✅[^lab-matrix]. 32 timing places now carry three runs (each table row, sentence or output-block comment counted once). Every order that a conclusion of this doc rests on, and every "grew with the heap", held in all three runs; the one order that moved is not a conclusion: on E0 the run that fills an empty module compile cache was 0.1 and 0.7 ms faster than no cache in two of three third-run runs (§4.9; once already in the re-run, on E4). Values outside the range that the first run and the re-run span together, all of them lower except one: §3.3 the V8-started major GC on E0, 14.10 and 14.25 ms (14.6 to 49.23 before) in two of three runs; the forced `gc()` in `gc-trace.mjs` on E0, 1.48 and 1.69 ms (1.81 to 3.64), and its scavenges from 0.27 ms (0.31); the `gc-major.mjs` scavenges from 0.42 ms (0.43); §4.6 four rows by 0.1 to 0.3 ms below (1 % declarations 14.9, 1 % parenthesized 29.3, 1 % `--max-lazy` 16.1, all called `--no-lazy` 30.2 ms) and one above, 1 % called with `--no-lazy` 22.0 and 21.2 ms in two of three runs (19.0 to 20.4 before); §4.7 the cache made before running, 37.2 ms (38.2 to 39.9); §4.8 on E0 from source 175.2 to 178.4 ms (179.8 to 187.4) and from the snapshot 17.9 to 18.2 ms (18.4 to 20.6); on macOS the lowest medians, 182.4, 26.0 and 21.6 ms (187.3, 26.8 and 22.7); §4.9 on E0 the empty-cache row 47.9 ms (48.1) and the filled cache 38.7 ms (38.8); §6.1 `forced-gc.mjs` on E0 at 152 MiB 44.5 ms (44.7); §6.4 E4 `gc-trace.mjs` 0.85 to 0.91 ms (1.22 to 2.86), E7 `gc-major.mjs` 14.14 to 20.34 ms (23.99 to 79.16), E6 6.17 ms in one run (7.34 to 47.80), E8 11.08 to 12.71 ms (21.21 to 28.42), Chrome 158 at 25 MiB 6.1 ms (6.4) and at 74 MiB 17.2 to 17.4 ms (18.0 to 21.6), and E1 beside it 1.3 to 1.4, 6.6 to 7.2 and 18.0 to 20.1 ms (1.6 to 9.0, 8.0 to 23.0 and 21.7 to 55.4). So the re-run's higher Chrome and E1 `gc()` pauses, its 49.23 ms and 79.16 ms major GCs and E1's loaded `lazy-timing.mjs` pass went with the load: they came in runs made at a load average of 20 or more (20 to 37 for the Chrome runs) and did not come back in the third run, at a load under 3; the first run's 51.2 to 63.7 ms at 152 MiB on E0 was not reproduced by either later run. Effects of one earlier run, or new: `gc-major.mjs` on E0 printed 8 scavenges before the major GC in one of three runs (7 in the first run and the re-run); the `pooled: 0.5 MB` of a Deno line (§3.3) did not appear (0.0 MB in every E6 line); no other count of lines that this doc quotes changed ✅[^lab-matrix].
- **Not checked:** whether Node.js reports idle periods to V8 (§3.4); why `//# allFunctionsCalledOnLoad` had no effect in Node.js 24.22.1 (§3.9); whether `Buffer.allocUnsafe` pools a size of exactly half the pool size (§3.8); why the top-level `WeakMap` test kept its value (§6.2); the contents of the module compile cache (§3.12); the exact default maximum semi-space size as a function of memory (only inferred for this machine from `heap_size_limit`, §3.7); behaviour on x64, on Linux hosts outside Docker, or under a container memory limit.
- **Windows x64 and native Linux x64, run of 2026-12-02** (tracker items T-53, Node.js part, and T-55; §6.5): the 28 scripts with every command of §3 on Windows 11 x64 with Node.js 22.23.4, 24.22.1 and 25.7.0, as Windows copies (`lazy-events.mjs` and `hint-variants.mjs` also as printed, and the scripts that read a child's output with that output normalized), the timing scripts and `pretenure-count.mjs` three times on each version, and `lazy-timing.mjs` and `forced-gc.mjs` three times on E2n, E9c and E9n (native Linux x64 in WSL 2): 99 timing runs for this doc. Column W on 24.22.1: 23 same, 2 as E1 (`spaces.mjs`, `heap-limit.mjs`), 1 as E1 in its ratio (`compile-cache.mjs`), 2 differ (`external.mjs`, the `rss` fall after the timer turn; `snapshot.mjs`, a slower start-up on every path). Not run here: Chrome on Windows (tracker item T-53, another run), arm64 Windows.
- **Electron 45.6.0 natively on Windows x64 (E7w), run of 2026-12-03** (tracker item T-53, Electron part; §6.5): the npm package `electron@45.6.0` (not Authenticode-signed) as Node on Windows 11 x64 with Smart App Control off: the 20 scripts that print no timing, as Windows copies, once each, `external.mjs` three times. Against E7: 19 as E7, 1 differs (`alloc-rate.mjs`, scavenge counts 186 and 187 against 193 to 195). The seven timing scripts and `pretenure-count.mjs`, not run in that pass because other jobs shared the machine, ran later that day (15:41 to 15:50): three runs each, every run started below 20 % CPU (start CPU 4.2 to 15.4 %). Against E7: 6 as E7 (`gc-trace.mjs`, `gc-major.mjs`, `pretenure-count.mjs`, `lazy-timing.mjs`, `compile-cache.mjs`, `forced-gc.mjs`), `code-cache.mjs` as E7 but for the cache sizes, `snapshot.mjs` cannot run with E7's error. Not run here: arm64 Windows.
- **Portable scripts, run of 2026-12-03** (tracker item T-151; §6.5): the six scripts of this doc changed that day, once each as printed, natively on Windows 11 x64 with Node.js 24.22.1 and in `node:24.22.1-alpine` on linux/amd64, plus their earlier text in the same image. `lazy-events.mjs` and `hint-variants.mjs`: the baseline lines on both, and the earlier text's lines in the image. The four timing scripts: stopped at their first timing row on both, every line before it the same as the earlier text's in the image and as the 2026-12-02 Windows copies'; no timing taken. Not run here: Node.js 22.23.4 and 25.7.0, macOS.

## References

- [ECMAScript 2027 Language Specification, §9.9 Processing Model of WeakRef and FinalizationRegistry Targets, §9.10 ClearKeptObjects, §9.11 AddToKeptObjects](https://tc39.es/ecma262/multipage/executable-code-and-execution-contexts.html) — Ecma TC39, living draft. Rank 1. Backs: §4.4, §6.1, §6.3 (no collection guarantee, kept-alive list, cleanup timing, `WeakMap` keys and liveness). [^tc39]
- [Command-line API](https://nodejs.org/docs/latest-v24.x/api/cli.html) — Node.js, v24.22.3 docs. Rank 1. Backs: §3.7, §3.11, §3.12, §5, §6 (`--max-old-space-size`, `--max-semi-space-size`, `--build-snapshot`, `--snapshot-blob`, `NODE_COMPILE_CACHE`, `--expose-gc`). [^nodecli]
- [Modules: `node:module` API, Module compile cache](https://nodejs.org/docs/latest-v24.x/api/module.html) — Node.js, v24.22.3 docs. Rank 1. Backs: §1, §2, §3.12, §6.3. [^nodemodule]
- [VM (executing JavaScript)](https://nodejs.org/docs/latest-v24.x/api/vm.html) — Node.js, v24.22.3 docs. Rank 1. Backs: §1, §2, §3.10, §5.3 (`cachedData`, `cachedDataRejected`, `createCachedData`, lazy functions). [^nodevm]
- [Process, `process.memoryUsage()`](https://nodejs.org/docs/latest-v24.x/api/process.html) — Node.js, v24.22.3 docs. Rank 1. Backs: §2, §3.8, §5.2, §6.1. [^nodeproc]
- [V8 module](https://nodejs.org/docs/latest-v24.x/api/v8.html) — Node.js, v24.22.3 docs. Rank 1. Backs: §1, §2, §3.1, §3.7, §3.11, §5.2 (heap statistics, Startup Snapshot API). [^nodev8]
- [Buffer](https://nodejs.org/docs/latest-v24.x/api/buffer.html) — Node.js, v24.22.3 docs. Rank 1. Backs: §3.8, §6.1 (`Buffer.poolSize`, the pool, `allocUnsafeSlow`). [^nodebuf]
- [Performance measurement APIs](https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html) — Node.js, v24.22.3 docs. Rank 1. Backs: §4.5, §5.2 (`gc` entry kinds). [^nodeperf]
- [URL | Node.js v24.23.0 Documentation](https://nodejs.org/docs/latest-v24.x/api/url.html) — Node.js project, v24.23.0 docs, read 2026-12-03. Rank 1. Backs: §6.5 (`url.pathToFileURL()` resolves a path absolutely and encodes it as a `file:` URL). [^node-url]
- [OS | Node.js v24.23.0 Documentation](https://nodejs.org/docs/latest-v24.x/api/os.html) — Node.js project, v24.23.0 docs, read 2026-12-03. Rank 1. Backs: §6.5 (`os.tmpdir()`: `TEMP`, then `TMP` on Windows; `TMPDIR`, `TMP`, then `TEMP` elsewhere, else `/tmp`). [^node-os]
- [Understanding and Tuning Memory](https://nodejs.org/en/learn/diagnostics/memory/understanding-and-tuning-memory) — Node.js learn guide, living. Rank 1. Backs: §6.1, the semi-space advice. [^nodelearn]
- [src/heap/gc-tracer.cc at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/heap/gc-tracer.cc) — V8 project, 2025. Rank 1. Backs: §3.3, the `--trace-gc` fields. [^gctracer]
- [src/objects/string.h at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/objects/string.h) — V8 project, 2025. Rank 1. Backs: §4.3, §5.3, sliced strings and `kMinLength = 13`. [^strh]
- [src/snapshot/code-serializer.cc at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/snapshot/code-serializer.cc) — V8 project, 2025. Rank 1. Backs: §3.10, §5.3, §6.1, the cache checks and the source hash. [^codeser]
- [src/extensions/gc-extension.cc at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/extensions/gc-extension.cc) — V8 project, 2025. Rank 1. Backs: §3.2, §5, §6.1, the options of `gc()`. [^gcext]
- [src/heap/heap.cc at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/heap/heap.cc) — V8 project, 2025. Rank 1. Backs: §3.7, §5.3, young-generation size from the semi-space size. [^heapcc]
- [Memento Mori: Dynamic Allocation-site-based Optimizations](https://research.google/pubs/memento-mori-dynamic-allocation-site-based-optimizations/) — Clifford, Payer, Stanton and Titzer, ISMM 2015. Rank 2. Backs: §1 table, §3.6, allocation mementos and pretenuring. [^memento]
- [Trash talk: the Orinoco garbage collector](https://v8.dev/blog/trash-talk) — V8 team (Peter Marshall), 2019-01-03. Rank 4. Backs: §1, §2, §3.2 to §3.5, generations, semi-spaces, promotion, phases, parallel, incremental, concurrent, idle tasks, write barriers, the Orinoco name. [^trash]
- [Orinoco: young generation garbage collection](https://v8.dev/blog/orinoco-parallel-scavenger) — V8 team (Degenbaev, Lippautz, Payer), 2017-11-29. Rank 4. Backs: §2, §3.2, §3.5, §5.3, intermediate generation, work stealing, remembered sets. [^scav]
- [Concurrent marking in V8](https://v8.dev/blog/concurrent-marking) — V8 team (Degenbaev, Lippautz, Payer), 2018-06-11. Rank 4. Backs: §2, §3.3 to §3.5, concurrent and incremental marking, the marking write barrier. [^cmark]
- [Getting garbage collection for free](https://v8.dev/blog/free-garbage-collection) — V8 team (Payer, McIlroy), 2015-08-07. Rank 4. Backs: §3.4, idle tasks. [^idle]
- [Blazingly fast parsing, part 2: lazy parsing](https://v8.dev/blog/preparser) — V8 team (Verwaest, Hölttä), 2019-04-15. Rank 4. Backs: §1 table, §3.9, §6, preparsing, the PIFE heuristic, cost of eager compilation. [^preparse]
- [Code caching for JavaScript developers](https://v8.dev/blog/code-caching-for-devs) — V8 team (Leszek Swirski), 2019-04-08, updated 2020-06-16. Rank 4. Backs: §3.10, §6, cache after execution, parentheses and the cache, the in-isolate cache. [^ccdev]
- [Custom startup snapshots](https://v8.dev/blog/custom-startup-snapshots) — V8 team (Yang Guo), 2015-09-25. Rank 4. Backs: §3.11. [^snap15]
- [Giving V8 a heads-up: faster JavaScript startup with explicit compile hints](https://v8.dev/blog/explicit-compile-hints) — V8 team (Marja Hölttä), 2025-04-29. Rank 4. Backs: §3.9, §6.1. [^hints]
- [Weak references and finalizers](https://v8.dev/features/weak-references) — V8 team (Gunasekaran, Bynens, Guo, Swirski), 2019-07-09, updated 2020-06-19. Rank 4. Backs: §4.4, §6.1. [^weakfeat]
- [Grokking V8 closures for fun (and profit?)](https://mrale.ph/blog/2012/09/23/grokking-v8-closures-for-fun.html) — personal blog, 2012-09-23 (updated 2013, 2014). Rank 6. Backs: §6.1, the 2012 description of shared contexts. [^mraleph]
- Lab: the scripts and outputs embedded in this doc, run on 2026-11-26 with Node.js 24.22.1 (V8 13.6.233.17-node.58) in the `node:24.22.1-alpine` image, arm64, 8 CPUs, 8 GiB, `--network none`; flag defaults from `node --v8-options` in the same image. Backs: every ✅[^lab]. [^lab]
- Lab matrix: the same scripts re-run on 2026-11-27 on ten environments (E0 above; macOS 26.1 arm64 with Node.js 24.22.1, 22.23.4 and 25.7.0; linux x64 emulated with Node.js 24.22.1; Electron 43.7.7 as Node with V8 15.0 and pointer compression on; E9, Node.js 24.22.3 with V8 13.6 built with pointer compression, the Node.js project's unofficial `linux-x64-pointer-compression` build, emulated linux x64 and run beside E2; narrowing runs on E6, Deno 2.9.8 with V8 15.0.245.2, linux arm64, and E8, Electron 38.8.6 as Node with V8 14.0.365.10; E10, Google Chrome 158.0.8127.89 with V8 15.8.62.31, macOS arm64, headless, page variants as described in §6.4); outputs in the matrix blocks of §6.4. Rank 1, primary measurement. Backs: every ✅[^lab-matrix]. The heap-limit runs with `--max-old-space-size` also used a second Electron build with pointer compression on: Electron 38.8.6 run as Node (V8 14.0.365.10), macOS arm64. [^lab-matrix]
- Lab, Windows x64 and native Linux x64, 2026-12-02: this doc's scripts on Windows 11 Pro 10.0.26300 x64 (ASUS ROG Strix G512LI, Intel Core i7-10750H, 31.8 GB, AC power, power plan "Performance") with the official Node.js 22.23.4, 24.22.1 and 25.7.0 `win-x64` zips, as Windows copies (`/tmp/` replaced by a lab folder) and, for two scripts, as printed; the timing scripts three times each, `lazy-timing.mjs` and `forced-gc.mjs` also in WSL 2 (Ubuntu 24.04.5) with Node.js 24.22.1 `linux-x64`, 24.22.3 `linux-x64` and 24.22.3 `linux-x64-pointer-compression` (tarballs checked against their SHASUMS256.txt); each timing run started with a one-second CPU sample below 15 %; method in `v8-compiler-pipeline-deep-dive.md` §6.5; outputs and run log in [`research/js-runtime/v8-windows-lab-2026-12/matrix-w/`](../../research/js-runtime/v8-windows-lab-2026-12/matrix-w/README.md) and [`research/js-runtime/v8-windows-lab-2026-12/t55-wsl/`](../../research/js-runtime/v8-windows-lab-2026-12/t55-wsl/README.md). [^lab-windows]
- Lab, Electron 45.6.0 on Windows x64, 2026-12-03: Windows 11 x64 native (Smart App Control off, `VerifiedAndReputablePolicyState` 0), the laptop of the 2026-12-02 run; `npm install electron` (45.6.0) in a lab folder, unpacked by the package's own `install.js` run with Node.js 24.22.1, from the cached `electron-v45.6.0-win32-x64.zip` (SHA-256 `db3d574a51ccedc5b113002b364a9f5d89def2764dc42f9c3bbcf4fb49759ce9`, the value in the package's `checksums.json`); `electron.exe` `NotSigned` (`Get-AuthenticodeSignature`); its fuse wire read from the file: `RunAsNode` on and every fuse at the default listed on Electron's Fuses page (read 2026-12-03; linked in the References of `v8-object-and-value-representation-deep-dive.md`); `process.versions`: electron 45.6.0, node 24.23.0, v8 15.6.75.63-electron.46fec525e2404bf6; run as Node with `ELECTRON_RUN_AS_NODE=1`, called directly, on the Windows copies of the scripts (method in `v8-compiler-pipeline-deep-dive.md` §6.5), once per script (three times where the 2026-12-02 run repeated one), while other jobs ran on the machine, so no timing script in that pass; later the same day, from 15:41 to 15:50, the timing scripts of this doc and `pretenure-count.mjs`, of the two other V8 deep dives and of the engine labs of `problem-classes-javascript-engine.md`, 87 runs (three per script), on AC power with the power plan "Performance", each run started on its first try when a one-second sample of `\Processor(_Total)\% Processor Time` was below 20 % (start CPU 4.2 to 15.4 %, median 7.9 %; the run log lists the processes running at each start); outputs and run log in [`research/js-runtime/v8-windows-lab-2026-12/electron-runs/`](../../research/js-runtime/v8-windows-lab-2026-12/electron-runs/README.md). [^lab-windows-electron]
- Lab, portable scripts, 2026-12-03 (tracker item T-151): the six scripts changed that day (§6.5), each run once as printed: natively on Windows 11 Pro 10.0.26300 x64 (Smart App Control off; the laptop of the 2026-12-02 run) with the Node.js 24.22.1 on the `PATH`, called as `node <script>`, and in `node:24.22.1-alpine` (digest `sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`, linux/amd64, `process.arch` `x64`, Docker Desktop 29.9.2 on that laptop) with `--network none`, next to the scripts as printed before the change in the same image; the four timing scripts were stopped at their first timing row. Each output was compared line by line with the quoted one, with the earlier text's output and with the 2026-12-02 Windows run of the same script on 24.22.1, after masking times and the architecture word. Other jobs shared the machine, so no timing was taken; outputs in [`research/js-runtime/v8-windows-lab-2026-12/t151-portable/`](../../research/js-runtime/v8-windows-lab-2026-12/t151-portable/README.md). [^lab-t151]

## Related

- [v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md](v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md) — which of the rules measured on V8 also hold on SpiderMonkey (Firefox 161) and JavaScriptCore (the macOS framework's shell, Bun, a WebKit page): 33 engine-neutral checks.
- [v8-compiler-pipeline-deep-dive.md](v8-compiler-pipeline-deep-dive.md) — Ignition, Sparkplug, Maglev and TurboFan; feedback, inline caches, deoptimization, escape analysis.
- [v8-object-and-value-representation-deep-dive.md](v8-object-and-value-representation-deep-dive.md) — tagged values, object layout, elements kinds, string representations, typed arrays.
- [v8-hidden-classes.md](v8-hidden-classes.md) — object shapes, V8 maps, inline caches, dictionary mode.
- [node-worker-default-heap-limit.md](node-worker-default-heap-limit.md) — the default heap limit of the main thread and of worker threads in a memory-limited container.
- [barrel-files.md](barrel-files.md) — module load cost of re-export files.
- [objects-references-and-this.md](../javascript/object-basics/objects-references-and-this.md) — reachability and garbage-collection basics.
