---
schema: deep-dive/v1
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 with V8 13.6.233.17-node.58, linux arm64, pointer compression off (image node:24.22.1-alpine in Docker on an Apple M2)", "V8 source at tag 13.6.233.17", "lab runs of 2026-11-26", "matrix re-run of 2026-11-27: macOS 26.1 arm64 with Node.js 24.22.1, 22.23.4 (V8 12.4) and 25.7.0 (V8 14.1), linux x64 emulated with Node.js 24.22.1, Electron 43.7.7 as Node (V8 15.0, pointer compression on), Node.js 24.22.3 linux x64 emulated with pointer compression on (V8 13.6), Deno 2.9.8 (V8 15.0) and Electron 38.8.6 (V8 14.0) for the narrowing runs, Google Chrome 158.0.8127.89 headless (V8 15.8)", "Chrome 158.0.8127.89 runs of 2026-11-28 on macOS 26.1 arm64: a visible window (front tab), a hidden tab, a minimized window, a covered window, a hidden tab shown again, a dedicated and a shared worker, V8's battery saver flag and Chrome's Energy Saver preference; all Chrome runs repeated on 2026-11-28 with one browser window at a time; on the evening of 2026-11-28 a front tab hidden later, a visible window without the focus, and visible tabs with spaced batches", "third run (2026-11-28, evening, quiet machine) of the timing scripts only: E0, E1, E3, E4, E6, E7, E8 and Chrome 158 headless and in a window", "run of 2026-12-02: Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H) with Node.js 22.23.4, 24.22.1 and 25.7.0; Linux x64 in WSL 2 with Node.js 24.22.1, 24.22.3 and 24.22.3 with pointer compression (timing scripts)", "Chrome 158.0.8127.37 (V8 15.8.62.31) runs of 2026-12-02 on Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H, AC power): the probe in a front tab, a tab behind another tab, a minimized window, a covered window, a window without the focus and headless, with and without the backgrounding flags; a front tab hidden later; the 20-second hidden-tab variant; the renderer's priority class and EcoQoS state", "Chrome 158.0.8127.89 (V8 15.8.62.31) runs of 2026-12-03 on Windows 11 Pro 10.0.26300 x64 (the laptop of 2026-12-02, AC power), each started below 15 % CPU use: the 12 runs of 2026-12-02 that started at 15 % or more, again; the navigation case in a focused front tab; a hidden tab shown again; a dedicated and a shared worker", "Chrome 158.0.8127.89 (V8 15.8.62.31) runs of 2026-12-03, evening (T-189), on the same Windows 11 x64 laptop, each started below 20 % Get-Counter CPU use: hidden and visible Maglev code with V8's efficiency mode, the renderer's priority class, EcoQoS and the timer spacing changed one at a time; the navigation case with 0 and 10 000 ms timers, another origin, another site and the 20-second variant; workers created after a navigation", "run of 2026-12-03 (E7w): Electron 45.6.0 from npm (not Authenticode-signed; Node.js 24.23.0 API, V8 15.6.75.63) as Node on Windows 11 x64 native, Smart App Control off: the scripts that print no timing, and later that day the three timing scripts three times each (two of them also as 14.1-mask copies)", "run of 2026-12-03 (T-152): Node.js 24.22.3 linux x64 with and without pointer compression (V8 13.6.233.17-node.63), natively in WSL 2 on Windows 11 x64: why the odd-squares rows are slower"]
last-updated: 2026-12-03
last-verified: 2026-12-03
synthesized-into:
  - { path: javascript/best-practices/browser-rendering-and-interaction.md, on: 2026-12-03 }
  - { path: javascript/best-practices/functions-and-optimization.md, on: 2026-12-03 }
  - { path: javascript/best-practices/measuring-performance.md, on: 2026-12-03 }
tags: [v8, nodejs, jit, ignition, sparkplug, maglev, turbofan, turboshaft, inline-caches, deoptimization, osr, inlining, escape-analysis, performance]
ranked-sources: true
---

# V8's compiler pipeline in Node.js 24: tiers, feedback, deoptimization and what keeps code fast

## Summary
**TL;DR:** In Node.js 24.22.1 (V8 13.6), every function starts as bytecode in the Ignition interpreter. Hot functions move up to three compilers in turn: Sparkplug, Maglev and TurboFan ✅[^lab]. The defaults differ on other builds: Node.js 22.23.4 (V8 12.4) starts with Maglev off, and the emulated linux x64 build of Node.js 24.22.1 starts with TurboFan off (seen in an emulated x64 container; native x64 was not run) ✅[^lab-matrix]. Maglev and TurboFan guess types from the feedback that the lower tiers collected. When a guess fails, the code deoptimizes: it jumps back to the interpreter at the same bytecode, and V8 records the new case ✅[^lab] ✅[^maglev]. The lab shows that the old advice about `try`/`catch`, `arguments`, generators, `eval` and "600-character functions" no longer holds in this version: for the small functions tried here, TurboFan compiled all of them, both when optimization was forced after warm-up (status bit 6 read after `%OptimizeFunctionOnNextCall`) and in natural tier-up with inlining switched off (§3.8) ✅[^lab]. The same held on V8 12.4, 14.1 and 15.0, where the TurboFan bit is bit 5 on 14.1 and 15.0 ✅[^lab-matrix]. What still costs, and can be seen with a flag, is code that keeps the compilers' guesses wrong: many object shapes at one site, small integers that overflow, reads past the end of an array, and branches that never ran before optimization ✅[^lab].

**Use this when:**
- you want to know which compiler runs a hot function, and why it moved up or fell back;
- you read `--trace-opt`, `--trace-deopt` or `%GetOptimizationStatus` output and need the meaning of each field and bit in this V8 version;
- you review advice such as "avoid `try`/`catch` in hot code" or "`forEach` is slower than `for`" and want to know what V8 13.6 actually does;
- you write a micro-benchmark and need to know what the tiers do to it.

**Depth:** parsing and lazy compilation in one paragraph (the details are in the startup deep dive); the four tiers and the tier-up triggers of this build, with their flag defaults; feedback vectors; inline caches and their states at loads and stores; speculative optimization; eager and lazy deoptimization with seven real `--trace-deopt` outputs; how V8 stops deoptimization loops; on-stack replacement; inlining and its limits; escape analysis; calls (argument count mismatch, rest parameters, `arguments`, bound functions, closures, `call`, `apply`, spread); `try`/`catch`, generators and `async` functions; built-in array methods; every `%GetOptimizationStatus` bit of V8 13.6, decoded, with 23 of the 24 bits seen in a run; timed comparisons of loop forms (three sizes, two bodies, a warm-up check); a "Corrections" section (§6.1) that checks eleven popular beliefs against the lab.

## 1. Mental model

### 1.1 Words first

| Term | Plain meaning | Analogy | Concrete example (from the lab of this doc) |
|---|---|---|---|
| JIT (just-in-time compiler) | A compiler that turns code into machine code while the program runs | A translator who starts translating a speech only once it turns out to be long | Maglev compiled `sum` after its 70th call (§2.2) |
| Bytecode | A compact list of simple instructions that V8 makes from a function's source | A recipe card written in short commands | `getX` has a property load at bytecode offset 0 (§3.2) |
| Tier | One of V8's four ways to run a function: interpreter or one of three compilers | Gears of a bicycle: low gears start easily, high gears go fast | Ignition, then Sparkplug, Maglev, TurboFan (§2.2) |
| Tier-up | The move of a function to a higher tier once it has run enough | Shifting up a gear once the bike is rolling | `sum` reached TurboFan at call 1957 with `--single-threaded` (§2.2) |
| Feedback vector | A per-function table where V8 records what each operation saw: shapes, types, call targets | A notebook kept next to each machine on a factory floor | After 2 calls `addOne` has none, and TurboFan prints "no feedback vector"; after 20 calls it has one (§2.3) |
| Map (hidden class) | V8's internal description of an object's shape: which properties, in which order | The layout plan of a shelf | `{ x }` and `{ y, x }` have different maps (§3.2) |
| IC (inline cache) | A fast path at one property access or call site, built from the maps seen there | A cashier who remembers the price of the items regular customers buy | State `1` after one map, `P` after two to four, `N` after five (§3.1) |
| Monomorphic, polymorphic, megamorphic | One map seen at a site; a few (2 to 4 here); too many | A shop with one product, a short menu, a whole supermarket | `LoadIC line 5 key x: P -> N` when the 5th map arrives (§3.1) |
| Smi (small integer) | An integer stored directly in a pointer-sized value, without a heap object | Coins kept in the pocket instead of a wallet | Up to 2**31 − 1 in this build; up to 2**30 − 1 with pointer compression on (Electron 43 with V8 15.0, and a Node.js 24 build with V8 13.6) ✅[^lab-matrix] (§3.2) |
| Speculative optimization | Compiling for the types seen so far, with a check that bails out if a new type shows up | Laying out only the tools you used yesterday, with an alarm for surprises | `inc(a)` compiled for small integers (§3.2) |
| Deoptimization (deopt) | Leaving optimized code and continuing in the interpreter at the same point | Leaving the motorway at the next exit when the road ahead is closed | `reason: overflow` when `inc(2 ** 31 - 1)` overflows (§3.2) |
| Eager / lazy deopt | Eager: a check inside the optimized code fails now. Lazy: something else invalidated the code; the function leaves it when control returns to it | Eager: you see the closed road. Lazy: the radio says the road is closed, and you leave at the next exit | `deopt-eager, reason: wrong map`; `deopt-lazy` after `P.prototype.m` was replaced (§3.2) |
| Deopt loop | Optimize, deopt, optimize again, deopt again, without end | A thermostat that keeps flipping between heat and cool | Ends after the 5th map here, because the site becomes megamorphic (§3.3) |
| OSR (on-stack replacement) | Switching a function that is still running a loop into optimized code, in the middle of the loop | Changing a train's engine while it is moving | `[OSR - entry. function: longLoop, osr offset: 35]` (§3.4) |
| Inlining | Copying a called function's body into the caller's optimized code | Writing a friend's phone number into your own notes instead of looking it up | `Inlining {<SharedFunctionInfo addOne>} into {<SharedFunctionInfo caller>}` (§3.5) |
| Escape analysis | Proving that an object never leaves a function, so it need not be allocated at all | Doing a sum in your head instead of on paper you would then throw away | 10 million `{ x, y }` objects, 0 scavenges (§3.6) |
| Scavenge | A collection of the young generation of the heap (GC = garbage collection) | Emptying the small desk bin, not the building's skip | "more than 20" scavenges once escape analysis is off (§3.6) |
| Built-in | A function that ships inside V8, such as `Array.prototype.forEach` | A tool that came in the box | `forEach`'s callback inlined into the caller (§3.9) |
| Natives syntax | Test-only functions such as `%GetOptimizationStatus(f)`, enabled by `--allow-natives-syntax` | The service panel behind a machine's cover | Status `81` = `IsFunction|Optimized|TurboFanned` on V8 13.6; the same state reads `41` on V8 14.1 and 15.0 ✅[^lab-matrix] (§4.1) |

### 1.2 The pipeline in one picture

```
source text ──parse (lazily)──▶ bytecode ──▶ Ignition (interpreter, collects feedback)
                                               │  enough calls and loop iterations
                                               ▼
                                            Sparkplug (bytecode → machine code, no guesses)
                                               │
                                               ▼
                                            Maglev (fast optimizing compiler, guesses from feedback)
                                               │
                                               ▼
                                            TurboFan (slow optimizing compiler, best code; Turboshaft backend)
          ▲                                    │
          └──── deoptimization: back to the interpreter at the same bytecode, feedback updated
```

Each arrow is taken only by a function that keeps running (§2.2) ✅[^lab]. A loop that runs long inside a single call can jump to optimized code in the middle of the call (OSR, §3.4) ✅[^lab].

## 2. Concept architecture

### 2.1 Before the first tier: parsing and lazy compilation

V8 does not make a function's bytecode when the file loads, but on the function's first call. The status bit `IsLazy` shows this: a function that was never called has only `IsFunction|IsLazy` set, and after one call it has `IsFunction|Interpreted` ✅[^lab] (script in §4.1). How the scanner, the pre-parser, eager-compilation hints and the code cache work is the subject of `js-runtime/v8-memory-and-startup-deep-dive.md`.

### 2.2 The four tiers, and when each takes over

| Tier | What it is | What its code does | Since |
|---|---|---|---|
| Ignition | A register-based interpreter ✅[^ignition-docs] with an accumulator register that many bytecodes use as an implicit input and output ✅[^ignition-blog] | Runs bytecode one instruction at a time and fills the feedback vector | Blog of 2016-08-23 ✅[^ignition-blog]; since V8 5.9 the older Full-codegen and Crankshaft compilers are no longer used ✅[^launch-tf] |
| Sparkplug | A non-optimizing compiler that "compiles from bytecode rather than from JavaScript source" ✅[^sparkplug], "in a single linear pass over the bytecode" ✅[^sparkplug] | Same work as the interpreter, without the dispatch cost; it keeps the interpreter's frame layout ✅[^sparkplug]; the tiering code calls baseline code "feedback independent" ✅[^tiering] | Blog of 2021-05-27 ✅[^sparkplug] |
| Maglev | A fast optimizing compiler that "generates good enough code, fast enough" ✅[^maglev] | Uses feedback to emit shape checks and cheap field loads; "Maglev code needs to be able to deoptimize" ✅[^maglev] | Blog of 2023-12-05 ✅[^maglev] |
| TurboFan | V8's "optimizing compiler focused on peak performance" ✅[^maglev] | Inlines, removes allocations, specializes on feedback. Since the post of 2025-03-25, "the whole JavaScript backend of Turbofan uses Turboshaft instead" of the older Sea of Nodes graph ✅[^sea-of-nodes] | Default since V8 5.9 (post of 2017-05-15) ✅[^launch-tf] |

The Maglev post (2023-12-05) puts Maglev's compile speed at "roughly 10x slower than Sparkplug, and 10x faster than TurboFan" ✅[^maglev]. All four tiers, and the Turboshaft phases, are on by default in this build ✅[^lab]. Not on every build: `--v8-options` prints `--no-maglev` on V8 12.4 (Node.js 22.23.4), and `--no-turbofan` on the emulated linux x64 build of Node.js 24.22.1 (the same V8 as the baseline; there even `%OptimizeFunctionOnNextCall` left functions without TurboFan code, and `--turbofan` turned it back on; a Node.js 24.22.3 build with pointer compression, emulated the same way, also starts with `--no-turbofan`; the cause is not isolated: the emulation is one candidate, as native x64 was not run) ✅[^lab-matrix].

**What triggers tier-up in 13.6.** V8 gives each function a budget. The budget is a flag value times the function's bytecode length: `invocation_count_for_maglev * bytecode_length` for Maglev and `invocation_count_for_turbofan * bytecode_length` for TurboFan ✅[^tiering]. The defaults in this build are 400 and 3000, and 8 for allocating the feedback vector; each is the default that `node --v8-options` prints for the flag named above ✅[^lab]. The 400, 3000 and 61440 were the same on all six builds of the matrix ✅[^lab-matrix]. Sparkplug has no number of its own: the tiering code tests whether the function already has a feedback vector and can be compiled to baseline code, and the budget for that first step is the feedback-allocation budget ✅[^tiering]. A function whose bytecode is longer than `--max-optimized-bytecode-size` (61440 bytes here) gets no TurboFan code: the source returns a huge budget for it and rejects it in `ShouldOptimize` ✅[^tiering]. In the lab (`toobig.mjs`, below), a function of 3 250 statements (60 988 bytes of bytecode) was TurboFan code after forced optimization and one of 3 400 statements (63 838 bytes) was not, until the flag was raised to 200 000 ✅[^lab]. Measured in Chrome 158.0.8127.89 (V8 15.8, a page variant of the script, §6.4): forced optimization gave TurboFan code up to 6 000 statements and not at 6 400; the bytecode length and the flag's value cannot be read in a page ✅[^lab-matrix]. When an inline cache changes state, V8 raises the budget to `--minimum-invocations-after-ic-update` (500) times the bytecode length (capped), only if that is larger than the current budget, so optimization waits ✅[^tiering] ✅[^lab].

<details><summary>Script <code>toobig.mjs</code>: a function over <code>--max-optimized-bytecode-size</code></summary>

```js
// Run: node --allow-natives-syntax toobig.mjs   (a function over --max-optimized-bytecode-size: TurboFan, forced)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2]) {
  const k = Number(process.argv[2]);
  const f = new Function('a', 'let t = a;' + 't = (t * 3 + 1) | 0;'.repeat(k) + 'return t;');
  %PrepareFunctionForOptimization(f); f(1); f(2); %OptimizeFunctionOnNextCall(f); f(3);
  console.log(`TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
} else {
  for (const flags of [[], ['--max-optimized-bytecode-size=200000']]) for (const k of [3100, 3200, 3250, 3400]) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--print-bytecode', ...flags, fileURLToPath(import.meta.url), String(k)], { encoding: 'utf8', maxBuffer: 1 << 29 });
    const lens = [...r.stdout.matchAll(/Bytecode length: (\d+)/g)].map((m) => Number(m[1]));
    console.log(`${(flags[0] ?? '(default)').padEnd(40)} ${k} statements, bytecode ${Math.max(...lens)}: ${r.stdout.match(/TurboFan=(true|false)/)?.[0]}`);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax toobig.mjs`

```text
(default)                                3100 statements, bytecode 58138: TurboFan=true
(default)                                3200 statements, bytecode 60038: TurboFan=true
(default)                                3250 statements, bytecode 60988: TurboFan=true
(default)                                3400 statements, bytecode 63838: TurboFan=false
--max-optimized-bytecode-size=200000     3100 statements, bytecode 58138: TurboFan=true
--max-optimized-bytecode-size=200000     3200 statements, bytecode 60038: TurboFan=true
--max-optimized-bytecode-size=200000     3250 statements, bytecode 60988: TurboFan=true
--max-optimized-bytecode-size=200000     3400 statements, bytecode 63838: TurboFan=true
```
</details>

<details><summary>Script <code>flags.mjs</code>: the tiering flags and their defaults in this build</summary>

```js
// Run: node flags.mjs   (prints the defaults of the tiering flags in this build, from `node --v8-options`)
import { spawnSync } from 'node:child_process';
const text = spawnSync(process.execPath, ['--v8-options'], { encoding: 'utf8' }).stdout;
const names = ['sparkplug', 'maglev', 'turbofan', 'turboshaft', 'concurrent-recompilation', 'concurrent-sparkplug',
  'baseline-batch-compilation', 'lazy-feedback-allocation', 'invocation-count-for-feedback-allocation',
  'invocation-count-for-maglev', 'invocation-count-for-turbofan', 'minimum-invocations-after-ic-update',
  'max-optimized-bytecode-size', 'use-osr', 'maglev-osr', 'osr-from-maglev', 'invocation-count-for-osr',
  'invocation-count-for-maglev-osr', 'max-valid-polymorphic-map-count', 'turbo-inlining', 'maglev-inlining',
  'polymorphic-inlining', 'max-inlined-bytecode-size', 'max-inlined-bytecode-size-small',
  'max-inlined-bytecode-size-cumulative', 'max-maglev-inlined-bytecode-size', 'turbo-inline-array-builtins',
  'turbo-escape', 'maglev-escape-analysis'];
for (const n of names) {
  const m = text.match(new RegExp(`\\n  --${n} \\(.*\\)\\r?\\n\\s+type: \\w+  default: (\\S+)`));
  console.log(m ? m[1] : `--${n}: not found`);
}
for (const n of ['max-deopt-count', 'trace-ic', 'log-ic', 'trace-deopt', 'trace-opt', 'trace-osr', 'trace-turbo-inlining'])
  console.log(`--${n} exists: ${text.includes(`\n  --${n} (`)}`);
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node flags.mjs`

```text
--sparkplug
--maglev
--turbofan
--turboshaft
--concurrent-recompilation
--concurrent-sparkplug
--baseline-batch-compilation
--lazy-feedback-allocation
--invocation-count-for-feedback-allocation=8
--invocation-count-for-maglev=400
--invocation-count-for-turbofan=3000
--minimum-invocations-after-ic-update=500
--max-optimized-bytecode-size=61440
--use-osr
--maglev-osr
--no-osr-from-maglev
--invocation-count-for-osr=500
--invocation-count-for-maglev-osr=100
--max-valid-polymorphic-map-count=4
--turbo-inlining
--maglev-inlining
--polymorphic-inlining
--max-inlined-bytecode-size=460
--max-inlined-bytecode-size-small=27
--max-inlined-bytecode-size-cumulative=920
--max-maglev-inlined-bytecode-size=460
--turbo-inline-array-builtins
--turbo-escape
--maglev-escape-analysis
--max-deopt-count exists: false
--trace-ic exists: false
--log-ic exists: true
--trace-deopt exists: true
--trace-opt exists: true
--trace-osr exists: true
--trace-turbo-inlining exists: true
```
</details>

The names say "invocation count", but the lab shows that a function with a loop reaches them in fewer calls. `sum` runs an 8-step loop per call. With `--single-threaded`, it reached Sparkplug at call 28, Maglev at call 70 and TurboFan at call 1957, not at 400 and 3000 calls ✅[^lab]. Those call numbers are for V8 13.6. On V8 14.1 (Node.js 25.7.0) TurboFan came at call 3090; in Electron 43 (V8 15.0) Sparkplug came at call 21 and TurboFan at call 3091. The Sparkplug call is not a property of the version: Deno 2.9.8 (V8 15.0) gave call 2, Electron 38.8.6 (V8 14.0) call 10, and the same script with its `import` line replaced, on the baseline's Node.js, call 29; with `--no-baseline-batch-compilation` all of them, Chrome 158 included, gave call 2. So the call depends on when Sparkplug compiles its batch of waiting functions, which other code in the process changes (an inference from these runs) ✅[^lab-matrix]. In Chrome 158.0.8127.89 (V8 15.8, headless page) `sum` went from Ignition to Maglev at call 70 with no Sparkplug step, and reached no TurboFan code in 20 000 calls unless V8's efficiency mode was switched off (`--no-efficiency-mode`: TurboFan at call 3091) ✅[^lab-matrix]; on V8 12.4 (Node.js 22.23.4), where Maglev is off, the function went from Ignition to TurboFan at call 403 and showed no Sparkplug step ✅[^lab-matrix]. This fits a budget that the running bytecode, loop iterations included, uses up (an inference from the source and the lab, not stated in the source). A function without a loop needs more calls, not fewer: in the check `natural.mjs` (§3.8; `--single-threaded`, inlining switched off, 40 000 calls) a loop-free `function plain(a) { return a < 0 ? 0 : a; }` first had TurboFan code at call 11 321, and a function with a 20-step loop at call 938 ✅[^lab]. The order held on the other builds, with other numbers: 17 866 and 1 485 on V8 14.1 and 15.0, 3 011 and 182 on V8 12.4 ✅[^lab-matrix]. Measured in Chrome 158.0.8127.89 (V8 15.8, headless page, a page variant): 17 866 and 1 485 with `--no-efficiency-mode`; with Chrome's default flags the loop function stayed Maglev code after 40 000 calls in both runs of 2026-11-27, and reached TurboFan at call 1 485 in all five re-runs of 2026-11-28: V8's efficiency mode came in a different set of functions each time (§6.2, §6.4) ✅[^lab-matrix]. So "400 and 3000" are budget factors, not call counts. Without Maglev, TurboFan took over at call 403 for `sum`. With the default flags, compilation runs on background threads, and the call at which each tier appears changed from run to run: the last line of the output below differs between runs ✅[^lab].

<details><summary>Script <code>tierup.mjs</code>: natural tier-up, without <code>%Optimize…</code> calls</summary>

```js
// Run: node --allow-natives-syntax tierup.mjs   (re-runs itself; natural tier-up, no %Optimize... calls)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'child') {
  const tier = (s) => s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : s & 32768 ? 'Sparkplug' : s & 128 ? 'Ignition' : 'none';
  function sum(arr) { let t = 0; for (let i = 0; i < arr.length; i++) t += arr[i]; return t; }
  const data = [1, 2, 3, 4, 5, 6, 7, 8];
  let last = '';
  const seen = [];
  for (let call = 1; call <= 20000; call++) {
    sum(data);
    const now = tier(%GetOptimizationStatus(sum));
    if (now !== last) { seen.push(process.argv[3] === 'order' ? now : `call ${call}: ${now}`); last = now; }
  }
  console.log(seen.join(' -> '));
} else {
  const run = (flags, mode) => spawnSync(process.execPath, ['--allow-natives-syntax', ...flags,
    fileURLToPath(import.meta.url), 'child', mode], { encoding: 'utf8' }).stdout.trim();
  console.log('--single-threaded:            ', run(['--single-threaded'], 'calls'));
  console.log('--single-threaded --no-maglev:', run(['--single-threaded', '--no-maglev'], 'calls'));
  console.log('--single-threaded --no-maglev --no-turbofan:', run(['--single-threaded', '--no-maglev', '--no-turbofan'], 'calls'));
  console.log('default flags (order only):   ', run([], 'order'));
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax tierup.mjs`. The first three lines repeated in every run; the last line is one run's (others printed `Ignition -> Maglev -> TurboFan` and `Ignition -> none -> Sparkplug -> Maglev`).

```text
--single-threaded:             call 1: Ignition -> call 28: Sparkplug -> call 70: Maglev -> call 1957: TurboFan
--single-threaded --no-maglev: call 1: Ignition -> call 28: Sparkplug -> call 403: TurboFan
--single-threaded --no-maglev --no-turbofan: call 1: Ignition -> call 28: Sparkplug
default flags (order only):    Ignition -> Sparkplug -> Maglev -> TurboFan
```
</details>

**Sparkplug is batched.** The tiering code queues a function for Sparkplug with `baseline_batch_compiler()->EnqueueFunction(function)` when `--baseline-batch-compilation` is on ✅[^tiering]. A separate comment in the same file, in the code that reacts to inline-cache changes, says that tier-up is not delayed for a function that has not yet reached baseline, because "baseline code is feedback independent" ✅[^tiering]. So Sparkplug code can arrive after Maglev code, or not be seen at all in a short run ✅[^lab] (the default-flags line above).

### 2.3 Feedback vectors and type feedback

A feedback vector holds, for each operation of a function, what it has seen: the maps at a property access, the types at an addition, the target at a call ✅[^v8-lite]. Maglev "will look at runtime feedback metadata collected during unoptimized execution" ✅[^maglev]; TurboFan's inlining step requires the callee's feedback vector (§3.5) ✅[^inl-heur]. V8 allocates it lazily. The post of 2019-09-12 says "we lazily allocate feedback vectors after the function has executed a certain amount of bytecode" and gives "(currently 1KB)" ✅[^v8-lite]. In 13.6 the rule is a budget of `bytecode_length * invocation_count_for_feedback_allocation` ✅[^tiering], with the flag at 8 (the default printed by `node --v8-options`, whose help text reads "invocation count required for allocating feedback vectors") ✅[^lab]. Because each call uses up about the function's bytecode length, the budget works out to about 8 calls whatever the length. The check `fv.mjs` below found the first call count at which `%DebugPrint` no longer says "No feedback vector": 9 calls for a one-line function and for a 60-statement function, and 2 calls for a function with an 8-step loop; with the flag set to 2 the numbers were 3, 3 and 1, and with 40 they were 41, 41 and 6 ✅[^lab]. This holds for these three function bodies on this build, with `--allow-natives-syntax`; the exact "+1" was not explained. The lab sees the effect in two more places:
- the first entry for a store site in the IC log is `X -> X`, where `X` means "no feedback" ✅[^lab] ✅[^ic-cc] (§3.1);
- forcing TurboFan after only 2 warm-up calls leaves the callee without a feedback vector, and TurboFan prints `Cannot consider … for inlining (no feedback vector)`; after 20 warm-up calls the same callee is inlined ✅[^lab] ✅[^inl-heur]. The scripts in §3 therefore warm up with 20 to 50 calls.

<details><summary>Script <code>fv.mjs</code>: calls until a feedback vector exists</summary>

```js
// Run: node --allow-natives-syntax fv.mjs   (after how many calls does a feedback vector exist? binary search over child runs)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const src = { short: 'return a + 1;', long: 'let t = a;' + 't = (t * 3 + 1) | 0;'.repeat(60) + 'return t;',
  loop8: 'let t = 0; for (let i = 0; i < 8; i++) t += i; return t + a;' };
if (process.argv[2]) {
  const [name, n] = process.argv.slice(2);
  const f = new Function('a', src[name]);
  for (let i = 0; i < Number(n); i++) f(1);
  %DebugPrint(f);
} else {
  const has = (flags, name, n) => !/No feedback vector/.test(spawnSync(process.execPath, ['--allow-natives-syntax', ...flags,
    fileURLToPath(import.meta.url), name, String(n)], { encoding: 'utf8' }).stdout.match(/feedback vector: .*/)?.[0] ?? 'No feedback vector');
  for (const flags of [[], ['--invocation-count-for-feedback-allocation=2'], ['--invocation-count-for-feedback-allocation=40']]) {
    const row = [];
    for (const name of Object.keys(src)) {
      let lo = 1, hi = 400;                        // smallest n with a feedback vector
      while (lo < hi) { const mid = (lo + hi) >> 1; if (has(flags, name, mid)) hi = mid; else lo = mid + 1; }
      row.push(`${name}: ${lo}`);
    }
    console.log(`${(flags.join(' ') || '(default, flag = 8)').padEnd(46)} calls until a feedback vector exists -> ${row.join(', ')}`);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax fv.mjs`. The script runs a binary search over child processes; its output repeated on two runs.

```text
(default, flag = 8)                            calls until a feedback vector exists -> short: 9, long: 9, loop8: 2
--invocation-count-for-feedback-allocation=2   calls until a feedback vector exists -> short: 3, long: 3, loop8: 1
--invocation-count-for-feedback-allocation=40  calls until a feedback vector exists -> short: 41, long: 41, loop8: 6
```
</details>

<details><summary>Script <code>feedback.mjs</code>: inlining needs the callee's feedback vector</summary>

```js
// Run: node --allow-natives-syntax feedback.mjs   (re-runs itself with --trace-turbo-inlining)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const warmups = Number(process.argv[2]);
if (warmups) {
  function addOne(a) { return a + 1; }
  function caller(x) { return addOne(x) * 2; }
  %PrepareFunctionForOptimization(caller);
  for (let i = 0; i < warmups; i++) caller(i);
  %OptimizeFunctionOnNextCall(caller); caller(1);
} else {
  for (const n of ['2', '20']) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining',
      fileURLToPath(import.meta.url), n], { encoding: 'utf8' });
    console.log(`--- ${n} warm-up calls before %OptimizeFunctionOnNextCall`);
    console.log(r.stdout.trim().split(/\r?\n/).map((l) => l.replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) \{(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '{').replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '')).join('\n'));
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax feedback.mjs`

```text
--- 2 warm-up calls before %OptimizeFunctionOnNextCall
Cannot consider {<FeedbackCell[one closure]>} for inlining (no feedback vector)
--- 20 warm-up calls before %OptimizeFunctionOnNextCall
Considering {<SharedFunctionInfo addOne>} for inlining with {<FeedbackVector[1]>}
Inlining small function(s) at call site #18:JSCall
Inlining {<SharedFunctionInfo addOne>} into {<SharedFunctionInfo caller>}
```
</details>

## 3. How it works

### 3.1 Inline caches and their states

The shapes and maps themselves are explained in `js-runtime/v8-hidden-classes.md`; this section shows the states in this build. Each property load, store and call site has a slot in the feedback vector, and V8 logs its state with `--log-ic`. This build has no `--trace-ic` flag ✅[^lab]. The log writes each state as one character ✅[^ic-cc]:

| Mark | State | Meaning |
|---|---|---|
| `X` | NO_FEEDBACK | No feedback vector yet |
| `0` | UNINITIALIZED | Never executed |
| `1` | MONOMORPHIC | One map seen |
| `^` | RECOMPUTE_HANDLER | Same map, new handler needed |
| `P` | POLYMORPHIC | 2 to 4 maps |
| `N` | MEGAMORPHIC | More maps than the limit: a generic, slower lookup |
| `D` | MEGADOM | A DOM-specific megamorphic state |
| `G` | GENERIC | A generic keyed access |

A site goes megamorphic when the number of valid maps reaches `--max-valid-polymorphic-map-count` ✅[^ic-cc], which is 4 here ✅[^lab]. The lab feeds six objects of different maps to one load (`o.x`) and one store (`o.y = v`). Both sites go `0 -> 1` on the first map, `1 -> P` on the second, stay `P` for the third and fourth, and go `P -> N` on the fifth ✅[^lab]. After `N` the site does not come back.

<details><summary>Script <code>ic.mjs</code>: IC states of one load and one store site</summary>

```js
// Run: node ic.mjs   (re-runs itself with --log-ic and prints the state changes of the sites below)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
if (process.argv[2] === 'child') {
  function getX(o) { return o.x; }        // line 5: a property load
  function setY(o, v) { o.y = v; }        // line 6: a property store (y already exists)
  const shapes = [];
  for (let k = 0; k < 6; k++) { const o = {}; o['p' + k] = 0; o.x = k; o.y = 0; shapes.push(o); }
  for (let i = 0; i < 12; i++) { getX(shapes[0]); setY(shapes[0], i); } // warm-up: one shape
  for (const o of shapes) { console.log(`feeding shape ${shapes.indexOf(o) + 1}`); getX(o); setY(o, 1); }
} else {
  const log = join(tmpdir(), 'ic-lab.log');
  const r = spawnSync(process.execPath, ['--log-ic', `--logfile=${log}`, '--no-logfile-per-isolate',
    fileURLToPath(import.meta.url), 'child'], { encoding: 'utf8' });
  console.log('child stdout:', r.stdout.trim().split(/\r?\n/).join(' / '));
  // Columns of an IC line: kind, pc, time, line, column, old state, new state, map, key, ...
  for (const l of readFileSync(log, 'utf8').split('\n')) {
    const f = l.split(',');
    if (/IC$/.test(f[0]) && (f[3] === '5' || f[3] === '6') && (f[8] === 'x' || f[8] === 'y'))
      console.log(`${f[0].padEnd(8)} line ${f[3]} key ${f[8]}: ${f[5]} -> ${f[6]}`);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node ic.mjs`

```text
child stdout: feeding shape 1 / feeding shape 2 / feeding shape 3 / feeding shape 4 / feeding shape 5 / feeding shape 6
StoreIC  line 6 key y: X -> X
LoadIC   line 5 key x: 0 -> 1
StoreIC  line 6 key y: 0 -> 1
LoadIC   line 5 key x: 1 -> P
StoreIC  line 6 key y: 1 -> P
LoadIC   line 5 key x: P -> P
StoreIC  line 6 key y: P -> P
LoadIC   line 5 key x: P -> P
StoreIC  line 6 key y: P -> P
LoadIC   line 5 key x: P -> N
StoreIC  line 6 key y: P -> N
LoadIC   line 5 key x: N -> N
StoreIC  line 6 key y: N -> N
```
</details>

**What keeps an IC monomorphic:** objects that reach one site are built the same way, with the same properties in the same order (`js-runtime/v8-hidden-classes.md`). **What defeats it:** a function that takes objects from many factories, such as a generic `getId(entity)` used for users, orders and invoices built differently. Five or more maps at that site in this build give `N` ✅[^lab].

### 3.2 Speculative optimization and deoptimization

Maglev and TurboFan compile for what the feedback says, and put a check before each guess. When a check fails, the code deoptimizes: V8 rebuilds an interpreter frame for the same function at the same bytecode offset, and runs on in Ignition ✅[^maglev] ✅[^lab]. The `--trace-deopt-verbose` output shows this step as `translating interpreted frame getX => bytecode_offset=0` ✅[^lab]. Then feedback includes the new case, and the function can be optimized again.

<details><summary>Script <code>deoptframe.mjs</code>: a deopt rebuilds an interpreter frame</summary>

```js
// Run: node --allow-natives-syntax deoptframe.mjs   (re-runs itself with --trace-deopt-verbose)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'child') {
  function getX(o) { return o.x; }
  %PrepareFunctionForOptimization(getX);
  getX({ x: 1 }); getX({ x: 2 });
  %OptimizeFunctionOnNextCall(getX); getX({ x: 3 });
  getX({ y: 0, x: 4 });                       // another shape: the TurboFan code deopts here
} else {
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-deopt-verbose',
    fileURLToPath(import.meta.url), 'child'], { encoding: 'utf8' });
  for (const l of r.stdout.split(/\r?\n/))
    if (/\[bailout \(|reading input frame|translating interpreted frame|bailout end/.test(l))
      console.log(l.trim().replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '').replace(/ \(sfi = (?:0x[0-9a-f]+|[0-9A-F]{16})\)/g, '')
        .replace(/, FP to SP delta.*\]$/, ']').replace(/took [0-9.]+ ms/, 'took … ms').replace(/; inputs:$/, ''));
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax deoptframe.mjs`

```text
[bailout (kind: deopt-eager, reason: wrong map): begin. deoptimizing <JSFunction getX>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 0, deopt exit 1]
reading input frame getX => bytecode_offset=0, args=2, height=0, retval=0(#0)
translating interpreted frame getX => bytecode_offset=0, variable_frame_size=16, frame_size=96
[bailout end. took … ms]
```
</details>

The script below forces TurboFan on six small functions, then calls each with a value the code was not compiled for. Each case printed a different reason ✅[^lab]. The reason strings are V8's own, from `deoptimize-reason.h` ✅[^deopt-reason]. The `deoptimize at <file:line:column>` line points at the operation whose check failed; the comment in the script marks the call that sent the unexpected value.

| Case | Line that fails (`deoptimize at`) | Call that causes it | Reason printed | Kind |
|---|---|---|---|---|
| `wrongMap` | 5:33, `o.x` | line 9, `getX({ y: 0, x: 4 })`: a new shape | `wrong map` | eager |
| `smiOverflow` | 12:32, `a + 1` | line 16, `inc(2 ** 31 - 1)`: the sum leaves the small-integer range | `overflow`; with pointer compression on (Electron 43 with V8 15.0, and Node.js 24.22.3 with V8 13.6) `not a Smi`, because 2 ** 31 − 1 is not a small integer there ✅[^lab-matrix] | eager |
| `outOfBounds` | 19:33, `a[i]` | line 24, `at(arr, 3)` on a 3-item array | `out of bounds` | eager |
| `noFeedback` | 27:49, `o.y` | line 31, `pick(…, true)`: a branch that never ran before optimization | `Insufficient type feedback for generic named access` | eager |
| `notASmi` | 34:33, `n >> 1` | line 38, `half(7.5)` where only small integers were seen | `not a Smi` | eager |
| `wrongCallTarget` | 41:31, `fn()` | line 46, `run(b)` after only `a` was seen | `wrong call target` | eager |
| `lazy` | (no location printed) | line 58, `callM(o, change)`: `change` replaces `P.prototype.m` while `callM` runs | `(unknown)`, after `marking dependent code … reason: dependent field type constness changed` (on V8 12.4: `reason: code dependencies` ✅[^lab-matrix]) | lazy |

<details><summary>Script <code>deopt.mjs</code>: seven deoptimizations and their reasons</summary>

```js
// Run: node --allow-natives-syntax deopt.mjs   (it re-runs itself once per case with --allow-natives-syntax --trace-deopt-verbose)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const cases = {
  wrongMap() {
    function getX(o) { return o.x; }
    %PrepareFunctionForOptimization(getX);
    getX({ x: 1 }); getX({ x: 2 });
    %OptimizeFunctionOnNextCall(getX); getX({ x: 3 });
    getX({ y: 0, x: 4 });                 // another shape: y then x
  },
  smiOverflow() {
    function inc(a) { return a + 1; }
    %PrepareFunctionForOptimization(inc);
    inc(1); inc(2);
    %OptimizeFunctionOnNextCall(inc); inc(3);
    inc(2 ** 31 - 1);                     // largest small integer in this build; +1 leaves the range
  },
  outOfBounds() {
    function at(a, i) { return a[i]; }
    const arr = [10, 20, 30];
    %PrepareFunctionForOptimization(at);
    at(arr, 0); at(arr, 1);
    %OptimizeFunctionOnNextCall(at); at(arr, 2);
    at(arr, 3);                           // one past the end
  },
  noFeedback() {
    function pick(o, useY) { if (useY) return o.y; return o.x; }
    %PrepareFunctionForOptimization(pick);
    pick({ x: 1, y: 2 }, false); pick({ x: 1, y: 2 }, false);
    %OptimizeFunctionOnNextCall(pick); pick({ x: 1, y: 2 }, false);
    pick({ x: 1, y: 2 }, true);           // the o.y branch never ran before
  },
  notASmi() {
    function half(n) { return n >> 1; }
    %PrepareFunctionForOptimization(half);
    half(8); half(10);
    %OptimizeFunctionOnNextCall(half); half(12);
    half(7.5);                            // a double where only small integers were seen
  },
  wrongCallTarget() {
    function run(fn) { return fn(); }
    const a = () => 1, b = () => 2;
    %PrepareFunctionForOptimization(run);
    run(a); run(a);
    %OptimizeFunctionOnNextCall(run); run(a);
    run(b);                               // a different function at the same call site
  },
  lazy() {
    class P { m() { return 1; } }
    function change() { P.prototype.m = function () { return 2; }; }
    function callM(o, f) { const r = o.m(); f(); return r + o.m(); }
    const o = new P();
    %PrepareFunctionForOptimization(callM);
    callM(o, () => {}); callM(o, () => {});
    %OptimizeFunctionOnNextCall(callM); callM(o, () => {});
    callM(o, change);                     // change() replaces P.prototype.m while callM is running
  },
};
const name = process.argv[2];
if (name) { cases[name](); }
else {
  for (const c of Object.keys(cases)) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-deopt-verbose',
      fileURLToPath(import.meta.url), c], { encoding: 'utf8' });
    const lines = r.stdout.split(/\r?\n/).filter((l) => /\[bailout \(|deoptimize at|marking dependent/.test(l))
      .map((l) => l.trim().replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '').replace(/ \(sfi = (?:0x[0-9a-f]+|[0-9A-F]{16})\)/g, '')
        .replace(/, FP to SP delta.*\]$/, ']').replace(/file:\/\/\S*\//, ''));
    console.log(`--- ${c}\n${lines.join('\n')}`);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax deopt.mjs`. The script removes addresses and stack offsets from the trace, so its output repeats from run to run.

```text
--- wrongMap
[bailout (kind: deopt-eager, reason: wrong map): begin. deoptimizing <JSFunction getX>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 0, deopt exit 1]
;;; deoptimize at <deopt.mjs:5:33>
--- smiOverflow
[bailout (kind: deopt-eager, reason: overflow): begin. deoptimizing <JSFunction inc>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 2, deopt exit 1]
;;; deoptimize at <deopt.mjs:12:32>
--- outOfBounds
[bailout (kind: deopt-eager, reason: out of bounds): begin. deoptimizing <JSFunction at>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 2, deopt exit 2]
;;; deoptimize at <deopt.mjs:19:33>
--- noFeedback
[bailout (kind: deopt-eager, reason: Insufficient type feedback for generic named access): begin. deoptimizing <JSFunction pick>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 4, deopt exit 0]
;;; deoptimize at <deopt.mjs:27:49>
--- notASmi
[bailout (kind: deopt-eager, reason: not a Smi): begin. deoptimizing <JSFunction half>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 2, deopt exit 0]
;;; deoptimize at <deopt.mjs:34:33>
--- wrongCallTarget
[bailout (kind: deopt-eager, reason: wrong call target): begin. deoptimizing <JSFunction run>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 0, deopt exit 0]
;;; deoptimize at <deopt.mjs:41:31>
--- lazy
[marking dependent code <Code TURBOFAN_JS> (<SharedFunctionInfo callM>) (opt id 0) for deoptimization, reason: dependent field type constness changed]
[bailout (kind: deopt-lazy, reason: (unknown)): begin. deoptimizing <JSFunction callM>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 10, deopt exit 7]
```
</details>

The `smiOverflow` case uses 2 ** 31 − 1 because that is the largest small integer in this build: `%IsSmi(2 ** 31 - 1)` is `true` and `%IsSmi(2 ** 31)` is `false` ✅[^lab]. The same on V8 12.4 and 14.1. With pointer compression on, the largest small integer is 2 ** 30 − 1. This was seen in Electron 43 (V8 15.0) and in a Node.js 24.22.3 build with pointer compression (V8 13.6, sandbox off); Node.js 24.22.1 without it, on the same emulated x64, gave the baseline result, so pointer compression is the cause ✅[^lab-matrix]. On those two builds the case changes: `inc(2 ** 31 - 1)` deopts with `not a Smi`, because its argument is already a heap number, and `inc(2 ** 30 - 1)` does not deopt at all: the result, 2 ** 30, comes back as a heap number (`%IsSmi` false) and `inc` stays TurboFan code ✅[^lab-matrix]. So on that build the `overflow` deopt was not seen at the small-integer limit. Why this build has 32-bit small integers (a sign and 31 value bits, because pointer compression is off) is covered in `js-runtime/v8-object-and-value-representation-deep-dive.md`.

<details><summary>Script <code>smi.mjs</code>: the small-integer range of this build</summary>

```js
console.log('2**30-1 Smi:', %IsSmi(2 ** 30 - 1), '2**30 Smi:', %IsSmi(2 ** 30), '2**31-1 Smi:', %IsSmi(2 ** 31 - 1), '2**31 Smi:', %IsSmi(2 ** 31));
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax smi.mjs`

```text
2**30-1 Smi: true 2**30 Smi: true 2**31-1 Smi: true 2**31 Smi: false
```
</details>

**Eager and lazy.** An eager deopt happens at a failed check inside the optimized code, as in the first six cases. A lazy deopt starts outside it: other code breaks an assumption the optimized code depends on, here that `P.prototype.m` stays the same function. V8 marks the code for deoptimization at once (`marking dependent code`), and `callM` leaves it when control comes back into its frame (`kind: deopt-lazy`) ✅[^lab]. Functions not on the stack are unlinked on their next call: since the post of 2017-10-04, "V8 postpones it for the next invocation of such functions" ✅[^lazy-unlink].

**What keeps optimized code valid:** run the hot code during warm-up with the same kinds of values it will see later. Keep numbers in one representation (integers stay integers, or doubles from the start). Keep reads inside the array. Do not change prototypes or methods after start-up. **What defeats it:** counters that grow past 2 ** 31 − 1 in code compiled for small integers (with pointer compression off; in Electron 43 and in a Node.js 24 build with it on, a value already past 2 ** 30 − 1 deopted with `not a Smi` ✅[^lab-matrix]); a rare branch that first runs after optimization; replacing a method on a class prototype while the program runs.

### 3.3 Deoptimization loops, and how V8 limits them

A deopt loop would be optimize, deopt, optimize, deopt, without end. This build has no `--max-deopt-count` flag ✅[^lab], and the tiering code (`tiering-manager.cc`) contains no deoptimization counter such as `deopt_count` or `max_deopt` ✅[^tiering]. The limit comes from the feedback: each deopt adds the new case, and the IC states only move one way, towards megamorphic (§3.1). The lab (`--single-threaded`, so that compile timing does not vary) calls `getX` 20 000 times with 1 shape, then 2, up to 8 shapes. It deopted once (`wrong map`) for each new shape from 2 to 5. Each time it was compiled again by Maglev and then TurboFan. From the 6th shape on there were no more deopts and no more compiles, because the load had become megamorphic and the optimized code uses the generic path ✅[^lab]. The deopts were the same on every build of the matrix, but the recompiles were not: on V8 14.1 and 15.0 each phase from 1 to 5 ended in Maglev code, and TurboFan code came only in phase 6; on V8 12.4 (Maglev off) each recompile went straight to TurboFan ✅[^lab-matrix]. A variation (`deoptloop-var.mjs`, below) ran 24 combinations: four site kinds (a named load, a named store, two loads in one function, a method call), three ways of making the shapes (a different first property, the same five properties added in different orders, eight different classes) and two phase lengths (20 000 and 3 000 calls). All 24 deopted once in each of phases 2 to 5 and never in phases 6 to 8 ✅[^lab]. The same on V8 14.1 and 15.0. On V8 12.4 the twelve runs with 3 000 calls per phase had no deopt in phase 2 (one in each of phases 3 to 5), and none after phase 5 ✅[^lab-matrix]. With the default flags (background compilation; the same script with `'--single-threaded', ` deleted from its `spawnSync` call), two runs of the 24 combinations gave 43 of 48 with that same pattern; the other five had a second deopt in one or two of phases 2 to 5, and none had a deopt in phases 6 to 8 ✅[^lab]. So "one deopt per new shape, none after the fifth" holds for these site kinds with `--single-threaded`, and with the default flags the count in each phase can be one higher.

<details><summary>Script <code>deoptloop.mjs</code>: deopts per new shape</summary>

```js
// Run: node deoptloop.mjs   (re-runs itself with --single-threaded --trace-opt --trace-deopt)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'child') {
  function getX(o) { return o.x; }
  // Phase k feeds objects of k different shapes, 20 000 calls per phase.
  const shapes = [];
  for (let k = 0; k < 8; k++) { const o = {}; o['p' + k] = 0; o.x = k; shapes.push(o); }
  let s = 0;
  for (let k = 1; k <= 8; k++) {
    console.log(`phase ${k}: ${k} shape(s)`);
    for (let i = 0; i < 20000; i++) s += getX(shapes[i % k]);
  }
} else {
  const r = spawnSync(process.execPath, ['--single-threaded', '--trace-opt', '--trace-deopt',
    fileURLToPath(import.meta.url), 'child'], { encoding: 'utf8' });
  for (const l of r.stdout.split(/\r?\n/)) {
    if (/^phase/.test(l)) console.log(l);
    else if (/getX/.test(l) && /completed compiling|bailout \(/.test(l))
      console.log('  ' + (l.match(/target (\w+)/)?.[0] ?? l.match(/reason: [^)]*\)/)?.[0].replace(/\)$/, '')));
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node deoptloop.mjs`

```text
phase 1: 1 shape(s)
  target MAGLEV
  target TURBOFAN_JS
phase 2: 2 shape(s)
  reason: wrong map
  target MAGLEV
  target TURBOFAN_JS
phase 3: 3 shape(s)
  reason: wrong map
  target MAGLEV
  target TURBOFAN_JS
phase 4: 4 shape(s)
  reason: wrong map
  target MAGLEV
  target TURBOFAN_JS
phase 5: 5 shape(s)
  reason: wrong map
  target MAGLEV
  target TURBOFAN_JS
phase 6: 6 shape(s)
phase 7: 7 shape(s)
phase 8: 8 shape(s)
```
</details>

<details><summary>Script <code>deoptloop-var.mjs</code>: other site kinds, shape builders and phase lengths</summary>

```js
// Run: node deoptloop-var.mjs   (deopts per phase for other site kinds, shape builders and phase lengths)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const sites = {
  load:      new Function('return function probe(o) { return o.x; }')(),
  store:     new Function('return function probe(o, v) { o.x = v; return v; }')(),
  twoLoads:  new Function('return function probe(o) { return o.x + o.z; }')(),
  methodCall: new Function('return function probe(o) { return o.m(); }')(),
};
if (process.argv[2] === 'child') {
  const [siteName, builder, perPhase] = process.argv.slice(3);
  const probe = sites[siteName];
  const shapes = [];
  for (let k = 0; k < 8; k++) {
    let o;
    if (builder === 'firstKey') { o = {}; o['p' + k] = 0; o.x = k; o.z = 1; o.m = function () { return k; }; }
    else if (builder === 'order') { // same keys, 8 different insertion orders
      const keys = ['x', 'z', 'm', 'a', 'b']; o = {};
      const rot = [...keys.slice(k % 5), ...keys.slice(0, k % 5)]; if (k >= 5) rot.reverse();
      for (const key of rot) o[key] = key === 'm' ? function () { return 1; } : k;
    } else { // classes
      o = new (new Function(`return class C${k} { constructor() { this.x = ${k}; this.z = 1; } m() { return ${k}; } }`)())();
    }
    shapes.push(o);
  }
  let s = 0;
  for (let k = 1; k <= 8; k++) {
    console.log(`phase ${k}`);
    for (let i = 0; i < Number(perPhase); i++) s += probe(shapes[i % k], 1) | 0;
  }
} else {
  for (const site of Object.keys(sites)) for (const builder of ['firstKey', 'order', 'classes']) for (const perPhase of ['20000', '3000']) {
    const r = spawnSync(process.execPath, ['--single-threaded', '--trace-deopt', fileURLToPath(import.meta.url), 'child', site, builder, perPhase], { encoding: 'utf8' });
    const perP = Array(9).fill(0); let ph = 0;
    for (const l of r.stdout.split(/\r?\n/)) {
      const m = l.match(/^phase (\d)/); if (m) { ph = Number(m[1]); continue; }
      if (/bailout \(/.test(l) && /JSFunction probe/.test(l)) perP[ph]++;
    }
    console.log(`${site.padEnd(10)} ${builder.padEnd(8)} ${perPhase.padStart(5)} calls/phase  deopts in phases 1..8: ${perP.slice(1).join(' ')}`);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node deoptloop-var.mjs`. The output repeated on two runs with `--single-threaded`.

```text
load       firstKey 20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
load       firstKey  3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
load       order    20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
load       order     3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
load       classes  20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
load       classes   3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
store      firstKey 20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
store      firstKey  3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
store      order    20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
store      order     3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
store      classes  20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
store      classes   3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
twoLoads   firstKey 20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
twoLoads   firstKey  3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
twoLoads   order    20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
twoLoads   order     3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
twoLoads   classes  20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
twoLoads   classes   3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
methodCall firstKey 20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
methodCall firstKey  3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
methodCall order    20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
methodCall order     3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
methodCall classes  20000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
methodCall classes   3000 calls/phase  deopts in phases 1..8: 0 1 1 1 1 0 0 0
```
</details>

So in these experiments a site that has seen five maps stops deopting on new maps; it uses the generic path on every access (the cost of that path was not timed here). The number of such deopts is bounded by the number of IC states, not by a counter (an inference from the runs and from the absence of a counter in the source). The list of reasons why V8 refuses to optimize a function at all is short: "Function is too big to be optimized", "Function contains a call with too many arguments", "Optimization disabled" and a few internal ones ✅[^bailout-reason].

### 3.4 On-stack replacement for hot loops

A function called once with a long loop never reaches its call-count budget. V8 handles it with OSR: it raises an "OSR urgency" counter on the feedback vector step by step ✅[^tiering], V8 compiles optimized code for the loop, and the running frame jumps into it ✅[^lab]. With 1 000 iterations, `longLoop` was only marked for Maglev. With 5 000 000 iterations it was compiled by Maglev for OSR at bytecode offset 35 and entered (`[OSR - entry. function: longLoop, osr offset: 35]`) ✅[^lab]. No TurboFan OSR followed in that call, although the urgency was raised 284 more times. This build has `--no-osr-from-maglev` by default ✅[^lab], so a loop that entered Maglev through OSR stays in Maglev for that call (an inference from the flag and the trace). On V8 14.1 and 15.0 the trace was the same with 177 repeats instead of 284. On V8 12.4, which has Maglev off and `--osr-from-maglev` on, the 1 000-iteration run marked nothing, and the 5 000 000-iteration run compiled and entered TurboFan OSR code at the same offset 35, with no repeats after it ✅[^lab-matrix].

<details><summary>Script <code>osr.mjs</code>: OSR of a function called once</summary>

```js
// Run: node osr.mjs   (re-runs itself with --single-threaded --trace-osr --trace-opt --trace-deopt)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'child') {
  function longLoop(n) {                       // called once: only OSR can optimize it
    let t = 0;
    for (let i = 0; i < n; i++) t = (t + i * 7) % 1000003;
    return t;
  }
  console.log('result', longLoop(Number(process.argv[3])));
} else {
  for (const n of ['1000', '5000000']) {
    const r = spawnSync(process.execPath, ['--single-threaded', '--trace-osr', '--trace-opt', '--trace-deopt',
      fileURLToPath(import.meta.url), 'child', n], { encoding: 'utf8' });
    console.log(`--- n = ${n}`);
    let prev = '', count = 0;
    const flush = () => { if (prev) console.log(prev + (count > 1 ? `   (x${count})` : '')); };
    for (const l of r.stdout.split(/\r?\n/)) {
      if (!/longLoop|^result/.test(l)) continue;
      const m = l.replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '').replace(/ \(sfi = (?:0x[0-9a-f]+|[0-9A-F]{16})\)/g, '')
        .replace(/ - took .*$/, '').replace(/, old urgency: \d+, new urgency: \d+/, '');
      if (m === prev) count++; else { flush(); prev = m; count = 1; }
    }
    flush();
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node osr.mjs`. The script folds repeated lines into one line with a count.

```text
--- n = 1000
[marking <JSFunction longLoop> for optimization to MAGLEV, ConcurrencyMode::kConcurrent, reason: hot and stable]
result 496491
--- n = 5000000
[marking <JSFunction longLoop> for optimization to MAGLEV, ConcurrencyMode::kConcurrent, reason: hot and stable]
[OSR - setting osr urgency. function: longLoop]
[OSR - compilation started. function: longLoop, osr offset: 35, mode: ConcurrencyMode::kSynchronous]
[compiling method <JSFunction longLoop> (target MAGLEV) OSR, mode: ConcurrencyMode::kSynchronous]
[completed compiling <JSFunction longLoop> (target MAGLEV) OSR
[OSR - available (compilation completed or cache hit). function: longLoop, osr offset: 35, mode: ConcurrencyMode::kSynchronous]
[OSR - entry. function: longLoop, osr offset: 35]
[OSR - setting osr urgency. function: longLoop]   (x284)
result 840
```
</details>

This matters for benchmarks. A function with a `for` or `for…of` loop over one big array, called a few times, runs that loop in OSR code, not in code compiled for the whole function (§4.2; `forEach` and `reduce` have no such loop in the function).

### 3.5 Inlining and its limits

TurboFan inlines a callee when the call site's feedback names a target, the callee has a feedback vector, and its bytecode fits the size limits ✅[^inl-heur] ✅[^lab]:
- **Size, not source length.** The 460 is the default of the V8 flag `--max-inlined-bytecode-size`, printed by `node --v8-options` (script in §2.2) with the help text "maximum size of bytecode for a single inlining" ✅[^lab]; `js-inlining-heuristic.cc` itself only reads the `-small`, `-cumulative` and `-absolute` variants ✅[^inl-heur]. A callee over the limit is rejected, and the trace prints `reason: 5`, which is `kExceedsBytecodeLimit` in the `Inlineability` enum (the sixth entry, counting from 0) ✅[^sfi-h]. The script `inline-var.mjs` below checks the limit on one family of callees (`let t = a;` and *k* statements of `t = (t * 3 + 1) | 0;`, then `return t;`) with the TurboFan trace, after 20 warm-up calls and a forced optimization of the caller: bytecode of 446 and 456 bytes was inlined, 466, 486, 506 and 706 bytes was not (`reason: 5`), and with `--max-inlined-bytecode-size=2000` all of them were inlined ✅[^lab]. The verdicts and the bytecode lengths were the same on V8 12.4, 14.1 and 15.0, but V8 14.1 and 15.0 print the reason as a name, `reason: exceeds bytecode limit`, not `reason: 5` ✅[^lab-matrix]. The same family with a comment of 2 000 characters, one of 20 000 characters, a 5 000-character block comment plus a 5 000-character line comment inside a body, and a 3 000-character variable name all gave callees of 6 to 13 bytes of bytecode that were inlined ✅[^lab]. So the limit is on bytecode, not on source text, for these callees (arithmetic bodies and comments, one call site, TurboFan, this build). Maglev has its own flag, `--max-maglev-inlined-bytecode-size`, also 460 here; no Maglev inlining run was made. Callees up to `--max-inlined-bytecode-size-small` (27 bytes) take the "small function" path ✅[^inl-heur] ✅[^lab]. On V8 12.4, 14.1 and 15.0 the Maglev limit's default is 100, and on V8 15.0 the small-function limit is 30 ✅[^lab-matrix].
- **Budget per caller.** All inlined callees of one optimized function share `--max-inlined-bytecode-size-cumulative` (920 bytes) ✅[^inl-heur] ✅[^lab].
- **Known target.** Two different functions passed to one call site: nothing was inlined. Two closures made by one factory share one function body, and were inlined. A method call `o.m()` on objects of two classes inlined both `m` methods (polymorphic inlining, `--polymorphic-inlining` on by default) ✅[^lab]. V8 14.1 and 15.0 have no `--polymorphic-inlining` flag, and still inlined both methods ✅[^lab-matrix].

<details><summary>Script <code>inline.mjs</code>: what TurboFan inlines</summary>

```js
// Run: node --allow-natives-syntax inline.mjs   (re-runs each case with --trace-turbo-inlining)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const warm = (caller, arg) => {
  %PrepareFunctionForOptimization(caller);
  for (let i = 0; i < 20; i++) caller(arg);
  %OptimizeFunctionOnNextCall(caller); caller(arg);
};
const cases = {
  smallCallee() {
    function addOne(a) { return a + 1; }
    function caller(x) { return addOne(x) * 2; }
    warm(caller, 1);
  },
  longCommentShortBody() {
    // The body is one addition; the comment makes the source text about 2 000 characters long.
    const commented = new Function('a', '/*' + 'x'.repeat(2000) + '*/ return a + 1;');
    function caller(x) { return commented(x) * 2; }
    warm(caller, 1);
  },
  bigBody() {
    // 120 statements of arithmetic: well over 460 bytes of bytecode.
    const big = new Function('a', 'let t = a;' + 't = (t * 3 + 1) | 0;'.repeat(120) + 'return t;');
    function caller(x) { return big(x) * 2; }
    warm(caller, 1);
  },
  twoTargets() {
    const f = (a) => a + 1, g = (a) => a + 2;
    function caller(fn) { return fn(1); }
    %PrepareFunctionForOptimization(caller);
    for (let i = 0; i < 20; i++) { caller(f); caller(g); }
    %OptimizeFunctionOnNextCall(caller); caller(f);
  },
  closuresOfOneFunction() {
    const makeAdder = (n) => (a) => a + n; // every closure shares one function body
    const add1 = makeAdder(1), add2 = makeAdder(2);
    function caller(fn) { return fn(1); }
    %PrepareFunctionForOptimization(caller);
    for (let i = 0; i < 20; i++) { caller(add1); caller(add2); }
    %OptimizeFunctionOnNextCall(caller); caller(add1);
  },
  twoClassesOneMethodName() {
    class A { m() { return 1; } }
    class B { m() { return 2; } }
    function caller(o) { return o.m(); }
    const a = new A(), b = new B();
    %PrepareFunctionForOptimization(caller);
    for (let i = 0; i < 20; i++) { caller(a); caller(b); }
    %OptimizeFunctionOnNextCall(caller); caller(a);
  },
};
const name = process.argv[2];
if (name) cases[name]();
else for (const c of Object.keys(cases)) {
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining',
    fileURLToPath(import.meta.url), c], { encoding: 'utf8' });
  const out = r.stdout.split(/\r?\n/).filter((l) => l && !/SharedFunctionInfo warm>/.test(l))
    .map((l) => l.replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) \{(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '{').replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, ''));
  console.log(`--- ${c}\n${out.join('\n')}`);
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax inline.mjs`. An empty case printed nothing: TurboFan did not consider any target.

```text
--- smallCallee
Considering {<SharedFunctionInfo addOne>} for inlining with {<FeedbackVector[1]>}
Inlining small function(s) at call site #18:JSCall
Inlining {<SharedFunctionInfo addOne>} into {<SharedFunctionInfo caller>}
--- longCommentShortBody
Considering {<SharedFunctionInfo>} for inlining with {<FeedbackVector[1]>}
Inlining small function(s) at call site #27:JSCall
Inlining {<SharedFunctionInfo>} into {<SharedFunctionInfo caller>}
--- bigBody
Cannot consider {<SharedFunctionInfo>} for inlining (reason: 5)
--- twoTargets

--- closuresOfOneFunction
Considering {<SharedFunctionInfo>} for inlining with {<FeedbackVector[1]>}
Inlining small function(s) at call site #18:JSCall
Inlining {<SharedFunctionInfo>} into {<SharedFunctionInfo caller>}
--- twoClassesOneMethodName
Considering {<SharedFunctionInfo m>} for inlining with {<FeedbackVector[0]>}
Considering {<SharedFunctionInfo m>} for inlining with {<FeedbackVector[0]>}
Inlining small function(s) at call site #21:JSCall
Inlining {<SharedFunctionInfo m>} into {<SharedFunctionInfo caller>}
Inlining {<SharedFunctionInfo m>} into {<SharedFunctionInfo caller>}
```
</details>

<details><summary>Script <code>inline-var.mjs</code>: where the 460 comes from, and what a comment does</summary>

```js
// Run: node --allow-natives-syntax inline-var.mjs   (inlining limit: where the 460 comes from, and what a comment does)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const arg = process.argv[2];
const mk = (k) => new Function('a', 'let t = a;' + 't = (t * 3 + 1) | 0;'.repeat(k) + 'return t;');
const bodies = {
  comment2000: () => new Function('a', '/*' + 'x'.repeat(2000) + '*/ return a + 1;'),
  comment20000: () => new Function('a', '/*' + 'x'.repeat(20000) + '*/ return a + 1;'),
  commentInsideBody: () => new Function('a', 'let t = a; /*' + 'x'.repeat(5000) + '*/ t = t + 1; // ' + 'y'.repeat(5000) + '\nreturn t * 2;'),
  longNames: () => new Function('a', 'let ' + 'v'.repeat(3000) + ' = a; return ' + 'v'.repeat(3000) + ' + 1;'),
};
for (const k of [30, 40, 44, 45, 46, 48, 50, 70]) bodies['arith' + k] = () => mk(k);
const run = (callee) => {
  function caller(x) { return callee(x) * 2; }
  %PrepareFunctionForOptimization(caller);
  for (let i = 0; i < 20; i++) caller(1);
  %OptimizeFunctionOnNextCall(caller); caller(1);
};
if (arg) run(bodies[arg]());
else for (const flags of [[], ['--max-inlined-bytecode-size=2000']]) {
  console.log(`--- flags: ${flags.join(' ') || '(default)'}`);
  for (const n of Object.keys(bodies)) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining', '--print-bytecode', ...flags,
      fileURLToPath(import.meta.url), n], { encoding: 'utf8', maxBuffer: 1 << 28 });
    const out = r.stdout.split(/\r?\n/);
    // bytecode length of the callee: the anonymous function made by new Function
    // the callee (made by new Function) is compiled before `run` starts, so its block is the one right before the block of `run`
    const heads = out.map((l, i) => (/\[generated bytecode for function:/.test(l) ? i : -1)).filter((i) => i >= 0);
    const ci = heads.findIndex((i) => /function: run /.test(out[i]));
    const lens = [Number(out[heads[ci - 1] + 1].match(/\d+/)[0])];
    const verdict = out.some((l) => /^Inlining .*into/.test(l)) ? 'inlined' : out.find((l) => /Cannot consider/.test(l))?.match(/reason: \d+/)?.[0] ?? 'not considered';
    console.log(`${n.padEnd(18)} callee bytecode length: ${String(Math.max(0, ...lens)).padStart(5)}  ->  ${verdict}`);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax inline-var.mjs`. The bytecode length is the one `--print-bytecode` prints for the callee; the output repeated on two runs.

```text
--- flags: (default)
comment2000        callee bytecode length:     6  ->  inlined
comment20000       callee bytecode length:     6  ->  inlined
commentInsideBody  callee bytecode length:    13  ->  inlined
longNames          callee bytecode length:     9  ->  inlined
arith30            callee bytecode length:   306  ->  inlined
arith40            callee bytecode length:   406  ->  inlined
arith44            callee bytecode length:   446  ->  inlined
arith45            callee bytecode length:   456  ->  inlined
arith46            callee bytecode length:   466  ->  reason: 5
arith48            callee bytecode length:   486  ->  reason: 5
arith50            callee bytecode length:   506  ->  reason: 5
arith70            callee bytecode length:   706  ->  reason: 5
--- flags: --max-inlined-bytecode-size=2000
comment2000        callee bytecode length:     6  ->  inlined
comment20000       callee bytecode length:     6  ->  inlined
commentInsideBody  callee bytecode length:    13  ->  inlined
longNames          callee bytecode length:     9  ->  inlined
arith30            callee bytecode length:   306  ->  inlined
arith40            callee bytecode length:   406  ->  inlined
arith44            callee bytecode length:   446  ->  inlined
arith45            callee bytecode length:   456  ->  inlined
arith46            callee bytecode length:   466  ->  inlined
arith48            callee bytecode length:   486  ->  inlined
arith50            callee bytecode length:   506  ->  inlined
arith70            callee bytecode length:   706  ->  inlined
```
</details>

**What keeps inlining working:** small helpers called with one target per site, or with closures from one factory. **What defeats it:** a helper whose bytecode is over 460 bytes; a call site that receives many different functions, such as a generic `run(task)` called with unrelated callbacks.

### 3.6 Escape analysis: objects that are never allocated

When TurboFan has inlined enough to see an object's whole life, and the object never leaves the function, it does not allocate it. The V8 source describes the tracked object as one that "represents an allocation site and tracks the Variables associated with its fields" ✅[^escape-h]. If the code later deopts, the object is built at that moment for the interpreter frame. The lab creates 10 million `{ x, y }` objects in an optimized loop. With escape analysis on (the default), the run had 0 scavenges. With `--no-turbo-escape`, or when each object is also stored in an outside array, it had more than 20 ✅[^lab]. Maglev has its own `--maglev-escape-analysis`, also on by default ✅[^lab] (off on V8 12.4 ✅[^lab-matrix]).

<details><summary>Script <code>escape.mjs</code>: allocations removed, or not</summary>

```js
// Run: node --allow-natives-syntax escape.mjs   (re-runs itself with --trace-gc, with and without escape analysis)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'child') {
  function dist(x, y) { const p = { x, y }; return Math.sqrt(p.x * p.x + p.y * p.y); } // p never leaves
  function total(n) { let t = 0; for (let i = 0; i < n; i++) t += dist(i * 0.5, 1.5); return t; }
  const keep = [];
  function leaky(x, y) { const p = { x, y }; keep[0] = p; return p.x + p.y; }             // p is stored outside
  function totalLeaky(n) { let t = 0; for (let i = 0; i < n; i++) t += leaky(i * 0.5, 1.5); return t; }
  const fn = process.argv[3] === 'leaky' ? totalLeaky : total;
  %PrepareFunctionForOptimization(fn); %PrepareFunctionForOptimization(dist); %PrepareFunctionForOptimization(leaky);
  fn(100); fn(100);
  %OptimizeFunctionOnNextCall(fn); fn(100);
  fn(10_000_000);                                     // 10 million objects if nothing removes them
  console.log(`status ${%GetOptimizationStatus(fn) & 64 ? 'TurboFan' : 'not TurboFan'}`);
} else {
  for (const [label, flags, which] of [['escape analysis on (default)', [], 'clean'],
    ['--no-turbo-escape', ['--no-turbo-escape'], 'clean'], ['object stored outside', [], 'leaky']]) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-gc', ...flags,
      fileURLToPath(import.meta.url), 'child', which], { encoding: 'utf8' });
    const scavenges = r.stdout.split(/\r?\n/).filter((l) => /Scavenge/.test(l)).length;
    const status = r.stdout.split(/\r?\n/).find((l) => l.startsWith('status'));
    console.log(`${label.padEnd(30)} ${status}, scavenges: ${scavenges > 20 ? 'more than 20' : scavenges}`);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax escape.mjs`

```text
escape analysis on (default)   status TurboFan, scavenges: 0
--no-turbo-escape              status TurboFan, scavenges: more than 20
object stored outside          status TurboFan, scavenges: more than 20
```
</details>

The inputs are doubles from the first call, so that `p.x * p.x` cannot leave the small-integer range and deopt with `overflow` (§3.2) in the middle of the measurement.

**What keeps it working:** short-lived helper objects (points, ranges, `{ value, done }` pairs) that stay inside one optimized function after inlining. **What defeats it:** storing the object anywhere outside (an array, a field, a closure), or a callee that is not inlined.

### 3.7 Calls: argument counts, rest parameters, `arguments`, bound functions, closures

Calling with fewer arguments assigns `undefined` to the missing parameters; extra arguments are ignored ✅[^adaptor]. Before V8 8.9, V8 handled the mismatch with an extra "arguments adaptor frame"; the post of 2021-02-15 shows the new layout in v8.9 and says removing the frame helps "get rid of almost the entire overhead" ✅[^adaptor]. In the lab (`calls.mjs`: 50 warm-up calls, forced optimization of the calling function, 1 000 further calls, status bit 6 of the caller, which is bit 5 on V8 14.1 and 15.0 ✅[^lab-matrix]), each of these targets was inlined into a TurboFan caller and none deoptimized: fewer arguments, more arguments, rest parameters, `arguments.length` and `arguments[0]`, `arguments` stored in an outside variable, sloppy-mode `arguments` aliasing a reassigned parameter, a bound function, and a closure ✅[^lab].

<details><summary>Script <code>calls.mjs</code>: call shapes and language features at one call site</summary>

```js
// Run: node --allow-natives-syntax calls.mjs   (re-runs each case with --trace-turbo-inlining --trace-deopt)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const sloppyArgs = new Function('a', 'a = 2; return arguments[0];');   // sloppy mode: arguments aliases a
let kept;
const T = {
  fewerArgs:   { target: function fewer(a, b, c) { return a + (b ?? 0) + (c ?? 0); }, call: (f) => f(1) },
  moreArgs:    { target: function more(a) { return a; },                    call: (f) => f(1, 2, 3) },
  rest:        { target: function rest(...xs) { return xs.length; },        call: (f) => f(1, 2, 3) },
  arguments:   { target: function args() { return arguments.length + arguments[0]; }, call: (f) => f(1, 2) },
  argumentsEscapes: { target: function esc() { kept = arguments; return arguments[0]; }, call: (f) => f(1, 2) },
  sloppyArguments:  { target: sloppyArgs,                                   call: (f) => f(1) },
  bound:       { target: function add(a, b) { return a + b; }.bind(null, 1), call: (f) => f(2) },
  closure:     { target: ((n) => function closure(a) { return a + n; })(5), call: (f) => f(1) },
  applyArray:  { target: function sum3(a, b, c) { return a + b + c; },      call: (f) => f.apply(null, [1, 2, 3]) },
  spreadCall:  { target: function sum3(a, b, c) { return a + b + c; },      call: (f) => f(...[1, 2, 3]) },
  callMethod:  { target: function sum3(a, b, c) { return a + b + c; },      call: (f) => f.call(null, 1, 2, 3) },
  tryCatch:    { target: function tc(a) { try { if (a < 0) throw new Error('neg'); return a; } catch (e) { return 0; } }, call: (f) => f(1) },
  generator:   { target: function* gen() { yield 1; yield 2; },              call: (f) => { let s = 0; for (const v of f()) s += v; return s; } },
  asyncFn:     { target: async function af(a) { return a + 1; },          call: (f) => f(1) },
};
const name = process.argv[2];
if (name) {
  const { target, call } = T[name];
  const direct = (x) => call(x);                                          // `call` is the arrow in the table
  %PrepareFunctionForOptimization(direct);
  for (let i = 0; i < 50; i++) direct(target);
  %OptimizeFunctionOnNextCall(direct); direct(target);
  for (let i = 0; i < 1000; i++) direct(target);
  console.log(`STATUS ${%GetOptimizationStatus(direct) & 64 ? 'TurboFan' : 'not TurboFan'}`);
} else {
  for (const c of Object.keys(T)) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining', '--trace-deopt',
      fileURLToPath(import.meta.url), c], { encoding: 'utf8' });
    const lines = r.stdout.split(/\r?\n/);
    const status = lines.find((l) => l.startsWith('STATUS')).slice(7);
    const inlined = lines.filter((l) => /^Inlining (?:0x[0-9a-f]+|[0-9A-F]{16})/.test(l)).map((l) => l.match(/<SharedFunctionInfo ?(\w*)>/)[1] || '(anonymous)').filter((n) => n !== 'call');
    const deopts = lines.filter((l) => /\[bailout/.test(l)).map((l) => l.match(/reason: ([^)]*)\)/)[1]);
    console.log(`${c.padEnd(17)} caller ${status}; target inlined: ${inlined.join(', ') || 'none'}; deopts: ${deopts.join(', ') || 'none'}`);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax calls.mjs`

```text
fewerArgs         caller TurboFan; target inlined: fewer; deopts: none
moreArgs          caller TurboFan; target inlined: more; deopts: none
rest              caller TurboFan; target inlined: rest; deopts: none
arguments         caller TurboFan; target inlined: args; deopts: none
argumentsEscapes  caller TurboFan; target inlined: esc; deopts: none
sloppyArguments   caller TurboFan; target inlined: (anonymous); deopts: none
bound             caller TurboFan; target inlined: add; deopts: none
closure           caller TurboFan; target inlined: closure; deopts: none
applyArray        caller TurboFan; target inlined: none; deopts: none
spreadCall        caller TurboFan; target inlined: none; deopts: none
callMethod        caller TurboFan; target inlined: none; deopts: none
tryCatch          caller TurboFan; target inlined: tc; deopts: none
generator         caller TurboFan; target inlined: gen; deopts: none
asyncFn           caller TurboFan; target inlined: af; deopts: none
```
</details>

In `calls.mjs` the target arrives as a parameter. With `f.apply(null, [1, 2, 3])`, `f(...[1, 2, 3])` and `f.call(null, 1, 2, 3)` the target was not inlined, though the caller was optimized ✅[^lab]. The likely reason is that the call site's feedback records `apply` or `call`, not `f` (an inference). The second script uses a fixed target, `sum3`, in a CommonJS file. There `sum3.call(…)`, a bound `sum3`, and spread or `apply` of an array literal were inlined. Spread or `apply` of an array held in a variable, `apply` with `arguments`, and forwarding rest parameters with `sum3(...xs)` were not inlined; the caller was still TurboFan code ✅[^lab]. The same on V8 12.4 and 14.1. In Electron 43 (V8 15.0, pointer compression on) spread and `apply` of an array held in a variable were inlined too; `apply` with `arguments` and rest forwarding were still not ✅[^lab-matrix]. Pointer compression is not the cause: the Node.js 24.22.3 build with it (V8 13.6, x64, emulated, `--turbofan`) did not inline them, as in the baseline. Deno 2.9.8 (V8 15.0, sandbox and pointer compression off) inlined them too, and Electron 38.8.6 (V8 14.0) did not: seen on V8 15.0 in two embedders, not on V8 14.0 or 14.1 ✅[^lab-matrix]. Not checked in Chrome: the script reads a V8 trace, which does not reach a page.

<details><summary>Script <code>callforms.js</code>: <code>call</code>, <code>apply</code>, spread and bound calls to one known function</summary>

```js
// Run: node --allow-natives-syntax callforms.js   (a CommonJS script; re-runs itself with --trace-turbo-inlining)
const { spawnSync } = require('node:child_process');
if (process.argv[2] !== 'child') {
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining', __filename, 'child'], { encoding: 'utf8' });
  let inlined = false;
  for (const l of r.stdout.split(/\r?\n/)) {
    if (/^Inlining (?:0x[0-9a-f]+|[0-9A-F]{16}).*sum3/.test(l)) inlined = true;
    const m = l.match(/^(\w+) +(TurboFan|not TurboFan)$/);
    if (m) { console.log(`${m[1].padEnd(15)} ${m[2]}, sum3 inlined: ${inlined ? 'yes' : 'no'}`); inlined = false; }
  }
  process.exit(0);
}
function sum3(a, b, c) { return a + b + c; }
var arr = [1, 2, 3];
const bound = sum3.bind(null, 1);
const forms = {
  direct() { return sum3(1, 2, 3); },
  callMethod() { return sum3.call(null, 1, 2, 3); },
  boundFn() { return bound(2, 3); },
  spreadLiteral() { return sum3(...[1, 2, 3]); },
  applyLiteral() { return sum3.apply(null, [1, 2, 3]); },
  spreadVariable() { return sum3(...arr); },
  applyVariable() { return sum3.apply(null, arr); },
  applyArguments() { return sum3.apply(null, arguments); },
  spreadRest(...xs) { return sum3(...xs); },
};
for (const [name, f] of Object.entries(forms)) {
  %PrepareFunctionForOptimization(f);
  for (let i = 0; i < 50; i++) f(1, 2, 3);
  %OptimizeFunctionOnNextCall(f); f(1, 2, 3);
  const s = %GetOptimizationStatus(f);
  console.log(`${name.padEnd(15)} ${s & 64 ? 'TurboFan' : 'not TurboFan'}`);
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax callforms.js`. There is no `package.json`, so Node.js loads the `.js` file as CommonJS.

```text
direct          TurboFan, sum3 inlined: yes
callMethod      TurboFan, sum3 inlined: yes
boundFn         TurboFan, sum3 inlined: yes
spreadLiteral   TurboFan, sum3 inlined: yes
applyLiteral    TurboFan, sum3 inlined: yes
spreadVariable  TurboFan, sum3 inlined: no
applyVariable   TurboFan, sum3 inlined: no
applyArguments  TurboFan, sum3 inlined: no
spreadRest      TurboFan, sum3 inlined: no
```
</details>

### 3.8 `try`/`catch`, generators and `async` functions in the optimizing tiers

The 2017 launch post says Crankshaft, TurboFan's predecessor, "was not designed to optimize JavaScript code using structured exception handling", and that TurboFan was designed "to optimize all of the language features" ✅[^launch-tf]. The lab checks it for V8 13.6 in two ways. **Forced** (`self.mjs`, and the `caller` functions of `calls.mjs`): after 20 to 50 warm-up calls, `%OptimizeFunctionOnNextCall` and one more call, then the status bit `TurboFanned` (bit 6, value 64, on V8 13.6 and 12.4; bit 5, value 32, on V8 14.1 and 15.0 ✅[^lab-matrix]) of the function itself, read after 100 further calls. Each of these functions had the bit set: `try`/`catch`, a `try`/`catch` that throws on every call, `try`/`finally`, a generator, an `async` function with `await`, a loop over `arguments`, `for…of`, `for…in`, a function that calls `eval`, and a sloppy-mode function with a `with` statement ✅[^lab]. **Natural tier-up** (`natural.mjs`, below; no `%Optimize…` call, `--single-threaded`, `--no-turbo-inlining --no-maglev-inlining`): the status bit was read after every call of up to 40 000 calls. Sixteen subjects reached TurboFan code, between call 1 465 and call 15 991, and two controls without any of the features did the same (a loop-free function at call 11 321, one with a loop at call 938). The subjects were `try`/`catch` (three forms: plain, around a loop, throwing on every call), `try`/`finally`, `arguments` read in a loop, `arguments` stored in an outer variable, sloppy-mode `arguments` aliasing a reassigned parameter, `arguments` passed to `Math.max.apply` in strict mode, two generators (one resumed with a value), `for…in` over 2 and over 8 properties, `eval` of an expression using a parameter and of one using a local variable, and `with` over an object with and without a local variable read ✅[^lab]. On V8 12.4, 14.1 and 15.0 every subject also reached TurboFan code, forced and natural, at other calls: between call 290 and call 4 458 on V8 12.4 (Maglev off), and between call 2 320 and call 25 222 on V8 14.1 and 15.0 ✅[^lab-matrix]. Measured in Chrome 158.0.8127.89 (V8 15.8, headless page; `self.mjs` with the 14.1 masks, `natural.mjs` as a page variant, §6.4): forced, all ten were TurboFan code; natural, all eighteen reached TurboFan code with `--no-efficiency-mode`, at about the E7 calls, and with Chrome's default flags 3 to 12 of the 18 stayed Maglev code for all 40 000 calls (8 and 8 in the first two runs, the loop control among them in both; 12, 10 and 5 in the three later runs of §6.2; 4, 6, 7, 3 and 8 in five re-runs on 2026-11-28, the plain control among them once; a different set each time): there, staying in Maglev says nothing about the feature ✅[^lab-matrix]. Natural tier-up needs the inlining flags: with the two inlining flags deleted from the script, 12 of the 16 subjects stayed at Sparkplug or Maglev for all 40 000 calls, because TurboFan inlined them into the small `use` arrow function and they no longer ran on their own (a first run of the script, without the controls). So both claims are about the function's own code, for small functions, on this build. The list of bailout reasons in this version has no entry for any of these features ✅[^bailout-reason].

<details><summary>Script <code>self.mjs</code>: does TurboFan compile the function itself?</summary>

```js
// Run: node --allow-natives-syntax self.mjs   (does TurboFan compile the function itself?)
const tier = (f) => { const s = %GetOptimizationStatus(f); return s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : 'not optimized'; };
const subjects = {
  tryCatch: [function tc(a) { try { if (a < 0) throw new Error('neg'); return a; } catch (e) { return 0; } }, (f) => f(1)],
  tryCatchThrows: [function tct(a) { try { throw new Error('x'); } catch (e) { return a; } }, (f) => f(1)],
  tryFinally: [function tf(a) { let r = 0; try { r = a * 2; } finally { r += 1; } return r; }, (f) => f(1)],
  generator: [function* gen(n) { for (let i = 0; i < n; i++) yield i; }, (f) => { let s = 0; for (const v of f(3)) s += v; return s; }],
  asyncFn: [async function af(a) { const b = await a; return b + 1; }, (f) => f(1)],
  argumentsObj: [function ao() { let s = 0; for (let i = 0; i < arguments.length; i++) s += arguments[i]; return s; }, (f) => f(1, 2, 3)],
  forOf: [function fo(arr) { let s = 0; for (const v of arr) s += v; return s; }, (f) => f([1, 2, 3])],
  forIn: [function fi(o) { let s = 0; for (const k in o) s += o[k]; return s; }, (f) => f({ a: 1, b: 2 })],
  withEval: [new Function('a', 'return eval("a + 1");'), (f) => f(1)],
  withStatement: [new Function('o', 'with (o) { return x + 1; }'), (f) => f({ x: 1 })],
};
for (const [name, [f, use]] of Object.entries(subjects)) {
  %PrepareFunctionForOptimization(f);
  for (let i = 0; i < 20; i++) use(f);
  %OptimizeFunctionOnNextCall(f); use(f);
  for (let i = 0; i < 100; i++) use(f);
  console.log(`${name.padEnd(15)} ${tier(f)}`);
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax self.mjs`

```text
tryCatch        TurboFan
tryCatchThrows  TurboFan
tryFinally      TurboFan
generator       TurboFan
asyncFn         TurboFan
argumentsObj    TurboFan
forOf           TurboFan
forIn           TurboFan
withEval        TurboFan
withStatement   TurboFan
```
</details>

<details><summary>Script <code>natural.mjs</code>: the same features, natural tier-up</summary>

```js
// Run: node --allow-natives-syntax natural.mjs   (natural tier-up: no %Optimize... call; status read after every call)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const S = {
  controlPlain: [function plain(a) { return a < 0 ? 0 : a; }, (f) => f(1)],
  controlLoop: [function plainLoop(n) { let s = 0; for (let i = 0; i < n; i++) s += i; return s; }, (f) => f(20)],
  tryCatch: [function tc(a) { try { if (a < 0) throw new Error('neg'); return a; } catch (e) { return 0; } }, (f) => f(1)],
  tryCatchLoop: [function tcl(n) { let s = 0; try { for (let i = 0; i < n; i++) s += i; } catch (e) { s = -1; } return s; }, (f) => f(20)],
  tryCatchThrows: [function tct(a) { try { throw new Error('x'); } catch (e) { return a; } }, (f) => f(1)],
  tryFinally: [function tf(a) { let r = 0; try { r = a * 2; } finally { r += 1; } return r; }, (f) => f(1)],
  argumentsRead: [function ar() { let s = 0; for (let i = 0; i < arguments.length; i++) s += arguments[i]; return s; }, (f) => f(1, 2, 3)],
  argumentsEscapes: [(() => { let kept; return function ae() { kept = arguments; return arguments[0] + kept.length; }; })(), (f) => f(1, 2)],
  argumentsSloppyAlias: [new Function('a', 'a = 2; return arguments[0] + a;'), (f) => f(1)],
  argumentsStrictSpreadApply: [function sa() { 'use strict'; return Math.max.apply(null, arguments); }, (f) => f(1, 2, 3)],
  generator: [function* gen(n) { for (let i = 0; i < n; i++) yield i; }, (f) => { let s = 0; for (const v of f(3)) s += v; return s; }],
  generatorLoop: [function* gen2(n) { let a = 0; while (a < n) { const x = yield a; a += (x ?? 1); } }, (f) => { const g = f(10); let r, s = 0; while (!(r = g.next(2)).done) s += r.value; return s; }],
  forIn: [function fi(o) { let s = 0; for (const k in o) s += o[k]; return s; }, (f) => f({ a: 1, b: 2 })],
  forInMany: [function fim(o) { let s = 0; for (const k in o) s += o[k]; return s; }, (f) => f({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8 })],
  evalSimple: [new Function('a', 'return eval("a + 1");'), (f) => f(1)],
  evalLocalVar: [new Function('a', 'var b = a * 2; return eval("b + a");'), (f) => f(1)],
  withSimple: [new Function('o', 'with (o) { return x + 1; }'), (f) => f({ x: 1 })],
  withLocal: [new Function('o', 'var k = 3; with (o) { return x + k; }'), (f) => f({ x: 1 })],
};
const name = process.argv[2];
if (name) {
  const [fn, use] = S[name];
  let first = 0, last = '', best = 0;
  for (let call = 1; call <= 40000; call++) {
    use(fn);
    const s = %GetOptimizationStatus(fn);
    if (s & 64 && !first) first = call;
    best |= s & 64;
    last = s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : s & 32768 ? 'Sparkplug' : 'Ignition';
  }
  console.log(`first TurboFan at call ${first || 'never'}; status after 40000 calls: ${last}`);
} else for (const n of Object.keys(S)) {
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--single-threaded', '--no-turbo-inlining', '--no-maglev-inlining', fileURLToPath(import.meta.url), n], { encoding: 'utf8' });
  console.log(`${n.padEnd(27)} ${r.stdout.trim() || r.stderr.split(/\r?\n/)[0]}`);
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax natural.mjs`. The script runs each subject in a child process with `--single-threaded`, `--no-turbo-inlining` and `--no-maglev-inlining` (the inlining flags are needed: with them on, the small callee is inlined into the optimized `use` arrow and its own status never changes). The output repeated on two runs.

```text
controlPlain                first TurboFan at call 11321; status after 40000 calls: TurboFan
controlLoop                 first TurboFan at call 938; status after 40000 calls: TurboFan
tryCatch                    first TurboFan at call 15991; status after 40000 calls: TurboFan
tryCatchLoop                first TurboFan at call 1465; status after 40000 calls: TurboFan
tryCatchThrows              first TurboFan at call 10734; status after 40000 calls: TurboFan
tryFinally                  first TurboFan at call 10639; status after 40000 calls: TurboFan
argumentsRead               first TurboFan at call 4135; status after 40000 calls: TurboFan
argumentsEscapes            first TurboFan at call 10912; status after 40000 calls: TurboFan
argumentsSloppyAlias        first TurboFan at call 10912; status after 40000 calls: TurboFan
argumentsStrictSpreadApply  first TurboFan at call 10928; status after 40000 calls: TurboFan
generator                   first TurboFan at call 4781; status after 40000 calls: TurboFan
generatorLoop               first TurboFan at call 3248; status after 40000 calls: TurboFan
forIn                       first TurboFan at call 5492; status after 40000 calls: TurboFan
forInMany                   first TurboFan at call 2247; status after 40000 calls: TurboFan
evalSimple                  first TurboFan at call 10593; status after 40000 calls: TurboFan
evalLocalVar                first TurboFan at call 10573; status after 40000 calls: TurboFan
withSimple                  first TurboFan at call 11126; status after 40000 calls: TurboFan
withLocal                   first TurboFan at call 10796; status after 40000 calls: TurboFan
```
</details>


For `async` functions, the post of 2018-11-12 reports that "async/await outperforms hand-written promise code now", and that, when the value passed to `await` is already a promise, the cost went "from a minimum of three microticks to just one microtick" ✅[^fast-async]. The lab only checked that the `async` function itself is TurboFan code (forced, and in natural tier-up above); it did not time `await`.

### 3.9 Built-in functions and their fast paths

Array methods are built-ins, but TurboFan can inline the method and its callback into the caller. The flag `--turbo-inline-array-builtins` is on by default ✅[^lab]. The release post of 2017-12-19 says "calls to Array.prototype.map and Array.prototype.filter are now inlined for many cases" ✅[^release64]. In the lab, the callbacks of `forEach`, `map`, `reduce`, `filter` and `find` were inlined into a TurboFan caller; the comparator of `sort` was not ✅[^lab]. The same on V8 12.4 and 14.1; in Electron 43 (V8 15.0, pointer compression on) the `sort` comparator was inlined too. Not because of pointer compression: the Node.js 24.22.3 build with it (V8 13.6, x64, emulated, `--turbofan`) did not inline it, as in the baseline. Deno 2.9.8 (V8 15.0) inlined it, and Electron 38.8.6 (V8 14.0) did not: seen on V8 15.0 in two embedders, not on V8 14.0 or 14.1; not checked in Chrome (the script reads a V8 trace) ✅[^lab-matrix]. The `map` case deoptimized once, with `wrong map` at the `.length` read of the array that `map` returned, and stayed TurboFan code after the second optimization ✅[^lab]. Calls through `call`, `apply` and spread are in §3.7.

<details><summary>Script <code>builtins-inline.mjs</code>: callbacks of array built-ins</summary>

```js
// Run: node --allow-natives-syntax builtins-inline.mjs   (re-runs itself with --trace-turbo-inlining)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const forms = {
  forEach: (a) => { let s = 0; a.forEach(function cbForEach(v) { s += v; }); return s; },
  map: (a) => a.map(function cbMap(v) { return v * 2; }).length,
  reduce: (a) => a.reduce(function cbReduce(s, v) { return s + v; }, 0),
  filter: (a) => a.filter(function cbFilter(v) { return v > 1; }).length,
  find: (a) => a.find(function cbFind(v) { return v === 3; }),
  sort: (a) => [...a].sort(function cbSort(x, y) { return x - y; })[0],
};
const name = process.argv[2];
if (name) {
  const f = forms[name], arr = [3, 1, 2];
  %PrepareFunctionForOptimization(f);
  for (let i = 0; i < 50; i++) f(arr);
  %OptimizeFunctionOnNextCall(f); f(arr);
  const first = %GetOptimizationStatus(f) & 64 ? 'TurboFan' : 'not TurboFan';
  %OptimizeFunctionOnNextCall(f); f(arr);                                 // a second optimization
  console.log(`STATUS ${first}, after a second optimization ${%GetOptimizationStatus(f) & 64 ? 'TurboFan' : 'not TurboFan'}`);
} else {
  for (const n of Object.keys(forms)) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining', '--trace-deopt',
      fileURLToPath(import.meta.url), n], { encoding: 'utf8' });
    const inl = r.stdout.split(/\r?\n/).filter((l) => /^Inlining (?:0x[0-9a-f]+|[0-9A-F]{16})/.test(l)).map((l) => l.match(/<SharedFunctionInfo (\w+)>/)?.[1]);
    const st = r.stdout.split(/\r?\n/).find((l) => l.startsWith('STATUS')).slice(7);
    const deopts = r.stdout.split(/\r?\n/).filter((l) => /\[bailout/.test(l)).map((l) => l.match(/reason: ([^)]*)\)/)[1]);
    console.log(`${n.padEnd(8)} caller ${st}; callback inlined: ${inl.some((x) => x?.startsWith('cb')) ? 'yes' : 'no'}; deopts: ${deopts.join(', ') || 'none'}`);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax builtins-inline.mjs`

```text
forEach  caller TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: none
map      caller not TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: wrong map
reduce   caller TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: none
filter   caller TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: none
find     caller TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: none
sort     caller TurboFan, after a second optimization TurboFan; callback inlined: no; deopts: none
```
</details>

## 4. Worked examples

### 4.1 Reading `%GetOptimizationStatus`, bit by bit

`%GetOptimizationStatus(f)` returns a number whose bits are the entries `kIsFunction = 1 << 0` to `kMarkedForConcurrentMaglevOptimization = 1 << 23` of `enum class OptimizationStatus` in `src/runtime/runtime.h` at tag 13.6.233.17, under the comment "A set of bits returned by Runtime_GetOptimizationStatus." ✅[^runtime-h]. The condition that sets each bit is in `Runtime_GetOptimizationStatus` in `src/runtime/runtime-test.cc` at the same tag ✅[^runtime-test]. The first script below decodes the bits with that order and walks one function through every tier ✅[^lab]:

- never called: `262145` = `IsFunction|IsLazy` (bits 0 and 18);
- called once: `129` = `IsFunction|Interpreted` (bit 7);
- after `%CompileBaseline`: `32769` = `IsFunction|Baseline` (bit 15);
- marked for Maglev: bit 22, `MarkedForMaglevOptimization`, is added;
- after Maglev: `49` = `IsFunction|Optimized|Maglevved` (bits 4 and 5);
- marked for TurboFan: bit 8, `MarkedForOptimization`, is added;
- after TurboFan: `81` = `IsFunction|Optimized|TurboFanned` (bits 4 and 6);
- right after a deopt (a string passed to code compiled for numbers): `1`, no tier bit at all. On the next call the function ran in Sparkplug code: `32769`;
- called from inside itself: `IsExecuting|TopmostFrameIsInterpreted` (bits 11 and 16) are added;
- after `%NeverOptimizeFunction`: still `129`. Bit 1, `NeverOptimize`, did not appear ✅[^lab].

The last line matches the source: bit 1 is set when `!isolate->use_optimizer()`, a check for the whole isolate, while `%NeverOptimizeFunction` disables optimization of the one function ✅[^runtime-test]. In the same way, `MaybeDeopted` (bit 3) is set only under `--deopt-every-n-times`, and `LiteMode` (bit 13) only in lite or jitless mode ✅[^runtime-test].

**Other versions.** The bit numbers above are for V8 13.6. On V8 12.4 (Node.js 22.23.4) `tiers.mjs` printed the same numbers, except the two Maglev lines: Maglev is off there, so the function stayed Sparkplug code. On V8 14.1 (Node.js 25.7.0) and V8 15.0 (Electron 43) the layout is different. Found by experiment, not read from those versions' `runtime.h`: `--always-turbofan` is a bad option there and `AlwaysOptimize` is gone; `--deopt-every-n-times` sets bit 2, and every bit from `MaybeDeopted` up sits one place lower than in 13.6. With that layout (the 13.6 names with `AlwaysOptimize` removed) both scripts decode to the same states as in 13.6: TurboFan code is `41` (`IsFunction|Optimized|TurboFanned`, bits 0, 3 and 5), Ignition `65`, Sparkplug `16385`, never called `131073` ✅[^lab-matrix]. A script that tests `& 64` for TurboFan reads `Interpreted` on those versions. Chrome 158.0.8127.89 (V8 15.8), Deno 2.9.8 (V8 15.0) and Electron 38.8.6 (V8 14.0) printed the same numbers as V8 14.1 for every line of `tiers.mjs`, and Chrome for every line of a page variant of `bits-extra.mjs` (there `--always-turbofan` set no bit: Chrome does not show V8's "bad option" message) ✅[^lab-matrix].

<details><summary>Script <code>tiers.mjs</code>: every tier's status bits</summary>

```js
// Run: node --allow-natives-syntax tiers.mjs
// Bit names of %GetOptimizationStatus, in bit order 0..23 (V8 13.6, src/runtime/runtime.h).
const BITS = ['IsFunction','NeverOptimize','AlwaysOptimize','MaybeDeopted','Optimized','Maglevved',
  'TurboFanned','Interpreted','MarkedForOptimization','MarkedForConcurrentOptimization',
  'OptimizingConcurrently','IsExecuting','TopmostFrameIsTurboFanned','LiteMode',
  'MarkedForDeoptimization','Baseline','TopmostFrameIsInterpreted','TopmostFrameIsBaseline',
  'IsLazy','TopmostFrameIsMaglev','OptimizeOnNextCallOptimizesToMaglev',
  'OptimizeMaglevOptimizesToTurbofan','MarkedForMaglevOptimization','MarkedForConcurrentMaglevOptimization'];
const decode = (s) => BITS.filter((_, i) => s & (1 << i)).join('|');
const show = (label, f) => { const s = %GetOptimizationStatus(f); console.log(`${label.padEnd(34)} ${String(s).padStart(6)} ${decode(s)}`); };

function add(a, b) { return a + b; }
show('never called', add);
add(1, 2);
show('called once (Ignition)', add);
%CompileBaseline(add);
show('after %CompileBaseline', add);
%PrepareFunctionForOptimization(add);
add(1, 2); add(3, 4);
%OptimizeMaglevOnNextCall(add);
show('marked for Maglev, not yet called', add);
add(5, 6);
show('after Maglev', add);
%OptimizeFunctionOnNextCall(add);
show('marked for TurboFan, not yet called', add);
add(7, 8);
show('after TurboFan', add);
add('x', 'y');                       // a string: this TurboFan code only handles numbers
show('after add("x", "y")', add);
add(9, 10);
show('one more call', add);

function selfCheck() { show('inside selfCheck (on the stack)', selfCheck); }
selfCheck();
function never(a) { return a; }
%NeverOptimizeFunction(never);
never(1);
show('after %NeverOptimizeFunction', never);
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax tiers.mjs`

```text
never called                       262145 IsFunction|IsLazy
called once (Ignition)                129 IsFunction|Interpreted
after %CompileBaseline              32769 IsFunction|Baseline
marked for Maglev, not yet called  4227073 IsFunction|Baseline|MarkedForMaglevOptimization
after Maglev                           49 IsFunction|Optimized|Maglevved
marked for TurboFan, not yet called    305 IsFunction|Optimized|Maglevved|MarkedForOptimization
after TurboFan                         81 IsFunction|Optimized|TurboFanned
after add("x", "y")                     1 IsFunction
one more call                       32769 IsFunction|Baseline
inside selfCheck (on the stack)     67713 IsFunction|Interpreted|IsExecuting|TopmostFrameIsInterpreted
after %NeverOptimizeFunction          129 IsFunction|Interpreted
```
</details>

**The bits `tiers.mjs` did not reach.** A second script (`bits-extra.mjs`, below) makes the other bits appear, by a concurrent optimization request, by reading the status from inside a running function, and by flags. In the runs, `%OptimizeFunctionOnNextCall(f, 'concurrent')` gave `MarkedForConcurrentOptimization` (bit 9), the next call gave `OptimizingConcurrently` (bit 10), and the finished compile gave `81`. A function that read its own status while running showed `TopmostFrameIsTurboFanned` (bit 12) in TurboFan code, `TopmostFrameIsMaglev` (bit 19) in Maglev code and `TopmostFrameIsBaseline` (bit 17) in Sparkplug code. `--always-turbofan` added `AlwaysOptimize` (bit 2), `--deopt-every-n-times=100` added `MaybeDeopted` (bit 3), and both `--lite-mode` and `--jitless` gave `NeverOptimize|LiteMode` (bits 1 and 13), which matches `!isolate->use_optimizer()` being true when the optimizer is off. The two flags `--optimize-on-next-call-optimizes-to-maglev` and `--optimize-maglev-optimizes-to-turbofan` set bits 20 and 21; with the first, a concurrent request set `MarkedForConcurrentMaglevOptimization` (bit 23). Bit 14, `MarkedForDeoptimization`, was not seen: after `%DeoptimizeFunction` the status showed no optimized code at all (`129`) ✅[^lab] ✅[^runtime-test]. These runs are for one tiny function on this build. On V8 12.4 `--optimize-maglev-optimizes-to-turbofan` does not exist, and bits 19, 20, 22 and 23 did not appear (Maglev is off). On V8 14.1 and 15.0, decoded with the layout above, every bit appeared as here except `AlwaysOptimize`, which is gone ✅[^lab-matrix].

<details><summary>Script <code>bits-extra.mjs</code>: the status bits that <code>tiers.mjs</code> did not reach</summary>

```js
// Run: node --allow-natives-syntax bits-extra.mjs   (re-runs itself; shows the status bits that tiers.mjs did not reach)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const BITS = ['IsFunction','NeverOptimize','AlwaysOptimize','MaybeDeopted','Optimized','Maglevved',
  'TurboFanned','Interpreted','MarkedForOptimization','MarkedForConcurrentOptimization',
  'OptimizingConcurrently','IsExecuting','TopmostFrameIsTurboFanned','LiteMode',
  'MarkedForDeoptimization','Baseline','TopmostFrameIsInterpreted','TopmostFrameIsBaseline',
  'IsLazy','TopmostFrameIsMaglev','OptimizeOnNextCallOptimizesToMaglev',
  'OptimizeMaglevOptimizesToTurbofan','MarkedForMaglevOptimization','MarkedForConcurrentMaglevOptimization'];
const decode = (s) => BITS.filter((_, i) => s & (1 << i)).join('|');
const line = (label, s) => `${label.padEnd(46)} ${String(s).padStart(8)} ${decode(s)}`;
if (process.argv[2] === 'child') {
  const out = [];
  const st = (f) => %GetOptimizationStatus(f);
  function f(a) { return a + 1; }
  out.push(line('fresh function, not called', st(f)));
  if (process.argv[3] !== 'default') {
    %PrepareFunctionForOptimization(f); f(1); f(2);
    %OptimizeFunctionOnNextCall(f, 'concurrent');
    out.push(line('after a concurrent optimization request', st(f)));
  } else {
    %PrepareFunctionForOptimization(f); f(1); f(2);
    %OptimizeFunctionOnNextCall(f, 'concurrent');
    out.push(line('concurrent TurboFan request, not yet called', st(f)));
    f(3);
    out.push(line('first call: background compile running', st(f)));
    while (!(st(f) & 64)) ;
    out.push(line('background compile finished', st(f)));
    // the frame bits: a function reads its own status while it runs
    let seen;
    const probe = (name, prep) => {
      const g = function (a) { seen = st(g); return a + 1; };
      prep(g); g(3);
      out.push(line(`running inside ${name} code`, seen));
    };
    probe('TurboFan', (g) => { %PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeFunctionOnNextCall(g); });
    probe('Maglev', (g) => { %PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); });
    probe('Sparkplug', (g) => { g(1); %CompileBaseline(g); });
    function h(a) { return a + 1; }
    %PrepareFunctionForOptimization(h); h(1); h(2); %OptimizeFunctionOnNextCall(h); h(3);
    %DeoptimizeFunction(h);
    out.push(line('after %DeoptimizeFunction, not yet called', st(h)));
  }
  console.log(out.join('\n'));
} else {
  for (const flags of [[], ['--always-turbofan'], ['--deopt-every-n-times=100'], ['--lite-mode'], ['--jitless'],
    ['--optimize-on-next-call-optimizes-to-maglev'], ['--optimize-maglev-optimizes-to-turbofan']]) {
    console.log(`--- flags: ${flags.join(' ') || '(none)'}`);
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', ...flags, fileURLToPath(import.meta.url), 'child', flags.length ? 'flag' : 'default'], { encoding: 'utf8' });
    console.log(r.stdout.trimEnd() || r.stderr.split(/\r?\n/)[0]);
  }
}
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax bits-extra.mjs`. The output repeated on three runs.

```text
--- flags: (none)
fresh function, not called                       262145 IsFunction|IsLazy
concurrent TurboFan request, not yet called         641 IsFunction|Interpreted|MarkedForConcurrentOptimization
first call: background compile running             1153 IsFunction|Interpreted|OptimizingConcurrently
background compile finished                          81 IsFunction|Optimized|TurboFanned
running inside TurboFan code                       6225 IsFunction|Optimized|TurboFanned|IsExecuting|TopmostFrameIsTurboFanned
running inside Maglev code                       526385 IsFunction|Optimized|Maglevved|IsExecuting|TopmostFrameIsMaglev
running inside Sparkplug code                    165889 IsFunction|IsExecuting|Baseline|TopmostFrameIsBaseline
after %DeoptimizeFunction, not yet called           129 IsFunction|Interpreted
--- flags: --always-turbofan
fresh function, not called                       262149 IsFunction|AlwaysOptimize|IsLazy
after a concurrent optimization request             645 IsFunction|AlwaysOptimize|Interpreted|MarkedForConcurrentOptimization
--- flags: --deopt-every-n-times=100
fresh function, not called                       262153 IsFunction|MaybeDeopted|IsLazy
after a concurrent optimization request             649 IsFunction|MaybeDeopted|Interpreted|MarkedForConcurrentOptimization
--- flags: --lite-mode
fresh function, not called                       270339 IsFunction|NeverOptimize|LiteMode|IsLazy
after a concurrent optimization request            8323 IsFunction|NeverOptimize|Interpreted|LiteMode
--- flags: --jitless
fresh function, not called                       270339 IsFunction|NeverOptimize|LiteMode|IsLazy
after a concurrent optimization request            8323 IsFunction|NeverOptimize|Interpreted|LiteMode
--- flags: --optimize-on-next-call-optimizes-to-maglev
fresh function, not called                      1310721 IsFunction|IsLazy|OptimizeOnNextCallOptimizesToMaglev
after a concurrent optimization request         9437313 IsFunction|Interpreted|OptimizeOnNextCallOptimizesToMaglev|MarkedForConcurrentMaglevOptimization
--- flags: --optimize-maglev-optimizes-to-turbofan
fresh function, not called                      2359297 IsFunction|IsLazy|OptimizeMaglevOptimizesToTurbofan
after a concurrent optimization request         2097793 IsFunction|Interpreted|MarkedForConcurrentOptimization|OptimizeMaglevOptimizesToTurbofan
```
</details>

### 4.2 Four loop forms, timed in two workloads

**How to read the timings.** Every timing in this doc was taken on one Apple M2 laptop with macOS 26.1; the Linux builds ran in containers in a virtual machine on it, and the x64 builds were emulated. There are three runs: the first run and the re-run, described first, and the third run, described after the load records. The **first run** was made in three parts: the baseline on 2026-11-26, the other builds and headless Chrome on 2026-11-27, and the Chrome windows and hidden tabs on 2026-11-28, before the lab machine was restarted; for those browser-window runs the runner did not yet check for a locked screen or keep one browser window at a time, so the conditions of that run are not fully known. The **re-run (2026-11-28, after the restart)** ran every script again from this doc with the screen unlocked, one browser window at a time and one timing run at a time; other, untimed jobs ran on the machine meanwhile, and the load was high for part of it. Load records: first run, load not recorded (a review of 2026-11-27 noted "machine under load" without a figure). Re-run: the baseline `loops-bench.mjs` has no load log of its own; the logs of other runs on the machine read a one-minute load average of 27.09 to 29.32 in the minute of its first three runs and 3.74 to 4.68 in the minutes of the two after (corrected on 2026-11-28 from the saved outputs: was "above 30" and "about 4"; no saved log shows a value above 30 in that minute, though one shows 37.24 four minutes before); the headless Chrome timing batch (the probe of §6.2, `loops-bench.mjs`, `loops-var.mjs`, `warmup.mjs`, the first three E6 and E8 `loops-bench.mjs` runs and three runs of the `loops-bench.mjs` page variant on E1), one-minute load average 9.81 at the start of the batch and 28.13 at its end, and 27.09, 26.18 and 22.56 at the starts of the next three E6 and E8 runs and 19.87 at their end; the windowed probe of §6.2: its first four runs per mode ran at the same time as that headless batch and those E6 and E8 runs, so the only load figures for them are those logs (9.81 to 28.13, then 27.09 to 19.87), and its fifth run per mode came after the last line of those logs (load not recorded); 3.10 to 5.25 logged with the last five front-tab runs and 2.90 to 3.51 with the last nine runs of the other modes; the independent review of the cases measured only after the restart (§6.2), one-minute load average 2.13 to 6.82 logged at the end of each of its runs (corrected on 2026-11-28 from the saved outputs: was "at the start"; its script writes the line after each run, and two of its runs with `--disable-renderer-backgrounding` have no line); every other timing of the re-run, load not recorded ✅[^lab-matrix]. The conclusions are the order of the alternatives and the ratio between them, which held in the first run and the re-run unless a part says otherwise (for the third run, each part says whether they held). The absolute times are quoted as the machine printed them under that load, and will differ on another machine or under another load ✅[^lab-matrix]. The **third run (2026-11-28, evening, quiet machine)** ran the timing scripts of this doc again with exactly the commands of the re-run: `loops-bench.mjs`, `loops-var.mjs` and `warmup.mjs` with their page variants, and the probe of §6.2, three runs on each environment, round by round (run 1 of everything, then run 2, then run 3), the emulated x64 builds left out as before. It ran one run at a time; each run started only when the one-minute load average was below 3.0, and `uptime` was written before and after it. No other lab job, agent or container ran; the owner's own desktop applications (a browser among them) stayed open and in use; the machine was on AC power, the screen stayed unlocked, and the browser-window runs had one window at a time, none marked invalid. For this doc: 120 runs (87 without a browser window, 33 in a Chrome window), all completed; one-minute load average at their starts 1.49 lowest, 1.99 median, 2.98 highest ✅[^lab-matrix]. It covered the timing scripts only: not the scripts whose output this doc quotes as counts or states (`tierup.mjs`, `natural.mjs` and the others), and not the cases measured only after the restart (a hidden tab shown again, workers, Energy Saver, the 20-second hidden-tab script). Its values stand in the table cells and sentences beside the other two runs, labelled; no third output block was added. The third run is the only one made under a controlled load, so where the runs differ, its values are the ones to quote for a quiet machine; the earlier values stay as the record of what load and uncontrolled conditions do.

The script `loops-bench.mjs` (below) sums an array of small integers with `for (let i …)`, `for…of`, `forEach` and `reduce`. Workload A makes 20 calls over 1 000 000 items, so each function is called too few times to be optimized as a whole. Workload B makes 20 000 calls over 1 000 items, so each function reaches TurboFan. Each workload had 1 warm-up round and 9 timed rounds. Measured here: one Docker container on an Apple M2, Node.js 24.22.1, first run (2026-11-26), four runs (the one quoted below and three reruns), load not recorded. The ranges are the lowest and highest median over the four runs; they are not general ratios. After "re-run 2026-11-28", each cell gives the medians of the five re-run runs (2026-11-28, after the restart), in run order: "loaded" are the first three, made in the minute when the load logs of other runs on the machine read 27.09 to 29.32, "after" the two made later, at 3.74 to 4.68. After "third run (2026-11-28, evening, quiet machine)", each cell gives the medians of its three runs, in run order, at one-minute load averages of 2.75, 2.06 and 2.16 at their starts ✅[^lab-matrix].

| Form | A: median ms per round (tier of the function afterwards) | B: median ms per round (tier afterwards) |
|---|---|---|
| `for (let i …)` | 14.5 to 15.4 (Sparkplug); re-run 2026-11-28: 29.3, 28.2, 28.7 in the three loaded runs, 14.7 and 14.5 in the two after (Sparkplug); third run (2026-11-28, evening, quiet machine): 14.6, 14.4, 14.6 (Sparkplug) | 10.4 to 11.1 (TurboFan); re-run 2026-11-28: 18.4, 18.3, 21.1 loaded, 10.2 and 10.4 after (TurboFan); third run (2026-11-28, evening, quiet machine): 10.5, 10.3, 10.4 (TurboFan) |
| `for…of` | 137.1 to 153.6 (Sparkplug); re-run 2026-11-28: 385.4, 366.5, 352.3 loaded, 141.6 and 143.9 after; third run (2026-11-28, evening, quiet machine): 140.4, 140.3, 142.3 | 12.1 to 13.5 (TurboFan); re-run 2026-11-28: 29.3, 23.7, 23.8 loaded, 12.1 and 12.1 after; third run (2026-11-28, evening, quiet machine): 12.0, 12.0, 12.1 |
| `forEach` | 101.1 to 103.8 (Sparkplug); re-run 2026-11-28: 248.5, 208.6, 221.6 loaded, 98.1 and 99.2 after; third run (2026-11-28, evening, quiet machine): 97.8, 98.4, 98.3 | 19.3 to 21.5 (TurboFan); re-run 2026-11-28: 48.3, 37.0, 56.3 loaded, 19.3 and 19.4 after; third run (2026-11-28, evening, quiet machine): 19.4, 19.5, 19.4 |
| `reduce` | 99.4 to 102.5 (Sparkplug); re-run 2026-11-28: 241.3, 199.1, 247.5 loaded, 96.0 and 95.8 after; third run (2026-11-28, evening, quiet machine): 95.5, 95.3, 95.3 | 8.5 to 9.4 (TurboFan); re-run 2026-11-28: 18.1, 12.9, 24.4 loaded, 8.6 and 8.6 after; third run (2026-11-28, evening, quiet machine): 8.5, 8.5, 8.5 |

Measured here, for this one function body (`s += v` over small integers): in A, `for…of` took 9.5 to 10.0 times as long as the index loop, `forEach` 6.7 to 7.1 times and `reduce` 6.6 to 7.0 times. In B, `for…of` took 1.15 to 1.22 times as long, `forEach` 1.84 to 1.94 times, and `reduce` 0.81 to 0.85 times (faster than the index loop) ✅[^lab]. The order of the four forms was the same in all four runs. Re-run (2026-11-28, after the restart), five runs: the two at a load average of about 4 gave, in A, 14.5 to 14.7 ms per round for the index loop, 141.6 to 143.9 for `for…of`, 98.1 to 99.2 for `forEach` and 95.8 to 96.0 for `reduce` (`for…of` 9.63 to 9.92, `forEach` 6.67 to 6.84 and `reduce` 6.53 to 6.61 times the index loop), and in B 10.2 to 10.4, 12.1, 19.3 to 19.4 and 8.6 ms (1.16 to 1.19, 1.87 to 1.89 and 0.83 to 0.84 times), all inside or next to the ranges above. The three made while the logs of other runs read a load average of 27.09 to 29.32 (the first pass said "above 30"; corrected on 2026-11-28 from the saved outputs) took about twice as long (index loop 28.2 to 29.3 ms in A and 18.3 to 21.1 ms in B) and gave in A `for…of` 12.28 to 13.15, `forEach` 7.40 to 8.48 and `reduce` 7.06 to 8.62 times the index loop, and in B `for…of` 1.13 to 1.59, `forEach` 2.02 to 2.67 and `reduce` 0.70 to 1.16 times: under that load not even the order of `reduce` and the index loop held ✅[^lab-matrix]. Over both runs on a quiet machine the order and the ratios above held ✅[^lab-matrix]. Third run (2026-11-28, evening, quiet machine; three runs at one-minute load averages of 2.75, 2.06 and 2.16): in A `for…of` 9.62, 9.74 and 9.75, `forEach` 6.70, 6.83 and 6.73, `reduce` 6.54, 6.62 and 6.53 times the index loop; in B 1.14, 1.17 and 1.16, 1.85, 1.89 and 1.87, 0.81, 0.83 and 0.82, with the index loop at 14.4 to 14.6 ms in A and 10.3 to 10.5 ms in B, the same tiers as above ✅[^lab-matrix]. So the quiet run agrees with the first run and with the re-run's two later runs, and the other ratios of the re-run's first three runs went with the load (they came at 27.09 to 29.32 then and did not come back at 2.06 to 2.75 now): over the three runs on a quiet machine the order held, with the ratios inside or next to the ranges above (`reduce` in A down to 6.53) ✅[^lab-matrix]. On macOS with Node.js 24.22.1 and with V8 12.4 the order and the ratios were about the same (three runs each). Not on the newer versions (four runs each): on V8 14.1, in B, `for…of` was faster than the index loop (0.93 to 0.95) and `forEach` took 2.8 to 2.9 times as long; in Electron 43 (V8 15.0), in A, the index loop and `for…of` were TurboFan code at entry and `for…of` took 0.83 times as long as the index loop, and in B `forEach` took 2.7 to 2.8 times as long and `reduce` 1.01 to 1.02 times ✅[^lab-matrix]. The A result of Electron 43 also came on Deno 2.9.8 (V8 15.0) and not on Electron 38.8.6 (V8 14.0); the `reduce` of about 1.0 came on Electron 38.8.6 and not on Deno 2.9.8 (0.81 to 0.91; both runs of these two builds: the narrowing table of §6.4; the third run (2026-11-28, evening, quiet machine) gave the same, §6.4) ✅[^lab-matrix]. Re-run (2026-11-28, after the restart, three runs each, load not recorded): Node.js 24.22.1 on macOS, A `for…of` 8.95 to 9.24, `forEach` 6.77 to 6.99, `reduce` 6.63 to 7.18, B `for…of` 1.10 to 1.19, `forEach` 1.78 to 1.93, `reduce` 0.77 to 0.84, the index loop at 15.2 to 15.7 ms in A and 10.5 to 12.3 ms in B; V8 12.4, A 8.42 to 9.24, 6.68 to 6.73 and 6.35 to 6.38, B 1.13 to 1.15, 1.80 to 1.82 and 0.85; V8 14.1, A 9.00 to 10.15, 6.86 to 7.02 and 6.68 to 7.11, B `for…of` 0.92 to 0.93, `forEach` 2.84 to 2.92 and `reduce` 0.80 to 0.83 ✅[^lab-matrix]; Electron 43, A `for…of` 0.83 to 1.09 (TurboFan code at entry), B `forEach` 2.69 to 3.05 and `reduce` 0.94 to 1.00. Over both runs: on each build `forEach` was the slowest form in B, and in Electron 43 `for…of` (0.95 to 1.06) and `reduce` (0.94 to 1.02) took about as long as the index loop in B ✅[^lab-matrix]. Third run (2026-11-28, evening, quiet machine; three runs each, one-minute load average 1.83 to 2.91 at their starts): Node.js 24.22.1 on macOS, A `for…of` 9.38 to 9.45, `forEach` 6.58 to 6.72, `reduce` 6.43 to 6.62, B `for…of` 1.13 to 1.20, `forEach` 1.80 to 1.89, `reduce` 0.79 to 0.84, the index loop at 14.4 to 14.8 ms in A and 10.1 to 10.7 ms in B; V8 12.4, A 8.44 to 8.55, 6.69 to 6.76 and 6.50 to 6.74, B 1.13 to 1.14, 1.83 to 1.84 and 0.85 to 0.86; V8 14.1, A 8.69 to 8.96, 6.86 to 7.08 and 6.69 to 6.83, B `for…of` 0.93 to 0.98, `forEach` 2.88 to 3.00 and `reduce` 0.81 to 0.85; Electron 43, A `for…of` 0.83 to 0.84 (TurboFan code at entry), B `for…of` 0.96, `forEach` 2.70 to 2.72 and `reduce` 1.00 to 1.01 ✅[^lab-matrix]. Over the three runs the statements of this paragraph hold; on Node.js 24.22.1 on macOS the A ratios of `forEach` and `reduce` and the index loop's A time lay below the re-run's (whose load was not recorded) and the A ratio of `for…of` above it, all next to the baseline's third-run values ✅[^lab-matrix].

Measured in Chrome 158.0.8127.89 (V8 15.8, a page variant that times with `performance.now()`, §6.4), beside the baseline (times the index loop). V8's efficiency mode can delay TurboFan in a headless page (§6.2), so the main figures are three headless runs with the Chrome flag `--disable-renderer-backgrounding`, the nearest this set-up gets to a foreground tab; three runs in a visible window gave the same B ratios ✅[^lab-matrix]. The Chrome cells give the first run (2026-11-27, load not recorded) and, after "re-run 2026-11-28", the re-run (2026-11-28, after the restart; three runs; one-minute load average 9.81 at the start and 28.13 at the end of its batch); the baseline cells are the first run (its re-run and third run: the paragraphs above). In the re-run the index loop took 13.4 to 14.0 ms per round in B. After "third run", the Chrome cells give the third run (2026-11-28, evening, quiet machine; three runs, in run order, at one-minute load averages of 2.42, 1.76 and 1.61 at their starts), in which the index loop took 13.4 to 13.5 ms per round in B ✅[^lab-matrix]:

| Form | A: baseline | A: Chrome 158 | B: baseline | B: Chrome 158 |
|---|---|---|---|---|
| `for…of` | 9.5 to 10.0 | 0.88, 3.43, 8.47 (one per run; it was TurboFan code at entry in the first two); re-run 2026-11-28: 9.33, 9.32, 9.10 (TurboFan code at entry after the second and third run, at the same ratio); third run (2026-11-28, evening, quiet machine): 0.93, 0.96, 9.34 (TurboFan code at entry in the first two, Sparkplug code in the third) | 1.15 to 1.22 | 0.96 to 0.97; re-run 2026-11-28: 0.96; third run (2026-11-28, evening, quiet machine): 0.96, 0.96, 0.96 |
| `forEach` | 6.7 to 7.1 | 6.46 to 7.17; re-run 2026-11-28: 7.16 to 7.21; third run (2026-11-28, evening, quiet machine): 6.79, 7.50, 7.22 | 1.84 to 1.94 | 2.64 to 2.67; re-run 2026-11-28: 2.67 to 2.70; third run (2026-11-28, evening, quiet machine): 2.67, 2.67, 2.66 |
| `reduce` | 6.6 to 7.0 | 6.12 to 6.73; re-run 2026-11-28: 6.59 to 6.76; third run (2026-11-28, evening, quiet machine): 6.35, 6.96, 6.89 | 0.81 to 0.85 | 0.99 to 1.00; re-run 2026-11-28: 1.00 to 1.01; third run (2026-11-28, evening, quiet machine): 1.01, 1.01, 0.99 |

The index loop was TurboFan code at entry in A in all three runs, and in the three of the third run ✅[^lab-matrix]. In the visible window (three runs): in A `for…of` took 8.66 to 9.65, `forEach` 6.72 to 7.76 and `reduce` 6.35 to 7.05 times as long as the index loop; in B 0.96 to 0.97, 2.67 to 2.70 and 1.00 to 1.01. With `--no-efficiency-mode` (three runs): B 0.96 to 0.97, 2.67 to 2.70 and 0.99 to 1.01; re-run (2026-11-28, after the restart; the batch and load of the table): B 0.96, 2.65 to 2.69 and 0.99 to 1.00, the index loop at 13.5 to 13.6 ms, and in A `for…of` 0.96, 0.96 and 9.01 (TurboFan code at entry in the first two), `forEach` 7.08 to 7.46, `reduce` 6.53 to 7.01 ✅[^lab-matrix]; third run (2026-11-28, evening, quiet machine; three runs at one-minute load averages of 2.39, 1.86 and 1.56): B 0.96, 2.67 and 0.99 to 1.01, the index loop at 13.4 to 13.5 ms, and in A `for…of` 9.79 (Sparkplug code at entry), 0.97 and 0.97 (TurboFan code at entry), `forEach` 7.50 to 7.60, `reduce` 6.99 to 7.10 ✅[^lab-matrix]. With the default headless flags, a backgrounded renderer, two of three runs gave the same B ratios (0.96 to 0.97, 2.67 to 2.68, 1.00); in the third every function, in A and in B, stayed Maglev code: the index loop took 25 ms in B instead of 13.6 to 14.2, and `for…of`, `forEach` and `reduce` took 2.42, 2.38 and 4.02 times as long (the first agent saw the same once in three runs: 26.0 ms, 2.35, 2.37, 3.98); in the re-run (2026-11-28, after the restart; the batch and load of the table) all three default headless runs ended in TurboFan code, B 0.96 to 0.97, 2.69 to 2.70 and 1.00 to 1.01 with the index loop at 13.5 ms, A `for…of` 9.30, 0.97 and 8.85, `forEach` 7.24 to 7.49, `reduce` 6.70 to 6.95, so over both runs 1 of 6 default headless runs ended in Maglev code. In the third run (2026-11-28, evening, quiet machine; three default headless runs at one-minute load averages of 2.55, 1.90 and 1.67) the second run ended every function of B in Maglev code, with the index loop at 24.5 ms in B and `for…of`, `forEach` and `reduce` at 2.39, 2.38 and 3.98 times as long, and in A the index loop and `for…of` in Maglev code and `forEach` and `reduce` in Sparkplug code (2.36, 4.26 and 4.08); the other two ended in TurboFan code, B 0.96, 2.67 to 2.68 and 1.00 to 1.01 with the index loop at 13.4 to 13.5 ms, A `for…of` 0.96 and 0.97, `forEach` 7.47 and 7.52, `reduce` 6.95 and 6.99 ✅[^lab-matrix]. Over the three runs 2 of 9 default headless runs ended in Maglev code, and the one that did on the quiet machine shows that it comes without load too ✅[^lab-matrix]. So in Chrome, when B ended in TurboFan code, `forEach` was the slowest form and `reduce` was not faster than the index loop; when it ended in Maglev code, `reduce` was the slowest. These are ratios of one function body on one machine, measured here, not general ratios. In a hidden tab of a visible window (three runs, first run (2026-11-28), §6.2; the script ran as the first script of a navigated page, which by itself gives Maglev code in a front tab, and the control without that effect kept the §6.2 probe in Maglev code in 15 of 15 hidden runs: §6.2, "What this means for the hidden-tab results above") every function stayed Maglev code, except `forEach` and `reduce` in A (Sparkplug): in A `for…of` took 2.44 to 2.45, `forEach` 4.28 to 4.39 and `reduce` 4.02 to 4.16 times as long as the index loop, in B 2.49 to 2.56, 2.38 to 2.45 and 4.04 to 4.15, and the index loop took 25.2 to 25.9 ms per round in B. Three runs in the front tab on the same day: B 0.96, 2.67 and 1.00 to 1.01 with the index loop at 13.8 to 13.9 ms, A 8.90 to 9.72, 6.89 to 7.52 and 6.45 to 7.04. A review repeated it (two runs each, machine under load): hidden tab, every function again Maglev code except `forEach` and `reduce` in A (Sparkplug), in B 2.43 to 2.54, 2.38 and 3.99 to 4.01 with the index loop at 24.7 to 26.0 ms; front tab, B 0.97 to 0.98, 2.65 to 2.66 and 0.99 to 1.01 with the index loop at 13.6 to 14.1 ms, but in A `for…of` took 9.2 times as long as the index loop in one run (Sparkplug code) and 0.92 in the other (TurboFan code), so the A figure for `for…of` in the front tab is not stable. Re-run (2026-11-28, after the restart; one browser window at a time; three runs each; load not recorded): hidden tab, the same tiers, in A 2.40 to 2.45, 4.29 to 4.34 and 4.10 to 4.21, in B 2.55 to 2.56, 2.38 to 2.42 and 4.03 to 4.12, the index loop at 24.6 to 24.7 ms in B; front tab, B 0.96 to 0.97, 2.67 to 2.69 and 1.00 to 1.01 with the index loop at 13.5 to 14.3 ms, A `forEach` 7.18 to 7.47 and `reduce` 6.71 to 7.07, and `for…of` again 0.93 in one run (TurboFan code) and 9.26 and 9.52 in the others. Over both runs (eight hidden-tab and eight front-tab runs): in a hidden tab every function stayed Maglev code in B, the index loop took 24.6 to 26.0 ms per round there against 13.5 to 14.3 ms in the front tab, and `reduce` was the slowest form in B; in the front tab `forEach` was the slowest form in B (2.65 to 2.70 times the index loop) ✅[^lab-matrix]. Third run (2026-11-28, evening, quiet machine; one browser window at a time; three runs each; one-minute load average 2.29 to 2.71 at the starts of the hidden-tab runs and 1.88 to 2.15 of the front-tab runs): hidden tab, the same tiers, in A 2.42 to 2.44, 4.25 to 4.38 and 4.07 to 4.12, in B 2.50 to 2.55, 2.32 to 2.34 and 3.95 to 3.97, the index loop at 24.5 to 26.0 ms in B; front tab, B 0.95 to 0.96, 2.64 to 2.66 and 0.99 to 1.00 with the index loop at 13.1 to 13.2 ms, A `forEach` 6.70 to 7.30 and `reduce` 6.25 to 6.94, and `for…of` 0.90, 7.87 and 9.33 (TurboFan code after the run in all three; that it reached TurboFan at a different round in each is an inference) ✅[^lab-matrix]. Over the three runs (eleven hidden-tab and eleven front-tab runs) the statements above hold: the index loop took 24.5 to 26.0 ms per round in a hidden tab against 13.1 to 14.3 ms in the front tab, `reduce` was the slowest form in B in a hidden tab and `forEach` (2.64 to 2.70 times the index loop) in the front tab; the A figure for `for…of` in the front tab was not stable in any of the three runs ✅[^lab-matrix].

Which code ran in A in the baseline: `--trace-osr` on a copy of the script with workload B removed printed 201 `OSR - entry` lines each for the `for` loop and the `for…of` loop and none for `forEach` and `reduce`, so only the first two ran their loop in on-stack-replacement code ✅[^lab]. `forEach` and `reduce` loop inside the built-in, which calls the callback once per item; the enclosing function was not TurboFan code, so the callback cannot have been inlined into it (an inference; the inlining of those callbacks into TurboFan callers is §3.9). The point is that the answer to "is `forEach` slower than `for`" depends on which tier runs the code. In B, the `forEach` callback adds into `s`, a variable of the outer function, which may explain part of its gap (an inference; the lab did not isolate it).

<details><summary>Script <code>loops-bench.mjs</code>: timing, measured here</summary>

```js
// Run: node --allow-natives-syntax loops-bench.mjs
// Timing, measured on one machine: per workload, 1 warm-up round, then 9 rounds; the median per loop form.
const forms = {
  'for (let i ...)': (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; },
  'for...of': (a) => { let s = 0; for (const v of a) s += v; return s; },
  'forEach': (a) => { let s = 0; a.forEach((v) => { s += v; }); return s; },
  'reduce': (a) => a.reduce((s, v) => s + v, 0),
};
const tier = (f) => { const s = %GetOptimizationStatus(f); return s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : s & 32768 ? 'Sparkplug' : 'Ignition'; };
const median = (xs) => [...xs].sort((x, y) => x - y)[xs.length >> 1];
let check = 0;
// A: 20 calls per round over 1 000 000 items (few calls: the loop is optimized by OSR)
// B: 20 000 calls per round over 1 000 items (many calls: the whole function is optimized)
for (const [label, n, calls] of [['A: 1e6 items x 20 calls', 1_000_000, 20], ['B: 1e3 items x 20000 calls', 1_000, 20_000]]) {
  const arr = Array.from({ length: n }, (_, i) => i % 100);       // packed small integers
  const times = Object.fromEntries(Object.keys(forms).map((k) => [k, []]));
  for (let round = 0; round < 10; round++) {
    for (const [name, f] of Object.entries(forms)) {
      const t0 = process.hrtime.bigint();
      for (let r = 0; r < calls; r++) check += f(arr);
      if (round > 0) times[name].push(Number(process.hrtime.bigint() - t0) / 1e6);  // round 0 = warm-up
    }
  }
  console.log(label);
  for (const [name, ts] of Object.entries(times))
    console.log(`  ${name.padEnd(16)} median ${median(ts).toFixed(1).padStart(6)} ms per round   entry tier after: ${tier(forms[name])}`);
}
console.log('checksum', check);
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax loops-bench.mjs`. The times change from run to run; the quoted output is the first of four runs, and the order of the forms stayed the same in all four.

```text
A: 1e6 items x 20 calls
  for (let i ...)  median   14.5 ms per round   entry tier after: Sparkplug
  for...of         median  137.1 ms per round   entry tier after: Sparkplug
  forEach          median  103.0 ms per round   entry tier after: Sparkplug
  reduce           median  101.7 ms per round   entry tier after: Sparkplug
B: 1e3 items x 20000 calls
  for (let i ...)  median   10.5 ms per round   entry tier after: TurboFan
  for...of         median   12.1 ms per round   entry tier after: TurboFan
  forEach          median   19.3 ms per round   entry tier after: TurboFan
  reduce           median    8.5 ms per round   entry tier after: TurboFan
checksum 79200000000
```
</details>

**Another body, other sizes, a warm-up.** The script `loops-var.mjs` repeats the timing with four workloads (1 000 000 items x 5 calls, 100 000 x 200, 10 000 x 2 000, 100 x 200 000), two loop bodies (the plain sum, and `if (v & 1) s += v * v`), a warm-up of up to 30 000 calls and 7 timed rounds. Three runs, ratios to the index loop, lowest to highest (first run, 2026-11-26, load not recorded; after "re-run 2026-11-28", the three runs of the re-run, 2026-11-28, after the restart, load not recorded, with the same tiers in every row; after "third run", its three runs, 2026-11-28, evening, quiet machine, at one-minute load averages of 2.65, 2.03 and 1.71 at their starts, again with the same tiers in every row) ✅[^lab-matrix]:

| Body and workload | `forEach` | `reduce` | Tier of `for` / `forEach` / `reduce` afterwards |
|---|---|---|---|
| sum, 1e6 items x 5 calls | 6.6 to 8.0; re-run 2026-11-28: 6.66 to 6.79; third run (2026-11-28, evening, quiet machine): 6.64 to 6.85 | 6.5 to 8.7; re-run 2026-11-28: 6.51 to 6.71; third run (2026-11-28, evening, quiet machine): 6.57 to 6.63 | Sparkplug / Sparkplug / Sparkplug |
| sum, 1e5 x 200 | 5.3; re-run 2026-11-28: 5.29 to 5.32; third run (2026-11-28, evening, quiet machine): 5.28 to 5.29 | 10.0 to 44.8; re-run 2026-11-28: 9.86 to 9.96; third run (2026-11-28, evening, quiet machine): 9.75 to 9.88 | TurboFan / Maglev / Maglev |
| sum, 1e4 x 2 000 | 1.87 to 1.90; re-run 2026-11-28: 1.87 to 1.91; third run (2026-11-28, evening, quiet machine): 1.84 to 1.90 | 0.82 to 0.87; re-run 2026-11-28: 0.82 to 0.83; third run (2026-11-28, evening, quiet machine): 0.80 to 0.84 | all TurboFan |
| sum, 100 x 200 000 | 1.71 to 1.73; re-run 2026-11-28: 1.72 to 1.73; third run (2026-11-28, evening, quiet machine): 1.73 to 1.75 | 0.87 to 0.89; re-run 2026-11-28: 0.88; third run (2026-11-28, evening, quiet machine): 0.89 | all TurboFan |
| odd squares, 1e6 x 5 | 4.8 to 4.9; re-run 2026-11-28: 4.90 to 4.93; third run (2026-11-28, evening, quiet machine): 4.93 to 4.94 | 4.8 to 4.9; re-run 2026-11-28: 4.87 to 4.94; third run (2026-11-28, evening, quiet machine): 4.87 to 4.90 | Sparkplug / Ignition / Ignition |
| odd squares, 1e5 x 200 | 3.0; re-run 2026-11-28: 3.01 to 3.07; third run (2026-11-28, evening, quiet machine): 2.99 to 3.03 | 8.9 to 41.5; re-run 2026-11-28: 8.83 to 8.94; third run (2026-11-28, evening, quiet machine): 8.82 to 8.89 | TurboFan / Maglev / Maglev |
| odd squares, 1e4 x 2 000 | 1.30 to 1.41; re-run 2026-11-28: 1.29 to 1.41; third run (2026-11-28, evening, quiet machine): 1.29 to 1.41 | 1.28 to 1.40; re-run 2026-11-28: 1.29 to 1.40; third run (2026-11-28, evening, quiet machine): 1.29 to 1.41 | all TurboFan |
| odd squares, 100 x 200 000 | 1.41 to 1.45; re-run 2026-11-28: 1.38 to 1.39; third run (2026-11-28, evening, quiet machine): 1.39 | 1.28 to 1.35; re-run 2026-11-28: 1.34 to 1.35; third run (2026-11-28, evening, quiet machine): 1.35 | all TurboFan |

What holds across these cases: when all three functions end as TurboFan code, `forEach` was 1.3 to 1.9 times slower than the index loop. What does not: `reduce` was faster than the index loop only for the plain sum (0.80 to 0.89 over the three runs) and slower for the second body (1.28 to 1.41 over the three runs), so "`reduce` faster than `for`" is true of that one body; and between the two workload kinds there is a middle one (100 000 items x 200 calls) where `for` reached TurboFan while `forEach` and `reduce` stayed in Maglev, and they were 3 to 45 times slower. The tier column is the status after the run (the same in all three runs), so a function that reached TurboFan late shows TurboFan. On the other macOS builds (V8 12.4, 14.1 and 15.0; the ranges are over the first agent's four runs and a review's three more, §6.4) these conclusions changed ✅[^lab-matrix]. On V8 12.4 (Maglev off) the middle workload ended all TurboFan, with `forEach` at 1.8 to 1.9 and `reduce` at 0.8 to 0.9, and for the second body the index loop was the slowest form (`forEach` and `reduce` 0.82 to 0.86). On V8 14.1, with all three as TurboFan code, `forEach` took 2.2 to 3.0 times as long, and `reduce` was faster than the index loop for both bodies (0.80 to 0.96). In Electron 43 (V8 15.0), `forEach` took 2.7 to 3.2 times as long for the sum and 4.6 to 6.3 times for the second body, and `reduce` 1.0 for the sum and 1.2 to 1.5 for the second body. On macOS with Node.js 24.22.1 (three runs) the table above held, with `forEach` at 1.4 to 2.1 when all three were TurboFan code. Measured in Chrome 158.0.8127.89 (V8 15.8, headless page, a page variant, three runs with `--disable-renderer-backgrounding`): with all three as TurboFan code, `forEach` took 2.61 to 3.13 times as long for the sum and 4.55 to 6.19 times for odd squares, and `reduce` 0.99 to 1.03 and 0.76 to 0.86; the middle workload left `forEach` and `reduce` in Maglev, as in the baseline. With `--no-efficiency-mode` (three runs) the ranges were 2.30 to 3.15 and 4.71 to 6.24 for `forEach` and 0.87 to 1.03 and 0.79 to 0.90 for `reduce`. With the default headless flags, one of three runs ended every function in Maglev code (`forEach` 2.4 to 2.6 and `reduce` 3.1 to 4.1 times the index loop in the four middle and large workloads) ✅[^lab-matrix]. Re-run (2026-11-28, after the restart, three runs each). Baseline (load not recorded): the same tiers in every row; with all three as TurboFan code, `forEach` 1.29 to 1.91, `reduce` 0.82 to 0.88 for the sum and 1.29 to 1.40 for odd squares; in the middle workload `forEach` 5.29 to 5.32 and 3.01 to 3.07, `reduce` 9.86 to 9.96 and 8.83 to 8.94. Node.js 24.22.1 on macOS (load not recorded): the same tiers; with all three as TurboFan code, `forEach` 1.36 to 1.97, `reduce` 0.84 to 0.89 for the sum and 1.35 to 1.74 for odd squares ✅[^lab-matrix]. V8 12.4, 14.1 and 15.0: §6.4. Chrome 158 headless (the batch of the table above, one-minute load average 9.81 at its start and 28.13 at its end): with `--disable-renderer-backgrounding` and all three as TurboFan code, `forEach` 2.59 to 3.09 (sum) and 4.69 to 6.25 (odd squares), `reduce` 0.98 to 1.02 and 0.77 to 0.89; with `--no-efficiency-mode` 2.57 to 3.07, 4.70 to 6.15, 0.95 to 1.02 and 0.78 to 0.89; the middle workload again left `forEach` and `reduce` in Maglev; with the default flags one of three runs again ended every function of the three smaller workloads of each body in Maglev code (`forEach` 2.39 to 2.55 and `reduce` 3.12 to 4.14 times the index loop). Over both runs the conclusions of this paragraph held ✅[^lab-matrix]. Third run (2026-11-28, evening, quiet machine; three runs each). Baseline (one-minute load average 1.71 to 2.65 at the starts): the same tiers in every row; with all three as TurboFan code, `forEach` 1.29 to 1.90, `reduce` 0.80 to 0.89 for the sum and 1.29 to 1.41 for odd squares; in the middle workload `forEach` 5.28 to 5.29 and 2.99 to 3.03, `reduce` 9.75 to 9.88 and 8.82 to 8.89. Node.js 24.22.1 on macOS (1.63 to 2.20): the same tiers; with all three as TurboFan code, `forEach` 1.39 to 1.94, `reduce` 0.84 to 0.86 for the sum and 1.35 to 1.41 for odd squares ✅[^lab-matrix]. Chrome 158 headless (1.59 to 2.62): with `--disable-renderer-backgrounding` and all three as TurboFan code, `forEach` 2.64 to 3.07 (sum) and 4.64 to 6.32 (odd squares), `reduce` 1.01 to 1.02 and 0.78 to 0.93; with `--no-efficiency-mode` 2.63 to 3.07, 4.64 to 6.32, 1.00 to 1.02 and 0.77 to 0.93; the middle workload again left `forEach` and `reduce` in Maglev; with the default flags two of three runs ended every function of the three smaller workloads of each body in Maglev code (`forEach` 2.39 to 2.54 and `reduce` 3.11 to 4.26 times the index loop), and the third ended as the flagged runs ✅[^lab-matrix]. Over the three runs the conclusions of this paragraph held; in default headless Chrome, 4 of 9 runs ended every function of those workloads in Maglev code (1 of 3, 1 of 3, 2 of 3), and the quiet machine did not make it rarer ✅[^lab-matrix]. The first run's `reduce` of 44.8 and 41.5 in the middle workload came back in neither later run (9.75 to 9.96 and 8.82 to 8.94) ✅[^lab-matrix].

<details><summary>Script <code>loops-var.mjs</code>: other bodies and sizes, measured here</summary>

```js
// Run: node --allow-natives-syntax loops-var.mjs   (loops-bench.mjs with other loop counts and another loop body; more warm-up, 7 timed rounds)
const bodies = {
  'sum': {
    'for': (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; },
    'forEach': (a) => { let s = 0; a.forEach((v) => { s += v; }); return s; },
    'reduce': (a) => a.reduce((s, v) => s + v, 0),
  },
  'odd squares': {
    'for': (a) => { let s = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v & 1) s += v * v; } return s; },
    'forEach': (a) => { let s = 0; a.forEach((v) => { if (v & 1) s += v * v; }); return s; },
    'reduce': (a) => a.reduce((s, v) => (v & 1 ? s + v * v : s), 0),
  },
};
const tier = (f) => { const s = %GetOptimizationStatus(f); return s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : s & 32768 ? 'Sparkplug' : 'Ignition'; };
const median = (xs) => [...xs].sort((x, y) => x - y)[xs.length >> 1];
let check = 0;
for (const [bname, forms] of Object.entries(bodies))
  for (const [n, calls] of [[1_000_000, 5], [100_000, 200], [10_000, 2000], [100, 200_000]]) {
    const arr = Array.from({ length: n }, (_, i) => i % 100);
    const times = Object.fromEntries(Object.keys(forms).map((k) => [k, []]));
    const warm = Math.min(15, Math.ceil(30000 / calls));   // warm-up rounds: up to 30 000 calls, at most 15 rounds
    for (let round = 0; round < warm + 7; round++)
      for (const [name, f] of Object.entries(forms)) {
        const t0 = process.hrtime.bigint();
        for (let r = 0; r < calls; r++) check += f(arr);
        if (round >= warm) times[name].push(Number(process.hrtime.bigint() - t0) / 1e6);
      }
    const m = Object.fromEntries(Object.entries(times).map(([k, v]) => [k, median(v)]));
    console.log(`${bname.padEnd(12)} ${String(n).padStart(7)} items x ${String(calls).padStart(6)} calls: for ${m.for.toFixed(1).padStart(6)} ms, forEach ${m.forEach.toFixed(1).padStart(6)} ms (x${(m.forEach / m.for).toFixed(2)}), reduce ${m.reduce.toFixed(1).padStart(6)} ms (x${(m.reduce / m.for).toFixed(2)}); tiers after: ${Object.keys(forms).map((k) => tier(forms[k])).join('/')}`);
  }
console.log('checksum', check);
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax loops-var.mjs`. One of the three runs:

```text
sum          1000000 items x      5 calls: for    3.8 ms, forEach   24.9 ms (x6.59), reduce   24.6 ms (x6.53); tiers after: Sparkplug/Sparkplug/Sparkplug
sum           100000 items x    200 calls: for    9.9 ms, forEach   52.0 ms (x5.27), reduce   99.0 ms (x10.04); tiers after: TurboFan/Maglev/Maglev
sum            10000 items x   2000 calls: for   10.3 ms, forEach   19.3 ms (x1.87), reduce    8.4 ms (x0.82); tiers after: TurboFan/TurboFan/TurboFan
sum              100 items x 200000 calls: for   10.8 ms, forEach   18.4 ms (x1.71), reduce    9.4 ms (x0.87); tiers after: TurboFan/TurboFan/TurboFan
odd squares  1000000 items x      5 calls: for    5.1 ms, forEach   24.4 ms (x4.76), reduce   24.9 ms (x4.86); tiers after: Sparkplug/Ignition/Ignition
odd squares   100000 items x    200 calls: for   10.9 ms, forEach   32.7 ms (x3.02), reduce  103.0 ms (x9.48); tiers after: TurboFan/Maglev/Maglev
odd squares    10000 items x   2000 calls: for   11.6 ms, forEach   15.1 ms (x1.30), reduce   14.8 ms (x1.28); tiers after: TurboFan/TurboFan/TurboFan
odd squares      100 items x 200000 calls: for   13.5 ms, forEach   19.6 ms (x1.45), reduce   17.3 ms (x1.28); tiers after: TurboFan/TurboFan/TurboFan
checksum 5920200000000
```
</details>

How long a function needs before the numbers settle is a separate result. The script `warmup.mjs` times 25 rounds of 2 000 calls over 10 000 items. In all three runs of the first run (2026-11-26, load not recorded) the first five rounds (10 000 calls) took 51 to 76 ms for `forEach` and 95 to 111 ms for `reduce`, against 9 to 12 ms for `for` (its first round: 14 to 20 ms). The sixth round was in between, and from the seventh round (after 12 000 calls) `forEach` mostly took 19 to 21 ms and `reduce` 8 to 10 ms, with an occasional 12 or 13 ms or 25 ms round. So a benchmark that stops before about 10 000 calls of this function measures the code before TurboFan optimized the callbacks ✅[^lab]. This holds for this one body and size on this build. Re-run (2026-11-28, after the restart, three runs, load not recorded): the first five rounds took 51 to 64 ms for `forEach` and 95 to 105 ms for `reduce`, against 10 ms for `for` (its first round: 13 to 19 ms); `reduce` took 8 to 12 ms from the seventh round on, mostly 9 (two rounds of 12), and `forEach` 19 to 21 ms from the seventh, eighth or ninth round on, so over both runs the numbers settled after 12 000 to 16 000 calls ✅[^lab-matrix]. Third run (2026-11-28, evening, quiet machine; three runs at one-minute load averages of 1.81, 1.89 and 1.60): the first five rounds took 51 to 65 ms for `forEach` and 95 to 111 ms for `reduce`, against 10 to 12 ms for `for` (its first round: 12 to 16 ms); the sixth round was in between (34 to 35 and 55 to 56 ms), and from the seventh round on, in all three runs, `forEach` took 19 to 20 ms (single rounds of 29 and 37) and `reduce` 8 to 9 ms (single rounds of 10 and 11). So over the three runs the numbers settled after 12 000 to 16 000 calls, after 12 000 in every run of the quiet machine ✅[^lab-matrix]. The point at which the numbers settle moved with the version: from the third round (after 4 000 calls) on V8 12.4, and from the tenth round (after 18 000 calls) on V8 14.1 and 15.0, where `forEach` then took 30 to 39 ms per round ✅[^lab-matrix]. The re-run (2026-11-28, after the restart, three runs each, load not recorded) gave the same rounds, with `forEach` at 19 to 21 ms on V8 12.4, 29 to 32 ms on V8 14.1 and 36 to 39 ms on V8 15.0 from then on ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; three runs each, one-minute load average 1.53 to 1.90 at their starts) gave the same rounds in all nine runs, with `forEach` at 19 to 20 ms on V8 12.4, 29 to 31 ms on V8 14.1 and 36 to 37 ms on V8 15.0 from then on (single rounds of 24, 44, and 43 and 44) ✅[^lab-matrix]. Measured in Chrome 158.0.8127.89 (V8 15.8, headless page, a page variant): from round 10 too, in the three runs with `--disable-renderer-backgrounding` (`forEach` 36 to 42 ms and `reduce` 13 to 16 ms from round 10 on, mostly 36 to 38 and 14), in the three with `--no-efficiency-mode`, and in two of three with the default flags; in the third default run neither settled (60 to 65 ms and 97 to 106 ms in every round). Re-run (2026-11-28, after the restart; three runs per mode; the headless batch of the loop table, one-minute load average 9.81 at its start and 28.13 at its end): from round 10 in all nine headless runs, the three with the default flags included, `forEach` at 38 ms in most rounds from round 10 on (single rounds up to 55; corrected on 2026-11-28 from the saved outputs: was "up to 54") and `reduce` at 14 to 17 ms (was "14 to 16"), against 63 to 81 ms and 99 to 105 ms in the first five rounds ✅[^lab-matrix]. Third run (2026-11-28, evening, quiet machine; three runs per mode, one-minute load average 1.69 to 2.26 at their starts): from round 10 in the three runs with `--disable-renderer-backgrounding`, the three with `--no-efficiency-mode` and two of three with the default flags, `forEach` at 35 to 38 ms and `reduce` at 13 to 15 ms from round 10 on, against 60 to 75 ms and 93 to 96 ms in the first five rounds; in the first default run neither settled (`forEach` 73 ms in the first round, then 60 to 62 ms, and `reduce` 97 to 103 ms in every round). Over the three runs the flagged runs settled from round 10 in 18 of 18, and the default runs in 7 of 9, the two that never settled coming in the first run and in the quiet third run ✅[^lab-matrix]. In a visible window (three runs of the first run, 2026-11-28, and three of the re-run, load not recorded) it settled from round 10 in all six, with `forEach` at 36 to 41 ms (one round at 48) and `reduce` at 14 to 16 ms from then on ✅[^lab-matrix]; in the third run (three runs at 2.41, 2.68 and 2.45) from round 10 too, with `forEach` at 35 to 38 ms and `reduce` at 13 to 16 ms, so in nine of nine visible-window runs ✅[^lab-matrix].

<details><summary>Script <code>warmup.mjs</code>: when do <code>forEach</code> and <code>reduce</code> settle?</summary>

```js
// Run: node --allow-natives-syntax warmup.mjs   (ms per round, 25 rounds of 2 000 calls over 10 000 items: when does each form settle?)
const forms = {
  'for': (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; },
  'forEach': (a) => { let s = 0; a.forEach((v) => { s += v; }); return s; },
  'reduce': (a) => a.reduce((s, v) => s + v, 0),
};
const arr = Array.from({ length: 10_000 }, (_, i) => i % 100);
let check = 0;
const rounds = {};
for (let round = 0; round < 25; round++) for (const [name, f] of Object.entries(forms)) {
  const t0 = process.hrtime.bigint();
  for (let r = 0; r < 2000; r++) check += f(arr);
  (rounds[name] ??= []).push(Math.round(Number(process.hrtime.bigint() - t0) / 1e6));
}
for (const k in rounds) console.log(k.padEnd(8), rounds[k].join(' '));
```

Run: `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node --allow-natives-syntax warmup.mjs`. The numbers are milliseconds per round; the first of three runs:

```text
for      20 15 10 10 10 10 10 10 10 10 10 10 10 10 10 11 10 10 11 11 10 11 10 10 10
forEach  76 56 54 54 55 44 20 19 20 19 19 21 19 19 20 21 20 19 20 20 25 19 19 19 19
reduce   104 97 98 99 97 58 9 9 8 8 8 8 8 9 8 12 9 9 9 8 13 8 9 8 8
```
</details>

## 5. Reference & invariants

### 5.1 `%GetOptimizationStatus` bits in V8 13.6

Names, bit numbers and order from `enum class OptimizationStatus` in `src/runtime/runtime.h` at tag 13.6.233.17 ✅[^runtime-h]; "Set when" from `Runtime_GetOptimizationStatus` in `src/runtime/runtime-test.cc` at the same tag ✅[^runtime-test]; "Seen" says which script showed the bit: `tiers.mjs` or `bits-extra.mjs` (§4.1) ✅[^lab]. The last column was found by experiment on V8 14.1 (Node.js 25.7.0) and V8 15.0 (Electron 43): the same two scripts, decoded with this layout, gave the same states as on 13.6, and `--always-turbofan` is a bad option there ✅[^lab-matrix]. Chrome 158 (V8 15.8) printed the same values as V8 14.1 in both scripts, so the last column holds there too ✅[^lab-matrix]. V8 12.4 (Node.js 22.23.4) printed the 13.6 values for every bit it showed (bits 19 to 23 were not seen there) ✅[^lab-matrix].

| Bit | Value | Name | Set when | Seen | V8 14.1 and 15.0: bit (value) |
|---|---|---|---|---|---|
| 0 | 1 | IsFunction | the argument is a function | yes (`tiers.mjs`) | 0 (1) |
| 1 | 2 | NeverOptimize | the isolate does not use the optimizer | yes, with `--lite-mode` and `--jitless` (`bits-extra.mjs`) | 1 (2) |
| 2 | 4 | AlwaysOptimize | `--always-turbofan` or `--prepare-always-turbofan` | yes, with `--always-turbofan` (`bits-extra.mjs`) | gone |
| 3 | 8 | MaybeDeopted | `--deopt-every-n-times` | yes (`bits-extra.mjs`) | 2 (4) |
| 4 | 16 | Optimized | optimized code is attached and not marked for deopt | yes (`tiers.mjs`) | 3 (8) |
| 5 | 32 | Maglevved | that code is Maglev code | yes (`tiers.mjs`) | 4 (16) |
| 6 | 64 | TurboFanned | that code is TurboFan code | yes (`tiers.mjs`) | 5 (32) |
| 7 | 128 | Interpreted | the active tier is Ignition | yes (`tiers.mjs`) | 6 (64) |
| 8 | 256 | MarkedForOptimization | a synchronous TurboFan request is pending | yes (`tiers.mjs`) | 7 (128) |
| 9 | 512 | MarkedForConcurrentOptimization | a concurrent TurboFan request is pending | yes (`bits-extra.mjs`) | 8 (256) |
| 10 | 1024 | OptimizingConcurrently | a background compile is running (`tiering_in_progress()`) | yes (`bits-extra.mjs`) | 9 (512) |
| 11 | 2048 | IsExecuting | a frame of the function is on the stack | yes (`tiers.mjs`) | 10 (1024) |
| 12 | 4096 | TopmostFrameIsTurboFanned | that frame is TurboFan code | yes (`bits-extra.mjs`) | 11 (2048) |
| 13 | 8192 | LiteMode | `--lite-mode`, `--jitless`, or no TurboFan in the build | yes, with both flags (`bits-extra.mjs`) | 12 (4096) |
| 14 | 16384 | MarkedForDeoptimization | the attached optimized code is marked for deopt | no (not reached by the runs) | 13 (8192), by position only: not seen |
| 15 | 32768 | Baseline | Sparkplug code is attached | yes (`tiers.mjs`) | 14 (16384) |
| 16 | 65536 | TopmostFrameIsInterpreted | the frame is interpreted | yes (`tiers.mjs`) | 15 (32768) |
| 17 | 131072 | TopmostFrameIsBaseline | the frame is Sparkplug code | yes (`bits-extra.mjs`) | 16 (65536) |
| 18 | 262144 | IsLazy | the function is not compiled yet | yes (`tiers.mjs`) | 17 (131072) |
| 19 | 524288 | TopmostFrameIsMaglev | the frame is Maglev code | yes (`bits-extra.mjs`) | 18 (262144) |
| 20 | 1048576 | OptimizeOnNextCallOptimizesToMaglev | the flag `--optimize-on-next-call-optimizes-to-maglev` is on | yes (`bits-extra.mjs`) | 19 (524288) |
| 21 | 2097152 | OptimizeMaglevOptimizesToTurbofan | the flag `--optimize-maglev-optimizes-to-turbofan` is on | yes (`bits-extra.mjs`) | 20 (1048576) |
| 22 | 4194304 | MarkedForMaglevOptimization | a Maglev request is pending | yes (`tiers.mjs`) | 21 (2097152) |
| 23 | 8388608 | MarkedForConcurrentMaglevOptimization | a concurrent Maglev request is pending | yes, with the flag of bit 20 (`bits-extra.mjs`) | 22 (4194304) |

These bits are an interface for V8's own tests: the source comment says they "must be in sync with bits defined in test/mjsunit/mjsunit.js" ✅[^runtime-h]. The names and the "Set when" column are for tag 13.6.233.17; no other version's `runtime.h` was read. The 14.1 and 15.0 column comes from runs only, so decode with the table of the version you run, and check it with `tiers.mjs` first.

### 5.2 Tiering flags in this build

All defaults below were read from `node --v8-options` (script in §2.2) ✅[^lab]. The defaults on the other builds of the matrix are in §6.4 ("Other builds and versions"); nine of the flags of `flags.mjs` differ on at least one build ✅[^lab-matrix].

| Flag | Default | Effect |
|---|---|---|
| `--invocation-count-for-feedback-allocation` | 8 | Budget factor before a feedback vector exists |
| `--invocation-count-for-maglev` | 400 | Budget factor for Maglev |
| `--invocation-count-for-turbofan` | 3000 | Budget factor for TurboFan |
| `--minimum-invocations-after-ic-update` | 500 | Wait after an IC changes |
| `--max-optimized-bytecode-size` | 61440 | Bigger functions are never optimized |
| `--invocation-count-for-osr`, `--invocation-count-for-maglev-osr` | 500, 100 | Budgets once OSR code exists |
| `--osr-from-maglev` | off | No TurboFan OSR from Maglev OSR code |
| `--max-valid-polymorphic-map-count` | 4 | Maps per IC before megamorphic |
| `--max-inlined-bytecode-size`, `-small`, `-cumulative` | 460, 27, 920 | TurboFan inlining limits |
| `--max-maglev-inlined-bytecode-size` | 460 | Maglev inlining limit |
| `--turbo-escape`, `--maglev-escape-analysis` | on, on | Allocation removal |
| `--turbo-inline-array-builtins` | on | Inline array built-ins and their callbacks |
| `--sparkplug`, `--maglev`, `--turbofan`, `--turboshaft` | all on | The tiers |
| `--concurrent-recompilation`, `--concurrent-sparkplug`, `--baseline-batch-compilation` | all on | Background and batched compiles (the reason call counts vary) |

### 5.3 How to watch it

| Goal | Flag or native | Output to look for |
|---|---|---|
| Which tier runs `f` | `--allow-natives-syntax`, `%GetOptimizationStatus(f)` | the bits of §5.1 |
| When `f` is compiled | `--trace-opt` | `[marking … for optimization to MAGLEV …, reason: hot and stable]`, `[completed compiling … (target TURBOFAN_JS)]` |
| Why `f` left optimized code | `--trace-deopt`; `--trace-deopt-verbose` adds `deoptimize at <file:line:col>` | `[bailout (kind: deopt-eager, reason: wrong map) …]` |
| IC states | `--log-ic --logfile=<path> --no-logfile-per-isolate` (no `--trace-ic` in this build) | lines `LoadIC,…,<line>,<column>,<old>,<new>,<map>,<key>` |
| OSR | `--trace-osr` | `[OSR - entry. function: …, osr offset: …]` |
| Inlining | `--trace-turbo-inlining`, `--trace-maglev-inlining` | `Inlining … into …`, `Cannot consider … (reason: 5)` |
| Deterministic tier-up for a test | `--single-threaded` | same call numbers on every run (§2.2) |

All of these flags exist in this build ✅[^lab]. Node.js 24 ships V8 13.6: the release notes of 2025-05-06 say "The V8 engine is updated to version 13.6" ✅[^node24].

### 5.4 Invariants seen in this build

- A function leaves Ignition only after it has used up a budget set by its bytecode length ✅[^tiering] ✅[^lab].
- Sparkplug code does not depend on feedback, so it has nothing to deoptimize for ✅[^tiering] ✅[^sparkplug].
- Every deopt lands in the interpreter at a bytecode offset of the same function ✅[^lab].
- An IC state only moves towards megamorphic: `0 → 1 → P → N` ✅[^lab] ✅[^ic-cc].
- Inlining needs a callee with a feedback vector and bytecode within the limits ✅[^inl-heur] ✅[^lab].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Corrections: popular beliefs checked against V8 13.6

| Belief | Where it comes from | What the lab or the current source shows |
|---|---|---|
| "A `try`/`catch` prevents optimization" | The bluebird "Optimization killers" wiki listed "Functions that contain a try-catch statement" as not optimizable ✅[^bluebird]; it was true of Crankshaft ✅[^launch-tf] | For small functions on this build, TurboFan code existed for `try`/`catch`, `try`/`catch` that throws on every call, a `try`/`catch` around a loop and `try`/`finally`, both after forced optimization (status bit) and in natural tier-up (`natural.mjs`, inlining off); a `try`/`catch` function was also inlined into its caller ✅[^lab]. Measured in Chrome 158.0.8127.89 (V8 15.8, headless page): all ten forced subjects of `self.mjs` were TurboFan code; in natural tier-up all eighteen of `natural.mjs` were, with `--no-efficiency-mode`, while with Chrome's default flags 8 of them, controls without `try` included, stayed Maglev code after 40 000 calls (3 to 12 over ten runs, §3.8, §6.4) ✅[^lab-matrix]. The wiki itself now opens with "All this is wrong in TurboFan. (Node 8+)" ✅[^bluebird] |
| "`arguments` prevents optimization; never leak it" | The same wiki: "The `arguments` object must not be passed or leaked anywhere." ✅[^bluebird] | `arguments` read, looped over, stored in an outside variable, aliased in sloppy mode, and passed to `Math.max.apply` in strict mode: TurboFan code after forced optimization and in natural tier-up (the forced runs also inlined them with no deopt) ✅[^lab]. In Chrome 158: the same as for `try`/`catch` (row above) ✅[^lab-matrix] |
| "Functions over 600 characters are not inlined" | Crankshaft's rule, as written in 2013: "Large functions (>600 source characters including whitespace or 196 AST nodes) will not be inlined." ✅[^conrod] | TurboFan dropped source size in 2016: "The source size is not a real indicator for whether or not to inline a certain function." ✅[^cr-2361813002]. Callees with comments of 2 000 and 20 000 characters were inlined; the limit is the flag `--max-inlined-bytecode-size`, 460 bytes of bytecode by default: 456 bytes inlined, 466 not (§3.5) ✅[^lab] |
| "`forEach` is slower than `for`" | Common micro-benchmarks | Depends on the tier and the size (§4.2, measured here on Node.js 24.22.1, sum of small integers): 6.7 to 7.1 times slower with 1 000 000 items and 20 calls (only the `for` loop in OSR code), 1.84 to 1.94 times with 1 000 items and 20 000 calls (all TurboFan), over four runs; 6.67 to 7.1 and 1.84 to 1.94 over both runs (two runs), the re-run's three runs under a load of about 27 to 29 aside (7.40 to 8.48 and 2.02 to 2.67); 6.67 to 7.1 and 1.84 to 1.94 (three runs), the third run (2026-11-28, evening, quiet machine) giving 6.70 to 6.83 and 1.85 to 1.89 ✅[^lab-matrix]. With another body and other sizes the ratio ranged from 1.3 to 8 (and up to 45 for `reduce` in one middle case). `reduce` was faster than the index loop (0.81 to 0.89) for the plain sum in the TurboFan workloads, and slower (1.28 to 1.40) for a body with a condition ✅[^lab]. On V8 14.1 and 15.0 the TurboFan `forEach` ratio was 2.2 to 6.3, and on V8 12.4 `forEach` and `reduce` beat the index loop for the body with a condition (§4.2) ✅[^lab-matrix]. Measured in Chrome 158 (V8 15.8, headless, renderer not backgrounded): 2.64 to 2.70 with 1 000 items and 20 000 calls, 2.6 to 6.32 in the other TurboFan workloads (three runs, §4.2) ✅[^lab-matrix] |
| "Generators, `for…of` and `for…in` are not optimized" | The same wiki, with notes that they were optimized in later versions ✅[^bluebird] | TurboFan code, forced and natural, for the small generators and `for…in` loops tried; `for…of` forced only ✅[^lab]. In Chrome 158: the same as for `try`/`catch` (first row) ✅[^lab-matrix] |
| "`eval` and `with` are never optimizable" | The same wiki listed both under "likely never optimizable" ✅[^bluebird] | Simple functions with either (an `eval` of an expression using a parameter or a local variable; a `with` over an object, with and without a local variable read) were TurboFan code, forced and natural ✅[^lab]; in Chrome 158, the same as for `try`/`catch` (first row) ✅[^lab-matrix]. What `eval` does to the variables around it was not measured |
| "Calling with the wrong number of arguments is slow" | The arguments adaptor frame, removed in V8 8.9 ✅[^adaptor] | Fewer and more arguments: inlined, no deopt ✅[^lab] |
| "Feedback vectors are allocated after 1 KB of bytecode" | The V8 Lite post of 2019-09-12 ✅[^v8-lite] | In 13.6 the budget is `bytecode_length * invocation_count_for_feedback_allocation` ✅[^tiering], with the flag at 8 ✅[^lab]; the vector existed after 9 calls for a one-line and for a 60-statement function (`fv.mjs`, §2.3) ✅[^lab] |
| "A megamorphic site deopts again and again" | A reading of "deopt loops" | With `--single-threaded`, deopts stopped after the 5th shape in all 24 combinations of site kind, shape builder and phase length of §3.3; the site became `N` and stayed so. With the default flags one or two extra deopts appeared in 5 of 48 runs, never after the 5th shape ✅[^lab] |
| "Spread and `apply` are as cheap as a direct call" | — | Only literal arrays let the target be inlined; arrays in variables, `arguments` and rest forwarding did not ✅[^lab]. On the V8 15.0 builds run (Deno 2.9.8, Electron 43.7.7) arrays in variables were inlined too (§3.7); not checked in Chrome ✅[^lab-matrix] |
| "Up to four shapes stay fast (polymorphic)" | `js-runtime/v8-hidden-classes.md`, from a post of 2015 | The state limit is confirmed for loads and stores in 13.6: `P` for 2 to 4 maps, `N` at the 5th ✅[^lab] ✅[^ic-cc]. Whether `P` is as fast as a monomorphic site was not timed here; `performance/code-review/problem-classes-javascript-engine.md` times a polymorphic site of 4 shapes and finds it slower than one shape |

### 6.2 Pitfalls when measuring

- **Forcing optimization too early.** `%OptimizeFunctionOnNextCall` after 2 calls optimizes a function whose callees have no feedback vector yet, so nothing is inlined (§2.3) ✅[^lab]. Warm up with tens of calls first.
- **Integers that overflow in the benchmark itself.** An integer that grows past 2 ** 31 − 1 in code compiled for small integers deopts with `overflow` (§3.2) ✅[^lab]. With pointer compression on (Electron 43 with V8 15.0, and a Node.js 24 build with V8 13.6), an argument past 2 ** 30 − 1 deopted with `not a Smi` instead ✅[^lab-matrix]. Feed the values the measurement will use during warm-up.
- **Call counts vary between runs.** With the default flags, background compilation moves the call at which each tier appears; `--single-threaded` makes it repeat (§2.2) ✅[^lab]. In a headless Chrome 158 page (V8 15.8), V8's efficiency mode was on in some runs and delayed or stopped TurboFan, a different set of functions each time: with the default flags, 12, 10 and 5 of the 18 `natural.mjs` subjects stayed Maglev code after 40 000 calls in three runs, and the loop-timing page variant left every function in Maglev code in one of three runs (`tierup.mjs`: no TurboFan within 20 000 calls in two of three). In the re-run of 2026-11-28 the share was smaller: 4, 6, 7, 3 and 8 of the 18 in five runs, `tierup.mjs` without TurboFan in 1 of 5, `loops-var.mjs` all Maglev code in 1 of 3, and `loops-bench.mjs` and `warmup.mjs` in TurboFan code in 3 of 3 each. In the third run (2026-11-28, evening, quiet machine; timing scripts only, one-minute load average 1.67 to 2.55 at the starts of these nine runs) the share was not smaller: `loops-bench.mjs` all Maglev code in B in 1 of 3, `loops-var.mjs` all Maglev code in the three smaller workloads of each body in 2 of 3, and `warmup.mjs` never settled in 1 of 3, so over the three runs 2 of 9, 4 of 9 and 2 of 9: a quiet machine does not prevent it ✅[^lab-matrix]. With the Chrome flag `--disable-renderer-backgrounding` (a Chrome flag, not a V8 flag) or the V8 flag `--no-efficiency-mode`, TurboFan came in every run (three runs each of `natural.mjs`, `tierup.mjs` and the three timing scripts; the 18 subjects reached TurboFan at the same calls in all six runs; in the third run, three runs of each timing script with each flag, TurboFan in all eighteen). The page's `document.visibilityState` was `visible` in every headless run, so the page cannot see the cause; that the headless renderer is treated as a background process is an inference from the flag's effect. In a visible (not headless) Chrome window, the probe below. First run (2026-11-28; load not recorded), five runs per mode: in the front tab it reached TurboFan code in 5 of 5 runs, and when its tab was not in front it did in 0 of 15; in a tab behind another tab, in a minimized window and in a window covered by another window, the status was `25` (Maglev code) at all twelve readings, `document.visibilityState` was `hidden`, and the 200 000 timed calls took 38.4 to 48.3 ms against 23.5 to 25.7 ms in the front tab ✅[^lab-matrix] (in these hidden-mode runs the probe ran as the first script of a navigated page, which by itself gives Maglev code in a front tab: see "What this means for the hidden-tab results above" below; the control without that effect: Maglev code in 15 of 15 hidden runs). Re-run (2026-11-28, after the restart), with one browser window at a time and every run checked for the page's visibility at start and end: in the front tab its final status was TurboFan code in 10 of 10 runs, and when its tab was not in front it was TurboFan code in 0 of 24. In a tab behind another tab, in a minimized window and in a window covered by another window (eight runs each), the status was `25` (Maglev code) at all twelve readings, `document.visibilityState` was `hidden`, and the 200 000 timed calls took 39.2 to 41.6 ms in the nine runs made with the machine quiet (load average 2.90 to 3.51) and 40.8 to 58.5 ms in the first five runs of each mode (the first four ran beside the headless batch whose log read 9.81 at its start and 28.13 at its end, and the E6 and E8 runs after it, 27.09 to 19.87; the fifth came after those logs, load not recorded; corrected on 2026-11-28 from the saved outputs: was "load average 10 to 28"), against 23.0 to 27.5 ms in the front tab. In two front-tab runs of that part (the fourth, beside the headless batch, and the fifth, after its logs), the status stayed `537` (Maglev code with a TurboFan compile running in the background) at all twelve readings and reached `41` only at the end, and the timed calls took 52.4 and 59.0 ms: a busy machine delays the background TurboFan compile in the front tab too. Over both runs, the front tab ended in TurboFan code in 15 of 15 runs and a tab not in front in 0 of 39, and every run not in front was slower than every front-tab run except the two under load. Third run (2026-11-28, evening, quiet machine; one browser window at a time, every run checked for the page's visibility at start and end; three runs per mode; one-minute load average 1.94 to 2.71 at the starts of the front-tab runs and 1.94 to 2.76 of the others): in the front tab TurboFan code in 3 of 3 runs, `537` at the first one or two readings and `41` from then on, 23.4 to 24.5 ms; not in front 0 of 9, `25` at all twelve readings, `hidden`, 46.7 to 47.9 ms in a tab behind another tab, 47.3 to 47.5 ms in a minimized window and 40.4 to 46.9 ms in a covered window ✅[^lab-matrix]. So over the three runs the front tab ended in TurboFan code in 18 of 18 runs and a tab not in front in 0 of 48; a TurboFan compile pending to the end came only in the re-run's two front-tab runs under load (0 of 5 in the first run, 0 of 3 on the quiet machine); and the re-run's 39.2 to 41.6 ms for a tab not in front was not a property of a quiet machine: on the quiet machine the time was 40.4 to 47.9 ms, the spread of the first run (38.4 to 48.3) ✅[^lab-matrix]. Starting the script as soon as the tab was hidden, or 3 or 15 seconds later, changed nothing (first run: three runs each, Maglev code in all nine; re-run: three runs each, eight for 3 seconds, Maglev code in all; third run: three runs each, Maglev code in all nine) ✅[^lab-matrix]. A hidden tab that went on calling the function on a timer for 20 seconds, 5 460 000 calls in all, stayed Maglev code to the end in 3 of 3 runs, in each run. In a hidden tab, `--disable-renderer-backgrounding` and `--no-efficiency-mode` each gave TurboFan code in 3 of 3 runs, in each run (the third run included: 22.4 to 31.0 ms), as in the headless page, so the two look like one mechanism (the sources, §6.4). An earlier probe by the same method: TurboFan in 11 of 11 flagged headless runs, in 6 of 11 default headless runs, and in 6 of 6 visible runs; the five default headless runs of 2026-11-28 all reached TurboFan, and so did five more and three flagged ones in the re-run (22.8 to 23.5 ms), and three default ones (22.8 to 23.2 ms) and three flagged ones (23.3 to 27.3 ms) in the third run ✅[^lab-matrix]. In a visible window `loops-bench.mjs`, `natural.mjs`, `tierup.mjs` and `warmup.mjs` gave the results of the flagged headless runs, and in a hidden tab `loops-bench.mjs` stayed Maglev code (§4.2, §6.4); the third run repeated this for `loops-bench.mjs` and `warmup.mjs` (3 of 3 runs each) ✅[^lab-matrix]. So: headless Chrome without the flag, and a tab of a visible Chrome that is not in front, can time Maglev code where the front tab times TurboFan code. A hidden tab shown again, workers, and Energy Saver: the bullets below. A tab hidden after its code reached TurboFan, a visible window without the focus, and the cause of the smaller slowdown with `--disable-renderer-backgrounding`: the bullets after the worker and battery-saver bullets (run of 2026-11-28, evening). Headless Chromium on Linux: the bullet after those. Not run: a Linux desktop with real tabs; Windows; phones; battery power ✅[^lab-matrix]. Windows was run later (2026-12-02): the bullet "Chrome 158 on Windows 11 x64" below.

<details><summary>The probe: one small function, in a visible window, a hidden tab and headless Chrome 158</summary>

```js
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0; const seen = [];
for (let n = 1; n <= 60000; n++) {
  acc += hot(n, 3);
  if (n % 5000 === 0) seen.push(eval('%GetOptimizationStatus(hot)'));
}
const t0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const t1 = performance.now();
console.log('status every 5000 calls:', seen.join(' '), '| final', eval('%GetOptimizationStatus(hot)'), '| 200k calls ms', (t1 - t0).toFixed(1), '| visibility', document.visibilityState, 'hasFocus', document.hasFocus(), acc);
```

Each run printed one line; the status after every 5 000 calls (`41` = TurboFan code, `537` = Maglev code plus bit 512, V8 15.8 layout, §4.1), the final status, the milliseconds for 200 000 timed calls, and whether the page had focus. Three runs per mode, `--js-flags=--allow-natives-syntax`:

```text
window 1: status 537 537 537 41 41 41 41 41 41 41 41 41 | final 41 | ms 25.7 | visible hasFocus true
window 2: status 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | ms 24.3 | visible hasFocus true
window 3: status 537 537 41 41 41 41 41 41 41 41 41 41 | final 41 | ms 24.8 | visible hasFocus true
headless default 1: status 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | ms 24.5 | visible hasFocus true
headless default 2: status 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | ms 23.7 | visible hasFocus false
headless default 3: status 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | ms 24.3 | visible hasFocus false
headless nobg 1: status 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | ms 23.9 | visible hasFocus false
headless nobg 2: status 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | ms 23.7 | visible hasFocus false
headless nobg 3: status 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | ms 24.8 | visible hasFocus false
```

The default headless runs all reached TurboFan here, although 5 of 11 earlier ones did not: it is a race, so a count of three says little about the share. The visible window: Chrome started without `--headless`, with `--user-data-dir=<an empty folder>`, `--remote-debugging-port=<port>` and `--js-flags=--allow-natives-syntax`, opening a `file://` page that holds the script; the page's `console.log` lines are written into `document.title`, and the title is read from `http://127.0.0.1:<port>/json/list` once it starts with a marker word. A window opens for a few seconds and the browser is then closed.

The runs of 2026-11-28 (five per mode, the same script and flags) printed the probe's own line. The page was served from a small HTTP server on 127.0.0.1 and posted its `console.log` lines back to it with `fetch`. For a hidden tab, Chrome started with `--remote-debugging-port=<port>` on a blank page of that server; a waiting page was opened as a new tab with the DevTools protocol's `Target.createTarget`, and a second `Target.createTarget` with `about:blank` put another tab in front of it. The waiting page polls `document.visibilityState` every 200 ms; when it reads `hidden`, it waits a settle time (3 000 ms unless stated) and only then replaces itself (`location.replace`) with the page that holds the script, in the same hidden tab. For a minimized window the second step is `Browser.setWindowBounds` with `windowState: 'minimized'` instead; for a covered window, a new window (`Target.createTarget` with `newWindow: true`) is placed over the test window with `Browser.setWindowBounds` and brought to the front with `Target.activateTarget`. Summary of the first run (2026-11-28; load not recorded), five runs each: front tab of a visible window 5 of 5 TurboFan, 23.5 to 25.7 ms; hidden tab 0 of 5, 38.4 to 48.2 ms; minimized window 0 of 5, 46.8 to 47.5 ms; covered window 0 of 5, 40.1 to 48.3 ms; default headless 5 of 5, 23.0 to 23.7 ms. Hidden tab with a settle time of 0 ms and of 15 000 ms: 0 of 3 each, 46.3 to 47.4 and 41.3 to 47.3 ms; with `--disable-renderer-backgrounding` or with `--js-flags=--allow-natives-syntax,--no-efficiency-mode`: 3 of 3 each, 22.3 to 28.1 ms ✅[^lab-matrix]. Summary of the re-run (2026-11-28, after the restart; one browser window at a time; a run whose page did not report the visibility its mode needs would have been discarded, and none was; the first four runs of each windowed mode ran beside the headless batch and the E6 and E8 runs after it, whose logs read 9.81 to 28.13 and then 27.09 to 19.87, the fifth after those logs (load not recorded), the last five front-tab runs logged at 3.10 to 5.25 and the last three of each other mode at 2.90 to 3.51; corrected on 2026-11-28 from the saved outputs: was "the first five runs of each windowed mode under a one-minute load average of 10 to 28"): front tab of a visible window 10 of 10 TurboFan at the end, 23.0 to 27.5 ms in the eight runs where the TurboFan compile had finished by the third reading (`537` at the first one or two readings in six of them; corrected on 2026-11-28 from the saved outputs: was "where no compile stayed pending"), 52.4 and 59.0 ms in the fourth and fifth runs, where the status read `537` until the end; hidden tab 0 of 8, 39.2 to 47.2 ms; minimized window 0 of 8, 39.2 to 58.5 ms; covered window 0 of 8, 39.3 to 57.2 ms; default headless (`--headless=new` through the same runner, at the start of the batch with a load average of 9.81) 5 of 5, 22.8 to 23.4 ms, and with `--disable-renderer-backgrounding` through the `--dump-dom` method 3 of 3, 23.2 to 23.5 ms (the two methods printed the same lines for `tiers.mjs` and `smi.mjs`). Hidden tab with a settle time of 0 ms and of 15 000 ms (load not recorded): 0 of 3 each, 45.3 to 48.2 and 41.0 to 47.2 ms; with `--disable-renderer-backgrounding` or with `--js-flags=--allow-natives-syntax,--no-efficiency-mode`: 3 of 3 each, 23.3 to 30.7 ms. Summary of the third run (2026-11-28, evening, quiet machine; one browser window at a time, none marked invalid; three runs each; one-minute load average 1.53 to 2.98 at the starts of these 30 runs): front tab of a visible window 3 of 3 TurboFan, 23.4 to 24.5 ms (`537` at the first one or two readings, never to the end); hidden tab 0 of 3, 46.7 to 47.9 ms; minimized window 0 of 3, 47.3 to 47.5 ms; covered window 0 of 3, 40.4 to 46.9 ms; default headless (`--headless=new` through the same runner) 3 of 3, 22.8 to 23.2 ms, and with `--disable-renderer-backgrounding` through the `--dump-dom` method 3 of 3, 23.3 to 27.3 ms. Hidden tab with a settle time of 0 ms and of 15 000 ms: 0 of 3 each, 39.8 to 47.6 and 43.1 to 47.0 ms; with `--disable-renderer-backgrounding` 3 of 3, 27.4 to 31.0 ms, and with `--js-flags=--allow-natives-syntax,--no-efficiency-mode` 3 of 3, 22.4 to 30.9 ms ✅[^lab-matrix]. Over both runs the order is the same: TurboFan code and the shortest times in the front tab, headless and the two flagged hidden-tab modes; Maglev code and longer times in every mode not in front; the third run kept that order in every mode ✅[^lab-matrix]. The hidden-mode probes here were the inline scripts of a navigated page, so the hiding and the navigation were both present; the control without the navigation effect is in "What this means for the hidden-tab results above" below, and it kept Maglev code in 15 of 15 hidden runs ✅[^lab-matrix]. The first run of each, from both runs, and the first front-tab run under load (the third run's values are in the summary above, not in a block):

```text
# first run, 2026-11-28 (load not recorded)
status every 5000 calls: 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 25.7 | visibility visible hasFocus true 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 46.5 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 47.5 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 40.1 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 47.4 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 46.5 | visibility hidden hasFocus false 78000009
status every 5000 calls: 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 28.1 | visibility hidden hasFocus false 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 23.4 | visibility hidden hasFocus false 78000009
# re-run, 2026-11-28, after the restart, screen unlocked, one browser window at a time; the first four lines and the last ran beside the headless batch whose log read 9.81 at its start and 28.13 at its end, the others load not recorded
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 23.0 | visibility visible hasFocus true 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 47.2 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 47.2 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 46.7 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 45.3 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 41.0 | visibility hidden hasFocus false 78000009
status every 5000 calls: 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 23.5 | visibility hidden hasFocus false 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 27.2 | visibility hidden hasFocus false 78000009
status every 5000 calls: 537 537 537 537 537 537 537 537 537 537 537 537 | final 41 | 200k calls ms 52.4 | visibility visible hasFocus false 78000009
```

In order, in each run: front tab; hidden tab; minimized window; covered window; hidden tab with settle 0 ms; with settle 15 000 ms; hidden tab with `--disable-renderer-backgrounding`; hidden tab with `--no-efficiency-mode`; and in the re-run, front tab under load. `25` is Maglev code (1 + 8 + 16), `41` TurboFan code (1 + 8 + 32), `537` Maglev code with a TurboFan compile running in the background (512 = `OptimizingConcurrently`, + 25), V8 15.8 layout (§4.1).
</details>

<details><summary>Does Maglev code last in a hidden tab? The probe, then 20 seconds of batches on a timer</summary>

```js
// The probe, then more batches of calls on a timer for up to 20 s: does the status change while the tab stays hidden?
globalThis.__manualFinish = true;
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0; const seen = [];
for (let n = 1; n <= 60000; n++) {
  acc += hot(n, 3);
  if (n % 5000 === 0) seen.push(eval('%GetOptimizationStatus(hot)'));
}
const t0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const t1 = performance.now();
console.log('probe: status every 5000 calls:', seen.join(' '), '| final', eval('%GetOptimizationStatus(hot)'), '| 200k calls ms', (t1 - t0).toFixed(1), '| visibility', document.visibilityState);
const start = performance.now(); let batch = 0;
function more() {
  batch++;
  const b0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const b1 = performance.now();
  console.log(`batch ${batch} at ${((b0 - start) / 1000).toFixed(1)} s: 200k calls ms ${(b1 - b0).toFixed(1)}, status ${eval('%GetOptimizationStatus(hot)')}, visibility ${document.visibilityState}`);
  if (performance.now() - start < 20000) setTimeout(more, 0); else { console.log('checksum', acc); __finish(); }
}
setTimeout(more, 0);
```

The page starts hidden (hidden-tab method above) and stays hidden; `__manualFinish` and `__finish()` tell the page that posts the output back to wait for the last batch. Timers in a hidden tab fired about once per second after the first few. First run (2026-11-28; load not recorded), three runs with the default flags: status `25` at every reading, 26 batches over 19.9 s, 5 460 000 calls of `hot` in all; batches 1 to 3 (the first 0.1 s) took 43.2 to 50.8 ms, batches 4 to 26 took 49.0 to 441.0 ms (medians 185 to 197 ms). With `--no-efficiency-mode` (two runs) every reading was `41`, and the later batches still slowed (32.7 to 187.3 ms, against 24.7 to 28.4 ms in batches 1 to 3); with `--disable-renderer-backgrounding` (one run) every reading was `41` and every batch took 21.4 to 57.6 ms ✅[^lab-matrix]. Re-run (2026-11-28, after the restart; load not recorded), three runs with the default flags: the same status, batches and calls; batches 1 to 3 took 42.3 to 45.2 ms, batches 4 to 26 took 48.6 to 285.8 ms (medians 182 to 242 ms). With `--no-efficiency-mode` (three runs) every reading was `41`, and the later batches still slowed (30.5 to 243.9 ms, medians 122 to 131, against 25.1 to 27.6 ms in batches 1 to 3; three more runs of a reviewer, one-minute load average 2.90 to 4.55 logged at the end of each: medians 129.0 to 136.4 against 23.8 to 28.5); with `--disable-renderer-backgrounding` (four runs) every reading was `41`, batches 1 to 6 took 23.5 to 28.1 ms in the three runs of a reviewer, and later batches took 21.9 to 63.2 ms, medians 46.5 to 50.6, about 2 times the first three (the re-run's own run: 22.7 to 42.6 ms). Over both runs: with the default flags and with `--no-efficiency-mode` the later batches took several times as long as the first three, in Maglev and in TurboFan code alike, and with `--disable-renderer-backgrounding` the later batches stayed shortest (21.4 to 63.2 ms). So the later slowdown is not the tier. The status readings of the inline probe at the top of this script come with the navigation effect ("What this means for the hidden-tab results above" below); the later batches are timer tasks and do not. When it starts and how large it is: the bullet "A hidden tab slows long work by about 5 times" below. The first run of each:

```text
# first run, 2026-11-28 (load not recorded)
probe: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 42.0 | visibility hidden
batch 1 at 0.0 s: 200k calls ms 50.8, status 25, visibility hidden
batch 2 at 0.1 s: 200k calls ms 45.6, status 25, visibility hidden
batch 3 at 0.1 s: 200k calls ms 44.4, status 25, visibility hidden
batch 4 at 0.1 s: 200k calls ms 185.5, status 25, visibility hidden
batch 5 at 0.3 s: 200k calls ms 184.7, status 25, visibility hidden
batch 6 at 0.5 s: 200k calls ms 177.3, status 25, visibility hidden
batch 7 at 0.9 s: 200k calls ms 92.3, status 25, visibility hidden
batch 8 at 1.9 s: 200k calls ms 188.8, status 25, visibility hidden
batch 9 at 2.9 s: 200k calls ms 191.5, status 25, visibility hidden
batch 10 at 3.9 s: 200k calls ms 49.0, status 25, visibility hidden
batch 11 at 4.9 s: 200k calls ms 202.8, status 25, visibility hidden
batch 12 at 5.9 s: 200k calls ms 189.7, status 25, visibility hidden
batch 13 at 6.9 s: 200k calls ms 244.9, status 25, visibility hidden
batch 14 at 7.9 s: 200k calls ms 168.6, status 25, visibility hidden
batch 15 at 8.9 s: 200k calls ms 187.7, status 25, visibility hidden
batch 16 at 9.9 s: 200k calls ms 168.7, status 25, visibility hidden
batch 17 at 10.9 s: 200k calls ms 239.6, status 25, visibility hidden
batch 18 at 11.9 s: 200k calls ms 188.9, status 25, visibility hidden
batch 19 at 12.9 s: 200k calls ms 197.0, status 25, visibility hidden
batch 20 at 13.9 s: 200k calls ms 192.1, status 25, visibility hidden
batch 21 at 14.9 s: 200k calls ms 218.8, status 25, visibility hidden
batch 22 at 15.9 s: 200k calls ms 211.3, status 25, visibility hidden
batch 23 at 16.9 s: 200k calls ms 200.0, status 25, visibility hidden
batch 24 at 17.9 s: 200k calls ms 196.8, status 25, visibility hidden
batch 25 at 18.9 s: 200k calls ms 216.4, status 25, visibility hidden
batch 26 at 19.9 s: 200k calls ms 187.5, status 25, visibility hidden
checksum 1638000087
# re-run, 2026-11-28, after the restart, screen unlocked, one browser window at a time (load not recorded)
probe: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 40.0 | visibility hidden
batch 1 at 0.0 s: 200k calls ms 45.2, status 25, visibility hidden
batch 2 at 0.0 s: 200k calls ms 43.0, status 25, visibility hidden
batch 3 at 0.1 s: 200k calls ms 42.8, status 25, visibility hidden
batch 4 at 0.1 s: 200k calls ms 152.6, status 25, visibility hidden
batch 5 at 0.3 s: 200k calls ms 179.3, status 25, visibility hidden
batch 6 at 0.5 s: 200k calls ms 178.5, status 25, visibility hidden
batch 7 at 0.9 s: 200k calls ms 91.7, status 25, visibility hidden
batch 8 at 1.9 s: 200k calls ms 177.3, status 25, visibility hidden
batch 9 at 2.9 s: 200k calls ms 186.0, status 25, visibility hidden
batch 10 at 3.9 s: 200k calls ms 48.6, status 25, visibility hidden
batch 11 at 4.9 s: 200k calls ms 181.6, status 25, visibility hidden
batch 12 at 5.9 s: 200k calls ms 179.6, status 25, visibility hidden
batch 13 at 6.9 s: 200k calls ms 185.9, status 25, visibility hidden
batch 14 at 7.9 s: 200k calls ms 169.3, status 25, visibility hidden
batch 15 at 8.9 s: 200k calls ms 176.6, status 25, visibility hidden
batch 16 at 9.9 s: 200k calls ms 183.0, status 25, visibility hidden
batch 17 at 10.9 s: 200k calls ms 192.1, status 25, visibility hidden
batch 18 at 11.9 s: 200k calls ms 163.3, status 25, visibility hidden
batch 19 at 12.9 s: 200k calls ms 183.0, status 25, visibility hidden
batch 20 at 13.9 s: 200k calls ms 188.8, status 25, visibility hidden
batch 21 at 14.9 s: 200k calls ms 184.9, status 25, visibility hidden
batch 22 at 15.9 s: 200k calls ms 187.7, status 25, visibility hidden
batch 23 at 16.9 s: 200k calls ms 234.5, status 25, visibility hidden
batch 24 at 17.9 s: 200k calls ms 208.9, status 25, visibility hidden
batch 25 at 18.9 s: 200k calls ms 179.2, status 25, visibility hidden
batch 26 at 19.9 s: 200k calls ms 213.3, status 25, visibility hidden
checksum 1638000087
```
</details>

- **Background tabs run slower code.** In these runs, JavaScript that kept computing in a tab that was not in front (behind another tab, in a minimized window or under another window) ran as Maglev code. The probe's 200 000 timed calls took 38.4 to 48.3 ms there against 23.5 to 25.7 ms in the front tab in the first run (2026-11-28; load not recorded), and 39.2 to 58.5 ms (39.2 to 41.6 at a load average of about 3) against 23.0 to 27.5 ms in the re-run (2026-11-28, after the restart). The index loop of `loops-bench.mjs` took 25.2 to 25.9 ms per round in workload B against 13.8 to 13.9 in the first run, and 24.6 to 24.7 against 13.5 to 14.3 in the re-run (§4.2). Over both runs, a tab not in front took about 1.4 to 2.1 times as long as the front tab in the probe (first run 38.4 to 48.3 against 23.5 to 25.7 ms; re-run on the quiet machine 39.2 to 41.6 against 23.0 to 27.5 ms) and 1.7 to 1.9 times in the index loop, and up to 2.5 times in the re-run's loaded runs (58.5 against 23.0 ms), the two front-tab runs under load aside (corrected on 2026-11-28 from the saved outputs: the range "1.4 to 2.1" did not cover the loaded re-run runs) ✅[^lab-matrix]. In the third run (2026-11-28, evening, quiet machine; one-minute load average 1.88 to 2.76 at the starts) the probe took 40.4 to 47.9 ms not in front against 23.4 to 24.5 ms in the front tab (1.6 to 2.0 times), and the index loop 24.5 to 26.0 ms against 13.1 to 13.2 ms (1.9 to 2.0 times); so over the three runs a tab not in front took about 1.4 to 2.1 times as long in the probe and 1.7 to 2.0 times in the index loop on a machine that was not loaded, and the re-run's 39.2 to 41.6 ms was not what a quiet machine gives ✅[^lab-matrix]. These background-tab figures come from inline scripts of a navigated page, which by itself gives Maglev code in a front tab: see "What this means for the hidden-tab results above" below; the control without that effect kept Maglev code in 15 of 15 hidden runs, 42.6 to 58.0 ms with a wait of up to 3 seconds. So judge a benchmark or a long computation only in the tab in front, and do not compare it with a figure taken in a background tab. This was measured for one probe and one timing script, in Chrome 158 on macOS arm64, and the longest wait was 19.9 seconds (5 460 000 calls) ✅[^lab-matrix].
- **A hidden tab shown again reaches TurboFan, about 8 seconds later.** `tier-long.js` (below) calls the probe's function in batches of 100 000 on a 250 ms timer for about 16 s; the page started hidden (hidden-tab method above) and the runner brought its tab to the front again about 6 seconds after the script started (the DevTools protocol's `Target.activateTarget`). In 5 of 5 runs of the re-run (2026-11-28, after the restart; load not recorded), `--js-flags=--allow-natives-syntax`: every reading was `25` (Maglev code) while hidden (7 batches); the page reported `visible` from 6.6 to 6.9 s; the status stayed `25` for 28 more batches and became `41` (TurboFan code) at batch 36 in every run, 7.8 to 7.9 s after the tab was shown (7.9, 7.8 and 8.1 s in three more runs of an independent reviewer, corrected on 2026-11-28 from the saved outputs: was "7.8, 7.8 and 8.1"; one-minute load average 3.31 to 4.42 logged at the end of each, also at batch 36, the page `visible` from 5.8 to 6.9 s), after 3 500 000 calls in all (2 800 000 of them after it was shown). The batch time dropped when the tab was shown, not when TurboFan came: medians 107 to 140 ms per batch while hidden (after the first batch), 26 to 35 ms visible in Maglev code, 31 to 39 ms visible in TurboFan code (6 or 7 batches per run); the reviewer's three runs: 102 to 140, 28 to 36 and 27 to 39 ms. A median here is the middle value, the higher of the two middle ones for an even count, as the `median` of this doc's scripts computes it (corrected on 2026-11-28 from the saved outputs: the reviewer's figures were given as averaged medians, 102 to 138, 28 to 35 and 27 to 36) ✅[^lab-matrix]. Both sets agree: the batch time dropped when the tab was shown, not when TurboFan came. So code that ran in a background tab gets TurboFan code back, but only after many more calls, not at once. The other direction, a tab hidden after its code reached TurboFan, was run later the same day with a runner mode that opens the second tab (`Target.createTarget`) only after the script has started: the bullet "A front tab that is then hidden" below (run of 2026-11-28, evening) ✅[^lab-matrix]. On Windows 11 x64 (Chrome 158.0.8127.89, 2026-12-03) TurboFan code also came at batch 36, in 5 of 5 runs, 8.0 to 8.4 s after the first batch that read `visible`: bullet "Chrome 158 on Windows 11 x64, second run" below ✅[^lab-windows-chrome-1203]. On Windows the drop in batch time before TurboFan came followed V8's efficiency mode, not the batch spacing or the renderer's priority: with `--js-flags=--efficiency-mode` the tab shown again ran its Maglev code as slowly after the showing as before it (2026-12-03, evening; bullet "Chrome 158 on Windows 11 x64, third run" below) ✅[^lab-windows-chrome-t189].
- **Workers of a hidden page run Maglev code too.** The probe inside a dedicated `Worker` of the page (`worker-probe.js`, below), five runs each (re-run, 2026-11-28, after the restart; load not recorded): in the front tab, TurboFan code at the end in 5 of 5 (`537` at the first reading in four), 25.3 to 30.0 ms for the 200 000 timed calls; in a hidden tab, `25` (Maglev code) at all twelve readings in 5 of 5, 156.6 to 212.8 ms, slower than the page's own thread in a hidden tab (39.2 to 58.5 ms). An independent reviewer's three runs each (one-minute load average 3.83 to 4.43 logged at the end of each run): front tab, TurboFan code in 3 of 3 (`537` at the first reading in two), 25.2 to 27.1 ms; hidden tab, Maglev code at all readings in 3 of 3, 161.1 to 165.7 ms. A `SharedWorker` can be created from a `blob:` URL on a page from 127.0.0.1 (`sw-probe.js`, below), three runs each: front tab, TurboFan code in 3 of 3, 30.0 to 36.3 ms (24.0 to 31.9 ms in three more runs of the reviewer, one-minute load average 4.94 to 5.51 logged at the end of each); hidden tab, Maglev code at all readings in 3 of 3, 165.1 to 542.7 ms (146.1 to 195.3 ms in three more). The re-run's first shared-worker runs (36.3 and 542.7 ms) ran in the loaded part of the re-run: the front-tab one beside the E6 and E8 runs whose log read 27.09 to 19.87, the hidden-tab one about a minute after the last line of that log (load not recorded); its other runs: load not recorded (corrected on 2026-11-28 from the saved outputs: was "logged a load average of 19.87 to 28.13" for both) ✅[^lab-matrix]. Which process the shared worker ran in was not read ✅[^lab-matrix]. The hidden-tab workers were created by the first script of a navigated page, which by itself gives the page's own script Maglev code in a front tab: see "What this means for the hidden-tab results above" below; whether that reaches a worker's own isolate was not tested, and the control without the navigation effect was run for the page's own script only. On Windows 11 x64 (2026-12-03) the workers of a hidden tab whose script was inserted without a navigation also ran Maglev code (5 of 5 dedicated, 3 of 3 shared), so there the hiding alone keeps a worker in Maglev code: bullet "Chrome 158 on Windows 11 x64, second run" below ✅[^lab-windows-chrome-1203]. Whether the navigation effect reaches a worker was then tested on Windows (2026-12-03, evening): a dedicated and a shared worker created by the first script of a page reached by `location.replace()` ran TurboFan code in the focused front tab (3 of 3 each) while that page's own inline probe ran Maglev code (3 of 3), so there it did not reach the worker; in a tab behind another tab the same workers ran Maglev code (3 of 3 each): bullet "Chrome 158 on Windows 11 x64, third run" below ✅[^lab-windows-chrome-t189].
- **Battery saver turns TurboFan off, in V8 and through Chrome's Energy Saver.** The probe in the front tab of a visible window, three runs each. With the V8 flag `--battery-saver-mode` (`--js-flags=--allow-natives-syntax,--battery-saver-mode`): `25` (Maglev code) at all twelve readings in 3 of 3, 39.7 to 40.5 ms, while the page reported `visible` and had focus. With Chrome's own Energy Saver turned on in the throwaway profile and no V8 flag: `25` at all readings in 3 of 3, 39.4 to 41.5 ms; the same runner with the preference set to off gave TurboFan code in 2 of 2, 23.5 and 27.2 ms (re-run, 2026-11-28, after the restart; load not recorded). An independent reviewer's runs (one-minute load average 6.09 to 6.82 logged at the end of each run) gave the same: `--battery-saver-mode` Maglev code in 3 of 3, 39.8 to 40.1 ms; Energy Saver on, Maglev code in 3 of 3, 39.6 to 40.3 ms; off, TurboFan code in 2 of 2, 23.6 and 24.0 ms. The machine was on mains power. No command-line switch turns Energy Saver on (the only switch in the manager's source, `--force-device-has-battery`, only makes Chrome act as if the device had a battery) ✅[^cr-bsm-manager], so the preference was seeded: the file `Local State` of the empty profile folder was written before Chrome started with `{"performance_tuning":{"battery_saver_mode":{"state":3}}}`, the key and the value `kEnabled = 3` of `BatterySaverModeState` ✅[^cr-tuning-prefs], a Local State preference ✅[^cr-tuning-prefs-cc]; it still read `3` when the browser closed. V8 15.8 decides this in `ShouldOptimize`, which returns "do not optimize" for TurboFan whenever `BatterySaverModeEnabled()` is true, with no call-count delay as in efficiency mode ✅[^v8-tiering-158]; Chrome passes the mode to each renderer (`SetBatterySaverMode`) ✅[^cr-bsm-manager], and the renderer to all its V8 isolates ✅[^cr-render-thread]. So with Energy Saver on, even the front tab times Maglev code, and a battery-powered laptop below its threshold can do the same by default (the preference's default is `kEnabledBelowThreshold`, an inference from the source: no run was made on battery power) ✅[^lab-matrix].
- **A hidden tab slows long work by about 5 times, from its fourth task on.** The 20-second variant above with `--no-efficiency-mode`, so that the tier is not the cause (TurboFan code at every reading), three runs of the re-run (2026-11-28, after the restart; load not recorded): batches 1 to 3 took 25.1 to 27.6 ms; from batch 4 on, the batches took 30.5 to 243.9 ms, medians 122.3, 130.5 and 130.2 ms, 4.83, 4.98 and 4.88 times the median of the first three: the ratio is, per run, the median of batches 4 to 26 divided by the median of batches 1 to 3 of the same run (corrected on 2026-11-28 from the saved outputs: was "4.7 to 4.9 times"). Three more runs of a reviewer, one-minute load average 2.90 to 4.55 logged at the end of each: medians 129.0, 130.0 and 136.4 ms, 5.00, 5.35 and 5.15 times. With the default flags (Maglev code, three runs of the re-run, load not recorded), formed the same way: medians 181.6, 222.2 and 241.9 ms against 43.0 to 44.8, 4.22, 4.96 and 5.60 times ✅[^lab-matrix]. The first run (2026-11-28; load not recorded) had two runs of this variant: the later batches took 32.7 to 187.3 ms against 24.7 to 28.4 ms in batches 1 to 3; it gave no medians. The slowdown began at batch 4 in 3 of 3 runs, 0.1 s after the script started and about 3.3 s after the tab was hidden. One run with the script started 15 seconds after the tab was hidden (`--settle=15000`): batches 1 to 3 were again fast (25.9 to 27.2 ms) and batch 4 slow (111.6 ms; median of batches 4 to 26: 126.4 ms, 4.86 times); the reviewer's run of it gave 23.9 to 27.5 ms and 122.2 ms (median 141.3 ms, 5.81 times; load average 2.49 logged at its end), so the slowdown does not come with the time since the tab was hidden but with the script's fourth task, its third timer callback (an inference from four runs; the reviewer's four runs of the same two cases also slowed from batch 4 on). With `--disable-renderer-backgrounding` the fourth task was not slow, but later batches were about 2 times slower than the first three from the seventh batch on in 3 of 3 runs of a reviewer (medians 46.5, 47.8 and 50.6 ms against 23.5 to 28.1 ms in batches 1 to 6, 1.94 to 2.12 times the median of batches 1 to 3; corrected on 2026-11-28 from the saved outputs: was "against 23.8 to 28.1"; load average 2.13 logged at the end of the first, the other two not logged; the re-run's own run: 22.7 to 42.6 ms per batch; the one first-run run of 2026-11-28: 21.4 to 57.6 ms); its cause, the 1-second spacing of the hidden tab's timer tasks, is in the bullet "With `--disable-renderer-backgrounding`, the smaller slowdown" below (run of 2026-11-28, evening). What the sources say: on macOS, Chromium's lowest process priority, `kBestEffort`, puts the process in the background role with suppression on, which sets a low CPU priority and throttles timers ✅[^cr-process-mac], and with `--disable-renderer-backgrounding` the renderer process "is kept visible" and the priority override is ignored ✅[^cr-rphi]. Which priority a hidden renderer gets was not read, so that this priority is the cause of the slowdown is an inference; why it starts with the fourth task was not examined ✅[^lab-matrix]. On Windows 11 x64 (2026-12-02) the hidden renderer was read in the idle priority class with EcoQoS on, and the later batches did not slow down: the bullet "Chrome 158 on Windows 11 x64" below.

<details><summary>A tab shown again, workers, battery saver: the scripts and one output each</summary>

`tier-long.js`, run as `chrome.sh --mode=hidden-then-visible --show-after=6000 --js-flags=--allow-natives-syntax tier-long.js` (hidden-tab method above, then `Target.activateTarget` on the test tab):

```js
// Calls one small function in batches on a timer for about 16 s and records, per batch: seconds since start,
// document.visibilityState, %GetOptimizationStatus of the function (41 = TurboFan code, 25 = Maglev code on V8 15.8), batch time in ms.
globalThis.__manualFinish = true;
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0, n = 0; const rows = []; const start = performance.now();
function batch() {
  const t0 = performance.now();
  for (let k = 0; k < 100000; k++) acc += hot(n++, 3);
  const t1 = performance.now();
  rows.push(((t0 - start) / 1000).toFixed(1) + 's ' + document.visibilityState + ' ' + eval('%GetOptimizationStatus(hot)') + ' ' + (t1 - t0).toFixed(1) + 'ms');
  if (t1 - start < 16000) setTimeout(batch, 250); else { console.log(rows.join('\n')); console.log('calls ' + n + ' checksum ' + acc); __finish(); }
}
batch();
```

The first of five runs (seconds since the script started, `document.visibilityState`, status, batch time):

```text
0.0s hidden 25 25.5ms
1.0s hidden 25 79.5ms
2.0s hidden 25 30.8ms
3.0s hidden 25 153.0ms
4.0s hidden 25 43.0ms
5.0s hidden 25 134.7ms
6.0s hidden 25 146.8ms
6.6s visible 25 39.0ms
6.9s visible 25 49.4ms
7.2s visible 25 27.9ms
7.5s visible 25 18.3ms
7.8s visible 25 29.0ms
8.0s visible 25 39.2ms
8.3s visible 25 19.1ms
8.6s visible 25 21.1ms
8.9s visible 25 30.6ms
9.1s visible 25 35.1ms
9.4s visible 25 35.9ms
9.7s visible 25 15.3ms
10.0s visible 25 38.4ms
10.3s visible 25 33.0ms
10.6s visible 25 28.0ms
10.8s visible 25 39.9ms
11.1s visible 25 32.2ms
11.4s visible 25 31.9ms
11.7s visible 25 39.6ms
12.0s visible 25 32.5ms
12.3s visible 25 26.6ms
12.6s visible 25 37.7ms
12.8s visible 25 20.6ms
13.1s visible 25 35.3ms
13.4s visible 25 25.5ms
13.7s visible 25 27.2ms
14.0s visible 25 33.5ms
14.2s visible 25 21.1ms
14.5s visible 41 15.9ms
14.8s visible 41 42.7ms
15.1s visible 41 34.2ms
15.4s visible 41 29.9ms
15.6s visible 41 36.8ms
15.9s visible 41 24.1ms
16.2s visible 41 41.8ms
calls 4200000 checksum 1260000000
```

`worker-probe.js` (dedicated worker):

```js
// The probe of the compiler deep dive, run inside a dedicated Worker of the page; the page reports its own visibility.
globalThis.__manualFinish = true;
const src = `
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0; const seen = [];
for (let n = 1; n <= 60000; n++) { acc += hot(n, 3); if (n % 5000 === 0) seen.push(eval('%GetOptimizationStatus(hot)')); }
const t0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const t1 = performance.now();
postMessage('worker: status every 5000 calls: ' + seen.join(' ') + ' | final ' + eval('%GetOptimizationStatus(hot)') + ' | 200k calls ms ' + (t1 - t0).toFixed(1) + ' | ' + acc);
`;
const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
w.onmessage = (e) => { console.log(e.data); console.log('page visibility: ' + document.visibilityState); __finish(); };
w.onerror = (e) => { console.log('worker error: ' + e.message); __finish(); };
```

`sw-probe.js` (shared worker):

```js
// The probe inside a SharedWorker created from a blob: URL; the page reports its own visibility.
globalThis.__manualFinish = true;
const src = `
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
onconnect = (e) => { const port = e.ports[0];
  let acc = 0; const seen = [];
  for (let n = 1; n <= 60000; n++) { acc += hot(n, 3); if (n % 5000 === 0) seen.push(eval('%GetOptimizationStatus(hot)')); }
  const t0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const t1 = performance.now();
  port.postMessage('shared worker: status every 5000 calls: ' + seen.join(' ') + ' | final ' + eval('%GetOptimizationStatus(hot)') + ' | 200k calls ms ' + (t1 - t0).toFixed(1) + ' | ' + acc); };
`;
try {
  const w = new SharedWorker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  w.port.onmessage = (e) => { console.log(e.data); console.log('page visibility: ' + document.visibilityState); __finish(); };
  w.onerror = (e) => { console.log('shared worker error: ' + (e.message || e.type)); __finish(); };
  w.port.start();
} catch (e) { console.log('SharedWorker failed: ' + e); __finish(); }
```

First runs: dedicated worker in a hidden tab, then in the front tab; shared worker in the front tab, then in a hidden tab; the probe of this section with `--battery-saver-mode`, with Chrome's Energy Saver preference at `3`, and at `0`:

```text
worker: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 177.9 | 78000009
page visibility: hidden
worker: status every 5000 calls: 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 30.0 | 78000009
page visibility: visible
shared worker: status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 36.3 | 78000009
page visibility: visible
shared worker: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 542.7 | 78000009
page visibility: hidden
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 39.7 | visibility visible hasFocus true 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 41.3 | visibility visible hasFocus true 78000009
status every 5000 calls: 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 27.2 | visibility visible hasFocus true 78000009
```
</details>
- **A front tab that is then hidden keeps its TurboFan code, but runs it about 1.8 to 3.4 times slower from its first task hidden; a function first called after hiding stays Maglev code.** The question: does a function that reached TurboFan in the front tab keep that code and its speed once the tab is hidden, and does a function that first gets hot while hidden reach TurboFan? Method: `front-then-hidden.js` (below) warms `f1` up in the front tab of a visible window, then calls it in batches of 100 000 on a 250 ms timer for about 20 s; 5 s after the page reported that the script had started, a second tab (`about:blank`) was opened in front of it with the DevTools protocol's `Target.createTarget` (no navigation of the test page; a run counts only if the page reported `visible` when the script started and `hidden` when it ended), and in the first batch that saw the tab hidden, `f2`, the same body but a function never called before, got the same warm-up and from then on 100 000 timed calls per batch. Run of 2026-11-28, evening (Chrome 158.0.8127.89 with a visible window on macOS 26.1 arm64, Apple M2, on AC power; screen unlocked, one browser window at a time; one-minute load average 2.58 to 3.06 at the start of each run), `--js-flags=--allow-natives-syntax`, 5 valid runs, none invalid: `f1` reached `41` (TurboFan code) during its warm-up in 5 of 5 and read `41` at every batch after hiding in 5 of 5 (15 or 16 batches per run). Its batch time changed at the first batch that saw the tab hidden, 5.3 to 6.2 s after the start, so within about a second of the hiding: medians 17.1 to 27.7 ms while visible (all visible batches 10.8 to 32.2 ms; the first two 11.4 to 15.1 ms), 52.7 to 63.0 ms hidden (31.8 to 71.5 ms), 2.0 to 3.4 times the visible median of the same run. `f2` read `25` (Maglev code) at all twelve warm-up readings and at every later batch in 5 of 5; its 100 000 calls took 69.4 to 181.9 ms, medians 104.5 to 115.2 ms. So in these five runs hiding a tab did not take its TurboFan code away, the code in it ran slower at once, and code that first got hot while the tab was hidden stayed Maglev code for the 15 seconds observed; one machine, one Chrome build, one 5-second hiding delay, a covering tab opened by the protocol ✅[^lab-matrix]. Second set (2026-11-29, morning, by a second agent, the same script and runner mode, 3 valid runs, none invalid, one-minute load average 2.48 to 2.57 at the start): `f1` read `41` at every batch in 3 of 3, `f2` read `25` at every reading in 3 of 3, the batch time changed at the first batch that saw the tab hidden (5.3 to 6.3 s after the start), and the hidden median was 1.80, 1.92 and 1.95 times the visible median (medians 26.1 to 28.3 ms visible, 50.9 to 54.0 ms hidden for `f1`; 96.7 to 100.4 ms for `f2`). So the order and the tiers held in both sets; the ratio of the second set is a little below the first set's lowest (2.0), so the ratio is 1.8 to 3.4 over the eight runs, and the first set alone gave 2.0 to 3.4 ✅[^lab-matrix]. On Windows 11 x64 (2026-12-02) the tiers were the same, but the ratio was 0.99 to 1.19: the bullet "Chrome 158 on Windows 11 x64" below.
- **A visible window without the focus gets TurboFan code, as the focused window does.** The question: does a page whose window is fully visible but not focused run in efficiency mode? Method: the test page is the front tab of a visible window; a second, small window of the same Chrome is opened (`Target.createTarget` with `newWindow: true`), placed beside the first with `Browser.setWindowBounds` (asked for 360 × 240 pixels, Chrome made it 500 × 375; no overlap, checked with `Browser.getWindowBounds`) and given the focus with `Target.activateTarget`; the page holds the probe of this section back until `document.visibilityState` is `visible` and `document.hasFocus()` is `false`, waits 3 000 ms more with that state holding, and then inserts the probe as a `<script>` element into the same document (no navigation). The comparison: the same page with no second window, the test tab activated, the same wait for `visible` and focus. A run counts only if the page reported the state of its mode when the probe started and when it ended. Run of 2026-11-28, evening (Chrome 158.0.8127.89 on macOS 26.1 arm64, Apple M2, on AC power; screen unlocked, one browser window at a time; load average 4.00 to 6.74 at the start of each run), the two modes alternating, five valid runs each (one focused run was invalid, its page had no focus, and was repeated): without the focus, TurboFan code at the end in 5 of 5 (`41` at all twelve readings in four, `537` at the first reading in one), 29.5 to 34.0 ms for the 200 000 timed calls; with the focus, 5 of 5 (`41` at all readings), 22.5 to 35.5 ms. The probe inserted after a wait took longer than the same probe run at page load (23.0 to 27.5 ms above), so compare these two modes only with each other. So on this machine the focus alone does not change the tier ✅[^lab-matrix]. Second set (2026-11-29, morning, by a second agent, the same probe and modes, 3 valid runs each, none invalid; load average 3.63 to 5.61 at the start of the unfocused runs, 3.60 to 5.67 at the start of the focused ones): without the focus, TurboFan code at the end in 3 of 3 (`41` at all twelve readings in two, `537` at the first reading in one), 23.6 to 34.5 ms for the 200 000 timed calls; with the focus, 3 of 3 (`41` at all readings in two, `537` first in one), 23.2 to 35.6 ms; the same result as the first set, in both orders of time ✅[^lab-matrix]. Seen while the mode was being built (smoke runs, not part of the ten): when the waiting page instead replaced itself with the page that holds the probe (`location.replace`, as the hidden-tab method above does), a visible, focused page read `25` at all twelve readings in 2 of 2 runs with a 3 000 ms wait (46.3 and 47.2 ms), `41` in one run with no wait (24.5 ms), and an unfocused page read `25` (44.6 ms); this reproduced in the run of 2026-11-29, morning, and comes with the navigation: the bullet "A page reached by a same-site navigation" below; the hidden-tab results above were all made by that method, but `f2` of the previous bullet, in a tab hidden without any navigation, also stayed Maglev code ✅[^lab-matrix].
- **With `--disable-renderer-backgrounding`, the smaller slowdown in a hidden tab comes from the 1-second spacing of its timer tasks, not from the hiding: a visible tab with the same spacing slows as much.** The question: why were batches about 2 times slower from the seventh batch on in a hidden tab with that flag (the bullet "A hidden tab slows long work" above)? Run of 2026-11-28, evening (Chrome 158.0.8127.89 on macOS 26.1 arm64, Apple M2, on AC power; screen unlocked, one browser window at a time), `--js-flags=--allow-natives-syntax`, three runs per case, one thing changed at a time, every run valid. Reproduction with `tier-long.js` in a hidden tab with the flag (load average 6.36 to 7.79 at the start): `41` at every reading; the first batch took 27.7 to 29.2 ms and the later ones 15.1 to 40.3 ms (medians 34.6 to 35.4 ms), with no fast phase to change from, since the hidden tab's timer ran every batch about 1 s after the previous one; the same script with a 1 000 ms timer in a visible front tab (`tier-long-1s.js`, load 3.77 to 6.04) took 14.7 to 41.5 ms, medians 33.3 to 34.0 ms, the same. Then the 20-second variant of the probe, which runs its batches back to back (`setTimeout(more, 0)`), load average 1.63 to 2.60 at the start of each run; the ratio is, per run, the median of the spaced batches divided by the median of batches 1 to 6. Hidden tab with the flag: batches 1 to 6 ran back to back (23.6 to 28.0 ms), from batch 7 on the timer spaced them about 1 s apart (the first at 0.9 s), medians 43.5 to 45.5 ms, 1.75 to 1.90 times. Plus `--disable-background-timer-throttling`: the batches stayed back to back, 792 to 796 batches of 20.1 to 30.9 ms, medians 20.3 to 20.4 ms, no slowdown. Plus `--disable-backgrounding-occluded-windows`: 1.90 to 1.93 times. A minimized window instead of a tab behind a tab: 1.83 to 1.95 times. The tab hidden in a window that kept the focus (the tab in front activated, its `document.hasFocus()` read `true` over the protocol): 1.89 to 1.99 times. A visible front tab without the flag, batches back to back for 20 s: 797 to 799 batches, medians 20.3 ms, no slowdown; the same with a 1 000 ms wait before every batch from the seventh (`probe20-gap.js`, below): medians 46.2 to 50.5 ms against 24.9 to 25.7 ms, 1.80 to 2.01 times. So, cause found: the spacing of the tasks, shown by the visible runs with a 1 000 ms wait, which slowed like the hidden tab while the page stayed `visible` with the focus; the seventh batch was the first one the hidden tab's timer delayed ✅[^lab-matrix]. Second set of the 20-second runs (2026-11-29, morning, by a second agent, the same scripts and modes, 3 valid runs each, none invalid): hidden tab with the flag, `41` throughout, batches 1 to 6 back to back (23.9 to 24.1 ms medians), batch 7 at 0.9 s and later ones about 1 s apart, medians 48.2 to 48.4 ms, 2.00 to 2.03 times (load average 3.45 to 5.24 at the start); plus `--disable-background-timer-throttling`, 795 to 797 batches back to back, no slowdown (medians 20.3 to 20.4 ms after batch 6, 23.9 to 25.4 ms for batches 1 to 6, ratio 0.80 to 0.85; load 2.79 to 3.22); a visible front tab with the 1 000 ms wait from batch 7 (`probe20-gap.js`), `41` throughout, batch 7 at 1.2 s, 1.65 to 1.87 times (medians 42.6 to 47.4 ms against 25.4 to 25.8 ms; load 2.47 to 2.59). The ratios are 1.75 to 2.03 for the hidden tab and 1.65 to 2.01 for the visible tab over the two sets, so the conclusion holds in both: the spacing, not the hiding ✅[^lab-matrix]. What the operating system showed, read with `ps -o pid,pri,nice,state,%cpu` and `ps -M` (per thread) every 2 s during the 20-second runs, without root rights: the busy renderer process and its busy threads read priority 47, nice 0, in the hidden tab, the minimized window and the focused-window case with the flag and in the visible runs with a wait; in one hidden-tab run with the default flags (Maglev code, medians 140.2 ms for the first seven batches and 263.0 ms after them) they read priority 4 at all nine readings ✅[^lab-matrix]. That the spaced batches run on a lower clock or an efficiency core after an idle second, and that priority 4 moves the default hidden renderer to the efficiency cores of the Apple M2, fit these readings but are inferences: no reading of the core or the clock was made (`powermetrics` and `taskpolicy` need root). What the Chromium source at tag 158.0.8127.89 says: `kBestEffort` gives the macOS process the background role with suppression on ✅[^cr-process-mac-158], and the suppression sets `lowpri_cpu` and a timer latency tier of 5 ✅[^cr-process-mac-158]; the switch keeps a "foreground priority at the OS level" and renderers are never told they are hidden ✅[^cr-switches-158], read in `ComputeAppliedPriority`, which forces `visible` ✅[^cr-rphi-158]; Blink raises the renderer's main thread to `kPresentation` unless a compositor gesture or a request for the default type says otherwise, with no visibility check ✅[^blink-mts-158], and `kPresentation` is `QOS_CLASS_USER_INTERACTIVE` on Apple platforms ✅[^cr-thread-apple-158]. No `--disable-features=` run was made: the features found at that tag that lower a renderer's process or thread priority, or align timers, are off by default (`kUserVisibleProcessPriority` ✅[^cr-rphi-158], `kRestrictThreadPoolInBackground` ✅[^cr-features-158], `kTimerSlackMac` and `kAlignWakeUps` ✅[^cr-task-features-158]), so disabling them would change nothing. Not run: battery power (the machine was on AC power); a Linux desktop with real tabs, Windows and phones (nothing is installed for them; headless Chromium on Linux: the next bullet) ✅[^lab-matrix]. Windows was run later (2026-12-02), where the spaced batches did not slow down: the bullet "Chrome 158 on Windows 11 x64" below.

<details><summary>A front tab hidden later, and the visible tab with spaced batches: the scripts, the runner modes and one output each</summary>

`front-then-hidden.js`, run with the runner's mode `visible-then-hidden --hide-after=5000`: Chrome started with `--remote-debugging-port=<port>` on the page that holds the script, served from 127.0.0.1; the page posts to the server when the script starts; 5 000 ms later the runner opens `about:blank` as a new tab with `Target.createTarget`, which hides the test tab:

```js
// Starts in a visible front tab: warms f1 up (60,000 calls, status every 5,000), then calls it in batches of 100,000 on a 250 ms timer
// for about 20 s. The runner hides the tab after a few seconds. In the first batch that sees the tab hidden, f2 (the same body, a
// different function, never called before) gets the same warm-up; from then on every batch also times 100,000 calls of f2.
// Per batch: seconds since start, visibilityState, hasFocus, status and ms of f1, then of f2 (41 = TurboFan code, 25 = Maglev code on V8 15.8).
globalThis.__manualFinish = true;
function f1(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
function f2(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
const st = (f) => eval('%GetOptimizationStatus(f)');
let acc = 0; const start = performance.now(); const rows = [];
function warm(f, name) {
  const seen = [];
  for (let n = 1; n <= 60000; n++) { acc += f(n, 3); if (n % 5000 === 0) seen.push(st(f)); }
  rows.push(`${((performance.now() - start) / 1000).toFixed(1)}s ${name} warm-up (${document.visibilityState}): ${seen.join(' ')}`);
}
function time(f) { const t0 = performance.now(); for (let k = 0; k < 100000; k++) acc += f(k, 3); return (performance.now() - t0).toFixed(1); }
warm(f1, 'f1');
let f2Started = false;
function batch() {
  const at = ((performance.now() - start) / 1000).toFixed(1);
  const vis = document.visibilityState;
  if (vis === 'hidden' && !f2Started) { f2Started = true; warm(f2, 'f2'); }
  let row = `${at}s ${vis} focus=${document.hasFocus()} f1 ${st(f1)} ${time(f1)}ms`;
  if (f2Started) row += ` f2 ${st(f2)} ${time(f2)}ms`;
  rows.push(row);
  if (performance.now() - start < 20000) setTimeout(batch, 250); else { console.log(rows.join('\n')); console.log('checksum ' + acc); __finish(); }
}
batch();
```

The first of five runs (run of 2026-11-28, evening, load average 2.88 at its start):

```text
0.0s f1 warm-up (visible): 537 537 537 537 41 41 41 41 41 41 41 41
0.0s visible focus=true f1 41 13.6ms
0.3s visible focus=true f1 41 12.8ms
0.5s visible focus=true f1 41 28.2ms
0.8s visible focus=true f1 41 27.0ms
1.1s visible focus=true f1 41 29.4ms
1.4s visible focus=true f1 41 28.7ms
1.7s visible focus=true f1 41 26.1ms
1.9s visible focus=true f1 41 20.7ms
2.2s visible focus=true f1 41 29.2ms
2.5s visible focus=true f1 41 14.7ms
2.8s visible focus=true f1 41 25.3ms
3.0s visible focus=true f1 41 13.6ms
3.3s visible focus=true f1 41 25.8ms
3.6s visible focus=true f1 41 29.4ms
3.9s visible focus=true f1 41 22.2ms
4.1s visible focus=true f1 41 30.3ms
4.4s visible focus=true f1 41 27.3ms
4.7s visible focus=true f1 41 19.6ms
5.0s visible focus=true f1 41 28.8ms
5.3s f2 warm-up (hidden): 25 25 25 25 25 25 25 25 25 25 25 25
5.3s hidden focus=false f1 41 52.7ms f2 25 108.5ms
6.3s hidden focus=false f1 41 68.2ms f2 25 110.2ms
7.3s hidden focus=false f1 41 53.5ms f2 25 115.7ms
8.3s hidden focus=false f1 41 65.2ms f2 25 116.7ms
9.3s hidden focus=false f1 41 51.2ms f2 25 103.7ms
10.3s hidden focus=false f1 41 51.9ms f2 25 121.2ms
11.3s hidden focus=false f1 41 66.8ms f2 25 98.2ms
12.3s hidden focus=false f1 41 46.1ms f2 25 111.6ms
13.3s hidden focus=false f1 41 54.3ms f2 25 98.9ms
14.3s hidden focus=false f1 41 64.4ms f2 25 117.8ms
15.3s hidden focus=false f1 41 46.2ms f2 25 102.8ms
16.3s hidden focus=false f1 41 49.9ms f2 25 92.0ms
17.3s hidden focus=false f1 41 35.8ms f2 25 79.9ms
18.3s hidden focus=false f1 41 40.7ms f2 25 86.7ms
19.3s hidden focus=false f1 41 71.2ms f2 25 181.9ms
20.3s hidden focus=false f1 41 51.0ms f2 25 80.8ms
checksum 1566000165
```

The window without the focus (runner mode `unfocused`) and its comparison (`focused`) ran the probe of this section unchanged; the runner's page keeps the probe's text in a `<script type="text/plain">` element and copies it into a new `<script>` element once the state has held for 3 000 ms. First run of each, unfocused then focused:

```text
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 31.1 | visibility visible hasFocus false 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 25.9 | visibility visible hasFocus true 78000009
```

`probe20-gap.js` is the 20-second variant above (`Does Maglev code last in a hidden tab?`) with one change, for a visible front tab: the line that schedules the next batch reads `setTimeout(more, batch >= 6 ? 1000 : 0)` instead of `setTimeout(more, 0)`, and its first comment line says so. `tier-long-1s.js` is `tier-long.js` with `setTimeout(batch, 1000)` instead of `setTimeout(batch, 250)`. The first of three `probe20-gap.js` runs (load average 1.94 at its start):

```text
probe: status every 5000 calls: 537 537 537 537 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 23.5 | visibility visible
batch 1 at 0.0 s: 200k calls ms 28.4, status 41, visibility visible
batch 2 at 0.0 s: 200k calls ms 26.4, status 41, visibility visible
batch 3 at 0.1 s: 200k calls ms 24.6, status 41, visibility visible
batch 4 at 0.1 s: 200k calls ms 24.6, status 41, visibility visible
batch 5 at 0.1 s: 200k calls ms 24.0, status 41, visibility visible
batch 6 at 0.1 s: 200k calls ms 25.7, status 41, visibility visible
batch 7 at 1.2 s: 200k calls ms 50.1, status 41, visibility visible
batch 8 at 2.2 s: 200k calls ms 49.4, status 41, visibility visible
batch 9 at 3.3 s: 200k calls ms 50.4, status 41, visibility visible
batch 10 at 4.3 s: 200k calls ms 52.1, status 41, visibility visible
batch 11 at 5.4 s: 200k calls ms 40.5, status 41, visibility visible
batch 12 at 6.4 s: 200k calls ms 50.5, status 41, visibility visible
batch 13 at 7.5 s: 200k calls ms 49.8, status 41, visibility visible
batch 14 at 8.5 s: 200k calls ms 52.5, status 41, visibility visible
batch 15 at 9.6 s: 200k calls ms 45.7, status 41, visibility visible
batch 16 at 10.6 s: 200k calls ms 25.4, status 41, visibility visible
batch 17 at 11.6 s: 200k calls ms 44.8, status 41, visibility visible
batch 18 at 12.7 s: 200k calls ms 29.6, status 41, visibility visible
batch 19 at 13.7 s: 200k calls ms 40.2, status 41, visibility visible
batch 20 at 14.8 s: 200k calls ms 42.0, status 41, visibility visible
batch 21 at 15.8 s: 200k calls ms 46.3, status 41, visibility visible
batch 22 at 16.9 s: 200k calls ms 38.8, status 41, visibility visible
batch 23 at 17.9 s: 200k calls ms 46.2, status 41, visibility visible
batch 24 at 18.9 s: 200k calls ms 21.1, status 41, visibility visible
batch 25 at 20.0 s: 200k calls ms 48.8, status 41, visibility visible
checksum 1578000084
```
</details>
- **Headless Chromium on Linux has the same race: the probe stayed Maglev code in 1 of 5 default runs, and reached TurboFan in every run with either flag.** The question: does the probe of this section reach TurboFan code in default headless Chromium on Linux, and is there the race seen in default headless Chrome on macOS? Method: the probe as a page, the way the headless Chrome runs above were made (the script inlined in a `file://` page, `chromium --headless=new --no-sandbox --user-data-dir=<an empty folder> --js-flags=--allow-natives-syntax --virtual-time-budget=120000 --dump-dom <page>`, the output read from the dumped page), in a container started with `--network none` from a local image that holds Alpine Linux 3.24's `chromium` package; inside the container `--no-sandbox` is needed: without it Chromium stopped at start ("Zygote process exited prematurely"). The build: `chromium --version` printed `Chromium 155.0.8059.39 Alpine Linux`; V8 15.5.35.20, read as the only version string of that form in the browser binary (the page has no native that returns it; the user agent says `HeadlessChrome/155.0.0.0` and `X11; Linux x86_64` although the machine is arm64); linux arm64 (`aarch64`), in Docker's virtual machine on the Apple M2. Checked first in a page: the status bits are those of V8 15.8 (a function kept from optimizing 65, a forced TurboFan compile 41, a forced Maglev compile 25), and pointer compression is on (`%IsSmi(2 ** 30 - 1)` true, `%IsSmi(2 ** 30)` false). Run of 2026-11-28, evening (each run through the machine-wide lab lock, the machine otherwise quiet; one-minute load average 2.23 to 2.65 at the start of the runs): with the default flags, final status `41` (TurboFan code) in 4 of 5 runs, 23.8 to 25.4 ms for the 200 000 timed calls, and `25` (Maglev code) at all twelve readings in 1 of 5, 41.8 ms; with `--disable-renderer-backgrounding`, `41` at the end in 5 of 5, 24.5 to 27.6 ms (one run read `25` at the first two readings, then `41`); with `--js-flags=--allow-natives-syntax,--no-efficiency-mode` (the binary holds the flag names `efficiency_mode` and `efficiency_mode_delay_turbofan_multiply`), `41` in 3 of 3, 24.3 to 27.0 ms. `document.visibilityState` was `visible` in every run. A second agent repeated it the same night (run of 2026-11-28, night, the builder in the block below, load average 2.22 to 2.44): `25` (Maglev code) at all twelve readings in 2 of 5 default runs (40.5 and 40.7 ms), `41` in the other 3 (22.4 to 24.4 ms, one of them with `25` at its first reading), and `41` in 3 of 3 with `--disable-renderer-backgrounding` (23.7 to 25.6 ms): the share of Maglev runs differs between the two sets (1 of 5, 2 of 5), which fits a race. So default headless Chromium on Linux can also time Maglev code where the flagged runs time TurboFan code; only the probe was run, not `natural.mjs`, so how many functions of a larger script stay Maglev code there is not known. Headless only: no visible window, hidden tab, minimized or covered window was tested on Linux ✅[^lab-matrix].

<details><summary>Headless Chromium in a container: the page builder and the command</summary>

`page-run.mjs` builds the page from the probe of this section (the first script block above, saved as `tier.js`), runs the browser on it and prints the lines the probe wrote with `console.log`; run it with Node.js inside the container, the folder holding both files mounted read-only:

```js
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const file = process.argv[2];
const src = fs.readFileSync(file, 'utf8').replace(/<\/script/gi, '<\\/script');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-'));
const html = `<!doctype html><pre id="out"></pre><script>
const __o=[]; console.log=(...a)=>{__o.push(a.join(' '));}; </script><script>${src}</script><script>document.getElementById('out').textContent=__o.join('\\n');</script>`;
fs.writeFileSync(path.join(dir, 'page.html'), html);
const r = spawnSync('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', `--user-data-dir=${path.join(dir, 'p')}`,
  '--js-flags=--allow-natives-syntax' + (process.env.JSF ? ',' + process.env.JSF : ''), '--virtual-time-budget=120000',
  ...(process.env.CF ? process.env.CF.split(' ') : []), '--dump-dom', 'file://' + path.join(dir, 'page.html')], { encoding: 'utf8' });
const m = /<pre id="out">([\s\S]*?)<\/pre>/.exec(r.stdout || ''); console.log(m ? m[1] : 'NO OUTPUT ' + (r.stderr || '').slice(0, 500));
```

The command, with `CF=` empty for the default flags, `CF=--disable-renderer-backgrounding` for the flagged runs, and `JSF=--no-efficiency-mode` for the third kind: `docker run --rm --network none -v <folder>:/lab:ro -w /tmp -e CF="<flags>" --entrypoint node <the local image> /lab/page-run.mjs /lab/tier.js`. The first run of each of the two kinds, from the second reader's runs of 2026-11-28, night (this builder, same image):

```text
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 40.5 | visibility visible hasFocus false 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 23.7 | visibility visible hasFocus false 78000009
```
</details>
- **A page reached by a same-site navigation can run its first script as Maglev code even in the focused front tab; from its next task on, TurboFan comes as usual.** The question: can a benchmark page that navigates before it measures miss TurboFan in the front tab, or did the smoke setup of the bullet "A visible window without the focus" cause it? Method: the probe of this section in the front tab of a visible window with the focus, served from 127.0.0.1, in four ways: (a) the control, the probe inserted as a `<script>` element without navigation (runner mode `focused`); (b) Chrome started on a waiting page that polls every 200 ms until `document.visibilityState` is `visible` and `document.hasFocus()` is `true`, waits 3 000 ms with that state holding and then calls `location.replace()` with the address of the page that holds the probe as an inline script, on the same origin (runner mode `focused-nav --nav=replace`, the smoke runs' sequence); (c) the same with `location.href = …` (`--nav=href`); (d) no waiting page: Chrome started on the probe page's address (`direct`). Each run counts only if the page reported `visible` and the focus when the probe started and when it ended. Run of 2026-11-29, morning (Chrome 158.0.8127.89 on macOS 26.1 arm64, Apple M2, on AC power; screen unlocked, one browser window at a time, each run inside the machine-wide lab lock; one-minute load average 2.18 to 6.82 at the start of the runs), `--js-flags=--allow-natives-syntax`, 54 valid runs, 8 runs marked invalid (the page had no focus) and repeated: (a) TurboFan code at the end in 5 of 5, 23.1 to 35.8 ms for the 200 000 timed calls (load 2.18 to 3.28); (b) `25` (Maglev code) at all twelve readings in 5 of 5, 46.9 to 49.9 ms (2.47 to 3.28); (c) Maglev code in 2 of 5 (41.2 and 48.4 ms), TurboFan code in 3 of 5 (29.8 to 30.6 ms) (2.28 to 3.50); (d) TurboFan code in 5 of 5, 23.6 to 34.4 ms (2.18 to 5.22) ✅[^lab-matrix]. So the smoke observation reproduced. Second set (2026-11-29, morning, by a second agent, the same runner modes, `--js-flags=--allow-natives-syntax`, 3 valid runs each, 1 more marked invalid for no focus and repeated; one-minute load average at the start in brackets): (a) TurboFan code in 3 of 3, 28.6 to 34.8 ms (2.27 to 2.68); (b) Maglev code at all twelve readings in 4 of 5 runs, 44.6 to 47.0 ms, and TurboFan code in 1 of 5 (31.7 ms), counting two extra runs made because the first three were 2 of 3 (1.75 to 2.62); (d) TurboFan code in 3 of 3, 23.5 to 23.6 ms, with `537` at the first readings (2.19 to 2.81); (b) with the probe started from a timer of 3 000 ms: TurboFan code in 3 of 3, 32.7 to 36.4 ms (2.19 to 2.81). So the order of the first set held and the claim of (b) is weaker than its first count: Maglev code in 9 of the 10 (b) runs of both sets, not in all of them ✅[^lab-matrix]. What it depends on, (b) with one change at a time, three runs each: the probe started from a timer instead of running as the page's inline script, `setTimeout` 0, 3 000 or 10 000 ms after the script began: TurboFan code in 9 of 9 (28.5 to 35.5 ms); the 20-second variant of the probe: its inline probe was Maglev code in 2 of 3 (45.6 and 46.3 ms), but every one of its 791 to 794 later batches, the first of them started by `setTimeout(more, 0)` right after, read `41` (medians 20.3 to 20.5 ms); `--js-flags=--allow-natives-syntax,--no-efficiency-mode`: TurboFan code in 3 of 3; `--disable-renderer-backgrounding`: 3 of 3; a navigation to 127.0.0.1 on another port (another origin, the same site): Maglev code in 2 of 3; to `localhost` on another port (another site): TurboFan code in 3 of 3; (b) unchanged in the same batch: Maglev code in 3 of 3, and the control (a) TurboFan code in 3 of 3 ✅[^lab-matrix]. So it is the code of the navigated document's first task, after a same-site navigation, and the two flags that switch efficiency mode off remove it: that the renderer is briefly treated as not visible while the new document commits is an inference from those two flags; which signal does it was not read in the source. The renderer that used the most CPU during the run already existed before the navigation in every run, also for `localhost`, so whether the process changed is not settled (Chrome may keep a spare renderer), and `ps` read priority 4 for that renderer in two runs of (b) and two of (a) alike, so the operating system's priority does not separate the two outcomes. For a benchmark: start the timed code from a timer or an event after the page has loaded, not in the inline script of a page reached by a same-site navigation (measured only in Chrome 158 on macOS arm64, with a same-origin and a same-site navigation; a navigation to another site was tried in 3 runs only, all TurboFan code; other browsers, other operating systems and a cold start of the browser on a loaded machine were not examined) ✅[^lab-matrix]. On Windows 11 x64 with Chrome 158.0.8127.89 (2026-12-03) the inline probe was Maglev code in 5 of 5 runs after `location.replace()` and in 5 of 5 after `location.href = …`, and TurboFan code without the navigation, from a 3 000 ms timer and with either flag; those runs were judged by a changed validity rule, because there the probe page's first script read `hasFocus()` `false`: bullet "Chrome 158 on Windows 11 x64, second run" below ✅[^lab-windows-chrome-1203]. The one-change runs of this bullet, run on Windows that evening, showed the effect reaching further there: Maglev code with the probe started from a 0 ms timer (3 of 3) and after a navigation to another origin and to another site (3 of 3 each, the other site in another renderer process), TurboFan code from a 10 000 ms timer (3 of 3); bullet "Chrome 158 on Windows 11 x64, third run" below ✅[^lab-windows-chrome-t189].

<details><summary>The navigation cases: the runner modes, the delayed probe and the first output of each case</summary>

The waiting page of (b) and (c), as the runner serves it (`settle` 3 000, `nav` `replace` or `href`, `to` empty for the same origin, or `http://127.0.0.1:<other port>` or `http://localhost:<other port>`, both served by a second server of the runner that answers like the first):

```js
const p = new URLSearchParams(location.search); const settle = Number(p.get('settle')); const max = 20000; const want = p.get('want') || 'hidden';
const t0 = Date.now(); let hiddenAt = null;
const reached = () => want === 'hidden' ? document.visibilityState === 'hidden'
  : document.visibilityState === 'visible' && document.hasFocus() === (want === 'focused');
(function check() {
  if (!reached()) hiddenAt = want === 'hidden' ? hiddenAt : null;    // the focus modes need the state to hold for the whole settle time
  if (reached() && hiddenAt === null) hiddenAt = Date.now();
  if ((hiddenAt !== null && Date.now() - hiddenAt >= settle) || Date.now() - t0 > max) {
    const dest = (p.get('to') || '') + '/page?hiddenReached=' + (hiddenAt !== null) + '&waitedMs=' + (Date.now() - t0);
    if (p.get('nav') === 'href') location.href = dest; else location.replace(dest);
  } else setTimeout(check, 200);
})();
```

The runner also activates the test tab with `Target.activateTarget` and reads the renderer process ids and their CPU time with `SystemInfo.getProcessInfo` before the navigation and after the result. The delayed probe (`tier-after-3000.js`; the 0 and 10 000 ms variants differ only in the number) wraps the probe unchanged:

```js
// The e10 probe (tier.js), started 3000 ms after the page's script began (setTimeout); nothing else changed.
globalThis.__manualFinish = true;
setTimeout(() => {
function hot(a, b) { let s = 0; for (let i = 0; i < 100; i++) s += (a * i + b) % 7; return s; }
let acc = 0; const seen = [];
for (let n = 1; n <= 60000; n++) {
  acc += hot(n, 3);
  if (n % 5000 === 0) seen.push(eval('%GetOptimizationStatus(hot)'));
}
const t0 = performance.now(); for (let n = 0; n < 200000; n++) acc += hot(n, 3); const t1 = performance.now();
console.log('status every 5000 calls:', seen.join(' '), '| final', eval('%GetOptimizationStatus(hot)'), '| 200k calls ms', (t1 - t0).toFixed(1), '| visibility', document.visibilityState, 'hasFocus', document.hasFocus(), acc);
__finish(); }, 3000);
```

The first run of (a), (b), (c), (d), and of the 3 000 ms delay after a `location.replace()` (run of 2026-11-29, morning):

```text
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 30.5 | visibility visible hasFocus true 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 47.1 | visibility visible hasFocus true 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 48.4 | visibility visible hasFocus true 78000009
status every 5000 calls: 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 33.0 | visibility visible hasFocus true 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 35.5 | visibility visible hasFocus true 78000009
```
</details>
**What this means for the hidden-tab results above.** The runner's hidden modes (tab behind another tab, minimized window, covered window, and a hidden tab shown again) load the script through the waiting page: it waits until the page is hidden, waits the settle time, and then calls `location.replace()` to the page whose inline script is the probe. So in every single-task probe run of those modes two causes were present at once: the page was hidden, and the probe was the first script of a navigated page, which by itself gave Maglev code in the focused front tab (in 9 of 10 runs of (b) above, over two sets). The control, run of 2026-11-29, morning (screen unlocked, one browser window at a time, load average 2.33 to 3.93 at the start of each run), `--js-flags=--allow-natives-syntax`, every run valid: the same probe started from a timer instead of inline (`tier-after-*.js`), so that the navigation effect is out of the way. In a tab behind another tab with `setTimeout` 0, 3 000 and 10 000 ms: `25` (Maglev code) at all twelve readings in 9 of 9, 42.6 to 47.0, 53.1 to 55.2 and 181.0 to 211.7 ms; in a minimized window and in a covered window with 3 000 ms: Maglev code in 3 of 3 each, 49.5 to 53.5 and 52.3 to 58.0 ms; `document.visibilityState` `hidden` at start and end in all 15. The comparison, `location.replace()` in the focused front tab with 3 000 ms: TurboFan code (`41` at all readings) in 3 of 3, 22.2 to 35.0 ms ✅[^lab-matrix]. A second set by a second agent (2026-11-29, morning; one-minute load average 1.75 to 3.06 at the start of that agent's runs): in a tab behind another tab with `setTimeout` 0 and 3 000 ms, Maglev code at all twelve readings in 3 of 3 each, 46.4 to 47.7 and 50.2 to 54.4 ms; the comparison in the focused front tab with 3 000 ms, TurboFan code in 3 of 3, 32.7 to 36.4 ms. So with the navigation effect out of the way a hidden page still kept the probe in Maglev code: the hidden-tab conclusions stand, and the hiding alone is enough ✅[^lab-matrix]. The results sorted by how the code was loaded. (i) Both causes present (an inline probe or script after the waiting-page navigation in a hidden mode): the probe in a tab behind another tab, a minimized window and a covered window (first run 15 runs, re-run 24, third run 9), the settle times of 0, 3 000 and 15 000 ms, the hidden-tab runs with `--disable-renderer-backgrounding` or `--no-efficiency-mode` (TurboFan code there despite the navigation), the inline probe line of the 20-second variant, `loops-bench.mjs` in a hidden tab (§4.2), the dedicated and shared workers of a hidden page (each created by the page's first script; whether the effect reaches a worker's own isolate was not tested), and the runs with the screen locked (the page stayed `visible`, and the waiting page navigated after its 20-second limit). (ii) Free of the effect: the control above; the 20-second variant's batches, all timer tasks after the first (Maglev code at every batch while hidden), and its runs with the flags; `tier-long.js` hidden and shown again, whose batches after the first are timer tasks (Maglev code while hidden, TurboFan code about 8 s after the tab was shown); the front tab that is then hidden (no navigation; `f2` Maglev code in 5 of 5); the case-3 runs of the slowdown with `--disable-renderer-backgrounding` (timer batches). Not touched by it: the runner's `visible` mode, used for every front-tab result, the battery-saver flag and the Energy Saver runs, starts Chrome on the probe's page itself, as (d) above, so its inline probe is not a navigated document's first script, which fits their TurboFan code; the headless runs (`--dump-dom` on a `file:` page, or the runner's headless mode on the probe's page) and the Linux runs are started on the probe's page too ✅[^lab-matrix].

- **With the macOS screen locked, a tab behind another tab or a minimized window still ran Maglev code, although the page kept reporting `visibilityState` `visible`.** The probe of this section, run with the Mac's screen locked (nobody at the keyboard; read from the macOS console state before every run), three runs per mode, `--js-flags=--allow-natives-syntax`: in the visible window every run ended in TurboFan code (status `41`), 22.8 to 24.0 ms for the 200 000 timed calls. With a second tab opened in front of the waiting page (the hidden-tab method above), `document.visibilityState` stayed `visible` for the runner's whole wait of about 20.2 s (`hiddenReached=false` in all three runs), and the probe stayed at status `25` (Maglev code) at all twelve readings of each run, 47.0 to 47.3 ms. With the window minimized the page also kept `visible` (`hiddenReached=false`, three runs) and the probe stayed at status `25`, 45.8 to 47.1 ms. These runs do not separate the lock from the navigation: when the page stayed `visible`, the waiting page navigated after its 20-second limit, and the probe ran as the first script of a navigated page, which by itself gives Maglev code even in the focused front tab (see "What this means for the hidden-tab results above", above). So they do not show that a page reporting `visible` while the screen is locked gets Maglev code; they show that the hidden-tab method of this section, which waits for `hidden`, needs an unlocked screen, and the runner used here refuses to start a run while the screen is locked (`[run] NOT RUN`, exit 3) and marks a hidden-mode run INVALID when the page did not report `hidden` at start and end (corrected on 2026-11-29: was "So a page cannot tell from `visibilityState` which tier its code will get, and the hidden-tab method of this section, which waits for `hidden`, needs an unlocked screen"). That this fits the source reading in §6.4, that what matters is the renderer process being told it is hidden, not the page's visibility state, was an inference, and the navigation effect is another explanation; no run read the isolate's priority. One machine (Apple M2, macOS 26.1), Chrome 158.0.8127.89, nine runs ✅[^lab-matrix]. On Windows, Chrome itself marks its windows occluded while the session is locked: the bullet "Chrome 158 on Windows 11 x64" below.

<details><summary>The probe with the screen locked: its output line in each run</summary>

```text
visible window 1: status every 5000 calls: 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 24.0 | visibility visible hasFocus false 78000009
visible window 2: status every 5000 calls: 537 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 24.0 | visibility visible hasFocus false 78000009
visible window 3: status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 22.8 | visibility visible hasFocus false 78000009
tab behind another tab 1: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 47.2 | visibility visible hasFocus false 78000009
tab behind another tab 2: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 47.3 | visibility visible hasFocus false 78000009
tab behind another tab 3: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 47.0 | visibility visible hasFocus false 78000009
minimized window 1: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 47.1 | visibility visible hasFocus true 78000009
minimized window 2: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 46.8 | visibility visible hasFocus true 78000009
minimized window 3: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 45.8 | visibility visible hasFocus true 78000009
```
</details>
- **Chrome 158 on Windows 11 x64: a tab behind another tab, a minimized window and a covered window ran Maglev code, as on macOS, and their renderer process got the idle priority class with EcoQoS on; but TurboFan code in a hidden tab ran at its front-tab speed, and the later batches of a hidden tab did not slow down.** The question (tracker item T-53): lowering a hidden renderer's priority is operating-system code (`process_mac.cc` on macOS, above), so does "a hidden tab stays in Maglev code and runs slower" hold on Windows? Machine: an ASUS ROG Strix G512LI laptop, Intel Core i7-10750H (Comet Lake, 6 cores and 12 threads, 2.6 GHz base, SSE4.2 and AVX2, no AVX-512, no efficiency cores), 31.8 GB of memory, Windows 11 Pro 10.0.26300 x64, on AC power with the power plan "Performance", screen 1920 × 1080 at 125 % scaling. Build: Google Chrome 158.0.8127.37 as installed (Authenticode signature valid, signed by Google LLC), which reports V8 15.8.62.31, the V8 version of the macOS runs (Chrome 158.0.8127.89 there). Run of 2026-12-02, evening (13:09 to 13:22 UTC), `--js-flags=--allow-natives-syntax`, a new empty profile folder per run, one browser at a time, the session unlocked and the display on before and after every run: 64 runs, all valid (the page reported the state of its mode when the script started and when it ended), none refused ✅[^lab-windows-chrome]. Load: Windows has no load average, so the runner read the whole machine's CPU use over the second before each run: 5.0 to 44.3 %, median 11.5 %, 12 of the 64 runs at 15 % or more (another agent was writing documents on the machine; the batch was meant to wait for less than 15 % before each run, but a script error passed that option to the runner as single characters, so it never waited; found after the run) ✅[^lab-windows-chrome]. Those 12 runs were run again on 2026-12-03 with the wait working: the next bullet. Two Windows terms the results use. A process's *priority class* sets the base priority of its threads: a thread of normal priority in an `IDLE_PRIORITY_CLASS` process has base priority 4, in a `NORMAL_PRIORITY_CLASS` process 8, and the scheduler runs the highest-priority ready thread first ✅[^ms-sched-prio]; so an idle-class process is like a standby passenger, who gets a seat only when no regular passenger wants it. *EcoQoS* is Windows 11's "eco mode" that a process can ask for: Windows then always picks the most efficient CPU frequency for it and schedules it on efficient cores ✅[^ms-qos]. The results, the probe of this section first ("ms" is the time of its 200 000 timed calls; "renderer" is the priority class and EcoQoS state of the test page's renderer process, read 1 s after the page reached its state and again after the result; the macOS column summarizes the runs above):

  | Case (runs on Windows) | Windows: tier at the end; ms | Windows: renderer | macOS (above) |
  |---|---|---|---|
  | Front tab, Chrome started on the probe's page (5) | TurboFan code in 5 of 5, `41` at all twelve readings; 71.2 to 78.1 | normal class, EcoQoS unset | TurboFan code in 18 of 18; 23.0 to 27.5 (52.4 and 59.0 in two runs under load) |
  | Front tab of a focused window, probe inserted 3 s after the state held (5) | TurboFan code in 5 of 5, `41` at all; 40.0 to 65.0 | normal, unset | TurboFan code in 16 of 16 (the `focused` runs of the focus and navigation bullets); 22.5 to 35.8 |
  | Visible window without the focus (5) | TurboFan code in 5 of 5, `41` at all; 41.6 to 44.4 | normal, unset | TurboFan code in 8 of 8; 23.6 to 34.5 |
  | Tab behind another tab (5) | Maglev code in 5 of 5, `25` at all twelve readings; 87.4 to 105.1 | idle class, EcoQoS on | Maglev code in 16 of 16; 38.4 to 48.2 |
  | Minimized window (5) | Maglev code in 5 of 5, `25` at all; 92.1 to 124.9 | idle, on | Maglev code in 16 of 16; 39.2 to 58.5 |
  | Window covered by another window (5) | Maglev code in 5 of 5, `25` at all; 88.1 to 102.9 | idle, on | Maglev code in 16 of 16; 39.3 to 57.2 |
  | Tab behind another tab, probe loaded the macOS way, `location.replace()` (3) | Maglev code in 3 of 3, `25` at all; 89.3 to 104.7 | idle, on | the method of the three rows above |
  | Tab behind another tab, `--disable-renderer-backgrounding` (3) | TurboFan code in 3 of 3, `41` at all; 41.4 to 53.6 | normal, unset | TurboFan code in 9 of 9; 22.3 to 31.0 for this flag and the next-but-one together |
  | Tab behind another tab, `--disable-background-timer-throttling` alone (3) | Maglev code in 3 of 3, `25` at all; 119.5 to 126.0 | idle, on | not run alone |
  | Tab behind another tab, `--js-flags=--allow-natives-syntax,--no-efficiency-mode` (3) | TurboFan code in 3 of 3, `41` at all; 39.7 to 75.3 (75.3 after 44.3 % CPU use) | idle, on | TurboFan code in 9 of 9; 22.3 to 31.0, as above |
  | Default headless, `--headless=new` (5) | TurboFan code in 5 of 5, `41` at all; 70.2 to 82.9 | normal, unset | TurboFan code in 13 of 13 runs of 2026-11-28 (6 of 11 in an earlier probe); 22.8 to 23.7; headless Chromium on Linux: Maglev code in 1 of 5 and 2 of 5 |
  | Headless with `--disable-renderer-backgrounding` (3) | TurboFan code in 3 of 3, `41` at all; 71.1 to 86.4 | normal, unset | TurboFan code in every run; 23.2 to 27.3 |

  The scripts that run for about 20 seconds (`f1`, `f2` and the batch counts as in the bullets above; "median ratio" is, per run, the median of the later batches divided by the median of the first ones):

  | Case (runs on Windows) | Windows | Windows: renderer | macOS (above) |
  |---|---|---|---|
  | Front tab hidden 5 s after the script started, `front-then-hidden.js` (5) | `f1` read `41` at all twelve warm-up readings and at every batch after the hiding in 5 of 5; median per 100 000 calls 17.5 to 19.5 ms visible and 18.5 to 20.8 ms hidden, hidden over visible 0.99, 1.01, 1.02, 1.10 and 1.19; first hidden batch 5.1 to 5.9 s after the start, 16 hidden batches per run; `f2` read `25` at all readings in 5 of 5, medians 43.3 to 48.0 ms | normal while visible; idle, EcoQoS on from 1 s after the hiding to the end | `f1` `41` in 8 of 8, hidden over visible 1.8 to 3.4; `f2` `25` in 8 of 8, medians 96.7 to 115.2 ms |
  | 20-second variant in a tab behind another tab, default flags (3) | `25` at every reading; 16, 19 and 17 batches, about 1 s apart from the second or the third batch (one gap of 7.6 s, before the last batch of the first run); 98.9 to 154.6 ms per batch; median ratio of batches 4 on to batches 1 to 3: 1.18, 0.93 and 0.91 | idle, EcoQoS on at every reading, every 2 s | `25` at every reading; 26 batches; ratio 4.22, 4.96 and 5.60 |
  | The same with `--disable-renderer-backgrounding` (3) | `41` at every reading; 22, 23 and 23 batches, about 1 s apart from the second or the third; 42.5 to 67.8 ms; median ratio of batches 7 on to batches 1 to 6: 1.05, 1.03 and 1.13 | normal, unset | `41`; batches 1 to 6 back to back, then about 1 s apart; ratio 1.75 to 2.03 |
  | The same with `--disable-renderer-backgrounding` and `--disable-background-timer-throttling` (3) | `41`; 386, 391 and 382 batches back to back; 41.8 to 75.4 ms; median ratio of batches 4 on to batches 1 to 3: 0.96, 0.82 and 0.96 | normal, unset | `41`; 792 to 797 batches back to back; no slowdown |

  Both tables are the records of these 64 runs ✅[^lab-windows-chrome]. What the readings and the source say. At tag 158.0.8127.37, `Process::SetPriority` on Windows gives a process `IDLE_PRIORITY_CLASS` only for `kBestEffort` and `NORMAL_PRIORITY_CLASS` for `kUserVisible` and `kUserBlocking`, and it turns EcoQoS on for every priority except `kUserBlocking`, for which it unsets it; the EcoQoS part is behind the feature `kUseEcoQoSForBackgroundProcess`, on by default ✅[^cr-process-win-158-37]. `kUserBlocking` would get `ABOVE_NORMAL_PRIORITY_CLASS` only with `kUserBlockingAboveNormalPriority`, off by default ✅[^cr-base-features-158-37]. The browser sends `kUserVisible` as `kUserBlocking` while `kUserVisibleProcessPriority` is off, its default, and with `--disable-renderer-backgrounding` it keeps the renderer process visible ✅[^cr-rphi-158-37]. So the readings fit the defaults: a hidden renderer was set to `kBestEffort` (no other priority maps to the idle class in that file, so this is a deduction from the reading and the source; field trials could change the defaults, and the readings show they did not here), and a visible one, a headless one and one under `--disable-renderer-backgrounding` to `kUserBlocking` ✅[^lab-windows-chrome]. The macOS runs left open which priority a hidden renderer gets (bullet "A hidden tab slows long work" above); on Windows it is `kBestEffort`. What decides the tier: with `--no-efficiency-mode` the hidden renderer stayed in the idle class with EcoQoS on and still got TurboFan code, and with `--disable-background-timer-throttling` alone it kept Maglev code ✅[^lab-windows-chrome], so on Windows the tier follows V8's efficiency mode, which the renderer sets from the hidden state in platform-independent code (§6.4), not the operating system's priority. What decides the speed: TurboFan code in the idle-class, EcoQoS renderer ran about as fast as in the front tab (`f1` after the hiding: hidden over visible 0.99 to 1.19; `--no-efficiency-mode`: 39.7 and 53.0 ms, inside the focused front tab's 40.0 to 65.0, and 75.3 ms in the run that started at 44.3 % CPU use), and the hidden tab's timer spacing of about 1 s did not make the later batches slower (ratios 0.91 to 1.18 with the default flags, 1.03 to 1.13 with `--disable-renderer-backgrounding`) ✅[^lab-windows-chrome]. So on this machine, with little else running, the hidden probe was slower because of its tier, not its process priority: `f2`'s median (Maglev code) was 2.31 to 2.41 times `f1`'s hidden median (TurboFan code) in the same run (43.3 / 18.5, 48.0 / 20.8, 47.9 / 19.9, 47.5 / 19.9, 44.3 / 18.5), and the probe in a tab not in front (87.4 to 124.9 ms) was 1.3 to 3.1 times the focused front tab's (40.0 to 65.0 ms) ✅[^lab-windows-chrome]. On 2026-12-03, `tier-long.js` ran its Maglev code about twice as slow while its tab was hidden as after it was shown, so for that code the tier was not the whole cause: the next bullet ✅[^lab-windows-chrome-1203]. That the idle class costs nothing while no other thread wants the core, and that EcoQoS did not lower the clock enough to measure on this Intel CPU, which has no efficiency cores, on AC power with the "Performance" plan, are inferences: no reading of the clock or the core was made, and no run was made under load or on battery. They fit the macOS difference (priority 4 and slower batches on the Apple M2, which has efficiency cores; bullet "With `--disable-renderer-backgrounding`, the smaller slowdown" above), which is an inference too. One more difference: on Windows the probe run as the first script of the page Chrome was started on (front tab, headless: 70.2 to 86.4 ms) took longer than the probe inserted after the 3-second wait (focused, unfocused, hidden with `--disable-renderer-backgrounding`: 40.0 to 65.0 ms), all TurboFan code; on macOS it was the other way round (bullet "A visible window without the focus" above). So compare Windows rows only with rows loaded the same way; the cause was not examined ✅[^lab-windows-chrome]. The screen: on Windows, Chrome's occlusion tracker marks every window that is not minimized as occluded while the session is locked or the display is off, and recalculates when the session is unlocked or the display comes on ✅[^cr-occl-win-158-37]. So a locked screen hides even the front tab there, unlike the macOS runs with the screen locked (bullet above), and the runner refuses to run while the session is locked or the display is off; no run with a locked session was made on Windows. Not run on Windows: the navigation case in a focused front tab, a hidden tab shown again, workers, battery saver and Energy Saver, the timing pages of §4.2, a loaded machine, battery power, Windows on arm64 ✅[^lab-windows-chrome]. The first three were run on 2026-12-03, with Chrome 158.0.8127.89: the next bullet.

<details><summary>Chrome on Windows: what replaced the macOS parts of the runner, and the first output of each case</summary>

The macOS runner was not kept, so a Windows runner was written from this section's method text: a Node.js 24.22.1 script that drives Chrome over the DevTools protocol, plus a PowerShell 7.6 helper for the Win32 calls. What it does differently from the method above:

1. **Loading the probe.** The test page holds the probe in a `<script type="text/plain">` element, polls its state every 200 ms, and once the state of its mode has held for 3 000 ms it inserts the probe as a new `<script>` element into the same document, as the macOS `focused` and `unfocused` modes did; so the hidden modes are free of the navigation effect (bullet "A page reached by a same-site navigation" above). The option `--load=replace` makes it call `location.replace()` to the page that holds the probe inline instead, the method of the macOS hidden-mode runs. The front-tab and headless modes start Chrome on the probe's page itself, as on macOS.
2. **Chrome.** `chrome.exe --user-data-dir=<new folder> --remote-debugging-port=0 --no-first-run --no-default-browser-check --js-flags=--allow-natives-syntax --window-position=20,20 --window-size=900,640 about:blank`; the runner reads the port from the profile's `DevToolsActivePort` file and deletes the folder after the run.
3. **Windows on top.** On Windows a window that another window covers counts as occluded, and the tracker computes that from every top-level window in z-order ✅[^cr-occl-win-158-37], so any other application's window over the test window would hide the page. The runner finds each Chrome window by its title (`EnumWindows`) and makes it topmost (`SetWindowPos` with `HWND_TOPMOST`) before it moves it with `Browser.setWindowBounds`, then activates it (`Target.activateTarget`) and gives it the keyboard focus (`SetForegroundWindow`, after `AttachThreadInput` to the thread of the window that has it). The order matters: the tracker recalculates on window events such as a move or a change of the focused window, and a change of the z-order alone raises no such event ✅[^cr-occl-win-158-37]; in a smoke run that made the covering window topmost after moving it, the covered page stayed `visible` for 20 s.
4. **The modes.** Tab behind another tab: `Target.createTarget` with `about:blank`. Minimized: `Browser.setWindowBounds` with `windowState: 'minimized'`. Covered: a second window (`newWindow: true`), topmost, at 0,0 and 1 100 × 790 against the test window's 20,20 and 900 × 640, then activated. Without the focus: a second window of 520 × 380 at 940,20, no overlap, activated. Front tab hidden later: `about:blank` opened 5 000 ms after the page reported the start.
5. **The screen check**, before every run and after it (the helper's C# code, shortened): a run is refused (exit code 3) before Chrome starts, and marked invalid after it, unless the session is unlocked and the display is on. While a run lasts, the helper holds `SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED)`, which keeps the display on and the system awake ✅[^ms-ste]; this machine turns the display off and sleeps after 300 s on AC power.

   ```csharp
   // 1. The desktop that receives input: "Default" while the user's desktop does, "Winlogon" on the lock screen,
   //    which a normal process cannot open (OpenInputDesktop then fails).
   IntPtr desk = OpenInputDesktop(0, false, 0x0001 /* DESKTOP_READOBJECTS */);
   string inputDesktop = desk == IntPtr.Zero ? null : NameOf(desk);            // GetUserObjectInformation(UOI_NAME)
   // 2. WTSQuerySessionInformationW(WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTSSessionInfoEx = 25):
   //    WTSINFOEXW { DWORD Level; 8-byte aligned union } -> SessionState at offset 12 (0 = active),
   //    SessionFlags at offset 16 (0 = locked, 1 = unlocked)
   int sessionState = Marshal.ReadInt32(buf, 12), sessionFlags = Marshal.ReadInt32(buf, 16);
   // 3. LogonUI.exe runs while the lock screen or the sign-in screen is shown.
   bool logonUI = Process.GetProcessesByName("LogonUI").Length > 0;
   // 4. GUID_CONSOLE_DISPLAY_STATE (6FE69556-704A-47A0-8F24-C28D936FDA47), read from the WM_POWERBROADCAST message
   //    that a hidden window gets right after RegisterPowerSettingNotification: 0 off, 1 on, 2 dimmed.
   int display = DisplayState(1500);
   bool ok = inputDesktop == "Default" && sessionFlags == 1 && !logonUI && display != 0 && sessionState == 0;
   ```

   The session flag's values are Microsoft's: 0 locked, 1 unlocked ✅[^ms-wtsinfoex]. The check was tested in the unlocked state and with a forced failure only; the session was never locked during the runs.
6. **The renderer.** After the result the runner attaches to the test page (`Target.attachToTarget` with `flatten: true`) and traces it for 300 ms with the `devtools.timeline` categories; the trace's `TracingStartedInBrowser` event lists the page's frames with their `processId`. For every renderer process it reads `GetPriorityClass` and `GetProcessInformation(ProcessPowerThrottling)`: EcoQoS is "on" when bit 1 (`PROCESS_POWER_THROTTLING_EXECUTION_SPEED`) is set in both the control and the state mask, and "unset" when it is clear in the control mask (the system decides). The samples are taken at the start, 1 s after the page reached its state, every 2 s in the 20-second scripts, and after the result.
7. **Load.** The whole machine's CPU use over one second before each run (`os.cpus()` times), recorded with the run.

The first run of each probe case, in the order of the first table:

```text
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 78.1 | visibility visible hasFocus true 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 40.0 | visibility visible hasFocus true 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 41.6 | visibility visible hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 87.4 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 94.9 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 98.7 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 89.3 | visibility hidden hasFocus false 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 49.2 | visibility hidden hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 126.0 | visibility hidden hasFocus false 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 53.0 | visibility hidden hasFocus false 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 82.9 | visibility visible hasFocus true 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 71.9 | visibility visible hasFocus true 78000009
```

The first run of `front-then-hidden.js` (CPU use 9.3 % before it):

```text
0.0s f1 warm-up (visible): 41 41 41 41 41 41 41 41 41 41 41 41
0.0s visible focus=true f1 41 23.0ms
0.3s visible focus=true f1 41 18.4ms
0.6s visible focus=true f1 41 17.6ms
0.9s visible focus=true f1 41 18.7ms
1.1s visible focus=true f1 41 23.4ms
1.4s visible focus=true f1 41 19.7ms
1.7s visible focus=true f1 41 16.6ms
2.0s visible focus=true f1 41 19.6ms
2.3s visible focus=true f1 41 21.9ms
2.5s visible focus=true f1 41 18.5ms
2.8s visible focus=true f1 41 18.1ms
3.1s visible focus=true f1 41 17.5ms
3.4s visible focus=true f1 41 17.3ms
3.6s visible focus=true f1 41 17.2ms
3.9s visible focus=true f1 41 17.5ms
4.2s visible focus=true f1 41 17.3ms
4.5s visible focus=true f1 41 16.9ms
4.8s visible focus=true f1 41 22.2ms
5.1s f2 warm-up (hidden): 25 25 25 25 25 25 25 25 25 25 25 25
5.1s hidden focus=false f1 41 21.3ms f2 25 49.9ms
6.1s hidden focus=false f1 41 21.0ms f2 25 67.6ms
7.1s hidden focus=false f1 41 18.5ms f2 25 60.2ms
8.1s hidden focus=false f1 41 17.0ms f2 25 43.3ms
9.1s hidden focus=false f1 41 19.2ms f2 25 46.9ms
10.1s hidden focus=false f1 41 26.0ms f2 25 57.3ms
11.1s hidden focus=false f1 41 24.2ms f2 25 50.4ms
12.1s hidden focus=false f1 41 16.4ms f2 25 40.6ms
13.1s hidden focus=false f1 41 18.3ms f2 25 42.5ms
14.1s hidden focus=false f1 41 17.8ms f2 25 42.7ms
15.1s hidden focus=false f1 41 18.2ms f2 25 40.7ms
16.1s hidden focus=false f1 41 17.7ms f2 25 41.5ms
17.1s hidden focus=false f1 41 18.3ms f2 25 43.1ms
18.1s hidden focus=false f1 41 18.8ms f2 25 44.9ms
19.1s hidden focus=false f1 41 18.8ms f2 25 41.0ms
20.1s hidden focus=false f1 41 17.3ms f2 25 41.4ms
checksum 1536000162
```

The first run of the 20-second variant in a tab behind another tab, default flags (CPU use 8.3 % before it):

```text
probe: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 120.3 | visibility hidden
batch 1 at 0.0 s: 200k calls ms 140.7, status 25, visibility hidden
batch 2 at 0.8 s: 200k calls ms 103.7, status 25, visibility hidden
batch 3 at 1.9 s: 200k calls ms 102.5, status 25, visibility hidden
batch 4 at 2.9 s: 200k calls ms 129.0, status 25, visibility hidden
batch 5 at 3.8 s: 200k calls ms 110.7, status 25, visibility hidden
batch 6 at 4.9 s: 200k calls ms 122.4, status 25, visibility hidden
batch 7 at 5.9 s: 200k calls ms 118.5, status 25, visibility hidden
batch 8 at 6.8 s: 200k calls ms 153.5, status 25, visibility hidden
batch 9 at 7.8 s: 200k calls ms 139.4, status 25, visibility hidden
batch 10 at 8.8 s: 200k calls ms 147.4, status 25, visibility hidden
batch 11 at 9.8 s: 200k calls ms 104.8, status 25, visibility hidden
batch 12 at 10.8 s: 200k calls ms 112.9, status 25, visibility hidden
batch 13 at 11.8 s: 200k calls ms 122.5, status 25, visibility hidden
batch 14 at 12.8 s: 200k calls ms 109.3, status 25, visibility hidden
batch 15 at 13.8 s: 200k calls ms 154.5, status 25, visibility hidden
batch 16 at 21.4 s: 200k calls ms 110.4, status 25, visibility hidden
checksum 1038000057
```
</details>
- **Chrome 158 on Windows 11 x64, second run (2026-12-03): after a same-site navigation the inline probe ran as Maglev code in 10 of 10 runs in the focused front tab; a hidden tab shown again reached TurboFan code at the same batch as on macOS; workers of a hidden tab stayed in Maglev code without any navigation; the 12 runs of 2026-12-02 that started at 15 % CPU use or more kept their tiers.** Every result in this bullet: Windows 11 x64, Chrome 158.0.8127.89, V8 15.8.62.31, 2026-12-03. The question (tracker item T-153): do the three cases the bullet above lists as not run on Windows (the navigation case, a hidden tab shown again, workers) behave there as on macOS, and do the 12 runs of 2026-12-02 that started at 15 % CPU use or more give the same results when the runner waits for a quiet machine? Machine and settings: those of the bullet above (the same laptop, AC power, power plan "Performance"). Build: the installed Chrome had changed from 158.0.8127.37 to 158.0.8127.89, the build of the macOS runs (the lab installed nothing), and `Browser.getVersion` reported V8 15.8.62.31, as the day before. Runner: the one of the bullet above, with the additions in the details block below; since 2026-12-03 it is in this repository with its batch scripts and probes, `research/js-runtime/v8-chrome-background-tabs-windows/`. Two batches, `--js-flags=--allow-natives-syntax`, a new empty profile per run, one browser at a time, the session unlocked and the display on before and after every run, each run started only once the whole machine's CPU use over one second was below 15 %: first the 12 runs again (08:54 to 08:56 UTC; CPU use before them 5.8 to 11.8 %, median 7.3 %; the runner waited 1 007 and 4 029 ms before two of them), then 50 runs of the new cases (09:04 to 09:11 UTC; 5.4 to 14.9 %, median 8.9 %; it waited 1 010 to 1 012 ms before three). All 62 runs were valid and none was refused or repeated: the second batch's records and its log's verdict lines both number 50, and neither log has a retry line ✅[^lab-windows-chrome-1203]. Two smoke batches before them (29 tries with `smoke.js` and the new probes, not counted) showed that the validity rule had to change for navigated runs.

  **The validity rule for navigated runs.** A run counts only if the page was in the state of its mode when the probe ran; for the navigation case the two systems check it as follows:

  | Check | macOS runs (2026-11-29, bullet "A page reached by a same-site navigation" above) | Windows navigated runs (2026-12-03) |
  |---|---|---|
  | Before the navigation | The waiting page polls every 200 ms until `visible` and the focus have held for 3 000 ms, then navigates | The same; in the 19 timing runs the state held for 3 032 to 3 089 ms (one `ready` event per run, never lost) before the waiting page navigated |
  | The probe page's first script | Must report `visible` and the focus | Must report `visible`; its focus is recorded (the record's `probeStart` field), not required |
  | When the probe has ended | `visible` and the focus | `visible` and the focus, read by the page's next script |
  | The screen | Unlocked | Unlocked and the display on, before and after the run |

  Why Windows differs: there `document.hasFocus()` read `false` in the first script of every page reached by a navigation in the focused front tab, 13 to 22 ms after the new document began, in 39 of 39 tries (the 19 timing runs and 20 smoke tries), while the window kept the focus. The probe's own output line, printed when it ends, still read `false` in all 16 runs whose probe ran inline; the page's next script read `true`, 137 to 168 ms after the document began in (b) and (c) and 78 to 89 ms in the two flag variants, whose TurboFan probe ended sooner; and the probe started from a 3 000 ms timer read `true` in 3 of 3. On macOS the first runs of (b) and (c) printed `hasFocus true` (the first outputs of the navigation bullet above). The first smoke batch applied the macOS rule and marked all 15 navigated tries invalid, so the runner was changed to the rule above before any timing run. Under the macOS rule none of the 19 navigated timing runs would count; under the new rule all 19 do, and each of them meets the four rows when re-checked from its raw events rather than from the runner's verdict. The one navigated run of the re-run (`location.replace()` in a tab behind another tab) was judged by the runner of 2026-12-02, which checks the waiting page's state at the navigation and the end state; its probe page reported `hidden` at its first script, so it meets both rules ✅[^lab-windows-chrome-1203]. Why the focus reaches the new document late was not examined; that the focus change arrives as a task that runs only after the page's first scripts is an inference from the `true` readings in the next script and after the timer. **That the missing focus does not cause the Maglev code is an inference too,** from three sets of runs: the two flag variants below lacked the focus in the same way (`false` at the first script and in the probe line) and reached TurboFan code in 6 of 6; a visible window without the focus got TurboFan code (Windows 5 of 5 on 2026-12-02 and 1 of 1 in the re-run below; macOS 8 of 8); and on macOS, where the probe page had the focus, (b) still gave Maglev code in 9 of 10. No Windows run gave the navigated page the focus from its first script, so the direct test is missing ✅[^lab-windows-chrome-1203].

  The navigation case: the probe of this section in the focused front tab of a visible window, served from 127.0.0.1, the waiting page navigating to `/page` on the same origin ("ms" is the time of the 200 000 timed calls; the test page's renderer was in the normal priority class with EcoQoS unset in every run of this table; the CPU use before the runs in brackets):

  | Case (runs on Windows) | Windows, 2026-12-03 | macOS, 2026-11-29, both sets (bullet above) |
  |---|---|---|
  | (a) Probe inserted as a `<script>` element after the focused state held 3 s, no navigation (5) | TurboFan code in 5 of 5, `41` at all twelve readings; 40.7 to 42.7 (6.8 to 10.1 %) | TurboFan code in 8 of 8; 23.1 to 35.8 |
  | (b) Inline probe after `location.replace()` (5) | Maglev code in 5 of 5, `25` at all twelve readings; 90.9 to 99.6 (6.6 to 13.1 %) | Maglev code in 9 of 10, 44.6 to 49.9; TurboFan code once, 31.7 |
  | (c) Inline probe after `location.href = …` (5) | Maglev code in 5 of 5, `25` at all; 92.5 to 109.2 (6.9 to 10.6 %) | Maglev code in 2 of 5 (41.2 and 48.4), TurboFan code in 3 of 5 (29.8 to 30.6) |
  | (d) Chrome started on the probe's page (5) | TurboFan code in 5 of 5, `537` at the first reading in 2; 66.2 to 71.5 (7.7 to 11.1 %) | TurboFan code in 8 of 8; 23.5 to 34.4 |
  | (b) with the probe started from a 3 000 ms timer, `tier-after-3000.js` (3) | TurboFan code in 3 of 3, `41` at all; 36.1 to 36.8 (8.3 to 10.2 %) | TurboFan code in 3 of 3, 32.7 to 36.4 (9 of 9 over the 0, 3 000 and 10 000 ms timers, 28.5 to 35.5) |
  | (b) with `--no-efficiency-mode` added to the V8 flags (3) | TurboFan code in 3 of 3, `41` at all; 44.0 to 53.9 (7.4 to 8.8 %) | TurboFan code in 3 of 3 |
  | (b) with `--disable-renderer-backgrounding` (3) | TurboFan code in 3 of 3, `41` at all; 42.7 to 46.5 (8.1 to 10.3 %) | TurboFan code in 3 of 3 |

  So the navigation effect of the macOS runs holds on Windows, and more regularly: Maglev code in 10 of 10 navigated runs (5 of 5 after `location.href = …`, where macOS had 2 of 5), and TurboFan code without the navigation, on a page Chrome was started on, from a timer and with either flag. (b) and (c) took 2.1 to 2.7 times the control (90.9 to 109.2 against 40.7 to 42.7 ms, range against range), where macOS (b) took 1.2 to 2.2 times (44.6 to 49.9 against 23.1 to 35.8 ms). (d) took longer than (a) again (66.2 to 71.5 against 40.7 to 42.7 ms), as on 2026-12-02 ✅[^lab-windows-chrome-1203]. The advice of the navigation bullet, to start the timed code from a timer or an event after the page has loaded, holds on Windows as well.

  A hidden tab shown again and workers: the probes of the bullets "A hidden tab shown again" and "Workers of a hidden page" above, unchanged. On Windows the hidden tab is a tab behind another tab whose script was inserted without a navigation, and the front tab is Chrome started on the probe's page; "renderer" is the test page's renderer process:

  | Case (runs on Windows) | Windows, 2026-12-03 | Windows: renderer | macOS (bullets above, with the reviewer's runs) |
  |---|---|---|---|
  | `tier-long.js` in a tab behind another tab, its tab brought to the front 6 000 ms after the script started (5) | `25` at all 7 hidden batches; the first batch that read `visible` at 6.3 s (batch 8); `25` in the 28 visible batches 8 to 35, then `41` from batch 36 to the end in 5 of 5, at 14.3 to 14.7 s, 8.0 to 8.4 s after the first visible batch, after 3 500 000 calls (2 800 000 of them visible); batch medians 53.2 to 57.9 ms hidden (after the first batch), 25.8 to 36.9 ms visible in Maglev code (28 batches), 27.1 to 34.0 ms visible in TurboFan code (6 or 7 batches) (5.4 to 9.8 %) | idle class, EcoQoS on while hidden; normal, unset from 1 s after the tab was shown to the end | `41` from batch 36 in 8 of 8, 7.8 to 8.1 s after the tab was shown; medians 102 to 140 ms hidden, 26 to 36 ms visible in Maglev code, 27 to 39 ms in TurboFan code |
  | Dedicated worker, front tab (5) | TurboFan code in 5 of 5, `41` at all; 50.9 to 69.1 (8.3 to 10.0 %) | normal, unset | TurboFan code in 8 of 8; 25.2 to 30.0 |
  | Dedicated worker, tab behind another tab (5) | Maglev code in 5 of 5, `25` at all; 79.3 to 87.3 (8.9 to 14.9 %) | idle, on | Maglev code in 8 of 8; 156.6 to 212.8 |
  | Shared worker, front tab (3) | TurboFan code in 3 of 3, `41` at all; 55.7 to 63.1 (7.4 to 13.9 %) | normal, unset | TurboFan code in 6 of 6; 24.0 to 36.3 |
  | Shared worker, tab behind another tab (3) | Maglev code in 3 of 3, `25` at all; 85.4 to 135.4 (8.0 to 14.3 %) | idle, on | Maglev code in 6 of 6; 146.1 to 542.7 |

  What the readings say. A tab shown again got TurboFan code back at the same batch as on macOS, 36 in all 13 runs of both systems, so after the same number of calls (8.0 to 8.4 s against 7.8 to 8.1 s), not at once. As on macOS the batch time fell while the status still read `25`: in every run the first two visible batches, 0.3 s apart, were still slow (51.2 to 92.1 ms) and the third, 0.6 to 0.7 s after the first, was fast (25.9 to 28.4 ms) ✅[^lab-windows-chrome-1203]. So on Windows the same tier ran slower in the hidden tab: per run, the hidden median over the visible Maglev median was 2.05, 2.01, 2.06, 1.44 and 2.08 (on macOS the ranges of the medians give 2.8 to 5.4). That narrows the bullet above, which found TurboFan code as fast hidden as in front: for this Maglev code the hiding itself cost time. Its cause is open: the hidden batches ran about 1 s apart (the hidden tab's timer) and the visible ones about 0.3 s apart, the renderer went from the idle class with EcoQoS on to the normal class (read only 1 s after the tab was shown), and whether V8 replaced the Maglev code when the tab was shown was not read ✅[^lab-windows-chrome-1203]. The third run that evening changed these one at a time (next bullet): the time followed V8's efficiency mode, not the spacing, the priority class or EcoQoS ✅[^lab-windows-chrome-t189]. Workers: a hidden tab's dedicated and shared workers ran Maglev code although their page had not navigated (its script was inserted), so on Windows the hiding alone keeps a worker's code in Maglev; on macOS the hidden workers were created by a navigated page's first script, and that question stays open there. The hidden workers took about as long as the page's own thread in that day's hidden re-runs below (79.3 to 87.3 against 75.4 to 84.8 ms), where on macOS they took 2.7 to 5.4 times as long (156.6 to 212.8 against 39.2 to 58.5 ms) ✅[^lab-windows-chrome-1203]. The renderer readings are those of the test page's process; that the workers ran in that process is an inference from process CPU time: from Chrome's start to the result that process gained 0.14 to 0.17 s with a dedicated worker and 0.17 to 0.22 s with a shared one, against 0.12 to 0.15 s when the probe ran on the page's own thread, while the busiest other renderer gained no more than in runs without a worker (0.12 to 0.32 against 0.13 to 0.29 s) ✅[^lab-windows-chrome-1203].

  The 12 runs of 2026-12-02 that started at 15 % CPU use or more, run again with the same runner and batch script and the CPU wait working ("ms" as above; for the 20-second variant the inline probe's time, its batch count and the median ratio of the later batches as in the second table of the bullet above):

  | Run (case and run number of 2026-12-02) | 2026-12-02, Chrome 158.0.8127.37: CPU use before; tier; ms | 2026-12-03, Chrome 158.0.8127.89: CPU use before; tier; ms | 2026-12-03 over 2026-12-02 |
  |---|---|---|---|
  | Front tab, Chrome started on the probe's page, run 1 | 15.5 %; TurboFan code; 78.1 | 7.3 %; TurboFan code (`537` at the first reading); 59.7 | 0.76 |
  | The same, run 4 | 22.8 %; TurboFan code; 75.2 | 7.0 %; TurboFan code; 60.3 | 0.80 |
  | The same, run 5 | 17.1 %; TurboFan code; 73.7 | 7.9 %; TurboFan code; 63.2 | 0.86 |
  | Visible window without the focus, run 3 | 22.4 %; TurboFan code; 43.4 | 6.0 %; TurboFan code; 44.4 | 1.02 |
  | Tab behind another tab, run 4 | 22.7 %; Maglev code; 102.1 | 11.8 %; Maglev code; 84.8 | 0.83 |
  | Minimized window, run 3 | 18.0 %; Maglev code; 99.6 | 7.2 %; Maglev code; 75.4 | 0.76 |
  | Window covered by another window, run 3 | 23.0 %; Maglev code; 89.3 | 7.6 %; Maglev code; 76.1 | 0.85 |
  | Tab behind another tab, `location.replace()`, run 3 | 17.6 %; Maglev code; 104.7 | 10.0 %; Maglev code; 80.9 | 0.77 |
  | Tab behind another tab, `--no-efficiency-mode`, run 2 | 19.4 %; TurboFan code; 39.7 | 9.8 %; TurboFan code; 39.3 | 0.99 |
  | The same, run 3 | 44.3 %; TurboFan code; 75.3 | 6.1 %; TurboFan code; 36.7 | 0.49 |
  | 20-second variant, tab behind another tab, run 3 | 15.1 %; Maglev code at every reading, 17 batches; 106.1; ratio 0.91 | 6.7 %; Maglev code at every reading, 21 batches; 88.1; ratio 1.02 | 0.83 |
  | 20-second variant, `--disable-renderer-backgrounding` and `--disable-background-timer-throttling`, run 1 | 16.9 %; TurboFan code at every reading, 386 batches; 43.5; ratio 0.96 | 5.8 %; TurboFan code at every reading, 404 batches; 37.0; ratio 1.02 | 0.85 |

  All 12 kept their tier, and the renderer readings were those of 2026-12-02 (the idle class with EcoQoS on in the hidden modes, also with `--no-efficiency-mode`; the normal class with EcoQoS unset in the visible ones and with both flags). The time fell in 10 of the 12, to 0.49 to 0.86 times, and stayed in 2 (0.99 and 1.02). The CPU wait does not explain the fall alone: the runs of 2026-12-02 of the same cases that had started below 15 % were slower too (a minimized window 92.1 to 124.9 ms and a covered window 88.1 to 102.9 ms, against 75.4 and 76.1 ms; Chrome started on the probe's page 71.2 to 74.3 ms, against 59.7 to 63.2 ms in the re-runs and 66.2 to 71.5 ms in the five runs of (d) above). **A confound:** Chrome changed from 158.0.8127.37 to 158.0.8127.89 between the two days (V8 15.8.62.31 on both), so a change of time between the days cannot be put on the CPU wait, the Chrome build or the day; compare Windows times only within one day. The tiers, from which the bullet above draws its conclusions, did not change ✅[^lab-windows-chrome-1203].

  Not run on Windows in this second run: battery saver and Energy Saver, battery power and a loaded machine (dropped from the tracker item on 2026-12-03; no Windows or Chrome setting was changed), the timing pages of §4.2, Windows on arm64, a locked session (the runner refuses to start); of the navigation case, the 0 and 10 000 ms timers, the 20-second variant and a navigation to another origin or another site; a visible tab with spaced batches; and the 12 runs on Chrome 158.0.8127.37 with the wait (the lab did not install that build again) ✅[^lab-windows-chrome-1203]. The navigation-case items of this list, and a visible tab with spaced batches in Maglev code, were run that evening: the next bullet ✅[^lab-windows-chrome-t189].

<details><summary>Chrome on Windows, second run: what the runner added, and the first output of each case</summary>

The runner is the one of the bullet above, kept since 2026-12-03 in `research/js-runtime/v8-chrome-background-tabs-windows/` with a README on how to run it. What 2026-12-03 added:

1. **A tab shown again** (`--mode=hidden-then-visible --show-after=6000`): the tab behind another tab of `hidden-tab`; 6 000 ms after the page reported the start, the runner activates the test tab (`Target.activateTarget`) and samples the renderer 1 s later (the sample `shown+1s`). The runs activated it 6 019 to 6 023 ms after the start event.
2. **`--load=href`**: the waiting page sets `location.href` instead of calling `location.replace()`. With either navigation the waiting page now reports its state as a `navigate` event, the probe page's first script reports `start`, and the verdict follows the rule above, with the probe page's start state kept as `probeStart`.
3. **The record** also holds V8's version (`Browser.getVersion`, `jsVersion`) and the time the tab was shown; `summarize.mjs` also reads the workers' lines, `probeStart` and the batches of a tab shown again.
4. **The CPU wait.** `phase2.ps1` passes `--wait-quiet` to the runner since its script error of 2026-12-02 (bullet above) was fixed, and the 12 runs again came from it; `phase3.ps1` is the batch of the new cases. `--wait-quiet=15` waits, up to 180 s, until the whole machine's CPU use over one second (`os.cpus()` times) is below 15 %, and records the reading and the wait.

The first run of each probe case, in the order of the tables (the navigation cases, then the workers):

```text
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 40.7 | visibility visible hasFocus true 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 90.9 | visibility visible hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 98.4 | visibility visible hasFocus false 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 67.4 | visibility visible hasFocus true 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 36.2 | visibility visible hasFocus true 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 44.0 | visibility visible hasFocus false 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 42.7 | visibility visible hasFocus false 78000009
worker: status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 69.1 | 78000009
worker: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 85.2 | 78000009
shared worker: status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 55.7 | 78000009
shared worker: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 117.4 | 78000009
```

Each worker line was followed by the page's `page visibility: visible` (front tab) or `page visibility: hidden` (tab behind another tab). The first run of `tier-long.js` (CPU use 8.3 % before it; seconds since the script started, `document.visibilityState`, status, batch time):

```text
0.0s hidden 25 50.6ms
1.0s hidden 25 51.8ms
2.0s hidden 25 53.4ms
3.0s hidden 25 53.6ms
4.0s hidden 25 52.9ms
5.0s hidden 25 53.5ms
6.0s hidden 25 56.2ms
6.3s visible 25 54.4ms
6.6s visible 25 52.7ms
6.9s visible 25 26.4ms
7.2s visible 25 31.8ms
7.5s visible 25 24.7ms
7.8s visible 25 25.2ms
8.1s visible 25 33.4ms
8.4s visible 25 26.1ms
8.7s visible 25 35.1ms
9.0s visible 25 28.0ms
9.2s visible 25 26.0ms
9.5s visible 25 26.9ms
9.8s visible 25 25.2ms
10.1s visible 25 27.4ms
10.4s visible 25 29.4ms
10.7s visible 25 24.8ms
10.9s visible 25 25.0ms
11.2s visible 25 26.1ms
11.5s visible 25 26.2ms
11.8s visible 25 25.9ms
12.1s visible 25 25.1ms
12.3s visible 25 24.7ms
12.6s visible 25 26.7ms
12.9s visible 25 27.0ms
13.2s visible 25 26.0ms
13.4s visible 25 24.8ms
13.7s visible 25 24.8ms
14.0s visible 25 25.7ms
14.3s visible 41 25.8ms
14.6s visible 41 29.8ms
14.8s visible 41 32.3ms
15.1s visible 41 26.5ms
15.4s visible 41 27.4ms
15.7s visible 41 33.0ms
16.0s visible 41 27.2ms
calls 4200000 checksum 1260000000
```
</details>
- **Chrome 158 on Windows 11 x64, third run (2026-12-03, evening): the hidden tab's Maglev code ran about twice as slow because of V8's efficiency mode, not because of the timer spacing, the idle priority class or EcoQoS; after a navigation the probe stayed Maglev code when started from a 0 ms timer and after a navigation to another origin or another site; workers created by a navigated page's first script reached TurboFan code in the focused front tab.** Every result in this bullet: Windows 11 x64, Chrome 158.0.8127.89, V8 15.8.62.31, 2026-12-03, 22:18 to 22:38 local time (UTC+7). The questions (tracker item T-189): when the tab of the bullet above was shown again, three things changed together, the batch spacing (from 1.0 s, set by the hidden tab's timer, to 0.3 s), the renderer (from the idle class with EcoQoS on to the normal class with EcoQoS unset) and V8's efficiency mode (on while hidden); which of them made the hidden Maglev code about twice as slow? And do the macOS checks of the navigation case that Windows had not run (the 0 and 10 000 ms timers, another origin, another site, the 20-second variant, workers created after `location.replace()`) give the macOS results? Machine, settings and build: those of the bullet above. Runner: the one of the bullet above with the additions in the details block below. 63 runs, three per case, the cases of each part interleaved (every case once, then a second time, then a third), `--js-flags=--allow-natives-syntax` plus the flags of each case, a new empty profile per run, one browser at a time, the session unlocked and the display on before and after every run, no other agent on the machine. A run started only when two CPU gates passed: Get-Counter's `\Processor(_Total)\% Processor Time`, the mean of two samples 1 s apart, below 20 % with the chrome.exe processes below 15 % of the machine, then the one-second `os.cpus()` reading of the bullet above below 15 %. Before the runs Get-Counter read 4.5 to 16.2 % (median 8.2 %) and chrome.exe 0.0 %, and `os.cpus()` 6.1 to 14.6 % (median 10.8 %); one run waited for Get-Counter (39.8 %, then 11.9 %, 4.9 s in all) and ten waited 1.0 to 6.2 s for `os.cpus()`. All 63 runs were valid on the first try; none was refused or repeated ✅[^lab-windows-chrome-t189]. A smoke batch before them (24 tries: each case once, one retry and one run to another site started by hand; on a machine shared with other agents; not counted) checked that each flag gave the renderer state it was chosen for. Every figure of this bullet was computed by the script `analyze-t189.mjs` from the batch's `runs.jsonl` (footnote).

  Part A: `tier-long.js` (bullet "A hidden tab shown again" above: one small function called in batches of 100 000 on a 250 ms timer for about 16 s, its status and the batch time per batch) and `tier-long-paced.js`, the same except that while visible the next batch starts 1 000 ms after the last one started, the spacing the hidden tab's timer gives. "Renderer" is the test page's renderer process: priority class, EcoQoS, and the base priority of its main thread (`CrRendererMain`, at relative priority above normal in every part A run, its own power throttling left to the system); "ms" is, per run, the median batch time with the run's first batch left out, the higher middle value for an even count; the range is over the three runs; Get-Counter's reading before the runs in brackets:

  | Case (3 runs each) | What differs from the first row | Batch spacing (median) | Renderer | Status | ms per 100 000 calls |
  |---|---|---|---|---|---|
  | Hidden: tab behind another tab, `tier-long.js` | nothing: the hidden state of the bullet above | 1.0 s | idle class, EcoQoS on; main thread 5 | `25` at all 17 batches | 57.6 to 67.3 (6.2 to 9.0 %) |
  | Hidden, with `--js-flags=--efficiency-mode` | V8's efficiency mode forced on (the hiding turns it on anyway) | 1.0 s | idle, on; 5 | `25` at all 17 | 55.9 to 56.5 (7.0 to 12.6 %) |
  | Visible: focused front tab, `tier-long-paced.js`, `--efficiency-mode` | visible, normal class | 1.0 s | normal, unset; 9 | `25` at all 17 | 53.0 to 58.4 (8.2 to 13.3 %) |
  | Visible, with `tier-long.js` | visible, normal class, the visible spacing | 0.3 s | normal, unset; 9 | `25` at all 51 or 52 | 55.4 to 60.2 (6.0 to 13.8 %) |
  | Hidden in the normal class: `--disable-renderer-backgrounding`, `--efficiency-mode` | normal class while hidden | 1.0 s | normal, unset; 9 | `25` at all 17 | 53.2 to 58.7 (5.3 to 15.8 %) |
  | Hidden, with `--disable-features=UseEcoQoSForBackgroundProcess` | EcoQoS not set | 1.0 s | idle, unset; 5 | `25` at all 17 | 52.2 to 58.5 (6.6 to 7.9 %) |
  | Hidden, with `--disable-background-timer-throttling` | the visible spacing while hidden | 0.3 s | idle, on; 5 | `25` at all 51 or 52 | 53.8 to 57.9 (9.0 to 14.3 %) |
  | Hidden, with `--js-flags=--no-efficiency-mode` (control) | V8's efficiency mode forced off | 1.0 s | idle, on; 5 | `41` at all 17 | TurboFan code: 26.0 to 29.4 (8.0 to 10.0 %) |
  | Tab shown again 6 000 ms after the script started, `tier-long.js` (the case of the bullet above) | all three change at the showing | 1.0 s hidden, 0.3 s visible | idle, on; 5 while hidden; normal, unset; 9 from 1 s after the showing | `25` while hidden and to batch 35, `41` from batch 36 | hidden 51.7 to 56.6; visible Maglev code 26.7 to 31.0; TurboFan code 27.1 to 29.1 (6.2 to 10.4 %) |
  | The same with `tier-long-paced.js` and `--efficiency-mode` | only the renderer and the visibility change at the showing | 1.0 s hidden and visible | as the row above | `25` at all 18 | hidden 53.2 to 59.2; visible 52.7 to 58.3 (4.5 to 7.1 %) |

  What the readings say. Every Maglev run median taken while V8's efficiency mode was on, whether the hiding turned it on or `--efficiency-mode` forced it, lay between 51.7 and 67.3 ms (30 run medians over the ten case-and-state cells of the table, median 55.9 ms): hidden or visible, in the idle or the normal class, with EcoQoS on or unset, with the batches 1.0 or 0.3 s apart. The only Maglev code that ran with efficiency mode off, the visible part of the tab shown again without the flag, took 26.7 to 31.0 ms, as fast as the TurboFan code of the same runs (27.1 to 29.1 ms) and of the hidden tab with `--no-efficiency-mode` (26.0 to 29.4 ms); the median of the 30 efficiency-mode run medians (55.9 ms) is 2.06 times that of the three visible Maglev run medians without it (27.2 ms). With `--efficiency-mode` the tab shown again stayed as slow after the showing as before it, hidden over visible 1.02, 1.01 and 0.94 per run, against 1.83, 1.97 and 1.90 without the flag (2.05, 2.01, 2.06, 1.44 and 2.08 in the five runs of the bullet above ✅[^lab-windows-chrome-1203]), although its renderer and main thread changed as they did without the flag. As in the bullet above, the first two visible batches without the flag were still slow (50.9 to 58.5 ms) and `41` came at batch 36, 8.0 to 8.2 s after the first visible batch ✅[^lab-windows-chrome-t189]. So, of the three changes at the showing, neither the timer spacing nor the renderer's priority class or EcoQoS changed the speed of this Maglev code on this machine, and the change of V8's efficiency mode did (analysis, ours, from the one-change rows: with efficiency mode on, the median of the three run medians was 55.8 ms at 1.0 s and 55.8 ms at 0.3 s spacing in a visible tab, 55.4 ms in the normal class and 56.1 ms in the idle class while hidden, 54.7 ms with EcoQoS unset, 53.9 ms with the hidden batches 0.3 s apart). The hidden tab of the bullet above was therefore slowed not by the hiding as such but by the efficiency mode the hiding turns on (analysis, ours). The default hidden case, the first row, spread the widest (57.6 to 67.3 ms; the 27 run medians of the other efficiency-mode cells lay between 51.7 and 60.2 ms); with three runs we read no cause into that (analysis, ours). Why the same status `25` ran at two speeds was not read. Our reading, not tested: the probe reads the status of the timed function only, while its 100 000 calls run in a loop inside the batch function, whose own code was not read; V8 can compile such a loop while it runs (on-stack replacement, OSR), and TurboFan code for that loop may contain the timed function inlined; efficiency mode delays TurboFan ✅[^v8-tiering-158], which would leave the loop in a lower tier while efficiency mode is on. That the visible "Maglev" batches without efficiency mode ran at TurboFan speed fits this reading; reading the batch function's own status would test it (analysis, ours).

  Part B, the navigation case of the bullet above (the probe of this section, 200 000 timed calls, in the focused front tab of a visible window unless the row says otherwise; served from 127.0.0.1; the validity rule for navigated runs of the bullet above; Get-Counter's reading before the runs in brackets):

  | Case (3 runs each) | Windows, 2026-12-03, evening | macOS (bullets "A page reached by a same-site navigation", 2026-11-29, and "Workers of a hidden page", 2026-11-28, above) |
  |---|---|---|
  | (a) Probe inserted as a `<script>` element, no navigation (control) | TurboFan code in 3 of 3, `41` at all twelve readings; 45.8 to 48.5 (7.5 to 12.0 %) | TurboFan code in 3 of 3 in the same batch |
  | (b) Inline probe after `location.replace()` (control) | Maglev code in 3 of 3, `25` at all twelve; 89.4 to 106.5 (7.2 to 16.2 %) | Maglev code in 3 of 3 in the same batch |
  | (b) with the probe started from a 0 ms timer, `tier-after-0.js` | Maglev code in 3 of 3, `25` at all twelve; 90.9 to 106.3 (12.6 to 13.4 %) | TurboFan code (9 of 9 over the 0, 3 000 and 10 000 ms timers) |
  | (b) with the probe started from a 10 000 ms timer, `tier-after-10000.js` | TurboFan code in 3 of 3 (`537` at the first reading in 1); 41.0 to 59.7 (5.2 to 9.6 %) | TurboFan code |
  | (b) to 127.0.0.1 on another port (another origin, the same site) | Maglev code in 3 of 3, `25` at all twelve; 88.9 to 92.0 (6.8 to 9.3 %) | Maglev code in 2 of 3 |
  | (b) to `localhost` on another port (another site) | Maglev code in 3 of 3, `25` at all twelve; 94.3 to 96.1 (6.9 to 10.0 %); the probe page's renderer process was not among the renderers read before the navigation, in 3 of 3 | TurboFan code in 3 of 3 |
  | (b) with the 20-second variant, `probe20.js` | inline probe Maglev code in 3 of 3, 95.0 to 97.4; then 392 to 396 batches per run, every one `41`, run medians 43.9 to 44.2 ms per 200 000 calls (5.6 to 7.0 %) | inline probe Maglev code in 2 of 3; every later batch `41` |
  | Dedicated worker created by the inline script after `location.replace()`, tab behind another tab | Maglev code in 3 of 3, `25` at all twelve; 80.8 to 88.0 (5.5 to 7.3 %) | Maglev code in 8 of 8 |
  | Shared worker, the same | Maglev code in 3 of 3; 79.1 to 100.6 (5.2 to 10.4 %) | Maglev code in 6 of 6 |
  | Dedicated worker, the same in the focused front tab | TurboFan code in 3 of 3, `41` at all twelve; 45.4 to 50.8 (6.4 to 11.6 %) | not run |
  | Shared worker, the same in the focused front tab | TurboFan code in 3 of 3; 40.1 to 41.9 (5.2 to 9.5 %) | not run |

  What the readings say. On Windows the navigation effect reached further than on macOS: a 0 ms timer did not end it (macOS: TurboFan code from every timer), a 3 000 ms timer (the bullet above, 3 of 3) and a 10 000 ms timer did; a navigation to another origin gave Maglev code in 3 of 3 (macOS 2 of 3) and one to another site too (macOS TurboFan code in 3 of 3), although the probe page then ran in another renderer process than the waiting page ✅[^lab-windows-chrome-t189]. When between 0 and 3 000 ms the effect ends was not measured. As on macOS, only the inline probe of the 20-second variant was Maglev code; its later batches, the first of them started by `setTimeout(more, 0)` right after the probe, read `41` from the first batch on, while the probe of `tier-after-0.js`, whose function is defined and first called inside its 0 ms timer, stayed Maglev code; what separates the two was not examined. The inference of the bullet above that the missing focus does not cause the Maglev code gains one direct run: in the third run to another site the probe page's first script read `hasFocus()` `true`, and the probe still ran as Maglev code; in the three 0 ms timer runs the probe's own line read the focus at its end, also with Maglev code ✅[^lab-windows-chrome-t189]. Workers: created by the first script of a navigated page, they ran Maglev code in a tab behind another tab, as on macOS, and TurboFan code in the focused front tab, where the page's own inline probe after the same navigation ran Maglev code; so on Windows the navigation effect did not reach the worker's own isolate, and the hidden workers' Maglev code comes from the hiding, as the runs without a navigation of the bullet above showed (analysis, ours). For a benchmark on Windows: start the timed code from a timer of 3 000 ms or more after a navigation (TurboFan code in 3 of 3 with 3 000 and with 10 000 ms), not from a 0 ms timer, and not in the inline script of a page reached by a navigation to the same origin, another origin or another site (analysis, ours, from these runs and the 3 000 ms runs of the bullet above).

  Not run on Windows in this third run: the status of the batch function (the test of our reading above); a visible tab with spaced batches in TurboFan code (macOS: the bullet "With `--disable-renderer-backgrounding`, the smaller slowdown in a hidden tab comes from the 1-second spacing"; on Windows only the hidden 20-second variant with `--disable-renderer-backgrounding`, bullet "Chrome 158 on Windows 11 x64"); when between 0 and 3 000 ms after a navigation the effect ends; and the other items of the list of the bullet above (battery saver and Energy Saver, battery power, a loaded machine, the timing pages of §4.2, Windows on arm64, a locked session, the 12 runs on Chrome 158.0.8127.37 with the wait) ✅[^lab-windows-chrome-t189].

<details><summary>Chrome on Windows, third run: what the runner added, and the first output of each case</summary>

The runner is the one of the bullet above, in `research/js-runtime/v8-chrome-background-tabs-windows/`; its README has the cases, the commands and the sources the flags rest on. What the third run added:

1. **`phase4.ps1`**, the batch of this bullet: part A and part B, three runs per case, interleaved; it retries an INVALID run at most twice (none was needed).
2. **The Get-Counter gate** (`--gate=20 --gate-chrome=15`): before Chrome starts, `win32.ps1 cpucounter` reads `\Processor(_Total)\% Processor Time` and `\Process(chrome*)\% Processor Time` twice, 1 s apart, and the runner repeats until both means are below their thresholds (the chrome.exe value is the processes' sum divided by the 12 logical processors); every reading is kept in the record's `gate` field. The `os.cpus()` check of the bullet above follows.
3. **`--nav-to=origin|site`**: the waiting page calls `location.replace()` with the address of the runner's second server, on 127.0.0.1 (another origin) or `localhost` (another site) with another port.
4. **The renderer's main thread**: `win32.ps1` finds the renderer's thread named `CrRendererMain` and reads its base and current priority and its own power-throttling state (`GetThreadInformation` with `ThreadPowerThrottling`) at the samples `ready`, `shown+1s` and `end`.
5. **New probes**: `tier-long-paced.js`, and `tier-after-0.js` and `tier-after-10000.js` (the 3 000 ms probe with the other delays).
6. **`analyze-t189.mjs`** computes every figure of this bullet from the batch's `runs.jsonl`; its output is `analysis-t189.txt` in the batch folder.

The first run of each part B case, in the order of the table:

```text
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 48.5 | visibility visible hasFocus true 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 97.9 | visibility visible hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 106.3 | visibility visible hasFocus true 78000009
status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 56.9 | visibility visible hasFocus true 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 92.0 | visibility visible hasFocus false 78000009
status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 94.4 | visibility visible hasFocus false 78000009
probe: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 96.9 | visibility visible
batch 1 at 0.0 s: 200k calls ms 56.7, status 41, visibility visible
worker: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 83.7 | 78000009
shared worker: status every 5000 calls: 25 25 25 25 25 25 25 25 25 25 25 25 | final 25 | 200k calls ms 81.7 | 78000009
worker: status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 45.4 | 78000009
shared worker: status every 5000 calls: 41 41 41 41 41 41 41 41 41 41 41 41 | final 41 | 200k calls ms 41.3 | 78000009
```

The 20-second run printed 392 batch lines in all (the first shown); each worker line was followed by the page's `page visibility: hidden` (tab behind another tab) or `page visibility: visible` (front tab). The first run of the tab shown again with `--efficiency-mode` (`tier-long-paced.js`; Get-Counter 7.1 % before it; seconds since the script started, `document.visibilityState`, status, batch time):

```text
0.0s hidden 25 62.8ms
1.0s hidden 25 57.9ms
2.0s hidden 25 59.2ms
3.0s hidden 25 66.8ms
4.0s hidden 25 56.3ms
5.0s hidden 25 59.7ms
6.0s hidden 25 58.8ms
6.3s visible 25 58.3ms
7.3s visible 25 59.1ms
8.3s visible 25 59.5ms
9.3s visible 25 62.2ms
10.3s visible 25 54.9ms
11.4s visible 25 58.9ms
12.4s visible 25 57.7ms
13.4s visible 25 58.4ms
14.4s visible 25 55.5ms
15.4s visible 25 57.4ms
16.4s visible 25 57.7ms
calls 1800000 checksum 540000001
```
</details>
- **One-call benchmarks measure OSR code.** In workload A of §4.2 every function stayed Sparkplug code at entry and its loop ran in OSR code ✅[^lab]. In Electron 43 and Deno 2.9.8 (both V8 15.0) the index loop and `for…of` were TurboFan code at entry after the same 200 calls, and in Chrome 158 (V8 15.8, flagged headless runs and a visible window) the index loop in every run and `for…of` in some ✅[^lab-matrix].
- **The status bits are a test interface.** The table of §5.1 was checked for V8 13.6.233.17 only; use it on another version only after comparing its `runtime.h` ✅[^runtime-h]. The matrix shows why: on V8 14.1 and 15.0 every bit from `MaybeDeopted` up moved down one, so `& 64` there reads `Interpreted`, not `TurboFanned`, and twelve of this doc's scripts print wrong tiers or bit names there as written ✅[^lab-matrix].
- **Natives change what they measure.** `%PrepareFunctionForOptimization` and `%OptimizeFunctionOnNextCall` force a path that real code may not take; §2.2 and §3.3 use natural tier-up for that reason.

### 6.3 Trade-offs of the tiers

Higher tiers compile slower: Maglev about 10 times slower than Sparkplug and 10 times faster than TurboFan, per the post of 2023-12-05 ✅[^maglev]. V8 therefore spends TurboFan time only on code that has used up a large budget (§2.2) ✅[^tiering]. Deoptimization is the price of guessing: each one throws away compiled code, and the function has to earn its budget again (§3.3) ✅[^lab].

### 6.4 Other builds and versions (2026-11-27)

Every embedded script ran again on five more builds, on 2026-11-27, with the flags of its `Run:` line; only the `node` command changed. Later the same day, every script that prints no timing ran on one more build, E9, and again on E2 with the same flags, to settle the differences seen only in E7. Then the scripts of the differences still seen only in E7 ran on E6 and E8, and every script that can run in a web page ran in Google Chrome itself (E10). The baseline (E0) is the build of the rest of this doc.

| Id | Build | What differs from the baseline | Run `<flags> <script>` with |
|---|---|---|---|
| E0 | Node.js 24.22.1, V8 13.6.233.17-node.58, linux arm64 in Docker (`node:24.22.1-alpine`), pointer compression off | (baseline) | `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine node` |
| E1 | Node.js 24.22.1, same V8, macOS 26.1 arm64 (the Apple M2 host) | the operating system | `~/.nvm/versions/node/v24.22.1/bin/node` |
| E2 | Node.js 24.22.1, same V8, linux x64 in Docker, emulated on the arm64 machine | the CPU architecture, emulated; TurboFan is off by default there | `docker run --rm --network none --platform linux/amd64 -v "$PWD:/work" -w /work node:24.22.1-alpine-amd64 node` |
| E3 | Node.js 22.23.4, V8 12.4.254.21-node.57, macOS arm64 | an older V8; Maglev is off by default | `~/.nvm/versions/node/v22.23.4/bin/node` |
| E4 | Node.js 25.7.0, V8 14.1.146.11-node.20, macOS arm64 | a newer V8 | `~/.nvm/versions/node/v25.7.0/bin/node` |
| E7 | Electron 43.7.7 run as Node (Node.js 24.21.0 API, V8 15.0.245.31-electron.0), macOS arm64 | a newer V8, pointer compression on (small integers up to 2 ** 30 − 1), the V8 sandbox on; not a Node.js release | `ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code"` |
| E9 | Node.js 24.22.3, V8 13.6.233.17-node.63, linux x64 (emulated), the Node.js project's unofficial build `node-v24.22.3-linux-x64-pointer-compression` | differs from E2 in one way: pointer compression on (small integers up to 2 ** 30 − 1), sandbox off; TurboFan off by default, as on E2 | `docker run --rm --network none --platform linux/amd64 -v <unpacked build>:/opt/node:ro -v "$PWD:/work" -w /work <debian:trixie-slim amd64 image> /opt/node/bin/node` |
| E6 | Deno 2.9.8, V8 15.0.245.2, linux arm64 in Docker (native, not emulated), pointer compression off, V8 sandbox off | V8 15.0 in another embedder; run only for the narrowing table below | `docker run --rm --network none -v "$PWD:/work" -w /work denoland/deno:alpine-2.9.8 deno run -A --no-remote --v8-flags=<flags, comma-separated> <script>`; Deno turns a child's `node` flags into its own, so the scripts that re-run themselves ran unchanged, except `callforms.js` (see the table below) |
| E8 | Electron 38.8.6 run as Node (Node.js 22.22.0 API, V8 14.0.365.10-electron.0), macOS arm64 | V8 14.0, pointer compression on, the V8 sandbox on; run only for the narrowing table below | `ELECTRON_RUN_AS_NODE=1 "/Applications/Postman.app/Contents/MacOS/Postman"` |
| E10 | Google Chrome 158.0.8127.89 (V8 15.8.62.31), macOS 26.1 arm64, headless, a throwaway profile, no extensions | the browser itself: V8 15.8, pointer compression on (`%IsSmi(2 ** 30)` is `false`); no Node.js API, and V8's own output (traces, `%DebugPrint`, `--v8-options`) does not reach the page | the script inlined in a `file://` page whose `console.log` lines are collected into a `<pre>` element; `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir=<an empty folder> --enable-precise-memory-info --js-flags="<V8 flags>" --virtual-time-budget=120000 --dump-dom file://<page>`, then read the lines from the dumped page; `.mjs` scripts as a module script. Add the Chrome flag `--disable-renderer-backgrounding` to keep the renderer from running in V8's efficiency mode (§6.2). Modes run besides headless: a visible window with the page in the front tab, the same command without `--headless=new` and `--dump-dom`, with `--remote-debugging-port=<port>`; and, on 2026-11-28, the page in a hidden tab, in a minimized window, in a window covered by another one and in a hidden tab brought to the front again, set up through the DevTools protocol, and a throwaway profile with Energy Saver on (§6.2) |

A difference seen only in E7 can come from V8 15.0, from pointer compression or from the sandbox. E9 and E2 settle the pointer-compression part: if E9 shows what E7 showed and E2 shows the baseline, pointer compression is the cause; if E9 shows the baseline, it is not, and the difference belongs to Electron 43 (V8 15.0, the sandbox or the Electron build). A difference seen in both E4 and E7 is not caused by pointer compression, since E4 has it off. Both E2 and E9 start with `--no-turbofan`, so on both, every script that reads tiers or deoptimizations ran as the `--turbofan` copy below, with `--turbofan` also on the command line; `flags.mjs`, `ic.mjs`, `smi.mjs` and `fv.mjs` ran as written. Below, `<E9 node>` stands for the E9 command of the table. The timing scripts did not run on E2, because the emulation changes the times.

**Three kinds of variant runs**, made because build facts hide every other result (they are not scripts of this doc):
- *14.1 masks.* On V8 14.1 and 15.0 the `%GetOptimizationStatus` bits moved (§4.1, §5.1), so the twelve scripts that test `& 64` print wrong tiers there. Each was run again on E4 and E7 as a copy with `& 64` changed to `& 32`, `& 32` to `& 16`, `& 32768` to `& 16384`, `& 128` to `& 64`, and `'AlwaysOptimize',` deleted from `BITS`. On E4 and E7 the timing scripts ran only as these copies; that changes only their tier column.
- *`--turbofan` on E2.* TurboFan is off by default on E2, so every TurboFan script was run again there as a copy with `'--turbofan', ` added at the start of every `spawnSync` argument list, and with `--turbofan` on the command line.
- *Page variants for Chrome (E10).* A page has no `process` and no child processes. A script that re-runs itself with other flags ran once per child instead: its `import { spawnSync } …` line (line 2) became `const process = { argv: [, , <the child's arguments>] };`, and Chrome got the child's flags. In the timing scripts, `const t0 = process.hrtime.bigint();` became `const t0 = performance.now();` and `Number(process.hrtime.bigint() - t0) / 1e6` became `(performance.now() - t0)`. Nothing else changed, except the 14.1 masks, because V8 15.8 has the 14.1 layout (below). Each variant also ran on E1 (Node.js 24.22.1, 13.6 masks) and gave the baseline output, except `tierup.mjs`: Sparkplug at call 29 instead of 28 there (see "Tier-up call numbers").

**Tier-up and inlining defaults, from `--v8-options`**, printed on each build ✅[^lab-matrix]. The first eight rows are the same on all seven builds; the rest are the flags of `flags.mjs` whose default is not. E9 printed exactly what E2 printed:

| Flag | E0, E1 | E2, E9 | E3 (V8 12.4) | E4 (V8 14.1) | E7 (V8 15.0) |
|---|---|---|---|---|---|
| `--invocation-count-for-maglev` | 400 | 400 | 400 | 400 | 400 |
| `--invocation-count-for-turbofan` | 3000 | 3000 | 3000 | 3000 | 3000 |
| `--invocation-count-for-feedback-allocation` | 8 | 8 | 8 | 8 | 8 |
| `--minimum-invocations-after-ic-update` | 500 | 500 | 500 | 500 | 500 |
| `--max-inlined-bytecode-size` | 460 | 460 | 460 | 460 | 460 |
| `--max-inlined-bytecode-size-cumulative` | 920 | 920 | 920 | 920 | 920 |
| `--max-optimized-bytecode-size` | 61440 | 61440 | 61440 | 61440 | 61440 |
| `--max-valid-polymorphic-map-count` | 4 | 4 | 4 | 4 | 4 |
| `--maglev` | on | on | off | on | on |
| `--turbofan` | on | off | on | on | on |
| `--concurrent-sparkplug` | on | on | off | on | on |
| `--osr-from-maglev` | off | off | on | off | off |
| `--invocation-count-for-osr` | 500 | 500 | 800 | 500 | 500 |
| `--polymorphic-inlining` | on | on | on | no such flag | no such flag |
| `--max-inlined-bytecode-size-small` | 27 | 27 | 27 | 27 | 30 |
| `--max-maglev-inlined-bytecode-size` | 460 | 460 | 100 | 100 | 100 |
| `--maglev-escape-analysis` | on | on | off | on | on |

E9 printed 27 for `--max-inlined-bytecode-size-small`, as the baseline, so the 30 of E7 is not caused by pointer compression ✅[^lab-matrix]. Deno 2.9.8 (V8 15.0, E6) also printed 30, and Electron 38.8.6 (V8 14.0, E8) printed 27: the 30 comes with the V8 version, seen on V8 15.0 in two embedders (Deno 2.9.8 and Electron 43.7.7) and not on V8 14.0 or 14.1 ✅[^lab-matrix]. E6 and E8 printed the E7 values of the other rows (`--polymorphic-inlining` absent, Maglev inlining limit 100), and Chrome cannot print its flags into a page.

Also, `--always-turbofan` does not exist on E4 and E7, and `--optimize-maglev-optimizes-to-turbofan` does not exist on E3 ✅[^lab-matrix].

**Matrix.** `same`: every line that does not depend on time or addresses matched the doc (for traces: the same reasons, kinds and offsets; the `opt id` and the code-kind spelling were ignored). `differs`: see the list below. For timing scripts, `same` means the order and roughly the ratios held, over three runs per build, plus a fourth run alone where the result differed.

| Script | Claim it backs | E1 | E2 | E3 | E4 | E7 | E9 | E10 (Chrome 158) | W (Windows x64: 24 · 22 · 25) |
|---|---|---|---|---|---|---|---|---|---|
| `flags.mjs` | flag defaults (§2.2, §5.2) | same | differs | differs | differs | differs | differs | cannot run: reads `--v8-options` output | same · as E3 · as E4 |
| `toobig.mjs` | no TurboFan over 61 440 bytes (§2.2) | same | differs | same | differs | differs | same | differs (page variant) | same · same · as E4 (14.1 masks: same) |
| `tierup.mjs` | calls at each tier-up (§2.2) | same | differs | differs | differs | differs | differs | differs (page variant) | same · as E3 · as E4 |
| `fv.mjs` | calls until a feedback vector (§2.3) | same | same | same | same | cannot run | same | cannot run: reads `%DebugPrint` output | same · same · same |
| `feedback.mjs` | inlining needs a feedback vector (§2.3) | same | differs | same | same | same | same | cannot run: reads a V8 trace | same · same · same |
| `ic.mjs` | IC states `0 1 P N` (§3.1) | same | same | same | same | same | same | cannot run: reads a `--log-ic` file | same · same · same |
| `deoptframe.mjs` | a deopt rebuilds an interpreter frame (§3.2) | same | differs | same | same | differs | differs | cannot run: reads a V8 trace | differs on all three: x64 frame sizes, as E2 |
| `deopt.mjs` | seven deopt reasons (§3.2) | same | differs | differs | same | differs | differs | cannot run: reads a V8 trace | same · as E3 · same |
| `smi.mjs` | small-integer range (§3.2) | same | same | same | same | differs | differs | differs | same · same · same |
| `deoptloop.mjs` | one deopt per new shape, up to 5 (§3.3) | same | differs | differs | differs | differs | same | cannot run: reads a V8 trace | cannot be read: trace order (§6.5) |
| `deoptloop-var.mjs` | the same for 24 combinations (§3.3) | same | same | differs | same | same | same | cannot run: reads a V8 trace | cannot be read: trace order (§6.5) |
| `osr.mjs` | Maglev OSR of a loop (§3.4) | same | differs | differs | differs | differs | same | cannot run: reads a V8 trace | cannot be read: trace order (§6.5) |
| `inline.mjs` | what TurboFan inlines (§3.5) | same | differs | same | differs | differs | same | cannot run: reads a V8 trace | same · same · as E4 |
| `inline-var.mjs` | limit of 460 bytes of bytecode (§3.5) | same | differs | differs | differs | differs | same | cannot run: reads a V8 trace | same · as E3 · as E4 |
| `escape.mjs` | allocations removed (§3.6) | same | differs | same | differs | differs | same | cannot run: reads a V8 trace | cannot be read: trace order (§6.5) |
| `calls.mjs` | call shapes inlined (§3.7) | same | differs | same | differs | differs | same | cannot run: reads a V8 trace | same · same · as E4 (14.1 masks: same) |
| `callforms.js` | `call`, `apply`, spread (§3.7) | same | differs | same | differs | differs | same | cannot run: reads a V8 trace | cannot be read: trace order (§6.5) |
| `self.mjs` | old "killers" get TurboFan code, forced (§3.8) | same | differs | same | differs | differs | same | differs (with the 14.1 masks: same) | same · same · as E4 (14.1 masks: same) |
| `natural.mjs` | the same, natural tier-up (§3.8) | same | differs | differs | differs | differs | same | differs (page variant) | same · as E3 · as E4 (14.1 masks) |
| `builtins-inline.mjs` | array built-in callbacks (§3.9) | same | differs | same | differs | differs | same | cannot run: reads a V8 trace | same · same · as E4 (14.1 masks: same) |
| `tiers.mjs` | status bits per tier (§4.1) | same | differs | differs | differs | differs | same | differs (with the 14.1 names: same states) | same · as E3 · as E4 (14.1 names: the E4 lines) |
| `bits-extra.mjs` | the other status bits (§4.1) | same | differs | differs | differs | differs | differs | differs (page variant) | same · as E3 · as E4 (14.1 masks) |
| `loops-bench.mjs` | loop forms timed (§4.2) | same | not run | same | differs | differs | not run | differs (page variant) | differs on all three: x64 ratios in B (§6.5) |
| `loops-var.mjs` | other bodies and sizes timed (§4.2) | same | not run | differs | differs | differs | not run | differs (page variant) | differs on all three: x64 ratios (§6.5) |
| `warmup.mjs` | when the callbacks settle (§4.2) | same | not run | differs | differs | differs | not run | differs (page variant) | same · as E3 · as E4 |

Most `differs` on E2, E4 and E7 come from the two build facts above. With TurboFan on (the `--turbofan` copies), every E2 script gave the baseline output except `deoptframe.mjs` (frame sizes) and one line of `bits-extra.mjs`. With the 14.1 masks, `toobig.mjs`, `escape.mjs`, `calls.mjs` and `self.mjs` gave the baseline output on E4 and E7, and `callforms.js` and `builtins-inline.mjs` on E4 ✅[^lab-matrix]. The E9 column is with `--turbofan`: E9 differs from the baseline in the same lines as E2 with `--turbofan` (`flags.mjs` prints `--no-turbofan`, the last line of `tierup.mjs`, the frame sizes of `deoptframe.mjs`, one line of `bits-extra.mjs`), plus the small-integer lines of `smi.mjs` and `deopt.mjs`. The re-run of E2 gave the same output as E9 for every other script ✅[^lab-matrix].

**Narrowing runs: E6 and E8.** The differences still seen only in E7 after E9, run on Deno 2.9.8 (E6: V8 15.0, no sandbox, no pointer compression, not Electron) and Electron 38.8.6 (E8: V8 14.0, sandbox and pointer compression on), with the 14.1 masks on both, three runs per timing script (E6 and E8 `loops-bench.mjs`: six each, three of them with the load lower) ✅[^lab-matrix]:

| Difference in E7 (Electron 43.7.7) | E6 (Deno 2.9.8) | E8 (Electron 38.8.6) | What it shows |
|---|---|---|---|
| `fv.mjs` finds no feedback vector (`%DebugPrint` prints one line) | as E7 | as E7 | seen on three builds, V8 14.0 and 15.0 (Electron 38.8.6, Deno 2.9.8, Electron 43.7.7), not on Node.js 25.7.0 (V8 14.1); no cause named |
| `callforms.js`: spread and `apply` of an array in a variable inlined | as E7 (Deno runs the `.js` file only with a `package.json` that says `"type": "commonjs"` beside it; there its `direct` line also printed `sum3 inlined: no` in 4 of 4 runs, cause not examined) | baseline | comes with the V8 version: seen on V8 15.0 in two embedders, not on V8 14.0 or 14.1 |
| `builtins-inline.mjs`: the `sort` comparator inlined | as E7 | baseline | the same |
| `--max-inlined-bytecode-size-small` is 30 | 30 | 27 | the same |
| `tierup.mjs`: Sparkplug at call 21 | call 2 | call 10 | none of these: every build its own number; with `--no-baseline-batch-compilation` all gave call 2 (see "Tier-up call numbers") |
| `inline.mjs`: the two `Considering` lines of `twoClassesOneMethodName` printed twice | baseline | baseline | specific to Electron 43.7.7 among the builds run; cause not isolated |
| `loops-bench.mjs` A: index loop and `for…of` TurboFan at entry, `for…of` about as fast as the index loop | as E7 (TurboFan at entry): `for…of` 0.74 to 1.69 (0.74 to 0.77 in the three quieter runs; re-run 2026-11-28, nine runs: 0.75 to 2.14, 0.75 to 1.31 in the three quieter; three more in the batch of the other builds: 1.16, 0.94, 0.72; third run (2026-11-28, evening, quiet machine): 0.75, 0.76, 0.74) | baseline: Sparkplug, `for…of` 6.63 to 8.73 (re-run, nine runs: 4.68 to 9.01, 6.70 to 7.62 in the three quieter; three more: 6.89, 6.77, 6.74; third run (2026-11-28, evening, quiet machine): 6.75, 6.74, 6.74) | comes with the V8 version: seen on V8 15.0 in two embedders |
| `loops-bench.mjs` B: `reduce` about 1.0 times the index loop | baseline: 0.75 to 1.04 (0.83 to 0.85 in the three quieter runs; re-run: 0.82 to 0.99, 0.82 to 0.86 quieter; three more: 0.80, 0.62, 0.93; third run (2026-11-28, evening, quiet machine): 0.85, 0.88, 0.84) | as E7: 0.91 to 1.02 (0.98 to 1.01 in the quieter runs; re-run: 0.83 to 1.05, 1.01 quieter; three more: 0.99, 1.01, 1.00; third run (2026-11-28, evening, quiet machine): 1.01, 1.01, 1.01) | not V8 15.0 alone: common to the two Electron builds (sandbox on, pointer compression on, Electron's build flags); E9 ruled out pointer compression only for non-timing results, so the cause is not isolated |

In the two `loops-bench.mjs` rows, the first-run ranges come first (first run, 2026-11-27; load not recorded beyond "quieter"); the re-run ranges (re-run, 2026-11-28, after the restart) are over nine runs each, of which the first three ran under a one-minute load average of 9.81 at the start and 28.13 at the end of their batch and the next three at 27.09, 26.18 and 22.56 at their starts and 19.87 at their end; the three quieter ones: load not recorded. The three more of each build ran in the timing batch of the other builds (`loops-bench.mjs` on E0 to E8, three runs each; load not recorded); one of them gave the lowest `reduce` ratio of all, 0.62 on Deno ✅[^lab-matrix]. Over both runs, the A result came with V8 15.0 and the `reduce` of about 1.0 with the Electron builds, in the quieter runs of each ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; three runs each, one-minute load average 2.76, 2.23 and 1.81 at the starts on E6 and 2.77, 2.04 and 1.75 on E8) gave narrow values, inside both earlier ranges and inside or next to their quieter runs: E6 `for…of` 0.74 to 0.76 in A (TurboFan code at entry) and `reduce` 0.84 to 0.88 in B, E8 `for…of` 6.74 to 6.75 in A (Sparkplug code) and `reduce` 1.01 in B; so the wide ranges of the re-run went with its runs under load or without a load record (the third run, at 1.75 to 2.77, did not widen them), and over the three runs the conclusions of the two rows hold ✅[^lab-matrix].

**What Chrome 158 does differently from the baseline** (E10, Chrome 158.0.8127.89, V8 15.8.62.31, headless) ✅[^lab-matrix]:
- the status bits have the V8 14.1 layout (TurboFan code `41`), the same values as E4 and E7 in `tiers.mjs` and `bits-extra.mjs` (`--always-turbofan` is ignored without a message there);
- pointer compression: `%IsSmi(2 ** 30)` is `false`, as on E7 and E9;
- V8's efficiency mode was on in some default headless runs: in natural tier-up, TurboFan often did not come at all (12, 10 and 5 of the 18 `natural.mjs` subjects stayed Maglev code after 40 000 calls in three runs, a different set each time; `tierup.mjs` reached no TurboFan in 20 000 calls in two of three runs). With the Chrome flag `--disable-renderer-backgrounding`, or with `--no-efficiency-mode`, TurboFan came in all three runs of each: the call numbers were those of E7 or within 43 calls of them (`tierup.mjs` TurboFan at 3091, subjects at 1 485 to 25 179, the same in all six runs). `document.visibilityState` was `visible` in every run. Re-run on 2026-11-28: 4, 6, 7, 3 and 8 of the 18 stayed Maglev code in five default runs, `tierup.mjs` reached no TurboFan in 1 of 5. In a visible window the probe of §6.2 reached TurboFan in the front tab (3 of 3 runs, then 5 of 5, then 10 of 10 in the re-run, then 3 of 3 in the third run (2026-11-28, evening, quiet machine)) and never in a hidden tab, a minimized window or a covered window (0 of 15 runs, 0 of 24 in the re-run, 0 of 9 in the third run; in those runs the probe was the first script of a navigated page, which by itself gives Maglev code in a front tab, and the control without that effect, 0 of 15, is in §6.2, "What this means for the hidden-tab results above"), where `--disable-renderer-backgrounding` or `--no-efficiency-mode` brought it back; workers of a hidden page and a front tab with Energy Saver on stayed in Maglev code too (§6.2);
- with `--single-threaded`, `tierup.mjs` showed no Sparkplug step before Maglev (with `--no-baseline-batch-compilation`, Sparkplug at call 2);
- forced TurboFan worked up to 6 000 statements in `toobig.mjs` (baseline: not at 3 400);
- loop timings (`loops-bench.mjs`, measured here, Chrome 158, headless with `--disable-renderer-backgrounding`, three runs; a visible window and `--no-efficiency-mode` gave the same B ratios, §4.2): in B, `for…of` 0.96 to 0.97, `forEach` 2.64 to 2.67 and `reduce` 0.99 to 1.00 times the index loop (baseline 1.15 to 1.22, 1.84 to 1.94, 0.81 to 0.85); re-run (2026-11-28, after the restart, under the load of §4.2): 0.96, 2.67 to 2.70 and 1.00 to 1.01; in A the index loop was TurboFan code at entry. With the default headless flags, one of three runs left every function in Maglev code (B: `reduce` 4.02 times the index loop; none of three in the re-run of 2026-11-28); `warmup.mjs` settled from round 10, as on E4 and E7 (with the default flags, one of three runs never settled; all three settled in the re-run) (§4.2). Third run (2026-11-28, evening, quiet machine; three runs each, one-minute load average 1.61 to 2.55 at their starts): B 0.96, 2.66 to 2.67 and 0.99 to 1.01 with `--disable-renderer-backgrounding`; with the default flags one of three runs again left every function of B in Maglev code (`reduce` 3.98 times the index loop) and one of three `warmup.mjs` runs never settled, so over the three runs 2 of 9 each ✅[^lab-matrix].

Could not be checked in Chrome: 15 of the 25 scripts, because they read what V8 prints itself, which a page does not get: 12 read a V8 trace (`--trace-…`), `flags.mjs` reads `--v8-options`, `fv.mjs` reads `%DebugPrint`, and `ic.mjs` reads a `--log-ic` file. A status probe (not a doc script: the seven cases of `deopt.mjs`, with `%GetOptimizationStatus` read before and after the triggering call instead of the trace) showed each case leaving TurboFan code in Chrome, as on Node.js 24.22.1 and Electron 43; the reasons cannot be read there. The probe was only described here at first; the re-run of 2026-11-28 rebuilt it from the cases of `deopt.mjs` (below) and got the same on Chrome 158 and, with `& 64`, on Node.js 24.22.1 (E1) ✅[^lab-matrix].

<details><summary>The seven-case status probe (page script, module, <code>--js-flags=--allow-natives-syntax</code>)</summary>

```js
// The seven cases of deopt.mjs; %GetOptimizationStatus of the optimized function before and after the call that should deopt it (V8 14.1 layout: & 32 = TurboFan code).
const T = (f) => (%GetOptimizationStatus(f) & 32 ? 'TurboFan' : 'not TurboFan');
const cases = {
  wrongMap() { function getX(o) { return o.x; } %PrepareFunctionForOptimization(getX); getX({ x: 1 }); getX({ x: 2 }); %OptimizeFunctionOnNextCall(getX); getX({ x: 3 }); return [getX, () => getX({ y: 0, x: 4 })]; },
  smiOverflow() { function inc(a) { return a + 1; } %PrepareFunctionForOptimization(inc); inc(1); inc(2); %OptimizeFunctionOnNextCall(inc); inc(3); return [inc, () => inc(2 ** 31 - 1)]; },
  outOfBounds() { function at(a, i) { return a[i]; } const arr = [10, 20, 30]; %PrepareFunctionForOptimization(at); at(arr, 0); at(arr, 1); %OptimizeFunctionOnNextCall(at); at(arr, 2); return [at, () => at(arr, 3)]; },
  noFeedback() { function pick(o, useY) { if (useY) return o.y; return o.x; } %PrepareFunctionForOptimization(pick); pick({ x: 1, y: 2 }, false); pick({ x: 1, y: 2 }, false); %OptimizeFunctionOnNextCall(pick); pick({ x: 1, y: 2 }, false); return [pick, () => pick({ x: 1, y: 2 }, true)]; },
  notASmi() { function half(n) { return n >> 1; } %PrepareFunctionForOptimization(half); half(8); half(10); %OptimizeFunctionOnNextCall(half); half(12); return [half, () => half(7.5)]; },
  wrongCallTarget() { function run(fn) { return fn(); } const a = () => 1, b = () => 2; %PrepareFunctionForOptimization(run); run(a); run(a); %OptimizeFunctionOnNextCall(run); run(a); return [run, () => run(b)]; },
  lazy() { class P { m() { return 1; } } function change() { P.prototype.m = function () { return 2; }; } function callM(o, f) { const r = o.m(); f(); return r + o.m(); } const o = new P(); %PrepareFunctionForOptimization(callM); callM(o, () => {}); callM(o, () => {}); %OptimizeFunctionOnNextCall(callM); callM(o, () => {}); return [callM, () => callM(o, change)]; },
};
for (const [name, c] of Object.entries(cases)) { const [f, trigger] = c(); const before = T(f); trigger(); console.log(`${name.padEnd(16)} before: ${before}, after: ${T(f)}`); }
```

Chrome 158 (headless, `--dump-dom` method):

```text
wrongMap         before: TurboFan, after: not TurboFan
smiOverflow      before: TurboFan, after: not TurboFan
outOfBounds      before: TurboFan, after: not TurboFan
noFeedback       before: TurboFan, after: not TurboFan
notASmi          before: TurboFan, after: not TurboFan
wrongCallTarget  before: TurboFan, after: not TurboFan
lazy             before: TurboFan, after: not TurboFan
```
</details>

**What differs**
- **TurboFan is off by default on the emulated x64 build (E2).** Baseline: TurboFan on, and every forced or natural optimization above ends in TurboFan code. E2: `--v8-options` prints `--no-turbofan`, `%OptimizeFunctionOnNextCall` leaves the function interpreted (`tiers.mjs` stops at Maglev, `self.mjs` prints `not optimized`), no TurboFan deopt or inlining is traced, and `bits-extra.mjs` loops forever in its wait for bit 6 (stopped after two minutes). The emulated CPU reports itself as `VirtualApple`; why V8 turns TurboFan off there was not isolated; E9, emulated the same way with pointer compression on, also starts with `--no-turbofan`. This was seen on an emulated x64 container only; native x64 hardware was not run, so it is unknown whether a native x64 build also starts with TurboFan off. With `--turbofan`, the results match the baseline, except below ✅[^lab-matrix].

<details><summary><code>self.mjs</code> and <code>tiers.mjs</code> on E2, as written</summary>

`docker run --rm --network none --platform linux/amd64 -v "$PWD:/work" -w /work node:24.22.1-alpine-amd64 node --allow-natives-syntax self.mjs`

```text
tryCatch        not optimized
tryCatchThrows  not optimized
tryFinally      not optimized
generator       not optimized
asyncFn         not optimized
argumentsObj    not optimized
forOf           not optimized
forIn           not optimized
withEval        not optimized
withStatement   not optimized
```

`docker run --rm --network none --platform linux/amd64 -v "$PWD:/work" -w /work node:24.22.1-alpine-amd64 node --allow-natives-syntax tiers.mjs`

```text
never called                       262145 IsFunction|IsLazy
called once (Ignition)                129 IsFunction|Interpreted
after %CompileBaseline              32769 IsFunction|Baseline
marked for Maglev, not yet called  4227073 IsFunction|Baseline|MarkedForMaglevOptimization
after Maglev                           49 IsFunction|Optimized|Maglevved
marked for TurboFan, not yet called     49 IsFunction|Optimized|Maglevved
after TurboFan                         49 IsFunction|Optimized|Maglevved
after add("x", "y")                     1 IsFunction
one more call                       32769 IsFunction|Baseline
inside selfCheck (on the stack)     67713 IsFunction|Interpreted|IsExecuting|TopmostFrameIsInterpreted
after %NeverOptimizeFunction          129 IsFunction|Interpreted
```
</details>

- **x64 frame sizes (E2 with `--turbofan`).** Baseline (arm64, all of E0, E1, E3, E4, E7): `translating interpreted frame getX => bytecode_offset=0, variable_frame_size=16, frame_size=96`. E2: the same frame at the same offset, with `variable_frame_size=8, frame_size=88`. In the same run, the `bits-extra.mjs` line for a function running in Maglev code showed `TurboFanned` with `TopmostFrameIsMaglev` ✅[^lab-matrix].

<details><summary><code>deoptframe.mjs</code> on E2 with <code>--turbofan</code></summary>

`docker run --rm --network none --platform linux/amd64 -v "$PWD:/work" -w /work node:24.22.1-alpine-amd64 node --allow-natives-syntax --turbofan deoptframe.tf.mjs`

```text
[bailout (kind: deopt-eager, reason: wrong map): begin. deoptimizing <JSFunction getX>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 0, deopt exit 1]
reading input frame getX => bytecode_offset=0, args=2, height=0, retval=0(#0)
translating interpreted frame getX => bytecode_offset=0, variable_frame_size=8, frame_size=88
[bailout end. took … ms]
```
</details>

- **The end of a deopt trace on V8 15.0 (E7, E6).** Baseline, and E3, E4, E8: the last line of `deoptframe.mjs` is `[bailout end. took … ms]`. E7 (Electron 43.7.7) and E6 (Deno 2.9.8), both V8 15.0: `[bailout end. code_invalidation: invalidated, took … ms]`; the other three lines are the same. Re-run on 2026-11-28 (E7 three times, E6 once); the 2026-11-27 matrix had read this cell as `same` ✅[^lab-matrix].

<details><summary><code>deoptframe.mjs</code> on E7 (E6 printed the same)</summary>

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax deoptframe.b14.mjs`

```text
[bailout end. code_invalidation: invalidated, took … ms]
```
</details>

- **Maglev is off on V8 12.4 (E3).** Baseline: Ignition, Sparkplug, Maglev, TurboFan. E3: `tiers.mjs` prints `Maglev is not enabled.`; with `--single-threaded`, `sum` went from Ignition straight to TurboFan at call 403 (Sparkplug at call 1 605 only when TurboFan was off too); OSR compiled TurboFan code, not Maglev code; `deoptloop.mjs` recompiled straight to TurboFan after each deopt (the deopts were the same); natural tier-up came earlier (subjects between call 290 and call 4 458) ✅[^lab-matrix].

<details><summary><code>tierup.mjs</code> and <code>osr.mjs</code> on E3</summary>

`~/.nvm/versions/node/v22.23.4/bin/node --allow-natives-syntax tierup.mjs`

```text
--single-threaded:             call 1: Ignition -> call 403: TurboFan
--single-threaded --no-maglev: call 1: Ignition -> call 403: TurboFan
--single-threaded --no-maglev --no-turbofan: call 1: Ignition -> call 1605: Sparkplug
default flags (order only):    Ignition -> Sparkplug -> TurboFan
```

`~/.nvm/versions/node/v22.23.4/bin/node osr.mjs`

```text
--- n = 1000
result 496491
--- n = 5000000
[marking <JSFunction longLoop> for optimization to TURBOFAN, ConcurrencyMode::kConcurrent, reason: hot and stable]
[OSR - setting osr urgency. function: longLoop]
[OSR - compilation started. function: longLoop, osr offset: 35, mode: ConcurrencyMode::kSynchronous]
[compiling method <JSFunction longLoop> (target TURBOFAN) OSR, mode: ConcurrencyMode::kSynchronous]
[completed compiling <JSFunction longLoop> (target TURBOFAN) OSR
[OSR - available (compilation completed or cache hit). function: longLoop, osr offset: 35, mode: ConcurrencyMode::kSynchronous]
[OSR - entry. function: longLoop, osr offset: 35]
result 840
```
</details>

- **`deoptloop-var.mjs` on V8 12.4 (E3).** Baseline: `0 1 1 1 1 0 0 0` for all 24 combinations. E3: the twelve runs with 20 000 calls per phase are the same; the twelve with 3 000 calls per phase print `0 0 1 1 1 0 0 0`: no deopt in phase 2, and still none after phase 5 ✅[^lab-matrix].

<details><summary><code>deoptloop-var.mjs</code> on E3 (the 3 000-call lines)</summary>

`~/.nvm/versions/node/v22.23.4/bin/node deoptloop-var.mjs`

```text
load       firstKey  3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
load       order     3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
load       classes   3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
store      firstKey  3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
store      order     3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
store      classes   3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
twoLoads   firstKey  3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
twoLoads   order     3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
twoLoads   classes   3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
methodCall firstKey  3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
methodCall order     3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
methodCall classes   3000 calls/phase  deopts in phases 1..8: 0 0 1 1 1 0 0 0
```
</details>

- **Deopt reasons on V8 12.4 (E3).** Baseline: the `lazy` case is marked with `reason: dependent field type constness changed`, and `noFeedback` deopts at `27:49`. E3: `reason: code dependencies`, and `27:30` (the start of the `if`); the other five reasons, kinds and bytecode offsets are the same. V8 12.4 also names the code `TURBOFAN`, not `TURBOFAN_JS` ✅[^lab-matrix].

<details><summary><code>deopt.mjs</code> on E3 (the two cases that differ)</summary>

`~/.nvm/versions/node/v22.23.4/bin/node --allow-natives-syntax deopt.mjs`

```text
--- noFeedback
[bailout (kind: deopt-eager, reason: Insufficient type feedback for generic named access): begin. deoptimizing <JSFunction pick>, <Code TURBOFAN>, opt id 0, bytecode offset 4, deopt exit 0]
;;; deoptimize at <deopt.mjs:27:30>
--- lazy
[marking dependent code <Code TURBOFAN> (<SharedFunctionInfo callM>) (opt id 0) for deoptimization, reason: code dependencies]
[bailout (kind: deopt-lazy, reason: (unknown)): begin. deoptimizing <JSFunction callM>, <Code TURBOFAN>, opt id 0, bytecode offset 10, deopt exit 7]
```
</details>

- **The status bits moved on V8 14.1 and 15.0 (E4, E7).** Baseline: TurboFan code is `81` = bits 0, 4, 6. E4 and E7: `41`. Found by experiment: `--always-turbofan` is a bad option, `--deopt-every-n-times` sets bit 2, and decoding with the 13.6 names minus `AlwaysOptimize` gives the same states as on 13.6 for every line of `tiers.mjs` and `bits-extra.mjs` (§4.1, §5.1). As written, the twelve scripts that test `& 64` print wrong tiers there ✅[^lab-matrix]. Chrome 158 (V8 15.8), E6 (V8 15.0) and E8 (V8 14.0) printed exactly the E4 lines of `tiers.mjs` below, and Chrome the E7 lines of `bits-extra.mjs` with the 14.1 names (page variant), except that `--always-turbofan` printed the plain status instead of "bad option" ✅[^lab-matrix].

<details><summary><code>tiers.mjs</code> on E4, as written and with the 14.1 names (E7 printed the same)</summary>

`~/.nvm/versions/node/v25.7.0/bin/node --allow-natives-syntax tiers.mjs`

```text
never called                       131073 IsFunction|TopmostFrameIsBaseline
called once (Ignition)                 65 IsFunction|TurboFanned
after %CompileBaseline              16385 IsFunction|MarkedForDeoptimization
marked for Maglev, not yet called  2113537 IsFunction|MarkedForDeoptimization|OptimizeMaglevOptimizesToTurbofan
after Maglev                           25 IsFunction|MaybeDeopted|Optimized
marked for TurboFan, not yet called    153 IsFunction|MaybeDeopted|Optimized|Interpreted
after TurboFan                         41 IsFunction|MaybeDeopted|Maglevved
after add("x", "y")                     1 IsFunction
one more call                       16385 IsFunction|MarkedForDeoptimization
inside selfCheck (on the stack)     33857 IsFunction|TurboFanned|OptimizingConcurrently|Baseline
after %NeverOptimizeFunction           65 IsFunction|TurboFanned
```

`~/.nvm/versions/node/v25.7.0/bin/node --allow-natives-syntax tiers.b14.mjs`

```text
never called                       131073 IsFunction|IsLazy
called once (Ignition)                 65 IsFunction|Interpreted
after %CompileBaseline              16385 IsFunction|Baseline
marked for Maglev, not yet called  2113537 IsFunction|Baseline|MarkedForMaglevOptimization
after Maglev                           25 IsFunction|Optimized|Maglevved
marked for TurboFan, not yet called    153 IsFunction|Optimized|Maglevved|MarkedForOptimization
after TurboFan                         41 IsFunction|Optimized|TurboFanned
after add("x", "y")                     1 IsFunction
one more call                       16385 IsFunction|Baseline
inside selfCheck (on the stack)     33857 IsFunction|Interpreted|IsExecuting|TopmostFrameIsInterpreted
after %NeverOptimizeFunction           65 IsFunction|Interpreted
```
</details>

- **Tier-up call numbers (E4, E7, with the 14.1 masks).** These are for the function `sum` of `tierup.mjs` (an 8-step loop per call); another function reaches each tier at other call counts (§2.2). Baseline: `--single-threaded` gives Sparkplug at call 28, Maglev at 70, TurboFan at 1957. E4: TurboFan at 3090. E7: Sparkplug at 21, TurboFan at 3091. In `natural.mjs` every subject still reached TurboFan code, between call 2 320 and call 25 222 (baseline: 1 465 to 15 991) ✅[^lab-matrix]. E9 and E2, with `--turbofan`: Sparkplug at call 28, Maglev at 70, TurboFan at 1957, as in the baseline, so the call 21 of E7 is not caused by pointer compression ✅[^lab-matrix]. E6 (Deno 2.9.8, V8 15.0) gave Sparkplug at call 2, E8 (Electron 38.8.6, V8 14.0) at call 10, and the page variant on E1 at call 29. With `--no-baseline-batch-compilation`, E1, E6, E7, E8 and E10 all gave call 2, so the Sparkplug call depends on when the batch of functions waiting for Sparkplug is compiled, and code elsewhere in the process moves it (an inference from these runs) ✅[^lab-matrix]. Chrome 158 (E10, page variant, three runs per mode): no Sparkplug step before Maglev at call 70; with the default headless flags, no TurboFan within 20 000 calls in two of three runs (TurboFan at call 3091 in the third; re-run on 2026-11-28: no TurboFan in 1 of 5, call 3091 in the other four); with `--disable-renderer-backgrounding` or `--no-efficiency-mode`, TurboFan at call 3091 in every run, as on E7 ✅[^lab-matrix].

<details><summary><code>tierup.mjs</code> with the 14.1 masks on E4 and E7, and as written on E9</summary>

`~/.nvm/versions/node/v25.7.0/bin/node --allow-natives-syntax tierup.b14.mjs`

```text
--single-threaded:             call 1: Ignition -> call 28: Sparkplug -> call 70: Maglev -> call 3090: TurboFan
--single-threaded --no-maglev: call 1: Ignition -> call 28: Sparkplug -> call 403: TurboFan
--single-threaded --no-maglev --no-turbofan: call 1: Ignition -> call 28: Sparkplug
default flags (order only):    Ignition -> Sparkplug -> Maglev -> TurboFan
```

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax tierup.b14.mjs`

```text
--single-threaded:             call 1: Ignition -> call 21: Sparkplug -> call 70: Maglev -> call 3091: TurboFan
--single-threaded --no-maglev: call 1: Ignition -> call 21: Sparkplug -> call 403: TurboFan
--single-threaded --no-maglev --no-turbofan: call 1: Ignition -> call 21: Sparkplug
default flags (order only):    Ignition -> Sparkplug -> Maglev -> TurboFan
```

E9, the `--turbofan` copy (E2 printed the same): `<E9 node> --allow-natives-syntax --turbofan tierup.tf.mjs`, first line:

```text
--single-threaded:             call 1: Ignition -> call 28: Sparkplug -> call 70: Maglev -> call 1957: TurboFan
```

E6 and E8, `tierup.b14.mjs`, first line: `call 1: Ignition -> call 2: Sparkplug -> call 69: Maglev -> call 3090: TurboFan` (E6) and `call 1: Ignition -> call 10: Sparkplug -> call 70: Maglev -> call 3090: TurboFan` (E8).

E10: the page variant runs the child part once per flag set. Changed line: line 2, `import { spawnSync } from 'node:child_process';` → `const process = { argv: [, , "child", "calls"] };` (`"order"` for the last line), with the 14.1 masks; Chrome got the child's flags in `--js-flags`. With the default flags, then with `--no-efficiency-mode` added, in each run. The first run (2026-11-27) printed `Ignition -> Maglev -> TurboFan` on the last line, which no run of the re-run printed: in 14 runs, headless with each of the three flag sets and in a visible window, the last line ended at Maglev within 20 000 calls. Its second line, `call 403: TurboFan` without Sparkplug, came in 3 of the 5 default re-runs; the other two, the one quoted included, showed Sparkplug at call 1 605 and TurboFan at call 9 220. Over both runs the tiers came in the same order and, when a line reached TurboFan, at one of these calls (403 or 9 220 without Maglev, 3091 with it); whether a line reached TurboFan with the default flags varied from run to run ✅[^lab-matrix]:

```text
# first run, 2026-11-27 (load not recorded)
--single-threaded:             call 1: Ignition -> call 70: Maglev
--single-threaded --no-maglev: call 1: Ignition -> call 403: TurboFan
--single-threaded --no-maglev --no-turbofan: call 1: Ignition -> call 1605: Sparkplug
default flags (order only):    Ignition -> Maglev -> TurboFan

--single-threaded:             call 1: Ignition -> call 70: Maglev -> call 3091: TurboFan
# re-run, 2026-11-28, after the restart, one run of five (load not recorded)
--single-threaded:             call 1: Ignition -> call 70: Maglev
--single-threaded --no-maglev: call 1: Ignition -> call 1605: Sparkplug -> call 9220: TurboFan
--single-threaded --no-maglev --no-turbofan: call 1: Ignition -> call 1605: Sparkplug
default flags (order only):    Ignition -> Maglev

--single-threaded:             call 1: Ignition -> call 70: Maglev -> call 3091: TurboFan
```
</details>

- **Efficiency mode in headless Chrome (E10).** Baseline: every `natural.mjs` subject reached TurboFan code within 40 000 calls. Chrome 158 with its default headless flags: 12, 10 and 5 of the 18 stayed Maglev code after 40 000 calls in three runs, and 4, 6, 7, 3 and 8 in five re-runs on 2026-11-28, a different set each time; with `--disable-renderer-backgrounding` (three runs) or `--no-efficiency-mode` (three runs), all 18 reached TurboFan in every run, at the same calls each time, within 43 calls of the E7 calls (1 485 to 25 179). With `--efficiency-mode`, Node.js 24.22.1 (E1) behaved like the default headless page: the four subjects tried stayed Maglev code and `tierup.mjs` reached no TurboFan. V8's help text describes the flag as one that "Forces efficiency mode on or off, disregarding any dynamic signals". That the flag `--disable-renderer-backgrounding` removes the effect shows that headless Chrome treats the renderer as a background process at some point (an inference). In a visible window (2026-11-28, three runs each): all 18 `natural.mjs` subjects reached TurboFan at the same calls as in the `--no-efficiency-mode` headless run (1 485 to 25 179); `tierup.mjs` reached TurboFan at call 3091 with `--single-threaded`, and with the default flags it showed no TurboFan within 20 000 calls, as in the `--no-efficiency-mode` headless run; `warmup.mjs` settled from round 10 (§4.2). The re-run of 2026-11-28 in a visible window, one window at a time, gave the same: the 18 subjects at the same calls in 3 of 3 runs, `tierup.mjs` at call 3091, `warmup.mjs` from round 10. The probe of §6.2 reached TurboFan in the front tab and never in a hidden tab, a minimized window or a covered window, and `loops-bench.mjs` stayed Maglev code in a hidden tab (§4.2) ✅[^lab-matrix]. The third run (2026-11-28, evening, quiet machine; timing scripts only) gave the same for these: `warmup.mjs` in a visible window from round 10 in 3 of 3, the probe TurboFan code in the front tab in 3 of 3 and in no run not in front (0 of 9), `loops-bench.mjs` Maglev code in a hidden tab in 3 of 3 ✅[^lab-matrix].

  What the sources say (read 2026-11-28). In V8 15.8.62.31, `EfficiencyModeEnabled()` returns the value of `--efficiency-mode` when the flag is set, and otherwise `priority_ != v8::Isolate::Priority::kUserBlocking` ✅[^v8-isolate-158]. In efficiency mode, the tiering manager does not optimize with TurboFan while a function's invocation count is below `--invocation-count-for-turbofan` times `--efficiency-mode-delay-turbofan-multiply`, and it compiles the other tiers synchronously ✅[^v8-tiering-158]; the defaults are 3 for the multiplier and `false` for `--efficiency-mode-disable-turbofan`, the flag that would defer TurboFan for the whole time ✅[^v8-flags-158]. In Chromium's renderer, `OnRendererHidden` sets the isolates' priority to `kBestEffort` and `OnRendererVisible` to `kUserBlocking`, both only while the feature `kIsolatesPriorityUsePROCESSPriority` is not enabled (when it is, the priority follows the process priority; whether it is enabled in Chrome 158 was not examined) ✅[^cr-render-thread], and with `--disable-renderer-backgrounding` "renderers are never told that they are backgrounded or hidden" ✅[^cr-switches]. The Chromium files were read on the `main` branch, not on the Chrome 158 branch. That a hidden tab's isolate gets this priority, so that this code path is what the probe measured, is an inference: it fits the effect of both flags in a hidden tab, but no run read the priority. It does not explain the length: the probe stayed Maglev code for 5 460 000 calls in 20 seconds, while the source describes a delay to 3 times the TurboFan invocation count (3 000 by default, §2.2, where V8's "invocation count" is shown not to be a plain call count); why was not examined. Two more inputs reach the same tiering code: V8's battery saver mode, which Chrome sets in every renderer when Energy Saver is on, makes `ShouldOptimize` refuse TurboFan outright (§6.2) ✅[^v8-tiering-158] ✅[^cr-render-thread]; and on macOS the lowest process priority, `kBestEffort`, also lowers the process's CPU priority and throttles its timers ✅[^cr-process-mac], while `--disable-renderer-backgrounding` keeps the renderer process visible ✅[^cr-rphi]. Whether a hidden renderer's process gets `kBestEffort` in Chrome 158 was not read; that this is what slows a hidden tab's later batches (§6.2) is an inference.

<details><summary><code>natural.mjs</code> in Chrome 158 (page variant)</summary>

Changed line: line 2, `import { spawnSync } from 'node:child_process';` → `const process = { argv: [, , "<subject>"] };`, one page per subject, with the 14.1 masks; flags `--js-flags="--allow-natives-syntax --single-threaded --no-turbo-inlining --no-maglev-inlining"`. On E1 the variant printed the baseline output exactly. First of three runs with the default headless flags on 2026-11-27 (12 of 18 stayed Maglev; the other two runs: 10 and 5; the five re-runs of 2026-11-28: 4, 6, 7, 3 and 8, the TurboFan calls of the others as below):

```text
controlPlain                first TurboFan at call 17866; status after 40000 calls: TurboFan
controlLoop                 first TurboFan at call 1485; status after 40000 calls: TurboFan
tryCatch                    first TurboFan at call never; status after 40000 calls: Maglev
tryCatchLoop                first TurboFan at call never; status after 40000 calls: Maglev
tryCatchThrows              first TurboFan at call never; status after 40000 calls: Maglev
tryFinally                  first TurboFan at call 16775; status after 40000 calls: TurboFan
argumentsRead               first TurboFan at call never; status after 40000 calls: Maglev
argumentsEscapes            first TurboFan at call never; status after 40000 calls: Maglev
argumentsSloppyAlias        first TurboFan at call never; status after 40000 calls: Maglev
argumentsStrictSpreadApply  first TurboFan at call never; status after 40000 calls: Maglev
generator                   first TurboFan at call never; status after 40000 calls: Maglev
generatorLoop               first TurboFan at call 5030; status after 40000 calls: TurboFan
forIn                       first TurboFan at call never; status after 40000 calls: Maglev
forInMany                   first TurboFan at call never; status after 40000 calls: Maglev
evalSimple                  first TurboFan at call 16702; status after 40000 calls: TurboFan
evalLocalVar                first TurboFan at call never; status after 40000 calls: Maglev
withSimple                  first TurboFan at call 17554; status after 40000 calls: TurboFan
withLocal                   first TurboFan at call never; status after 40000 calls: Maglev
```

With `--disable-renderer-backgrounding` (Chrome flag), and also with `--no-efficiency-mode` added, every line was `TurboFan` in all three runs of each, at 17 866, 1 485, 25 179, 2 321, 16 928, 16 775, 6 523, 17 355, 17 153, 17 179, 7 503, 5 030, 8 681, 3 556, 16 702, 16 670, 17 554 and 17 027 (in the order above).
</details>

- **Large functions in Chrome (E10).** Baseline: forced optimization gave no TurboFan code for 3 400 statements (63 838 bytes of bytecode). Chrome 158 (page variant of `toobig.mjs`, line 2 → `const process = { argv: [, , "<statements>"] };`, the 14.1 masks): `TurboFan=true` for 3 100 to 3 400 statements and up to 6 000, `TurboFan=false` from 6 400. The page cannot print the bytecode length or the flag value. On E1 the variant printed the baseline `TurboFan=` values ✅[^lab-matrix].

- **Recompiles after a deopt (E4, E7).** Baseline: after each of the deopts in phases 2 to 5, Maglev and then TurboFan compiled `getX` again. E4 and E7: the same deopts, but each phase from 1 to 5 ended with Maglev code; TurboFan code came only in phase 6 ✅[^lab-matrix].

<details><summary><code>deoptloop.mjs</code> on E4 (E7 printed the same)</summary>

`~/.nvm/versions/node/v25.7.0/bin/node deoptloop.mjs`

```text
phase 1: 1 shape(s)
  target MAGLEV
phase 2: 2 shape(s)
  reason: wrong map
  target MAGLEV
phase 3: 3 shape(s)
  reason: wrong map
  target MAGLEV
phase 4: 4 shape(s)
  reason: wrong map
  target MAGLEV
phase 5: 5 shape(s)
  reason: wrong map
  target MAGLEV
phase 6: 6 shape(s)
  target TURBOFAN_JS
phase 7: 7 shape(s)
phase 8: 8 shape(s)
```
</details>

- **OSR urgency (E4, E7).** Baseline: `[OSR - setting osr urgency. function: longLoop]   (x284)` after the Maglev OSR entry. E4 and E7: the same trace, with `(x177)` ✅[^lab-matrix].
- **Inlining trace text (E4, E7).** Baseline: `Cannot consider … for inlining (reason: 5)`. E4 and E7: `(reason: exceeds bytecode limit)`, so `inline-var.mjs`, which looks for `reason: <number>`, prints `not considered`; the verdicts are the same. The bytecode lengths are the same on E3 and E4 too, read directly from `--print-bytecode` (6, 13, 9, 306, 446, 456, 466, 706); the script's length column printed `10` there because the block before `run` was another function ✅[^lab-matrix]. In E7, `twoClassesOneMethodName` printed its two `Considering` lines twice, in all three runs. E9, E6 (Deno 2.9.8, V8 15.0) and E8 (Electron 38.8.6) printed them once, as the baseline: among the builds run, this is specific to Electron 43.7.7; cause not isolated (what remains: that Electron build of V8 15.0 with its sandbox and flags) ✅[^lab-matrix].

<details><summary><code>inline-var.mjs</code> on E7</summary>

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax inline-var.mjs`

```text
--- flags: (default)
comment2000        callee bytecode length:     6  ->  inlined
comment20000       callee bytecode length:     6  ->  inlined
commentInsideBody  callee bytecode length:    13  ->  inlined
longNames          callee bytecode length:     9  ->  inlined
arith30            callee bytecode length:   306  ->  inlined
arith40            callee bytecode length:   406  ->  inlined
arith44            callee bytecode length:   446  ->  inlined
arith45            callee bytecode length:   456  ->  inlined
arith46            callee bytecode length:   466  ->  not considered
arith48            callee bytecode length:   486  ->  not considered
arith50            callee bytecode length:   506  ->  not considered
arith70            callee bytecode length:   706  ->  not considered
--- flags: --max-inlined-bytecode-size=2000
comment2000        callee bytecode length:     6  ->  inlined
comment20000       callee bytecode length:     6  ->  inlined
commentInsideBody  callee bytecode length:    13  ->  inlined
longNames          callee bytecode length:     9  ->  inlined
arith30            callee bytecode length:   306  ->  inlined
arith40            callee bytecode length:   406  ->  inlined
arith44            callee bytecode length:   446  ->  inlined
arith45            callee bytecode length:   456  ->  inlined
arith46            callee bytecode length:   466  ->  inlined
arith48            callee bytecode length:   486  ->  inlined
arith50            callee bytecode length:   506  ->  inlined
arith70            callee bytecode length:   706  ->  inlined
```
</details>

- **`fv.mjs` cannot run in E7.** Its `%DebugPrint` prints only one line (`<JSFunction f (sfi = …)>`), with no feedback-vector field, so the script finds none at any call count ✅[^lab-matrix]. On E9 and on E2 the script ran and printed the baseline output, so pointer compression is not the cause ✅[^lab-matrix]. On E6 (Deno 2.9.8, V8 15.0) and E8 (Electron 38.8.6, V8 14.0) `%DebugPrint` also printed one line, so the script found no vector at any call count: seen on three builds, V8 14.0 and 15.0 (Electron 38.8.6, Deno 2.9.8 and Electron 43.7.7), and not on Node.js 25.7.0 (V8 14.1); no cause is named ✅[^lab-matrix]. In Chrome it cannot run: `%DebugPrint` output does not reach the page.

<details><summary><code>fv.mjs</code> on E9 (E2 printed the same)</summary>

`<E9 node> --allow-natives-syntax fv.mjs`

```text
(default, flag = 8)                            calls until a feedback vector exists -> short: 9, long: 9, loop8: 2
--invocation-count-for-feedback-allocation=2   calls until a feedback vector exists -> short: 3, long: 3, loop8: 1
--invocation-count-for-feedback-allocation=40  calls until a feedback vector exists -> short: 41, long: 41, loop8: 6
```
</details>

- **Small integers and the `smiOverflow` case (E7, E9): pointer compression.** Baseline: `%IsSmi(2 ** 31 - 1)` is `true`, and `inc(2 ** 31 - 1)` deopts with `overflow`. E7: `%IsSmi(2 ** 30)` is `false`; `inc(2 ** 31 - 1)` deopts with `not a Smi` (deopt exit 0), because the argument is a heap number. Re-checked with the largest small integer of E7: `inc(2 ** 30 - 1)` did not deopt; the result, 2 ** 30, is a heap number and `inc` stayed TurboFan code. On E4, `inc(2 ** 31 - 1)` gave `overflow` as in the baseline ✅[^lab-matrix]. E9 printed what E7 printed in all three checks (small-integer range, `not a Smi`, no deopt and a heap-number result for 2 ** 30 − 1), and E2 printed the baseline in all three: pointer compression is the cause, isolated on V8 13.6, the same Node.js line, sandbox off ✅[^lab-matrix]. Chrome 158 (E10) printed the E7 line of `smi.mjs`: `2**30-1 Smi: true 2**30 Smi: false 2**31-1 Smi: false 2**31 Smi: false` ✅[^lab-matrix].

<details><summary><code>smi.mjs</code> and <code>deopt.mjs</code> on E7, E9 and E2, and the 2 ** 30 − 1 check</summary>

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax smi.mjs`

```text
2**30-1 Smi: true 2**30 Smi: false 2**31-1 Smi: false 2**31 Smi: false
```

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax deopt.mjs`

```text
--- smiOverflow
[bailout (kind: deopt-eager, reason: not a Smi): begin. deoptimizing <JSFunction inc>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 2, deopt exit 0]
;;; deoptimize at <deopt.mjs:12:32>
```

The 2 ** 30 − 1 check, `smi30.js` (`deopt.mjs`'s `inc`, called once more with 2 ** 30 − 1):

```js
function inc(a) { return a + 1; }
%PrepareFunctionForOptimization(inc);
inc(1); inc(2);
%OptimizeFunctionOnNextCall(inc); inc(3);
const r = inc(2 ** 30 - 1);
console.log('result', r, 'IsSmi(result)', %IsSmi(r), 'status', %GetOptimizationStatus(inc));
```

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax --trace-deopt smi30.js` (no deopt line is printed):

```text
result 1073741824 IsSmi(result) false status 41
```

E9 (the `deopt.mjs` and `smi30.js` runs add `--turbofan`, on E2 too):

`<E9 node> --allow-natives-syntax smi.mjs`

```text
2**30-1 Smi: true 2**30 Smi: false 2**31-1 Smi: false 2**31 Smi: false
```

`<E9 node> --allow-natives-syntax --turbofan deopt.tf.mjs`

```text
--- smiOverflow
[bailout (kind: deopt-eager, reason: not a Smi): begin. deoptimizing <JSFunction inc>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 2, deopt exit 0]
;;; deoptimize at <deopt.tf.mjs:12:32>
```

`<E9 node> --allow-natives-syntax --turbofan smi30.js` (no deopt line; 81 is TurboFan code on V8 13.6):

```text
result 1073741824 IsSmi(result) false status 81
```

E2, the same three commands with the E2 command:

```text
2**30-1 Smi: true 2**30 Smi: true 2**31-1 Smi: true 2**31 Smi: false
--- smiOverflow
[bailout (kind: deopt-eager, reason: overflow): begin. deoptimizing <JSFunction inc>, <Code TURBOFAN_JS>, opt id 0, bytecode offset 2, deopt exit 1]
;;; deoptimize at <deopt.tf.mjs:12:32>
result 1073741824 IsSmi(result) true status 81
```
</details>

- **More inlining in E7 (not pointer compression).** Baseline, and E3 and E4: spread and `apply` of an array in a variable were not inlined, nor was the `sort` comparator. E7 (with the 14.1 masks): `spreadVariable` and `applyVariable` inlined `sum3`, and the `sort` comparator was inlined ✅[^lab-matrix]. E9 and E2 (with `--turbofan`, V8 13.6 masks) inlined none of the three, as in the baseline, so pointer compression is not the cause ✅[^lab-matrix]. Deno 2.9.8 (E6, V8 15.0) inlined all three, and Electron 38.8.6 (E8, V8 14.0) none: these come with the V8 version, seen on V8 15.0 in two embedders and not on V8 14.0 or 14.1 ✅[^lab-matrix]. In Deno the script's own column is wrong, because Deno prints V8's trace lines out of order with the script's lines; the E6 result was read from the `into <function>` part of each `Inlining` line.

<details><summary><code>callforms.js</code> and <code>builtins-inline.mjs</code> with the 14.1 masks on E7, and on E9</summary>

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax callforms.b14.js`

```text
direct          TurboFan, sum3 inlined: yes
callMethod      TurboFan, sum3 inlined: yes
boundFn         TurboFan, sum3 inlined: yes
spreadLiteral   TurboFan, sum3 inlined: yes
applyLiteral    TurboFan, sum3 inlined: yes
spreadVariable  TurboFan, sum3 inlined: yes
applyVariable   TurboFan, sum3 inlined: yes
applyArguments  TurboFan, sum3 inlined: no
spreadRest      TurboFan, sum3 inlined: no
```

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax builtins-inline.b14.mjs`

```text
forEach  caller TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: none
map      caller not TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: wrong map
reduce   caller TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: none
filter   caller TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: none
find     caller TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: none
sort     caller TurboFan, after a second optimization TurboFan; callback inlined: yes; deopts: none
```

E9, the `--turbofan` copies (E2 printed the same): `<E9 node> --allow-natives-syntax --turbofan callforms.tf.js` and `… builtins-inline.tf.mjs`, the lines that differ from E7:

```text
spreadVariable  TurboFan, sum3 inlined: no
applyVariable   TurboFan, sum3 inlined: no
sort     caller TurboFan, after a second optimization TurboFan; callback inlined: no; deopts: none
```

E8 (`ELECTRON_RUN_AS_NODE=1 "/Applications/Postman.app/Contents/MacOS/Postman" --allow-natives-syntax callforms.b14.js` and `… builtins-inline.b14.mjs`) printed these same three lines. E6 (`deno run -A --no-remote --v8-flags=--allow-natives-syntax builtins-inline.b14.mjs`) printed the E7 `sort` line. For `callforms.js`, Deno needs the `.cjs` extension (same content), and its child prints V8's lines out of order with the script's own, so the script's column is shifted; the `into` names of the child's `Inlining` lines (`deno run -A --v8-flags=--allow-natives-syntax,--trace-turbo-inlining callforms.b14.cjs child`), in order:

```text
direct callMethod boundFn spreadLiteral applyLiteral spreadVariable applyVariable
```
</details>

- **Loop timings (E4, E7; four runs each).** Baseline B: `for…of` 1.15 to 1.22, `forEach` 1.84 to 1.94, `reduce` 0.81 to 0.85 times the index loop. E4: `for…of` 0.92 to 0.95, `forEach` 2.82 to 2.94, `reduce` 0.81 to 0.83; workload A as in the baseline. E7: in A, the index loop and `for…of` were TurboFan code at entry and `for…of` took 0.83 to 0.93 times as long; in B, `for…of` 0.95 to 0.99, `forEach` 2.70 to 2.82, `reduce` 1.00 to 1.02. Measured here, ranges over the first agent's four runs and a review's three more ✅[^lab-matrix]. Re-run (2026-11-28, after the restart, three runs each, load not recorded): E4, B `for…of` 0.92 to 0.93, `forEach` 2.84 to 2.92, `reduce` 0.80 to 0.83, workload A as in the baseline; E7, in A the index loop and `for…of` TurboFan code at entry and `for…of` 0.83 to 1.09 times as long, in B `for…of` 0.95 to 1.06, `forEach` 2.69 to 3.05, `reduce` 0.94 to 1.00, with the index loop at 13.9 to 19.9 ms per round in B. Over both runs: `for…of` faster than the index loop in B on E4, TurboFan code at entry in A on E7, and `forEach` the slowest form in B on both ✅[^lab-matrix]. Third run (2026-11-28, evening, quiet machine; three runs each, one-minute load average 2.81, 2.00 and 1.96 at the starts on E4 and 2.91, 2.16 and 1.88 on E7): E4, B `for…of` 0.97, 0.93 and 0.98, `forEach` 2.96, 2.88 and 3.00, `reduce` 0.84, 0.81 and 0.85, the index loop at 10.0 to 10.5 ms, workload A as in the baseline (Sparkplug code; `for…of` 8.69 to 8.96); E7, in A the index loop and `for…of` TurboFan code at entry and `for…of` 0.83 to 0.84 times as long, in B `for…of` 0.96, `forEach` 2.70 to 2.72, `reduce` 1.00 to 1.01, with the index loop at 13.3 to 13.4 ms per round in B ✅[^lab-matrix]. Over the three runs the statements above hold. On E7 the quiet run lies at the low end of the earlier ranges and the re-run's highest values (A `for…of` 1.09, B `forEach` 3.05, the index loop up to 19.9 ms) did not come back; on E4 the first and third runs gave B ratios above both earlier ranges (`for…of` 0.97 and 0.98, `forEach` 2.96 and 3.00, `reduce` 0.84 and 0.85), with `for…of` still below 1 and `forEach` still the slowest form ✅[^lab-matrix]. E9 and E2 are emulated, so the timing scripts did not run there; E6 and E8 are native and did (the narrowing table above): the A result comes with V8 15.0 (Deno 2.9.8 too), the `reduce` of about 1.0 with the two Electron builds ✅[^lab-matrix]. Chrome 158 (flagged headless runs and a visible window) gave the E7 B ratios (§4.2) ✅[^lab-matrix].

<details><summary><code>loops-bench.mjs</code> with the 14.1 masks, one run each on E4 and E7</summary>

`~/.nvm/versions/node/v25.7.0/bin/node --allow-natives-syntax loops-bench.b14.mjs`

```text
A: 1e6 items x 20 calls
  for (let i ...)  median   15.5 ms per round   entry tier after: Sparkplug
  for...of         median  143.4 ms per round   entry tier after: Sparkplug
  forEach          median  108.0 ms per round   entry tier after: Sparkplug
  reduce           median  104.1 ms per round   entry tier after: Sparkplug
B: 1e3 items x 20000 calls
  for (let i ...)  median   11.3 ms per round   entry tier after: TurboFan
  for...of         median   10.5 ms per round   entry tier after: TurboFan
  forEach          median   32.0 ms per round   entry tier after: TurboFan
  reduce           median    9.1 ms per round   entry tier after: TurboFan
checksum 79200000000
```

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax loops-bench.b14.mjs`

```text
A: 1e6 items x 20 calls
  for (let i ...)  median   16.1 ms per round   entry tier after: TurboFan
  for...of         median   13.3 ms per round   entry tier after: TurboFan
  forEach          median  103.1 ms per round   entry tier after: Sparkplug
  reduce           median   97.7 ms per round   entry tier after: Sparkplug
B: 1e3 items x 20000 calls
  for (let i ...)  median   13.7 ms per round   entry tier after: TurboFan
  for...of         median   13.2 ms per round   entry tier after: TurboFan
  forEach          median   37.8 ms per round   entry tier after: TurboFan
  reduce           median   13.8 ms per round   entry tier after: TurboFan
checksum 79200000000
```
</details>

<details><summary><code>loops-bench.mjs</code> in Chrome 158 (page variant), and on E6 and E8</summary>

The page variant, changed lines only (the copy with the 14.1 masks; `loops-var.mjs` lines 24 and 26 and `warmup.mjs` lines 11 and 13 changed the same way):

- line 19: `const t0 = process.hrtime.bigint();` → `const t0 = performance.now();`
- line 21: `Number(process.hrtime.bigint() - t0) / 1e6` → `(performance.now() - t0)`

On E1 (Node.js 24.22.1, 13.6 masks, three runs) the variant gave the baseline order: A `for…of` 8.71 to 9.12, `forEach` 7.72 to 7.92, `reduce` 6.46 to 6.79; B 1.10 to 1.15, 1.73 to 1.83, 0.80 to 0.83. Re-run (2026-11-28, after the restart, six runs): the same tiers in all six; the three in the headless batch (load 9.81 at its start, 28.13 at its end) took 25.9 to 41.1 ms for the index loop in A and 19.9 to 22.0 ms in B, and gave (with `reduce` slower than the index loop in two of them) A 9.33 to 15.25, 7.66 to 13.42 and 7.37 to 10.45, B 1.12 to 1.70, 2.70 to 4.32 and 0.96 to 1.20; the three later ones (load not recorded) A 8.80 to 9.15, 7.75 to 7.84 and 6.78 to 7.05, B 1.16, 1.81 to 1.84 and 0.83 to 0.84 ✅[^lab-matrix].

E10, one of three runs with the Chrome flag `--disable-renderer-backgrounding` and `--js-flags="--allow-natives-syntax"` (module script); the runs with `--no-efficiency-mode` and in a visible window printed the same tiers and ratios:

```text
A: 1e6 items x 20 calls
  for (let i ...)  median   15.7 ms per round   entry tier after: TurboFan
  for...of         median   13.8 ms per round   entry tier after: TurboFan
  forEach          median  110.0 ms per round   entry tier after: Sparkplug
  reduce           median  105.4 ms per round   entry tier after: Sparkplug
B: 1e3 items x 20000 calls
  for (let i ...)  median   14.3 ms per round   entry tier after: TurboFan
  for...of         median   13.7 ms per round   entry tier after: TurboFan
  forEach          median   38.2 ms per round   entry tier after: TurboFan
  reduce           median   14.3 ms per round   entry tier after: TurboFan
checksum 79200000000
```

E10, `--js-flags="--allow-natives-syntax"` only (default headless flags), the run that stayed in Maglev code (workload B; workload A stayed in Maglev code too):

```text
B: 1e3 items x 20000 calls
  for (let i ...)  median   25.0 ms per round   entry tier after: Maglev
  for...of         median   60.4 ms per round   entry tier after: Maglev
  forEach          median   59.6 ms per round   entry tier after: Maglev
  reduce           median  100.5 ms per round   entry tier after: Maglev
```

E6 (`deno run -A --no-remote --v8-flags=--allow-natives-syntax loops-bench.b14.mjs`), one of six runs:

```text
A: 1e6 items x 20 calls
  for (let i ...)  median   14.8 ms per round   entry tier after: TurboFan
  for...of         median   10.5 ms per round   entry tier after: TurboFan
  forEach          median  102.5 ms per round   entry tier after: Sparkplug
  reduce           median  104.2 ms per round   entry tier after: Sparkplug
B: 1e3 items x 20000 calls
  for (let i ...)  median   11.2 ms per round   entry tier after: TurboFan
  for...of         median   10.6 ms per round   entry tier after: TurboFan
  forEach          median   26.7 ms per round   entry tier after: TurboFan
  reduce           median    9.7 ms per round   entry tier after: TurboFan
```

E8 (`ELECTRON_RUN_AS_NODE=1 "/Applications/Postman.app/Contents/MacOS/Postman" --allow-natives-syntax loops-bench.b14.mjs`), one of three runs, workload B (in A every function was Sparkplug code at entry):

```text
B: 1e3 items x 20000 calls
  for (let i ...)  median   14.2 ms per round   entry tier after: TurboFan
  for...of         median   13.9 ms per round   entry tier after: TurboFan
  forEach          median   47.1 ms per round   entry tier after: TurboFan
  reduce           median   15.0 ms per round   entry tier after: TurboFan
```
</details>

- **`loops-var.mjs` (E3, E4, E7; four runs each).** Baseline: with all three as TurboFan code, `forEach` 1.30 to 1.90, `reduce` 0.82 to 0.89 for the sum and 1.28 to 1.40 for odd squares; the middle workload left `forEach` and `reduce` in Maglev. E3: the middle workload ended all TurboFan; for odd squares the index loop was slowest (`forEach` and `reduce` 0.82 to 0.86). E4: `forEach` 2.16 to 3.02, `reduce` 0.80 to 0.96 for both bodies. E7: `forEach` 2.70 to 3.19 (sum) and 4.60 to 6.29 (odd squares), `reduce` 0.99 to 1.03 and 1.22 to 1.46. Measured here: ranges over the first agent's four runs and a review's three more ✅[^lab-matrix]. Re-run (2026-11-28, after the restart, three runs each, load not recorded): E3, the middle workload again all TurboFan, for odd squares `forEach` and `reduce` 0.82 to 0.85; E4, with all three as TurboFan code, `forEach` 2.09 to 2.91 and `reduce` 0.81 to 0.93 for both bodies; E7, `forEach` 2.71 to 3.17 (sum) and 4.66 to 6.34 (odd squares), `reduce` 1.01 to 1.02 and 1.25 to 1.45; the baseline: §4.2. Over both runs these conclusions held ✅[^lab-matrix]. Third run (2026-11-28, evening, quiet machine; three runs each, one-minute load average 1.63 to 2.17 at their starts): E3, the middle workload again all TurboFan, for odd squares `forEach` and `reduce` 0.83 to 0.85; E4, with all three as TurboFan code, `forEach` 2.17 to 2.93 and `reduce` 0.81 to 0.92 for both bodies; E7, `forEach` 2.71 to 3.16 (sum) and 4.75 to 6.30 (odd squares), `reduce` 1.00 to 1.01 and 1.26 to 1.43. All inside the earlier ranges; over the three runs these conclusions held ✅[^lab-matrix].

<details><summary><code>loops-var.mjs</code>, one run each on E3 and E7</summary>

`~/.nvm/versions/node/v22.23.4/bin/node --allow-natives-syntax loops-var.mjs`

```text
sum          1000000 items x      5 calls: for    3.8 ms, forEach   25.4 ms (x6.66), reduce   24.6 ms (x6.46); tiers after: Sparkplug/Sparkplug/Sparkplug
sum           100000 items x    200 calls: for   10.9 ms, forEach   19.7 ms (x1.82), reduce    9.1 ms (x0.84); tiers after: TurboFan/TurboFan/TurboFan
sum            10000 items x   2000 calls: for   10.8 ms, forEach   19.7 ms (x1.83), reduce    9.1 ms (x0.85); tiers after: TurboFan/TurboFan/TurboFan
sum              100 items x 200000 calls: for   12.5 ms, forEach   19.7 ms (x1.58), reduce   11.1 ms (x0.89); tiers after: TurboFan/TurboFan/TurboFan
odd squares  1000000 items x      5 calls: for    4.9 ms, forEach   24.7 ms (x5.01), reduce   26.6 ms (x5.39); tiers after: Sparkplug/Ignition/Ignition
odd squares   100000 items x    200 calls: for   18.4 ms, forEach   15.2 ms (x0.83), reduce   15.1 ms (x0.82); tiers after: TurboFan/TurboFan/TurboFan
odd squares    10000 items x   2000 calls: for   18.9 ms, forEach   15.8 ms (x0.84), reduce   15.7 ms (x0.83); tiers after: TurboFan/TurboFan/TurboFan
odd squares      100 items x 200000 calls: for   20.4 ms, forEach   17.2 ms (x0.84), reduce   16.8 ms (x0.82); tiers after: TurboFan/TurboFan/TurboFan
checksum 5920200000000
```

`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --allow-natives-syntax loops-var.b14.mjs`

```text
sum          1000000 items x      5 calls: for    4.0 ms, forEach   25.8 ms (x6.40), reduce   24.4 ms (x6.05); tiers after: TurboFan/Sparkplug/Sparkplug
sum           100000 items x    200 calls: for   13.8 ms, forEach   58.0 ms (x4.21), reduce   97.9 ms (x7.09); tiers after: TurboFan/Maglev/Maglev
sum            10000 items x   2000 calls: for   13.9 ms, forEach   38.3 ms (x2.76), reduce   13.9 ms (x1.00); tiers after: TurboFan/TurboFan/TurboFan
sum              100 items x 200000 calls: for   12.3 ms, forEach   38.9 ms (x3.17), reduce   12.4 ms (x1.01); tiers after: TurboFan/TurboFan/TurboFan
odd squares  1000000 items x      5 calls: for   14.1 ms, forEach   27.7 ms (x1.96), reduce   27.6 ms (x1.96); tiers after: TurboFan/Ignition/Ignition
odd squares   100000 items x    200 calls: for   10.9 ms, forEach   85.5 ms (x7.84), reduce  105.8 ms (x9.70); tiers after: TurboFan/Maglev/Maglev
odd squares    10000 items x   2000 calls: for   10.6 ms, forEach   66.7 ms (x6.29), reduce   15.1 ms (x1.43); tiers after: TurboFan/TurboFan/TurboFan
odd squares      100 items x 200000 calls: for   13.2 ms, forEach   64.3 ms (x4.87), reduce   17.0 ms (x1.29); tiers after: TurboFan/TurboFan/TurboFan
checksum 5920200000000
```
</details>

- **Warm-up length (E3, E4, E7).** Baseline: the callbacks settle from round 7 (after 12 000 calls). E3: from round 3 (after 4 000 calls). E4 and E7: from round 10 (after 18 000 calls), at 30 to 31 ms (E4) and 36 to 39 ms (E7) per round for `forEach` ✅[^lab-matrix]. Re-run (2026-11-28, after the restart, three runs each, load not recorded): the same rounds; from then on `forEach` at 19 to 21 ms (E3), 29 to 32 ms (E4) and 36 to 39 ms (E7), `reduce` at 9 to 10, 8 to 9 and 13 to 18 ms ✅[^lab-matrix]. Third run (2026-11-28, evening, quiet machine; three runs each, one-minute load average 1.53 to 1.90 at their starts): the same rounds in all nine runs; from then on `forEach` at 19 to 20 ms (E3; one round of 24), 29 to 31 ms (E4; one of 44) and 36 to 37 ms (E7; one of 43 and one of 44), `reduce` at 9 (E3; one of 12), 8 to 9 and 13 to 14 ms (E7; one of 17 and one of 26) ✅[^lab-matrix].

<details><summary><code>warmup.mjs</code>, one run each on E3 and E4</summary>

`~/.nvm/versions/node/v22.23.4/bin/node --allow-natives-syntax warmup.mjs`

```text
for      12 11 11 11 11 11 11 11 11 11 11 11 11 11 11 11 11 11 11 11 12 11 11 11 11
forEach  105 64 21 20 20 20 21 20 20 20 20 20 20 20 21 21 21 21 21 21 21 21 20 21 21
reduce   102 57 9 9 9 9 10 9 9 9 9 9 9 9 10 9 10 10 10 11 9 9 10 10 9
```

`~/.nvm/versions/node/v25.7.0/bin/node --allow-natives-syntax warmup.mjs`

```text
for      12 10 11 10 10 10 11 10 11 11 11 11 10 10 10 10 10 10 10 10 10 10 12 10 10
forEach  71 57 57 59 53 53 53 54 44 32 39 34 31 31 31 31 30 31 31 30 30 36 40 31 31
reduce   100 96 99 97 96 96 97 97 76 9 12 9 9 9 9 9 19 9 9 9 9 10 9 9 9
```
</details>

- **Flag defaults (E2, E3, E4, E7).** See the defaults table above ✅[^lab-matrix].

### 6.5 Windows x64 and native Linux x64 (2026-12-02)

The scripts ran again on 2026-12-02 on one x64 laptop: all twenty-five on Windows, and the three timing scripts also on Linux x64 in WSL 2 on the same laptop, where they run natively, not emulated as on E2 and E9 ✅[^lab-windows].

| Id | Build | What differs from the baseline | Run `<flags> <script>` with |
|---|---|---|---|
| W | Node.js 24.22.1, 22.23.4 and 25.7.0, the official `win-x64` zips (SHA-256 checked), Windows 11 Pro 10.0.26300 x64; pointer compression off, sandbox off | the operating system and the CPU architecture, native; 24.22.1 is compared with E0, 22.23.4 with E3, 25.7.0 with E4 | `%LOCALAPPDATA%\Programs\node-lab\<version>\node.exe`, called directly |
| E2n | Node.js 24.22.1 `linux-x64` (E2's build), WSL 2, Ubuntu 24.04.5, kernel 6.18.58.1-microsoft-standard-WSL2 | E2 without the emulation | `~/node-lab/node-v24.22.1-linux-x64/bin/node` |
| E9c | Node.js 24.22.3 `linux-x64`, the official build, same WSL 2 | E9's Node.js version with pointer compression off: the control for E9n | `~/node-lab/node-v24.22.3-linux-x64/bin/node` |
| E9n | Node.js 24.22.3 `linux-x64-pointer-compression` (E9's build, from unofficial-builds.nodejs.org), same WSL 2 | E9 without the emulation; against E9c, pointer compression on only (in the build settings; built with GCC, the GNU Compiler Collection, 15.1.0 against E9c's 12.2.1, found on 2026-12-03: end of this section) | `~/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node` |

The machine: an ASUS ROG Strix G512LI laptop with an Intel Core i7-10750H (Comet Lake, 6 cores and 12 threads, 2.6 GHz base; SSE4.2 and AVX2, no AVX-512) and 31.8 GB of memory (WSL 2 sees 12 CPUs and 15.5 GiB), on AC power, Windows power plan "Performance". The three Linux tarballs matched the SHA-256 sums published next to them. Timing runs: three per script and build, round by round (run 1 of everything, then run 2, then run 3), one at a time, from 19:20 to 20:08; each started only when a one-second sample of the Windows counter `\Processor(_Total)\% Processor Time` was below 15 %, which it was at 3.5 to 14.3 % (median 7.6 %) at the start of the 450 timing runs of the six V8 and Node.js docs; no other lab job ran. The behaviour runs ran earlier the same day, with other jobs loading the CPU; they print tiers, traces and counts, not times.

**The scripts as printed on 2026-12-02 did not work on Windows**, on all three versions ✅[^lab-windows]:
- The 17 scripts that re-run themselves passed `new URL(import.meta.url).pathname` to the child. On Windows that is `/D:/…`, and the child fails with `Cannot find module 'D:\D:\…'`; the parent then printed nothing, wrong lines or an error. `ic.mjs` also wrote `/tmp/ic-lab.log`, which on Windows means `\tmp\` on the current drive, absent here.
- The child's lines end in CR-LF, because the C runtime opens `stdout` in text mode ✅[^ms-text-mode], which turns LF into CR-LF on output ✅[^ms-fopen]. So `flags.mjs`, whose patterns contained `\)\n`, printed `not found` for every flag.
- V8 prints addresses as 16 upper-case hex digits without `0x` (for example `0000022BA04D4F71`), so the scripts' patterns `/^Inlining 0x/` and `/ \(sfi = 0x[0-9a-f]+\)/` never matched: `calls.mjs` printed `target inlined: none` for every case.
- The order of V8's trace lines against the script's own `console.log` lines is lost (below).

For the runs below, each script was copied with two changes, each on its own line so that no line number moved: `process.argv[1]` instead of the pathname, and a lab folder instead of `/tmp/`. The scripts that parse a child's output ran with a preload (`node --import=<file>`) that turns CR-LF into LF and such addresses into the `0x` form in the strings the parent receives. Neither changes what V8 does. Node.js 25.7.0 also ran the twelve 14.1-mask copies of §6.4, as E4 did.

**The printed scripts since 2026-12-03** (tracker item T-151). The failures above are those of the text printed on 2026-12-02. Since 2026-12-03 the scripts carry the fixes themselves, each on a line they already had, so no line or column that a trace prints moved; a new import joins the existing import line:
- the 17 scripts pass `fileURLToPath(import.meta.url)` to the child. Node.js documents it as a valid absolute path on every platform, `C:\path\` on Windows, and marks `new URL('file:///C:/path/').pathname`, which gives `/C:/path/`, as incorrect ✅[^node-url];
- `ic.mjs` writes its log to `os.tmpdir()`: `TEMP` or `TMP` on Windows; elsewhere `TMPDIR`, `TMP` or `TEMP`, else `/tmp` ✅[^node-os];
- every split of a child's output is `split(/\r?\n/)`, and `flags.mjs` matches `\)\r?\n`;
- every address pattern takes both forms, `(?:0x[0-9a-f]+|[0-9A-F]{16})`, because one Windows trace line can hold both: `Inlining 0000026844FB1CE8 {0x001bb80d5099 <SharedFunctionInfo addOne>} …` ✅[^lab-t151].

The 19 changed scripts (those 17, `callforms.js` and `flags.mjs`) ran once each on 2026-12-03, as printed and without a preload ✅[^lab-t151]:
- in `node:24.22.1-alpine` on linux/amd64 (Docker Desktop on the same laptop), each printed the same lines as its earlier text in the same image (addresses and times masked), and the baseline's lines except the x64 frame sizes of `deoptframe.mjs` (`variable_frame_size=8, frame_size=88`, as on W);
- natively on Windows with Node.js 24.22.1, 11 printed the baseline's lines. `deopt.mjs` and `deoptframe.mjs` differed only in the opt id and those frame sizes. `tierup.mjs`'s default-flags line had a `none` step, a variant §2.2 records. The five scripts of the next paragraph were still unreadable, with the same symptoms: the fixes do not change how V8's output reaches the pipe.

**Trace order lost in a pipe on Windows.** On Windows, V8 writes its trace text with the C runtime's `vfprintf(stdout, …)` whenever standard output is a console, a pipe or a file ✅[^v8-win32]. The C runtime buffers a stream in 4 KB blocks and flushes `stdout` when the buffer is full, or after each call only when it writes to a character device ✅[^ms-stream-io]. Node.js turns that buffering off at start-up only in its POSIX code, with the comment "Disable stdio buffering, it interacts poorly with printf() calls elsewhere in the program (e.g., any logging from V8.)" ✅[^node-cc]. So on Windows the trace reaches the pipe in blocks, after `console.log` lines written later (an inference from these three sources and the runs). Five scripts pair a marker line with the trace lines after it, and their output cannot be read on Windows ✅[^lab-windows]:
- `deoptloop.mjs` lost its `phase 5` line inside a block;
- `deoptloop-var.mjs` counted all 4 deopts of every run in phase 8 (`0 0 0 0 0 0 0 4`; baseline `0 1 1 1 1 0 0 0`);
- `osr.mjs` printed a line cut in the middle (`rgency. function: longLoop]`);
- `escape.mjs` printed `undefined` for 2 of its 3 statuses;
- `callforms.js` credited each inlining to the next call form (`direct … sum3 inlined: no`).

**Column W of the matrix** gives three results: Windows 24.22.1 against the baseline, then 22.23.4 against E3 and 25.7.0 against E4. `as E3` and `as E4` mean the same output as that macOS build, including the differences that its column records ✅[^lab-windows]:
- **TurboFan is on by default on native x64.** `--v8-options` prints `--turbofan` on W (all three versions) and on E2n, E9c and E9n. So the `--no-turbofan` that E2 and E9 started with came from the emulated environment, not from x64. The tier-up and inlining defaults table of §6.4: W printed E0's column on 24.22.1, E3's on 22.23.4 and E4's on 25.7.0, in all 17 rows.
- **x64 frame sizes.** `deoptframe.mjs` prints `variable_frame_size=8, frame_size=88` on W, all three versions, as E2 printed with `--turbofan`. It is an x64 property, not one of the emulation.
- Deopt traces print `opt id 2` where the baseline prints `opt id 0`; the matrix ignores the opt id (§6.4).
- `tierup.mjs`:
  - 24.22.1: Sparkplug at call 28, Maglev at 70, TurboFan at 1957, as the baseline;
  - 22.23.4: TurboFan at call 403, Sparkplug at 1605 without the other tiers, as E3;
  - 25.7.0 with the 14.1 masks: 28, 70 and 3090, as E4.
- `natural.mjs`: 22.23.4 subjects reached TurboFan between call 290 and call 4 458, as on E3.
- As written, `bits-extra.mjs` never ends on 25.7.0: its wait for bit 64 does not end with V8 14.1's bits. It was stopped after 24 minutes; the 14.1-mask copy ended at once.

**Electron 45.6.0 on Windows (E7w, 2026-12-03).** E7w plays E7's part on Windows: the npm package `electron@45.6.0` run as Node (`ELECTRON_RUN_AS_NODE=1`; Node.js 24.23.0 API, V8 15.6.75.63-electron.46fec525e2404bf6, pointer compression and the V8 sandbox on), natively on the same laptop with Smart App Control off. It ran the 22 scripts that print no timing once each, the ten 14.1-mask copies of those scripts, `flags.mjs` with the output preload, and `smi30.js` ✅[^lab-windows-electron]. The 14.1 masks still decode the status bits on V8 15.6: `tiers.mjs` and `bits-extra.mjs` printed E4's lines. Against E7:
- **As E7, 16 scripts:**
  - `tierup.mjs`: Sparkplug at call 21, Maglev at 70, TurboFan at 3091. The default-flags line had one step with no tier bit set: `Ignition -> none -> Sparkplug -> Maglev -> TurboFan`;
  - `fv.mjs` cannot run: `%DebugPrint` prints one line, so the search ends at its upper bound, `400`, everywhere;
  - `deoptframe.mjs` ends with `code_invalidation: invalidated`, with the x64 frame sizes of W;
  - `deopt.mjs`: `smiOverflow` deopts with `not a Smi`; `smi.mjs` and `smi30.js` printed E7's lines;
  - `deoptloop.mjs`, read from the counts because the pipe loses the order: 5 × `target MAGLEV`, 4 × `reason: wrong map`, 1 × `target TURBOFAN_JS`;
  - `inline.mjs`: `reason: exceeds bytecode limit`, and `twoClassesOneMethodName` printed its two `Considering` lines twice;
  - `callforms.js`, read from the `into` names of the child's own trace, because the script's column is mixed up by the pipe: `sum3` was inlined into every form except `applyArguments` and `spreadRest`;
  - `natural.mjs`: every subject reached TurboFan code, between call 2 321 and call 25 180;
  - `builtins-inline.mjs`: the `sort` comparator was inlined;
  - `feedback.mjs`, `inline-var.mjs`, `calls.mjs`, `self.mjs`, `tiers.mjs` and `bits-extra.mjs`.
- **Unreadable, as on W:** `deoptloop-var.mjs` and `escape.mjs` (trace order); their outputs are the same as W 24.22.1's.
- **Different from E7, 4 scripts:**
  - `flags.mjs`: `--osr-from-maglev=3`. On V8 15.6 the flag is a number whose bits choose when OSR from Maglev to TurboFan happens (its help text: 0 off, 1 on an OSR compile, 2 if the loop was OSR'd, 4 always); E7 and the baseline print it off. The other 16 rows of the defaults table in §6.4 are as E7: `--max-inlined-bytecode-size-small=30`, no `--polymorphic-inlining`, Maglev inlining limit 100;
  - `toobig.mjs`: about 10 bytes of bytecode per statement (31,006 at 3 100 statements, 34,006 at 3 400), against about 18.8 on E7 and the baseline (63,838 at 3 400). So forced TurboFan succeeded at all four sizes; the limit, 61,440 bytes, did not change. This fits Chrome 158 (V8 15.8) compiling up to 6 000 statements (§6.4);
  - `ic.mjs`: the load site goes `P -> H` at the fifth shape, not `P -> N`, and its last entry is `X -> X`; the store site goes `P -> N`, as before. `H` is V8's HOMOMORPHIC state: "Many receiver types have been seen with the same handler" ✅[^v8-ic-states]. The six shapes of the script keep `x` in the same slot;
  - `osr.mjs`: OSR at offset 32 instead of 35; the urgency lines are cut by the pipe, as on W.
- **New output, same verdicts:** under `--trace-turbo-inlining`, each child of `feedback.mjs` and `inline.mjs` also printed `Begin compiling method isPathSeparator using Maglev` and the same for `normalizeString` (two functions of Node.js's `lib/path.js`), and feedback vectors print as `FeedbackVector[0]`.

**E7w timings (2026-12-03, 15:41 to 15:50).** The three timing scripts ran later the same day on the same build: Windows 11 x64, Electron 45.6.0 (V8 15.6.75.63) as Node, three runs each, every run started on its first try when a one-second CPU sample was below 20 % (start CPU 5.4 to 13.6 % for these 15 runs). `loops-bench.mjs` and `loops-var.mjs` ran three times as printed and three times as 14.1-mask copies; the tiers below are those of the mask copies, because the copies as printed decode V8 15.6's status bits wrongly ✅[^lab-windows-electron]. W (Node.js 24.22.1, 2026-12-02) ran on the same laptop, so its milliseconds compare; E7 (Electron 43.7.7) ran on macOS arm64, so only its ratios and verdicts compare.
- **`loops-bench.mjs`, B** (all TurboFan code): the index loop at 9.7 to 10.1 ms per round; `for…of` 1.26 to 1.29, `forEach` 5.13 to 5.65 and `reduce` 1.10 to 1.12 times the index loop, per run (from the range ends of the medians, as in the table below: 1.24 to 1.31, 4.93 to 5.89, 1.08 to 1.16); the copies as printed gave 1.29 to 1.37, 5.13 to 5.29 and 1.11 to 1.14 ✅[^lab-windows-electron]. That is W's x64 order (the index loop, `reduce`, `for…of`, `forEach`), with `forEach` at about 5 times against W 24.22.1's 3.58 to 3.62 per run, where E7's third run had `for…of` 0.96, `forEach` 2.70 to 2.72 and `reduce` 1.00 to 1.01. Verdict: differs from E7; against W, the same order and a higher `forEach` ratio.
- **`loops-bench.mjs`, A** (1 000 000 items): in all three mask-copy runs the index loop and `for…of` were TurboFan code at entry and `forEach` and `reduce` Sparkplug code, as on E7 (W 24.22.1: all four Sparkplug code). The index loop took 11.8 to 14.1 ms per round (W 20.6 to 21.3). `for…of` took 12.6 ms (0.98 times the index loop) in one run, and 87.0 and 181.1 ms (7.4 and 12.8 times) in the other two; the copies as printed gave 14.4, 82.3 and 186.6 ms (0.91, 7.0 and 18.1 times). So `for…of` was about as fast as the index loop, as on E7 (0.83 to 0.84 in its third run), in 2 of 6 runs. `forEach` and `reduce` took 160.6 to 176.5 ms per round, 11.4 to 14.9 times the index loop (W 24.22.1: 162.1 to 174.3 ms, 7.8 to 8.3 times) ✅[^lab-windows-electron]. The cause of the `for…of` spread was not examined. Verdict: the tiers as E7, the `for…of` result in 2 of 6 runs only.
- **`loops-var.mjs`:** the tiers at the end were E7's in every row of the three mask-copy runs: the index loop TurboFan code in all eight rows; `forEach` and `reduce` Sparkplug code at 1 000 000 items for `sum` and Ignition for `odd squares`, Maglev code at 100 000 items, TurboFan code at 10 000 and 100 items ✅[^lab-windows-electron]. Where all three were TurboFan code, `forEach` took 4.49 to 5.24 times the index loop for `sum` (one run 13.23, at 10 000 items: 128.3 ms) and 4.13 to 5.06 for `odd squares`, `reduce` 1.06 to 1.15 and 0.94 to 1.03 ✅[^lab-windows-electron]. E7, third run: `forEach` 2.71 to 3.16 and 4.75 to 6.30, `reduce` 1.00 to 1.01 and 1.26 to 1.43. W 24.22.1 in the same rows: `forEach` 2.89 to 3.82 and 1.58 to 1.71, `reduce` 0.94 to 1.12 and 1.11 to 1.21, with the index loop Sparkplug code at 1 000 000 items. At 100 000 items (Maglev code), `reduce` took 16.22 to 17.30 times the index loop for `sum` and 11.78 to 12.34 for `odd squares` (W 24.22.1: 13.70 to 13.90 and 11.90 to 12.31) ✅[^lab-windows-electron]. Verdict: the tiers as E7, other ratios (`forEach` higher for `sum`, `reduce` lower for `odd squares`); differs from W.
- **`warmup.mjs`:** `reduce` dropped after round 9 (115 to 117 ms) to 10 to 13 ms per round from round 10 in all three runs, E7's round (W 24.22.1: round 7). `forEach` dropped after round 1 (81 to 88 ms) to about 50 ms per round (46 to 57, one round of 62) from round 2 and had no later step, where E7 stepped down at round 10 (to 36 to 37 ms in its third run) and W 24.22.1 at round 7 (to about 42 ms). The index loop took 9 to 12 ms per round (one round of 18) ✅[^lab-windows-electron]. Verdict: `reduce` as E7; `forEach` differs from E7 and W.

**Timings on native x64 (W, E2n, E9c, E9n).** These are the timing cells that §6.4 leaves `not run` on E2 and E9. Three runs per build, the range of their medians ✅[^lab-windows]. The E7w row of the table below comes from the E7w timings above ✅[^lab-windows-electron].

`loops-bench.mjs`, B (1 000 items × 20 000 calls), each form against the index loop; all TurboFan code:

| Build | index loop, ms per round | `for…of` | `forEach` | `reduce` |
|---|---|---|---|---|
| E0, arm64 (first run, §4.2) | 10.5 | 1.15 | 1.84 | 0.81 |
| W 24.22.1 | 11.5 to 12.0 | 1.60 to 1.75 | 3.47 to 3.73 | 1.03 to 1.10 |
| W 22.23.4 | 16.6 to 17.1 | 1.12 to 1.20 | 2.45 to 2.61 | 0.84 to 0.90 |
| W 25.7.0 (14.1 masks) | 11.5 to 11.8 | 1.16 to 1.23 | 3.87 to 4.11 | 1.07 to 1.12 |
| E2n | 11.5 to 12.2 | 1.55 to 1.70 | 3.38 to 3.66 | 0.99 to 1.09 |
| E9c | 11.8 | 1.65 to 1.68 | 3.52 to 3.63 | 1.04 to 1.08 |
| E9n | 9.9 to 10.3 | 1.86 to 1.99 | 3.86 to 4.12 | 1.07 to 1.14 |
| E7w (Electron 45.6.0, V8 15.6; 14.1 masks; 2026-12-03) | 9.7 to 10.1 | 1.24 to 1.31 | 4.93 to 5.89 | 1.08 to 1.16 |

On x64 the order of B is: the index loop, then `reduce` (about 1.0 times the index loop), then `for…of`, then `forEach` (3.4 to 4.1 times; on E7w 4.9 to 5.9 times). On the arm64 baseline, `reduce` was faster than the index loop and `forEach` about 1.9 times. Only Node.js 22.23.4 kept `reduce` below the index loop on x64, and its index loop was the slowest. In A (1 000 000 items, all Sparkplug code) the order was the baseline's on every x64 build of this paragraph's title (E7w, where the index loop and `for…of` were TurboFan code at entry, is in the E7w timings above):
- W 24.22.1: index loop 20.6 to 21.3 ms; `for…of` 9.5 to 10.0 times, `forEach` 7.6 to 8.2 times, `reduce` 7.9 to 8.5 times the index loop (baseline 9.5, 7.1, 7.0).

`warmup.mjs`: on W 24.22.1, `forEach` (about 42 ms) and `reduce` (about 12 ms) settled from round 7, the baseline's round. The same on E2n, E9c and E9n. 22.23.4 settled from round 3, and 25.7.0 `reduce` from round 10, as E3 and E4 did.

`loops-var.mjs`, W 24.22.1 against the baseline line quoted in §4.2:
- 10 000 items: `forEach` 3.62 to 3.82 times and `reduce` 1.05 to 1.12 times the index loop (baseline 1.87 and 0.82);
- 100 000 items: `reduce` 13.7 to 13.9 times, in Maglev code as on the baseline (10.04);
- 1 000 000 items: `forEach` 7.39 to 7.55 times (6.59).

**The compute cost of pointer compression** (T-55): E9n against E9c, the same Node.js 24.22.3 and V8 13.6 with only pointer compression switched (in the build settings; the binaries also come from different GCC versions, found on 2026-12-03: below), on native x64 ✅[^lab-windows]:
- Faster with it on:
  - the index loop, by 13 to 16 % in `loops-bench.mjs` B (9.9 to 10.3 against 11.8 ms) and 20 to 25 % in A (16.3 to 16.6 against 20.8 to 21.6 ms);
  - A `for…of` (192.7 to 193.4 against 214.3 to 218.1 ms);
  - every `sum` row of `loops-var.mjs` (index loop 4.1 to 4.2 against 5.0 to 5.6 ms at 1 000 000 items, 10.1 to 10.4 against 12.3 ms at 100 000).
- Slower with it on: every `odd squares` row of `loops-var.mjs` (corrected on 2026-12-03: every row of the index loop and of `forEach`, but `reduce` only in the two rows where it is not TurboFan code):
  - index loop 20.4 to 21.5 against 13.6 to 14.6 ms at 10 000 and 100 000 items;
  - `forEach` 61.3 to 62.6 against 22.4 to 22.8 ms at 10 000 items;
  - `reduce` 46.2 to 48.5 against 42.0 to 43.9 ms at 1 000 000 items (Ignition code) and 184.6 to 190.1 against 167.9 to 175.8 ms at 100 000 (Maglev code), but not slower in the two rows where all three forms end as TurboFan code: 16.1 to 16.5 against 15.7 to 16.3 ms at 10 000 items, 18.9 to 19.2 against 18.1 to 18.7 ms at 100 (read again from this run's outputs on 2026-12-03) ✅[^lab-windows].

  Cause not examined in that run; examined on 2026-12-03 (tracker item T-152) in the paragraph after this list.
- `warmup.mjs` settled at the same round with and without it.

**Why the `odd squares` rows are slower (tracker item T-152, 2026-12-03): the 31-bit small-integer range and reused type feedback, not compression itself (confirmed).** E9c and E9n again, both V8 13.6.233.17-node.63, natively on Linux x64 in WSL 2 on Windows 11 x64, on the same Intel Core i7-10750H laptop; every run started on its first try when a two-second CPU sample was below 20 % ✅[^lab-t152]. Besides pointer compression, the two binaries differ in compiler (GCC 12.2.1 against 15.1.0) and in two more build settings, `v8_enable_external_code_space` and `v8_enable_31bit_smis_on_64bit_arch` ✅[^lab-t152]; the cases that run in V8's C++ runtime, where that matters, are in [problem-classes-javascript-engine.md](../performance/code-review/problem-classes-javascript-engine.md), Lookup notes. *Confirmed* here means the variants below made the gap appear and vanish as the explanation predicts.
- **Reproduced** (three runs per build, the range of their medians; `for` / `forEach` / `reduce` in ms) ✅[^lab-t152]:

| Row (tiers at the end: `for`, `forEach`, `reduce`) | E9c | E9n |
|---|---|---|
| 1 000 000 items × 5 calls (Sparkplug, Ignition, Ignition) | 7.0 to 7.7 / 38.9 to 44.5 / 42.6 to 50.9 | 13.1 to 14.9 / 45.3 to 52.7 / 47.4 to 55.9 |
| 100 000 × 200 (TurboFan, Maglev, Maglev) | 13.7 to 14.4 / 47.3 to 49.2 / 167.7 to 173.4 | 20.7 to 21.3 / 67.4 to 69.7 / 180.3 to 184.3 |
| 10 000 × 2 000 (TurboFan for all three) | 13.6 to 13.7 / 22.2 to 22.7 / 16.0 to 16.6 | 20.0 to 20.5 / 60.9 to 63.0 / 15.7 to 16.0 |
| 100 × 200 000 (TurboFan for all three) | 16.2 to 16.8 / 26.2 to 27.4 / 18.3 | 22.6 to 23.7 / 62.7 to 64.4 / 18.7 to 19.1 |

  The `sum` rows were faster on E9n, as on 2026-12-02 (index loop 4.1 to 4.2 against 5.3 to 5.6 ms at 1 000 000 items) ✅[^lab-t152].
- **The mechanism.**
  - E9n's small integers end at 2 ** 30 − 1 (1 073 741 823), E9c's at 2 ** 31 − 1 (§1.1). The items are `i % 100`, so in the first row (1 000 000 items) the sum `s` of the odd squares reaches 1 666 500 000: a small integer on E9c, a heap number on E9n (`%IsSmi` `true` and `false`) ✅[^lab-t152].
  - After five calls over that row, `%DebugPrint` of the feedback vectors shows `BinaryOp:Number` for the add in all three forms on E9n (slot #6 of the `for` function, slot #1 of the `forEach` and the `reduce` callback), and no slot with `BinaryOp:Number` on E9c ✅[^lab-t152].
  - `loops-var.mjs` runs every row with the same three functions, so the later rows, whose sums fit, keep that feedback (§2.3). TurboFan then compiles the add for doubles: the optimized code of the functions named `for` (`--print-opt-code-filter=for`, both workloads) holds 13 `vcvtlsi2sd` (integer to double) and 3 `vaddsd` (double add) instructions on E9n and none on E9c. `odd.mjs`, the lab's copy of the `odd squares` rows, logged 3 deoptimizations with reason `not a Smi` under `--trace-deopt` on E9n and none on E9c ✅[^lab-t152].
  - The `forEach` form lost most: `odd.mjs` ran 414 scavenges on E9n against 78 on E9c (`--trace-gc`) ✅[^lab-t152]. That the callback's write to the captured `s` allocates a new heap number for each odd item is our reading of those counts, not traced (analysis, ours).
- **Variants** (`odd.mjs`: the three functions and the timing of `loops-var.mjs`, with the item range, the rows and fresh functions as parameters; the 10 000-item row, `for` / `forEach` in ms, three runs per build) ✅[^lab-t152]:

| Variant | Largest sum of a call | E9c | E9n | Gap |
|---|---|---|---|---|
| as `loops-var.mjs` (items `i % 100`) | 1 666 500 000 | 13.0 to 14.1 / 21.9 to 23.0 | 20.0 to 20.5 / 61.3 to 62.4 | yes |
| items `i % 64` | 682 500 000, a small integer on both | 13.5 to 13.7 / 21.8 to 22.5 | 14.3 to 14.9 / 24.3 to 24.6 | mostly gone |
| items `i % 128` | 2 730 368 928, a heap number on both | 19.2 to 19.7 / 56.4 to 56.6 | 20.5 to 21.2 / 61.7 to 62.6 | mostly gone: E9c slows to near E9n |
| without the 1 000 000-item row | 166 650 000 | 13.7 to 13.9 / 22.2 to 22.9 | 14.2 to 14.4 / 24.4 to 25.1 | mostly gone |
| new functions for every row (an empty feedback vector per row) | 1 666 500 000 | 13.3 to 13.7 / 22.0 to 22.6 | 14.5 to 14.8 / 24.4 to 24.8 | mostly gone |

  In the first row, `i % 64` made E9n's index loop faster (6.4 to 6.7 against 7.2 to 7.5 ms), while with new functions per row it stayed slower (13.4 to 13.5 against 7.0 to 7.3 ms), because that row's own sum still passes 2 ** 30 − 1 ✅[^lab-t152].
- **Correction: `reduce`.** "Every `odd squares` row" (2026-12-02) does not hold for `reduce` in the two rows where all three forms end as TurboFan code: on 2026-12-03 it took 15.7 to 16.0 against 16.0 to 16.6 ms at 10 000 items and 18.7 to 19.1 against 18.3 ms at 100, as on 2026-12-02 (above) ✅[^lab-t152]. Why it shows no gap, though its callback's slot reads `BinaryOp:Number` too, was not examined.
- **Ruled out:** that pointer compression slows integer or array loops in general: the `sum` rows and the variants whose sums fit were equal or faster on E9n, apart from the small remainder below ✅[^lab-t152].
- **Not examined:** the remaining 2 to 13 % at 10 000 items in the variants without an overflow on E9n (`for` 14.2 to 14.9 against 13.3 to 13.9 ms, `forEach` 24.3 to 25.1 against 21.8 to 22.9 ms).

## Verification status

- **Measured** on 2026-11-26 with Node.js 24.22.1 (V8 13.6.233.17-node.58) in the image `node:24.22.1-alpine`, linux arm64 under Docker on an Apple M2, with `--network none`. Twenty-five scripts, all embedded above with their output. Build facts read from the same image on 2026-11-27: `process.arch` is `arm64`, `process.platform` is `linux`, and `process.config.variables` gives `v8_enable_pointer_compression: 0`, `v8_enable_sandbox: 0`, `v8_enable_maglev: 1` and `v8_enable_lite_mode: 0`. A result that depends on the word size or on the tiers (the small-integer range, bytes per value, tier-up) may differ on a build with other values, on x64, or on another V8 version: the matrix re-run of 2026-11-27 (next bullet) checked six such builds. A second reader re-ran the first seventeen on the same day: the sixteen that print no timing gave the quoted output exactly; `loops-bench.mjs` was run three more times (§4.2). The eight added in that review (`toobig.mjs`, `fv.mjs`, `inline-var.mjs`, `deoptloop-var.mjs`, `natural.mjs`, `bits-extra.mjs`, `loops-var.mjs`, `warmup.mjs`) are variations that test whether a conclusion holds for another function body or size; all but the two timing scripts (`loops-var.mjs`, `warmup.mjs`) repeated their output on a second run (`deoptloop-var.mjs` also on a default-flags variant, §3.3).
- **Matrix re-run on 2026-11-27** (§6.4, "Other builds and versions"): 25 scripts on five more builds, 125 script-and-build cells: 52 same, 69 differ, 1 could not run (`fv.mjs` in Electron 43), 3 not run (the timing scripts on emulated x64). 152 script runs in all: 110 non-timing runs (22 scripts once on each build) and 42 timing runs (3 scripts three times on each macOS build, plus 6 reruns alone); 16 of the timing runs, on V8 14.1 and 15.0, used the 14.1 status-bit masks. Plus 41 variant runs: the 14.1 masks on V8 14.1 and 15.0, `--turbofan` on emulated x64, the 2 ** 30 − 1 overflow check. Most differences come from three build facts: TurboFan off by default on emulated x64, Maglev off by default on V8 12.4, and the status bits moved on V8 14.1 and 15.0. Then E9 (Node.js 24.22.3 with pointer compression, emulated linux x64) and E2 again: the 22 scripts that print no timing once on each, with `--turbofan` for the 18 that read tiers or deoptimizations, plus the 2 ** 30 − 1 checks: 48 runs. E9 column: 16 same, 6 differ, 0 could not run, 3 not run (timing). All seven builds: 150 cells, 68 same, 75 differ, 1 could not run, 6 not run. Of the E7-only differences, one is settled as pointer compression (the small-integer range and the `smiOverflow` case), six as not pointer compression (`fv.mjs`, spread and `apply` of a variable, the `sort` comparator, Sparkplug at call 21, the doubled `Considering` lines, and the `--max-inlined-bytecode-size-small` default of 30), and the E7 timings are not settled by E9. Then E6 (Deno 2.9.8, V8 15.0) and E8 (Electron 38.8.6, V8 14.0) ran the scripts of those eight E7-only differences (narrowing table, §6.4): 7 non-timing runs on each, 8 timing runs on E6 and 6 on E8, plus `--no-baseline-batch-compilation` checks on five builds. Of the eight, four come with V8 15.0 (spread and `apply` of a variable, the `sort` comparator, the default of 30, the A timing), one was seen on three builds with V8 14.0 and 15.0 (`fv.mjs`), one is common to the two Electron builds (`reduce` about 1.0), one is specific to Electron 43.7.7 (the doubled `Considering` lines), and the Sparkplug call depends on batch compilation. Then E10 (Chrome 158.0.8127.89, V8 15.8, headless): 25 cells, 0 same, 10 differ (7 of them as page variants), 15 could not run (12 read a V8 trace, 1 `--v8-options`, 1 `%DebugPrint`, 1 a `--log-ic` file); 3 ran unchanged (`smi.mjs`, and `tiers.mjs` and `self.mjs` also with the 14.1 masks); the 7 page variants ran on E1 too and gave the baseline result; 158 E10 runs (with the efficiency-mode, batch-compilation and size checks and a seven-case status probe), 9 of them timing runs with the default flags and 9 with `--no-efficiency-mode`; a review added 27 timing runs (3 scripts, three runs each with the default flags, with `--no-efficiency-mode` and with `--disable-renderer-backgrounding`), 27 `natural.mjs` page runs of 18 subjects, 9 `tierup.mjs` runs, 3 visible-window runs of `loops-bench.mjs`, and a small probe (9 headless and 3 visible runs, §6.2). All builds: 175 cells, 68 same, 85 differ, 16 could not run, 6 not run. Still not run on 2026-11-29: Windows; native x64 hardware (E2 and E9 are emulated, and both default to `--no-turbofan` there) (both run with Node.js on 2026-12-02: next bullets and §6.5; Windows also with Chrome 158.0.8127.37 on 2026-12-02: §6.2, bullet "Chrome 158 on Windows 11 x64"); a pointer-compression build on arm64 other than Chrome and Electron; Firefox and Safari themselves, and this doc's own scripts on their engines (an engine-neutral cross-check of the rules on SpiderMonkey and JavaScriptCore, run on 2026-11-28, is in `v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md`); V8 versions outside 12.4 to 15.8; in a visible (not headless) Chrome window, every script except the small probe, `loops-bench.mjs`, `natural.mjs`, `tierup.mjs` and `warmup.mjs`; Chrome's Energy Saver turned on through its settings page or on battery power (only the seeded preference was run); phones. On 2026-11-28, Chrome 158 in a visible window: 121 runs, the probe five times in each of five modes (headless, front tab, hidden tab, minimized window, covered window), 9 hidden-tab runs with settle times of 0, 3 000 and 15 000 ms, 6 hidden-tab runs with `--disable-renderer-backgrounding` or `--no-efficiency-mode`, 6 runs of the 20-second hidden-tab variant (3 with the default flags, 3 with one of the two flags), `loops-bench.mjs` three times in a hidden tab and three in the front tab, and in the front tab `natural.mjs` (54 pages), `tierup.mjs` (12 pages) and `warmup.mjs` three times each (§6.2, §6.4).
- **Re-run on 2026-11-28, after a restart of the lab machine** (scope: every build except Chrome, from the scripts embedded in this doc; screen unlocked, one timing run at a time): 169 cells again, the 25 scripts on E0, E1, E3, E4, E7 and, without the timing scripts, E2 and E9 (with `--turbofan` and the 14.1 masks where §6.4 says so), plus the eight narrowing rows on E6 and E8. 168 of the 169 cells matched the quoted output or the matrix; one did not: `deoptframe.mjs` on E7 now reads `differs` (the last trace line has `code_invalidation: invalidated` on V8 15.0, seen on E6 too; §6.4). One narrowing cell was added: `callforms.js` on E6 needs a `package.json` for CommonJS, and its `direct` line printed `no`. The timing scripts (`loops-bench.mjs`, `loops-var.mjs`, `warmup.mjs`, three runs each; E6 and E8 `loops-bench.mjs` only) kept the order and ratios of §4.2 and §6.4, including `forEach` and `reduce` at 0.82 to 0.86 on V8 12.4. The first three E0 runs of `loops-bench.mjs` ran while the load logs of other runs on the machine read 27.09 to 29.32 and gave other ratios; two more, while those logs read 3.74 to 4.68, gave the quoted ones (corrected on 2026-11-28 from the saved outputs: was "above 30" and "about 4") ✅[^lab-matrix]. Chrome (E10) scope, the same day, from the scripts and page-variant lines of this doc, screen unlocked, one browser window at a time, timing runs one at a time: about 300 headless runs and 158 windowed runs (none refused for a locked screen, none marked invalid for the page's visibility), plus 32 runs of the narrowing scripts on E6 and E8; the `--dump-dom` method and the page runner in `--headless=new` mode printed the same lines for `tiers.mjs` and `smi.mjs`. 49 results re-run (the 10 E10 matrix cells, the seven-case status probe, 30 mode-specific Chrome results of §2.2, §3.8, §4.2, §6.2 and §6.4, and 8 narrowing rows): 43 matched. 6 did not: in default headless Chrome, efficiency mode came less often (`natural.mjs` 4, 6, 7, 3 and 8 of 18 subjects in Maglev code instead of 12, 10 and 5, the loop control reaching TurboFan in all five; `tierup.mjs` without TurboFan in 1 of 5 instead of 2 of 3; `loops-bench.mjs` in Maglev code in 0 of 3 instead of 1 of 3; `warmup.mjs` settled in 3 of 3 instead of 2 of 3), the quoted default `tierup.mjs` output ended `Ignition -> Maglev -> TurboFan` where no re-run passed Maglev (replaced by a re-run output), and the E6 and E8 `loops-bench.mjs` ranges were wider (ranges added; the conclusions stand). New on this re-run: two front-tab probe runs under heavy load kept a TurboFan compile pending to the end (52.4 and 59.0 ms). The seven-case status probe was only described; its script is now in §6.4. Not part of this re-run: the probe with the screen locked (§6.2), which needs a locked screen. Tracker item T-60, run the same day: a hidden tab shown again (5 runs), a dedicated worker (10) and a shared worker (6), V8's `--battery-saver-mode` (3) and Chrome's Energy Saver preference (3, plus 2 with it off), and the hidden-tab slowdown (3 runs with `--no-efficiency-mode`, 1 with a 15-second settle time) (§6.2).
- **Run of 2026-11-28, evening** (tracker item T-60, the remaining Chrome background-tab cases; Chrome 158.0.8127.89 on macOS 26.1 arm64, screen unlocked, one browser window at a time, the one-minute load average logged at the start of every run): 45 counted runs, all valid; 1 more was marked invalid by the runner (the page had no focus) and repeated; none was refused for a locked screen; 15 smoke runs while the modes were built and 2 runs started at a lowered process priority (nice 5) were not counted. A front tab hidden 5 s after its script started (`front-then-hidden.js`, 5 runs); a visible window without the focus and its focused comparison (the probe, 5 runs each); the smaller hidden-tab slowdown with `--disable-renderer-backgrounding` (`tier-long.js` 3 runs hidden and `tier-long-1s.js` 3 runs visible; the 20-second variant 3 runs in each of six cases, `probe20-gap.js` 3 runs, one default hidden-tab run read with `ps`); one front-tab and one hidden-tab run of the probe after the runner change, which gave the known results (TurboFan code, 23.8 ms; Maglev code, 47.9 ms). Result: the spacing of the timer tasks, not the hiding, causes that slowdown (§6.2). Not run: battery power (the machine was on AC power), other operating systems, phones; readings of the CPU core or clock (they need root). A second agent re-ran these cases on 2026-11-28 (night) and 2026-11-29 (morning): on the night of 2026-11-28 the macOS screen stayed locked for the 20 minutes it tried (the runner refused, nothing was run); on the morning of 2026-11-29 it ran 18 windowed runs, all valid, none refused (front tab hidden later 3, window without the focus 3 and focused 3, hidden tab with the flag 3, with the flag and `--disable-background-timer-throttling` 3, visible tab with the 1 000 ms wait 3): the tiers and the order held in every case, and the ratios differed a little (front tab hidden later 1.8 to 1.95 against 2.0 to 3.4; the hidden tab with the flag 2.00 to 2.03 against 1.75 to 1.90; the visible tab with the wait 1.65 to 1.87 against 1.80 to 2.01), so those bullets state both sets. The probe scripts were re-extracted from the doc's blocks and match the first run's files; the seven source entries were re-read at tag 158.0.8127.89, the quotes and defaults held, and the line numbers of `platform_thread_apple.mm` were corrected (309 to 311), those of two long files could not be counted again.
- **Headless Chromium on Linux, run of 2026-11-28, evening** (tracker item T-60, case 5a): Chromium 155.0.8059.39 (V8 15.5.35.20, pointer compression on) from Alpine Linux 3.24 in a container on linux arm64, `--headless=new --no-sandbox`, each run through the lab lock (load 2.23 to 2.65): one status-bit and small-integer check, then the probe of §6.2 thirteen times (five with the default flags, five with `--disable-renderer-backgrounding`, three with `--no-efficiency-mode`): TurboFan code in 4 of 5 default runs and in every flagged run (§6.2). Not run on Linux: a desktop with a visible or hidden tab; `natural.mjs` and the other scripts. A second agent re-ran this case on 2026-11-28 (night): 8 runs with its own page builder written from the method text (5 default, 3 with `--disable-renderer-backgrounding`), the tiers held (2 of 5 default runs stayed Maglev code against 1 of 5 in the first set; all 3 flagged runs reached TurboFan code), and the builder was added to the doc because the method text alone did not give it.
- **Third run (2026-11-28, evening, quiet machine)** (the timing scripts only, with the commands of the re-run; one run at a time, each started below a one-minute load average of 3.0; no other lab job; screen unlocked; one browser window at a time; method in "How to read the timings", §4.2): 120 runs for this doc, three per script and environment (`loops-bench.mjs` on E0, E1, E3, E4, E6, E7, E8, its page variant on E1, `loops-var.mjs` and `warmup.mjs` on E0, E1, E3, E4, E7, the three page variants in headless Chrome 158 with the default flags, `--disable-renderer-backgrounding` and `--no-efficiency-mode`, the probe headless in two ways and in a window in eight modes, `loops-bench.mjs` in a front and a hidden tab, `warmup.mjs` in a front tab); 120 completed with exit code 0, none marked invalid; one-minute load average at their starts 1.49 to 2.98, median 1.99 (three runs waited 10 to 40 s for it to drop below 3.0). 66 timing places (table cells, sentences and bullets of §4.2, §6.1, §6.2 and §6.4) now carry three runs. The page variant of `loops-bench.mjs` on E1 has no place in this doc (the doc states only that the page variants gave the baseline result there); its values are not written here. The third run's value lies outside the range of both earlier runs in these places: §4.2 baseline table, A index loop 14.4 ms, A `forEach` 97.8 ms, A `reduce` 95.3 to 95.5 ms, B `for…of` 12.0 ms (all just below); §4.2 Chrome 158 with `--disable-renderer-backgrounding`, A `for…of` 9.34, `forEach` 7.22 and 7.50, `reduce` 6.89 and 6.96; front tab of a visible window, B `for…of` 0.95, `forEach` 2.64, the index loop 13.1 to 13.2 ms in B, A `forEach` 6.70 and `reduce` 6.25, and A `for…of` 7.87 (between the two values seen before, about 0.9 and about 9); hidden tab, A `forEach` 4.25, B `forEach` 2.32 to 2.34, B `reduce` 3.95 to 3.97, the index loop 24.5 ms; default headless, the index loop of the Maglev run 24.5 ms (25.0 and 26.0 before); `loops-var.mjs` on E0, `forEach` 1.84 (sum, 1e4), 1.74 and 1.75 (sum, 100), `reduce` 9.75 (sum, 1e5), 0.80 (sum, 1e4), 8.82 (odd squares, 1e5), 1.41 (odd squares, 1e4); in Chrome, `forEach` for odd squares 6.26 to 6.32 with either flag and 4.64 with `--no-efficiency-mode`, `reduce` for odd squares 0.91 to 0.93 with either flag and 0.77 with `--no-efficiency-mode`, and `reduce` 4.23 and 4.26 in the default runs that stayed Maglev code; §6.4, E4 B `for…of` 0.97 and 0.98, `forEach` 2.96 and 3.00, `reduce` 0.84 and 0.85; `warmup.mjs`, the first round of `for` 12 ms on E0, single settled rounds above the earlier ones (E0 `forEach` 29 and 37, E3 24 and `reduce` 12, E4 44, E7 43 and 44 and `reduce` 26), `forEach` 35 ms from round 10 in headless Chrome and in a visible window and `reduce` 13 ms in a visible window, the unsettled default run's first `forEach` round 73 ms; the probe, a hidden tab with a settle time of 0 ms 39.8 ms, a hidden tab with `--disable-renderer-backgrounding` 31.0 ms (twice) and with `--no-efficiency-mode` 30.9 ms, flagged headless 27.3 ms. Where the first run printed no figure, the third run lay outside the re-run's range in: E1 A `for…of` 9.38 to 9.45, `forEach` 6.58 to 6.72, `reduce` 6.43 to 6.62, B `for…of` 1.20, the index loop 14.4 to 14.8 ms in A and 10.1 ms in B; E3 A `forEach` 6.76, `reduce` 6.50 to 6.74, B `forEach` 1.83 to 1.84, `reduce` 0.86; E4 A `for…of` 8.69 to 8.96; E7 the index loop 13.3 to 13.4 ms in B; Chrome with `--no-efficiency-mode`, A `forEach` 7.50 to 7.60, `reduce` 7.08 and 7.10, the index loop 13.4 ms; default headless A `forEach` 7.52; `warmup.mjs` in headless Chrome, the first five rounds 60 to 62 ms (`forEach`) and 93 to 96 ms (`reduce`). No order of the forms changed. One tier differs from a description of the first run: in the default headless `loops-bench.mjs` run that stayed in Maglev code, `forEach` and `reduce` were Sparkplug code in A (as in a hidden tab), where the first run's such run is described as Maglev code in A too ✅[^lab-matrix].
- **Run of 2026-11-29, morning** (tracker item T-60, the last case: a page reached by a navigation; Chrome 158.0.8127.89 on macOS 26.1 arm64, screen unlocked, one browser window at a time, each run inside the lab lock, the load read just before it, 2.18 to 6.82): 54 counted runs, all valid, 8 more marked invalid (no focus) and repeated, none refused for a locked screen, plus one smoke run and one front-tab and one hidden-tab run after the runner change, which gave the known results (TurboFan code, 24.8 ms; Maglev code, 47.8 ms). The probe five times each without navigation, after `location.replace()`, after `location.href =` and with no waiting page; then three runs each of ten one-change cases, and four runs read with `ps` every 0.1 s. Result: the inline script of a page reached by a same-site navigation ran as Maglev code in the focused front tab (§6.2). Then the control for the hidden-mode results: 18 more runs, all valid (the probe started from a timer in a tab behind another tab with 0, 3 000 and 10 000 ms, in a minimized and a covered window with 3 000 ms, and after `location.replace()` in the front tab with 3 000 ms): Maglev code in 15 of 15 hidden runs, TurboFan code in 3 of 3 front-tab runs, so the hidden-tab conclusions stand; the screen-locked runs do not separate the lock from the navigation (§6.2). Not examined: which Chromium signal does it, and whether the renderer process changes. A second agent re-ran the navigation cases on 2026-11-29 (morning, load 1.75 to 3.06): 20 valid runs (the control 3, `focused-nav --nav=replace` 5, `direct` 3, `focused-nav` with the probe from a 3 000 ms timer 3, hidden tab with the probe from a timer of 0 and of 3 000 ms 3 each; 1 more marked invalid for no focus and repeated, none refused): TurboFan code in the control, `direct` and the delayed probe after the navigation, Maglev code in both hidden-tab timer cases (6 of 6), and Maglev code after `location.replace()` in 4 of 5 runs, not 5 of 5, so the bullet states both sets and says Maglev code in 9 of 10; it also added two pointer clauses to §6.2 (the hidden-tab summary and the 20-second probe's first lines), gave the bullet its build and operating system, and added to the screen-locked bullet that the runner refuses to run on a locked screen.
- **Read only:** the V8 source at tag 13.6.233.17 (`runtime.h`, `runtime-test.cc`, `deoptimize-reason.h`, `bailout-reason.h`, `tiering-manager.cc`, `ic.cc`, `shared-function-info.h`, `js-inlining-heuristic.cc`, `escape-analysis.h`), v8.dev posts and docs, the Node.js 24.0.0 release notes, and three Rank 6 sources that record the old beliefs (§6.1). The V8 source files were re-read at tag 13.6.233.17 in the review.
- **Not checked:** call-site IC states (`--log-ic` logs no call sites here); whether a polymorphic (`P`) site is slower than a monomorphic one (not timed here); Maglev inlining; the bit `MarkedForDeoptimization`; functions larger than a few hundred bytes of bytecode with the features of §3.8; TurboFan OSR from a loop that did not first enter Maglev; Turboshaft's own phases (there is no trace of them in the scripts above); the speed of `await`; the effect of `eval` on surrounding variables; a pointer-compression build on arm64 other than Chrome and Electron (see the matrix bullet; Windows and native x64 with Node.js: §6.5); on Windows, the per-phase split of the five trace scripts whose trace order a pipe loses (§6.5); in Chrome, everything the 15 scripts that read V8's own output show; in a visible Chrome window, every script except the small probe of §6.2, `loops-bench.mjs`, `natural.mjs`, `tierup.mjs` and `warmup.mjs`; Chrome on Windows as of 2026-11-29 (run on 2026-12-02: §6.2, bullet "Chrome 158 on Windows 11 x64") and on a Linux desktop with real tabs (headless Chromium 155 on Linux arm64: §6.2), Chrome's Energy Saver on battery power or set through its settings page, and phones; why a hidden tab slows from its fourth task on (§6.2; on macOS, while on Windows on 2026-12-02 the later batches of a hidden tab did not slow: §6.2); why a hidden tab kept Maglev code past the delay that V8's source describes (§6.4).
- **Windows x64 and native Linux x64, run of 2026-12-02** (tracker items T-53, Node.js part, and T-55; §6.5): the 25 scripts on Windows 11 x64 with Node.js 22.23.4, 24.22.1 and 25.7.0 (the twelve 14.1-mask copies also on 25.7.0), as printed and as Windows copies, the 15 that re-run themselves also with the output preload; the three timing scripts three times on each Windows version and on E2n, E9c and E9n (native Linux x64 in WSL 2): 45 timing runs for this doc; machine, start criterion and CPU load in §6.5. Column W on 24.22.1: 17 same (`warmup.mjs` among them), 1 differs (x64 frame sizes), 5 cannot be read (trace order in a pipe), 2 timing scripts with other ratios (`loops-bench.mjs`, `loops-var.mjs`); on 22.23.4 and 25.7.0, apart from the same x64 frame sizes and x64 timing ratios, every readable cell gave E3's or E4's result. Sources read for the trace-order cause: V8's `platform-win32.cc` at 13.6.233.17, Node.js's `src/node.cc` at v24.22.1, and Microsoft's C runtime pages on stream I/O, `fopen` and text mode. Not run here: Chrome on Windows (tracker item T-53, another run; run on 2026-12-02 with Chrome 158.0.8127.37: §6.2, bullet "Chrome 158 on Windows 11 x64"), arm64 Windows.
- **Electron 45.6.0 natively on Windows x64 (E7w), run of 2026-12-03** (tracker item T-53, Electron part; §6.5): the npm package `electron@45.6.0` (not Authenticode-signed) as Node on Windows 11 x64 with Smart App Control off: the 22 scripts that print no timing once each, the ten 14.1-mask copies of those scripts, `flags.mjs` with the output preload, `smi30.js`, and the child of `callforms.js` alone to read its `into` names. Against E7: 16 as E7, 2 unreadable as on W (trace order), 4 differ (`flags.mjs`, `toobig.mjs`, `ic.mjs`, `osr.mjs`). Source read for the `H` state: V8's `globals.h` and `ic.cc` on the main branch. The three timing scripts, not run in that pass because other jobs shared the machine, ran later that day (15:41 to 15:50): three runs each, `loops-bench.mjs` and `loops-var.mjs` also as 14.1-mask copies, every run started below 20 % CPU (start CPU 5.4 to 13.6 %). `loops-bench.mjs` and `loops-var.mjs` differ from E7 (x64 ratios; the tiers as E7); `warmup.mjs` settles `reduce` at E7's round 10, but `forEach` has no step at round 10. Not run here: arm64 Windows.
- **Portable scripts, run of 2026-12-03** (tracker item T-151; §6.5): the 19 scripts changed that day, once each as printed, natively on Windows 11 x64 with Node.js 24.22.1 and in `node:24.22.1-alpine` on linux/amd64, plus their earlier text in the same image. In the image: 19 of 19 as their earlier text, 18 as the baseline, 1 differs (x64 frame sizes). On Windows: 11 as the baseline, 3 differ (opt id, frame sizes, the `none` step), 5 unreadable as on 2026-12-02 (trace order). Not run here: Node.js 22.23.4 and 25.7.0, macOS, the scripts not changed.
- **Why the `odd squares` rows are slower, run of 2026-12-03** (tracker item T-152; §6.5): E9c and E9n natively in WSL 2 on the laptop of the 2026-12-02 run: `loops-var.mjs` three times per build; `odd.mjs` with five variants (item range, rows, fresh functions) three times per build; `odd-feedback.mjs` (`%DebugPrint` of the feedback vectors), `--print-opt-code`, `--trace-deopt` and `--trace-gc` once per build; every run started on its first try below 20 % CPU. Every figure in the §6.5 paragraph was re-derived from the saved outputs by a script before writing, and the `reduce` values of 2026-12-02 were read again from that run's outputs. Results: the 31-bit small-integer range with reused feedback confirmed as the cause; the 2026-12-02 statement "every `odd squares` row" corrected for `reduce`. Not examined: why `reduce` shows no gap in the TurboFan rows, and the 2 to 13 % left without an overflow. The C++ cases of the same task are recorded in the engine catalog (`../performance/code-review/problem-classes-javascript-engine.md`).
- **Chrome on Windows, second run of 2026-12-03** (tracker item T-153; §6.2, bullet "Chrome 158 on Windows 11 x64, second run"): Chrome 158.0.8127.89 (V8 15.8.62.31) on the laptop of the 2026-12-02 run, each run started below 15 % whole-machine CPU use: the 12 runs of 2026-12-02 that had started at 15 % or more (the same tier in 12 of 12), and 50 runs of the navigation case in a focused front tab, a hidden tab shown again and a dedicated and a shared worker; 62 runs, all valid, none refused or repeated, plus 29 smoke tries not counted. The 19 navigated timing runs were judged by a changed rule (the probe page's focus at its first script recorded, not required) and re-checked against it from their raw events. Not run: the list at the end of that bullet.
- **Chrome on Windows, third run of 2026-12-03, evening** (tracker item T-189; §6.2, bullet "Chrome 158 on Windows 11 x64, third run"): Chrome 158.0.8127.89 (V8 15.8.62.31) on the same laptop, 22:18 to 22:38 local time, each run started once Get-Counter read below 20 % for the whole machine and below 15 % for chrome.exe and `os.cpus()` below 15 %: 30 runs of `tier-long.js` and `tier-long-paced.js` with V8's efficiency mode, the renderer's priority class, EcoQoS and the batch spacing changed one at a time, and 33 runs of the navigation case's remaining checks (0 and 10 000 ms timers, another origin, another site, the 20-second variant, a dedicated and a shared worker after `location.replace()` in a hidden and a focused front tab); 63 runs, all valid on the first try, plus 24 smoke tries not counted. Every figure of that bullet was computed by `analyze-t189.mjs` from the batch's `runs.jsonl` (output `analysis-t189.txt`, committed with the records). Not run: the list at the end of that bullet.
- Verified: 460 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [src/runtime/runtime.h at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/runtime/runtime.h) — V8 project, 2025. Rank 1. Backs: §4.1, §5.1 (the status bits). [^runtime-h]
- [src/runtime/runtime-test.cc at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/runtime/runtime-test.cc) — V8 project, 2025. Rank 1. Backs: §4.1, §5.1 (when each bit is set, `%NeverOptimizeFunction`). [^runtime-test]
- [src/deoptimizer/deoptimize-reason.h at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/deoptimizer/deoptimize-reason.h) — V8 project, 2025. Rank 1. Backs: §3.2 (reason strings). [^deopt-reason]
- [src/codegen/bailout-reason.h at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/codegen/bailout-reason.h) — V8 project, 2025. Rank 1. Backs: §3.3, §3.8 (reasons not to optimize). [^bailout-reason]
- [src/execution/tiering-manager.cc at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/execution/tiering-manager.cc) — V8 project, 2025. Rank 1. Backs: §2.2, §2.3, §3.3, §3.4, §5.4 (budgets, Sparkplug batching, OSR urgency, no deopt counter). [^tiering]
- [src/ic/ic.cc at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/ic/ic.cc) — V8 project, 2025. Rank 1. Backs: §3.1 (state marks, megamorphic limit). [^ic-cc]
- [V8 source: src/common/globals.h and src/ic/ic.cc on the main branch](https://github.com/v8/v8/blob/main/src/common/globals.h) — V8 project, living, read 2026-12-03. Rank 1. Backs: the `H` state of the 2026-12-03 Electron 45.6.0 run (`InlineCacheState::HOMOMORPHIC`, "Many receiver types have been seen with the same handler"; `IC::TransitionMarkFromState` in `src/ic/ic.cc` logs it as `H`); the V8 15.6 tag itself was not read. [^v8-ic-states]
- [src/objects/shared-function-info.h at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/objects/shared-function-info.h) — V8 project, 2025. Rank 1. Backs: §3.5 (`Inlineability`, reason 5). [^sfi-h]
- [src/compiler/js-inlining-heuristic.cc at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/compiler/js-inlining-heuristic.cc) — V8 project, 2025. Rank 1. Backs: §2.3, §3.5 (small functions, cumulative budget, trace strings). [^inl-heur]
- [src/compiler/escape-analysis.h at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/compiler/escape-analysis.h) — V8 project, 2025. Rank 1. Backs: §3.6. [^escape-h]
- [Ignition](https://v8.dev/docs/ignition) — V8 team, living. Rank 1. Backs: §2.2. [^ignition-docs]
- [Node.js 24.0.0 release notes](https://nodejs.org/en/blog/release/v24.0.0) — Node.js project, 2025. Rank 1. Backs: §5.3 (V8 13.6). [^node24]
- [src/execution/isolate.h at 15.8.62.31](https://github.com/v8/v8/blob/15.8.62.31/src/execution/isolate.h) — V8 project, 2026. Rank 1. Backs: §6.4 (`EfficiencyModeEnabled()`). [^v8-isolate-158]
- [src/execution/tiering-manager.cc at 15.8.62.31](https://github.com/v8/v8/blob/15.8.62.31/src/execution/tiering-manager.cc) — V8 project, 2026. Rank 1. Backs: §6.4 (the TurboFan delay and synchronous compiles in efficiency mode), §6.2 (no TurboFan in battery saver mode; the TurboFan delay, in the third Windows run). [^v8-tiering-158]
- [src/flags/flag-definitions.h at 15.8.62.31](https://github.com/v8/v8/blob/15.8.62.31/src/flags/flag-definitions.h) — V8 project, 2026. Rank 1. Backs: §6.4 (efficiency-mode flag defaults). [^v8-flags-158]
- [content/renderer/render_thread_impl.cc on main](https://chromium.googlesource.com/chromium/src/+/main/content/renderer/render_thread_impl.cc) — Chromium project, read 2026-11-28 (the `main` branch, not Chrome 158). Rank 1. Backs: §6.4 (isolate priority when the renderer is hidden or visible), §6.2 (battery saver passed to every isolate). [^cr-render-thread]
- [content/public/common/content_switches.cc on main](https://chromium.googlesource.com/chromium/src/+/main/content/public/common/content_switches.cc) — Chromium project, read 2026-11-28 (the `main` branch, not Chrome 158). Rank 1. Backs: §6.4 (`--disable-renderer-backgrounding`). [^cr-switches]
- [chrome/browser/performance_manager/user_tuning/battery_saver_mode_manager.cc on main](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/performance_manager/user_tuning/battery_saver_mode_manager.cc) — Chromium project, read 2026-11-28 (the `main` branch, not Chrome 158). Rank 1. Backs: §6.2 (Energy Saver states, `--force-device-has-battery`, `SetBatterySaverMode` for renderers). [^cr-bsm-manager]
- [components/performance_manager/public/user_tuning/prefs.h on main](https://chromium.googlesource.com/chromium/src/+/main/components/performance_manager/public/user_tuning/prefs.h) — Chromium project, read 2026-11-28 (the `main` branch, not Chrome 158). Rank 1. Backs: §6.2 (the preference key and `BatterySaverModeState` values). [^cr-tuning-prefs]
- [components/performance_manager/user_tuning/prefs.cc on main](https://chromium.googlesource.com/chromium/src/+/main/components/performance_manager/user_tuning/prefs.cc) — Chromium project, read 2026-11-28 (the `main` branch, not Chrome 158). Rank 1. Backs: §6.2 (a Local State preference, default `kEnabledBelowThreshold`). [^cr-tuning-prefs-cc]
- [base/process/process_mac.cc on main](https://chromium.googlesource.com/chromium/src/+/main/base/process/process_mac.cc) — Chromium project, read 2026-11-28 (the `main` branch, not Chrome 158). Rank 1. Backs: §6.2, §6.4 (what each process priority means on macOS). [^cr-process-mac]
- [content/browser/renderer_host/render_process_host_impl.cc on main](https://chromium.googlesource.com/chromium/src/+/main/content/browser/renderer_host/render_process_host_impl.cc) — Chromium project, read 2026-11-28 (the `main` branch, not Chrome 158). Rank 1. Backs: §6.2, §6.4 (`--disable-renderer-backgrounding` keeps the process visible). [^cr-rphi]
- [base/process/process_mac.cc at 158.0.8127.89](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.89/base/process/process_mac.cc) — Chromium project, tag 158.0.8127.89 (the measured Chrome), read 2026-11-28. Rank 1. Backs: §6.2 (lines 70 to 77: the suppression policy sets `lowpri_cpu` and `LATENCY_QOS_TIER_5`; line 191: `kBestEffort` sets `TASK_BACKGROUND_APPLICATION` with suppression on). [^cr-process-mac-158]
- [content/public/common/content_switches.cc at 158.0.8127.89](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.89/content/public/common/content_switches.cc) — Chromium project, tag 158.0.8127.89 (the measured Chrome), read 2026-11-28. Rank 1. Backs: §6.2 (lines 236 to 243: what `--disable-renderer-backgrounding` keeps). [^cr-switches-158]
- [content/browser/renderer_host/render_process_host_impl.cc at 158.0.8127.89](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.89/content/browser/renderer_host/render_process_host_impl.cc) — Chromium project, tag 158.0.8127.89 (the measured Chrome), read 2026-11-28. Rank 1. Backs: §6.2 (lines 1449 to 1459: `ComputeAppliedPriority` forces `visible` under the switch; lines 1285 to 1287: `kUserVisibleProcessPriority` off by default; a second reader confirmed the code and the defaults on 2026-11-28, and the line numbers were then checked against the file at this tag). [^cr-rphi-158]
- [content/public/common/content_features.cc at 158.0.8127.89](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.89/content/public/common/content_features.cc) — Chromium project, tag 158.0.8127.89 (the measured Chrome), read 2026-11-28. Rank 1. Backs: §6.2 (lines 1010 to 1013: `kRestrictThreadPoolInBackground` off by default; a second reader confirmed the code and the default on 2026-11-28, and the line numbers were then checked against the file at this tag). [^cr-features-158]
- [base/task/task_features.cc at 158.0.8127.89](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.89/base/task/task_features.cc) — Chromium project, tag 158.0.8127.89 (the measured Chrome), read 2026-11-28. Rank 1. Backs: §6.2 (lines 43 and 45: `kAlignWakeUps` and `kTimerSlackMac` off by default). [^cr-task-features-158]
- [third_party/blink/renderer/platform/scheduler/main_thread/main_thread_scheduler_impl.cc at 158.0.8127.89](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.89/third_party/blink/renderer/platform/scheduler/main_thread/main_thread_scheduler_impl.cc) — Chromium project, tag 158.0.8127.89 (the measured Chrome), read 2026-11-28. Rank 1. Backs: §6.2 (lines 433 to 445: the main thread raised to `kPresentation`, with no visibility condition). [^blink-mts-158]
- [base/threading/platform_thread_apple.mm at 158.0.8127.89](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.89/base/threading/platform_thread_apple.mm) — Chromium project, tag 158.0.8127.89 (the measured Chrome), read 2026-11-28. Rank 1. Backs: §6.2 (lines 309 to 311, `ThreadTypeToQoSClass`: `kPresentation` maps to `QOS_CLASS_USER_INTERACTIVE`; a second reader on 2026-11-28 found these lines at 309 to 311, not 313 to 315 as first written). [^cr-thread-apple-158]
- [src/base/platform/platform-win32.cc at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/base/platform/platform-win32.cc) — V8 project, 2025. Rank 1. Backs: §6.5 (`OS::VPrint` and `VPrintHelper` print with `vfprintf` to `stdout` when it is a console, pipe or file). [^v8-win32]
- [src/node.cc at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node.cc) — Node.js project, 2026. Rank 1. Backs: §6.5 (`PlatformInit` sets `stdout` and `stderr` unbuffered only under `__POSIX__`). [^node-cc]
- [Stream I/O](https://learn.microsoft.com/en-us/cpp/c-runtime-library/stream-i-o) — Microsoft, living. Rank 1. Backs: §6.5 (4 KB stream buffers; `stdout` flushed when full, or after each call to a character device). [^ms-stream-io]
- [fopen, _wfopen](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/fopen-wfopen) — Microsoft, living. Rank 1. Backs: §6.5 (text mode turns LF into CR-LF on output). [^ms-fopen]
- [Text and Binary Mode File I/O](https://learn.microsoft.com/en-us/cpp/c-runtime-library/text-and-binary-mode-file-i-o) — Microsoft, living. Rank 1. Backs: §6.5 (`stdout` opens in text mode by default). [^ms-text-mode]
- [URL | Node.js v24.23.0 Documentation](https://nodejs.org/docs/latest-v24.x/api/url.html) — Node.js project, v24.23.0 docs, read 2026-12-03. Rank 1. Backs: §6.5 (`url.fileURLToPath()` returns a valid absolute path on every platform: `C:\path\` on Windows for `file:///C:/path/`, where `new URL('file:///C:/path/').pathname` gives `/C:/path/`). [^node-url]
- [OS | Node.js v24.23.0 Documentation](https://nodejs.org/docs/latest-v24.x/api/os.html) — Node.js project, v24.23.0 docs, read 2026-12-03. Rank 1. Backs: §6.5 (`os.tmpdir()`: `TEMP`, then `TMP` on Windows; `TMPDIR`, `TMP`, then `TEMP` elsewhere, else `/tmp`). [^node-os]
- [base/process/process_win.cc at 158.0.8127.37](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.37/base/process/process_win.cc) — Chromium project, tag 158.0.8127.37 (the Chrome measured on Windows), read 2026-12-02. Rank 1. Backs: §6.2 (line 41: `kUseEcoQoSForBackgroundProcess` on by default; lines 316 to 326: EcoQoS unset for `kUserBlocking`, enabled for every other priority; lines 328 to 343: `IDLE_PRIORITY_CLASS` for `kBestEffort`, `NORMAL_PRIORITY_CLASS` for `kUserVisible` and for `kUserBlocking` unless `kUserBlockingAboveNormalPriority` is on). [^cr-process-win-158-37]
- [base/features.cc at 158.0.8127.37](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.37/base/features.cc) — Chromium project, tag 158.0.8127.37, read 2026-12-02. Rank 1. Backs: §6.2 (lines 219 to 222: `kUserBlockingAboveNormalPriority`, Windows only, off by default). [^cr-base-features-158-37]
- [content/browser/renderer_host/render_process_host_impl.cc at 158.0.8127.37](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.37/content/browser/renderer_host/render_process_host_impl.cc) — Chromium project, tag 158.0.8127.37, read 2026-12-02. Rank 1. Backs: §6.2 (lines 1284 to 1287: `kUserVisibleProcessPriority` off by default; lines 1450 to 1464: `ComputeAppliedPriority` keeps the process visible under `--disable-renderer-backgrounding`; lines 6112 to 6117: `kUserVisible` sent as `kUserBlocking` while that feature is off). [^cr-rphi-158-37]
- [ui/aura/native_window_occlusion_tracker_win.cc at 158.0.8127.37](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.37/ui/aura/native_window_occlusion_tracker_win.cc) — Chromium project, tag 158.0.8127.37, read 2026-12-02. Rank 1. Backs: §6.2 (lines 224 to 227: with the screen locked or the display off a window is marked occluded; lines 244 to 262 and 264 to 281: the session-lock and display-state handlers; lines 679 to 756: occlusion computed from every top-level window in z-order; lines 561 to 568: a z-order-only change raises no location-change event). [^cr-occl-win-158-37]
- [Quality of Service](https://learn.microsoft.com/en-us/windows/win32/procthread/quality-of-service) — Microsoft, living. Rank 1. Backs: §6.2 (EcoQoS: the most efficient CPU frequency and efficient cores, Windows 11). [^ms-qos]
- [Scheduling Priorities](https://learn.microsoft.com/en-us/windows/win32/procthread/scheduling-priorities) — Microsoft, living. Rank 1. Backs: §6.2 (base priority 4 for a normal thread of an `IDLE_PRIORITY_CLASS` process, 8 in `NORMAL_PRIORITY_CLASS`; the highest-priority ready thread runs first). [^ms-sched-prio]
- [SetThreadExecutionState function (winbase.h)](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-setthreadexecutionstate) — Microsoft, living. Rank 1. Backs: §6.2 (the Windows runner keeps the display on and the system awake). [^ms-ste]
- [WTSINFOEX_LEVEL1_W (wtsapi32.h)](https://learn.microsoft.com/en-us/windows/win32/api/wtsapi32/ns-wtsapi32-wtsinfoex_level1_w) — Microsoft, living. Rank 1. Backs: §6.2 (`SessionFlags`: 0 locked, 1 unlocked, read by the Windows runner's screen check). [^ms-wtsinfoex]
- [Maglev - V8’s Fastest Optimizing JIT](https://v8.dev/blog/maglev) — V8 team, 2023. Rank 4. Backs: Summary, §2.2, §2.3, §3.2, §6.3. [^maglev]
- [Sparkplug — a non-optimizing JavaScript compiler](https://v8.dev/blog/sparkplug) — V8 team, 2021. Rank 4. Backs: §2.2, §5.4. [^sparkplug]
- [Firing up the Ignition interpreter](https://v8.dev/blog/ignition-interpreter) — V8 team, 2016. Rank 4. Backs: §2.2. [^ignition-blog]
- [Launching Ignition and TurboFan](https://v8.dev/blog/launching-ignition-and-turbofan) — V8 team, 2017. Rank 4. Backs: §2.2, §3.8, §6.1. [^launch-tf]
- [Land ahoy: leaving the Sea of Nodes](https://v8.dev/blog/leaving-the-sea-of-nodes) — V8 team, 2025. Rank 4. Backs: §2.2 (Turboshaft). [^sea-of-nodes]
- [Faster JavaScript calls](https://v8.dev/blog/adaptor-frame) — V8 team, 2021. Rank 4. Backs: §3.7, §6.1. [^adaptor]
- [Faster async functions and promises](https://v8.dev/blog/fast-async) — V8 team, 2018. Rank 4. Backs: §3.8. [^fast-async]
- [A lighter V8](https://v8.dev/blog/v8-lite) — V8 team, 2019. Rank 4. Backs: §2.3, §6.1. [^v8-lite]
- [An internship on laziness: lazy unlinking of deoptimized functions](https://v8.dev/blog/lazy-unlinking) — V8 team, 2017. Rank 4. Backs: §3.2. [^lazy-unlink]
- [V8 release v6.4](https://v8.dev/blog/v8-release-64) — V8 team, 2017. Rank 4. Backs: §3.9. [^release64]
- [Optimization killers](https://github.com/petkaantonov/bluebird/wiki/Optimization-killers) — bluebird project wiki (community), 2018. Rank 6. Backs: §6.1, the old beliefs only. [^bluebird]
- [A tour of V8: Crankshaft, the optimizing compiler](https://www.jayconrod.com/posts/54/a-tour-of-v8--crankshaft--the-optimizing-compiler) — Jay Conrod (personal blog), 2013. Rank 6. Backs: §6.1, the 600-character rule. [^conrod]
- [[turbofan] Don't take into account source size for inlining heuristics](https://codereview.chromium.org/2361813002) — Chromium code review (Benedikt Meurer), 2016. Rank 6. Backs: §6.1. [^cr-2361813002]
- Lab: the twenty-five scripts embedded in this doc (`flags.mjs`, `toobig.mjs`, `tierup.mjs`, `fv.mjs`, `feedback.mjs`, `ic.mjs`, `deoptframe.mjs`, `deopt.mjs`, `smi.mjs`, `deoptloop.mjs`, `deoptloop-var.mjs`, `osr.mjs`, `inline.mjs`, `inline-var.mjs`, `escape.mjs`, `calls.mjs`, `callforms.js`, `self.mjs`, `natural.mjs`, `builtins-inline.mjs`, `tiers.mjs`, `bits-extra.mjs`, and the timings `loops-bench.mjs`, `loops-var.mjs`, `warmup.mjs`), run on 2026-11-26 in `node:24.22.1-alpine` (Node.js 24.22.1, V8 13.6.233.17-node.58, linux arm64, Docker on an Apple M2) with `--network none`; outputs quoted in each `<details>` block. [^lab]
- Lab matrix: the same twenty-five scripts re-run on 2026-11-27 on ten builds: E0 the baseline above; E1 macOS 26.1 arm64 with Node.js 24.22.1; E2 linux x64 emulated in Docker (`node:24.22.1-alpine-amd64`, Node.js 24.22.1); E3 macOS arm64 with Node.js 22.23.4 (V8 12.4.254.21-node.57); E4 macOS arm64 with Node.js 25.7.0 (V8 14.1.146.11-node.20); E7 Electron 43.7.7 run as Node on macOS arm64 (V8 15.0.245.31-electron.0, pointer compression and the V8 sandbox on); E9 linux x64 emulated in Docker with the Node.js project's unofficial build `node-v24.22.3-linux-x64-pointer-compression` (V8 13.6.233.17-node.63, pointer compression on, sandbox off), the 22 scripts without timing; E6 Deno 2.9.8 in Docker on linux arm64 (V8 15.0.245.2) and E8 Electron 38.8.6 run as Node on macOS arm64 (V8 14.0.365.10-electron.0), the scripts of the E7-only differences; E10 Google Chrome 158.0.8127.89 (V8 15.8.62.31) headless on macOS arm64, the 10 scripts that run in a page, 7 of them as page variants; on 2026-11-28 the same Chrome in a visible window: the probe of §6.2 in the front tab, a hidden tab, a minimized window and a covered window, a 20-second hidden-tab variant, `loops-bench.mjs` in a hidden tab and the front tab, and `natural.mjs`, `tierup.mjs` and `warmup.mjs` in the front tab; later on 2026-11-28, after a restart of the lab machine, every Chrome result re-run with one browser window at a time, and new runs: a hidden tab brought to the front again (`tier-long.js`), the probe in a dedicated and a shared worker (`worker-probe.js`, `sw-probe.js`), with V8's `--battery-saver-mode` and with Chrome's Energy Saver preference seeded in the throwaway profile, the hidden-tab slowdown with `--no-efficiency-mode`, and the seven-case status probe of §6.4; in the evening of 2026-11-28, a front tab hidden after its code reached TurboFan (`front-then-hidden.js`), a visible window without the focus, and the hidden-tab slowdown with `--disable-renderer-backgrounding` against visible tabs with spaced batches (`probe20-gap.js`, `tier-long-1s.js`). Rank 1, primary measurement; outputs of the differences quoted in §6.4. [^lab-matrix]
- Lab, Windows x64 and native Linux x64, 2026-12-02: the twenty-five scripts on Windows 11 Pro 10.0.26300 x64 (ASUS ROG Strix G512LI, Intel Core i7-10750H, 31.8 GB, AC power, power plan "Performance") with the official Node.js 22.23.4, 24.22.1 and 25.7.0 `win-x64` zips, as printed and as Windows copies (pathname and `/tmp/` replaced, child output normalized by a preload; §6.5), and the three timing scripts three times each on Windows and in WSL 2 (Ubuntu 24.04.5, kernel 6.18.58.1-microsoft-standard-WSL2) with Node.js 24.22.1 `linux-x64`, 24.22.3 `linux-x64` and 24.22.3 `linux-x64-pointer-compression`, the tarballs checked against their SHASUMS256.txt; each timing run started with a one-second CPU sample below 15 %; outputs and the run log (CPU, AC power, power plan before each run) in [`research/js-runtime/v8-windows-lab-2026-12/matrix-w/`](../../research/js-runtime/v8-windows-lab-2026-12/matrix-w/README.md), [`research/js-runtime/v8-windows-lab-2026-12/electron-runs/`](../../research/js-runtime/v8-windows-lab-2026-12/electron-runs/README.md) and [`research/js-runtime/v8-windows-lab-2026-12/t55-wsl/`](../../research/js-runtime/v8-windows-lab-2026-12/t55-wsl/README.md). [^lab-windows]
- Lab, why the `odd squares` rows are slower with pointer compression (tracker item T-152), 2026-12-03: E9c (the official Node.js 24.22.3 `linux-x64`, GCC 12.2.1) and E9n (`linux-x64-pointer-compression` from unofficial-builds.nodejs.org, GCC 15.1.0), both V8 13.6.233.17-node.63, natively in WSL 2 (Ubuntu 24.04.5) on Windows 11 Pro 10.0.26300 x64, the Intel Core i7-10750H laptop of the 2026-12-02 run; `loops-var.mjs` as printed in §4.2, and the lab's `odd.mjs` (the odd-squares half of `loops-var.mjs` with the item range, the rows and fresh functions as parameters) and `odd-feedback.mjs`, three runs per build for timings, one for traces; each run started on its first try when a two-second sample of `\Processor(_Total)\% Processor Time` was below 20 %; outputs, scripts and the run log in [`research/js-runtime/v8-windows-lab-2026-12/t152/`](../../research/js-runtime/v8-windows-lab-2026-12/t152/README.md). Rank 1 (primary measurement). Backs: §6.5, the paragraph "Why the `odd squares` rows are slower". [^lab-t152]
- Lab, Electron 45.6.0 on Windows x64, 2026-12-03: Windows 11 x64 native (Smart App Control off, `VerifiedAndReputablePolicyState` 0), the laptop of the 2026-12-02 run; `npm install electron` (45.6.0) in a lab folder, unpacked by the package's own `install.js` run with Node.js 24.22.1, from the cached `electron-v45.6.0-win32-x64.zip` (SHA-256 `db3d574a51ccedc5b113002b364a9f5d89def2764dc42f9c3bbcf4fb49759ce9`, the value in the package's `checksums.json`); `electron.exe` `NotSigned` (`Get-AuthenticodeSignature`); its fuse wire read from the file: `RunAsNode` on and every fuse at the default listed on Electron's Fuses page (read 2026-12-03; linked in the References of `v8-object-and-value-representation-deep-dive.md`); `process.versions`: electron 45.6.0, node 24.23.0, v8 15.6.75.63-electron.46fec525e2404bf6; run as Node with `ELECTRON_RUN_AS_NODE=1`, called directly, on the Windows copies of the scripts (method in §6.5), once per script (three times where the 2026-12-02 run repeated one), while other jobs ran on the machine, so no timing script in that pass; later the same day, from 15:41 to 15:50, the timing scripts of this doc, of the two other V8 deep dives and of the engine labs of `problem-classes-javascript-engine.md`, 87 runs (three per script; `loops-bench.mjs` and `loops-var.mjs` of this doc also as 14.1-mask copies), on AC power with the power plan "Performance", each run started on its first try when a one-second sample of `\Processor(_Total)\% Processor Time` was below 20 % (start CPU 4.2 to 15.4 %, median 7.9 %; the run log lists the processes running at each start); outputs and run log in [`research/js-runtime/v8-windows-lab-2026-12/electron-runs/`](../../research/js-runtime/v8-windows-lab-2026-12/electron-runs/README.md). [^lab-windows-electron]
- Lab, portable scripts, 2026-12-03 (tracker item T-151): the scripts changed that day (§6.5), each run once as printed: natively on Windows 11 Pro 10.0.26300 x64 (Smart App Control off; the laptop of the 2026-12-02 run) with the Node.js 24.22.1 on the `PATH`, called as `node <flags> <script>` without a preload, and in `node:24.22.1-alpine` (digest `sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`, linux/amd64, `process.arch` `x64`, Docker Desktop 29.9.2 on that laptop) with the doc's `docker run` command, next to the scripts as printed before the change in the same image. Each output was compared line by line with the quoted one, with the earlier text's output and with the 2026-12-02 Windows run of the same script on 24.22.1, after masking addresses, script paths and times. Other jobs shared the machine, so no timing was taken; outputs in [`research/js-runtime/v8-windows-lab-2026-12/t151-portable/`](../../research/js-runtime/v8-windows-lab-2026-12/t151-portable/README.md). [^lab-t151]
- Lab, Windows (tracker item T-53, Chrome part): on 2026-12-02, Google Chrome 158.0.8127.37 (V8 15.8.62.31) on Windows 11 Pro 10.0.26300 x64, an ASUS ROG Strix G512LI laptop with an Intel Core i7-10750H and 31.8 GB of memory, on AC power with the power plan "Performance": 64 runs (the probe of §6.2 in twelve cases, `front-then-hidden.js`, and the 20-second variant in three cases) through a Windows runner written from §6.2's method text (Node.js 24.22.1 and a PowerShell 7.6 helper for the Win32 calls; what it does is in the details block of the Windows bullet of §6.2). Each run's record holds the page's state at start and end, the renderer readings, the screen check and the CPU use before it. Runner, batch script (`phase2.ps1`), probes and run records (batch `results/20261202-200935`: `runs.jsonl`, `run.log`, `summary.txt`; its console `results/phase2-console.log`; the smoke runs in `smoke/`): [`research/js-runtime/v8-chrome-background-tabs-windows/`](../../research/js-runtime/v8-chrome-background-tabs-windows/README.md); the runner moved there from the lab folder on 2026-12-03 with that day's additions, and the records were copied in unchanged later that day. Rank 1, primary measurement; outputs quoted in §6.2. [^lab-windows-chrome]
- Lab, Windows, second run (tracker item T-153, Chrome part): on 2026-12-03, Google Chrome 158.0.8127.89 (V8 15.8.62.31, read with `Browser.getVersion`) on the laptop and settings of the 2026-12-02 run (Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, AC power, power plan "Performance"): 62 runs, each started below 15 % whole-machine CPU use, the 12 runs of 2026-12-02 that had started at 15 % or more and 50 runs of the navigation case in a focused front tab, a hidden tab shown again and a dedicated and a shared worker, plus two smoke batches (29 tries, not counted). Runner, batch scripts (`phase2.ps1`, `phase3.ps1`), `summarize.mjs`, probes and run records (`runs.jsonl`, `run.log` and `summary.txt` of the batches `results/20261203-155402`, the 12 runs again, and `results/20261203-160433`, the 50 new runs; the two smoke batches in `smoke/`): [`research/js-runtime/v8-chrome-background-tabs-windows/`](../../research/js-runtime/v8-chrome-background-tabs-windows/README.md), with a README on how to run them; the records were copied in unchanged from the lab folder on 2026-12-03. Rank 1, primary measurement; outputs quoted in §6.2. [^lab-windows-chrome-1203]
- Lab, Windows, third run (tracker item T-189, Chrome part): on 2026-12-03, evening (22:18 to 22:38 local time, UTC+7), Google Chrome 158.0.8127.89 (V8 15.8.62.31) on the laptop and settings of the 2026-12-02 run (Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, AC power, power plan "Performance"), no other agent on the machine: 63 runs, three per case, each started once Get-Counter's `\Processor(_Total)\% Processor Time` read below 20 % (mean of two samples 1 s apart) with chrome.exe below 15 % and then a one-second `os.cpus()` reading below 15 %: `tier-long.js` and `tier-long-paced.js` with V8's efficiency mode, the renderer's priority class, EcoQoS and the batch spacing changed one at a time, and the navigation case with 0 and 10 000 ms timers, another origin, another site, the 20-second variant and workers after `location.replace()`; plus a smoke batch (24 tries, not counted). Runner, `phase4.ps1`, probes, run records (batch `results/20261203-221801`: `runs.jsonl`, `run.log`, `summary.txt`, `console.log`; smoke runs in `smoke/`) and the analysis script `analyze-t189.mjs` with its output `analysis-t189.txt`: [`research/js-runtime/v8-chrome-background-tabs-windows/`](../../research/js-runtime/v8-chrome-background-tabs-windows/README.md). Rank 1, primary measurement; outputs quoted in §6.2. [^lab-windows-chrome-t189]

## Related
- [v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md](v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md) — which of the rules measured on V8 also hold on SpiderMonkey (Firefox 161) and JavaScriptCore (the macOS framework's shell, Bun, a WebKit page): 33 engine-neutral checks.
- `js-runtime/v8-hidden-classes.md` — object shapes (maps), transitions, inline caches and dictionary mode, which §3.1 builds on.
- `js-runtime/v8-object-and-value-representation-deep-dive.md` — small integers, heap numbers, pointer compression, elements kinds and strings.
- `js-runtime/v8-memory-and-startup-deep-dive.md` — parsing, lazy compilation, code caching and garbage collection.
- `js-runtime/private-fields.md` — private class fields in V8.
- `js-runtime/node-worker-default-heap-limit.md` — heap limits of worker threads.
- `javascript/object-basics/index.md` — objects, references and garbage collection basics.
- `performance/code-review/problem-classes-language-runtimes.md` — the `object-shape-instability` problem class.
