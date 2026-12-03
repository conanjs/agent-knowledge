---
schema: knowledge-doc/v1
type: reference
topic: performance/code-review
status: verified
applies-to: ["Node.js 24.22.1 with V8 13.6.233.17, linux arm64, pointer compression off (lab, Docker node:24.22.1-alpine on Apple M2); V8 source at tag 13.6.233.17; MDN and Vue 3 docs read 2026-11-26", "Matrix re-run 2026-11-27: same V8 on macOS arm64 and emulated linux x64; Node.js 22.23.4 (V8 12.4), 25.7.0 (V8 14.1); Electron 43.7.7 as Node (V8 15.0, pointer compression on); Node.js 24.22.3 linux x64 with pointer compression (V8 13.6, emulated)", "2026-11-27 also: Google Chrome 158.0.8127.89 (V8 15.8, pointer compression on, headless page, macOS arm64); Deno 2.9.8 (V8 15.0) and Electron 38.8.6 (V8 14.0) for two narrowing runs", "third run 2026-11-28 evening on a quiet machine: the timing scripts only, three runs per build and Chrome mode", "run of 2026-12-02 on Windows 11 x64 (Intel Core i7-10750H) with Node.js 22.23.4, 24.22.1 and 25.7.0, and on Linux x64 in WSL 2 with Node.js 24.22.1, 24.22.3 and 24.22.3 with pointer compression (timing labs)", "run of 2026-12-03 (E7w): Electron 45.6.0 from npm (not Authenticode-signed; Node.js 24.23.0 API, V8 15.6.75.63) as Node on Windows 11 x64 native, Smart App Control off: the parts of the labs that print no timing, and later that day the timing labs and timing parts three times each", "run of 2026-12-03 (T-152): Node.js 24.22.3 linux x64 with and without pointer compression (V8 13.6.233.17-node.63), natively in WSL 2 on Windows 11 x64: why the slower cases are slower; V8 source at tag 13.6.233.17 (ptr-compr.h, v8config.h)", "run of 2026-12-03 evening (T-188): Linux perf 6.8.12, user space only, in WSL 2 on the same two builds: cycle samples with call chains, LBR branch stacks and counters on three of T-152's cases"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [performance, code-review, javascript, v8, turbofan, maglev, inline-caches, deoptimization, proxy, eval, prototypes]
ranked-sources: true
---

# Performance problem classes in JavaScript code shapes that defeat V8's optimizing compilers

## Summary
**TL;DR:** V8 runs hot JavaScript fast only when its optimizing compilers can specialize the code. Eight code shapes, each visible in a diff, stop that on V8 13.6 (Node.js 24): a read site fed many object shapes, a value that changes type at one site, a function too big for TurboFan, a function that holds a direct `eval` or `with`, a `Proxy` read in a loop, `for…in` over an array, a patched built-in prototype, and a prototype set per object. Every V8 behaviour here was shown in a lab run on Node.js 24.22.1; old advice that no longer holds (`try`/`catch`, `arguments`, `const`) is listed under Corrections. All costs are per call or per element, so a cold path is not a finding.
**Use this when:** you review JavaScript or TypeScript that runs per element, per request or per frame on Node.js 24 or a current Chrome, and the code shape is in the signal column below.
**Not this doc:** the first catalog of 39 classes → `problem-classes.md`; unstable object shapes, `delete`, holey and mixed arrays (`object-shape-instability`) → `problem-classes-language-runtimes.md`; JavaScript language and built-in patterns (array chains, `Map` against objects, async layers) → `problem-classes-javascript-language.md`; how shapes and inline caches work → `../../js-runtime/v8-hidden-classes.md`; V8's tiers and deoptimization → `../../js-runtime/v8-compiler-pipeline-deep-dive.md`; Smis, heap numbers and dictionary mode → `../../js-runtime/v8-object-and-value-representation-deep-dive.md`.

## Scope
The domain is code that is correct JavaScript but that V8's optimizing tiers cannot specialize, or can specialize only for a slow general case. Analogy: a fast-food line that is quick because every order is one of five menu items; a customer with a custom order stops the line, and a till that has seen fifty different orders stops remembering any of them. Concrete example: `function getId(o) { return o.id; }` called with objects of eight different shapes took 57.5 to 67.5 ms per 10⁷ calls in six lab runs, against 10.3 to 11.7 ms for the same function called with one shape (measured here on Node.js 24.22.1, one function and one machine, not a general ratio) ✅[^lab].

Covered: eight classes in three groups (one site seeing many shapes or types, features that add work per access or per call, prototype changes). Not covered: how V8 works inside (the deep dives linked above), garbage-collector and heap flags, WebAssembly, and shapes already in other catalogs (see "Belongs to an existing class").

Notation (each symbol is a count read from the code or its workload):

| Symbol | Meaning | Worked example |
|---|---|---|
| n | Calls of the hot function, or elements of the loop | A request handler that reads `user.id` for 5,000 rows: n = 5,000 |
| s | Distinct object shapes one property-read site receives | A `serialize(entity)` helper called with `User`, `Order` and 6 other entity classes: s = 8, which is above 4, so the site is megamorphic on V8 13.6 |
| b | Bytecode bytes of one function, as `--print-bytecode` prints them | A generated validator of 3,000 statements of about 21 bytes each: b = 62,235 in the lab run, above the 61,440-byte (60 KB) TurboFan limit |

Terms:

| Term | Plain meaning | Analogy | Concrete example |
|---|---|---|---|
| Tier | One of V8's ways to run a function: interpreted, baseline, Maglev or TurboFan, as the `%GetOptimizationStatus` bits name them ✅[^v8-runtime] | Gears in a car | A hot function moves from Ignition up to TurboFan after thousands of calls; the count varies with the function ([measured](../../js-runtime/v8-compiler-pipeline-deep-dive.md)) |
| Inline cache (IC) | A per-site record of the object shapes seen there: 0 (none), 1 (monomorphic), P (polymorphic), N (megamorphic) in V8's IC log ✅[^v8-ic] | A cashier who remembers regular customers, up to a point | `o.id` that has seen 8 shapes logs `P -> N` ✅[^lab] |
| Deoptimization (deopt) | Optimized code meets a value it assumed away and falls back to a lower tier | A train leaving the express track for the local one | `h * 31 + c` grows past the small-integer range: `reason: overflow` ✅[^lab] |
| Smi | V8's small-integer representation; other numbers are heap numbers (see the representation deep dive) | Coins in your pocket against a cheque | a 40-character hash computed without `\| 0` is not a Smi, the `Math.imul` version is ✅[^lab] |
| Dictionary mode | Properties kept in a hash table instead of fixed slots | A loose-leaf binder against a printed form | An object literal with a getter has `%HasFastProperties` false on V8 13.6 ✅[^lab] |
| Protector | A global V8 flag that says "nobody changed this built-in"; while it holds, fast paths skip checks | A "no changes since inspection" seal on a machine | Writing `Array.prototype.constructor` flips `%ArraySpeciesProtector()` to false ✅[^lab] |
| Function context | A heap object that holds a function's variables when something may read them by name | Moving your notes from your head to a shared whiteboard | A function holding a direct `eval` allocates one per call ✅[^lab] |

How the lab checks work: natives such as `%GetOptimizationStatus` need `--allow-natives-syntax`, and V8 flags such as `--trace-deopt` have no stability guarantee across Node.js versions ✅[^node-cli]. Each script below runs with `docker run --rm --network none -v "$PWD:/work" -w /work node:24.22.1-alpine <command>`; timings are medians of 7 or 9 runs after a warm-up, measured here on Node.js 24.22.1; the doc quotes the first run and the range of three independent re-runs, and every conclusion held in all of them. The scripts test TurboFan with `& 64` and Maglev with `& 32`, the bits of V8 12.4 and 13.6; on V8 14.1 (Node.js 25.7.0), V8 15.0 (Electron 43) and V8 15.8 (Chrome 158) the bits are 32 and 16, so there the scripts print `TurboFan=false` for TurboFan code ✅[^lab-matrix].

**How to read the timings.** The machine is one Apple M2 laptop, macOS 26.1; the Linux builds ran in containers in a virtual machine on it, and the x64 builds are emulated ✅[^lab-matrix]. Every timing comes from one of three runs. The first run: the baseline on 2026-11-26 (Node.js 24.22.1 in a container), the other builds and headless Chrome 158 on 2026-11-27, and the visible Chrome window in the night to 2026-11-28, before the lab machine was restarted; the runner did not yet check for a locked screen or keep one browser window at a time, so the conditions of that run are not fully known. The re-run (2026-11-28, after the restart): screen unlocked, one browser window at a time, one timing run at a time, every script extracted from this doc again ✅[^lab-matrix]. Machine load: load not recorded, in the first run or the re-run; the doc says where runs were taken "with the machine loaded" (two early baseline runs of the re-run, left out of the ranges, and the visible-window `withEval` runs). The third run (2026-11-28, evening, quiet machine) covered the timing scripts only (`mega.mjs`, `deopt-cost.mjs`, `evalcost.mjs`, `access.mjs`, `loops.mjs`, `protect.mjs` with its four patches, `setproto.mjs`), with the commands of the re-run, three runs on E0, E1, E3, E4, E7 and Chrome 158 (headless by default, headless with `--disable-renderer-backgrounding`, and a visible window), ordered round by round (run 1 of everything, then run 2, then run 3), emulated x64 builds left out; one run at a time, each started only when the one-minute load average was below 3.0; no other lab job, agent or container running; the owner's desktop applications (a browser among them) open and in use; the screen unlocked, one browser window at a time. This doc's 240 runs of it (210 without a window, 30 in a visible window) all completed, at a one-minute load average of 1.56 (lowest), 2.435 (median) and 2.98 (highest) at their start ✅[^lab-matrix]. The third run is the only one made under a controlled load: where the runs differ, its values are the ones to quote for a quiet machine, and the earlier values stay as the record of what load and uncontrolled conditions do. Its values stand in the sentences and table cells next to the earlier runs' values; the quoted output blocks keep the first run and the re-run only. The conclusions are the order of the alternatives and the ratio between them, which held in all three runs unless a part says otherwise; the absolute times are quoted as the machine printed them under that load and will differ on another machine or under another load.

## Catalog

**One site seeing many shapes or types**

| Class | Signals in code | Fix | Before → after | Check |
|---|---|---|---|---|
| `megamorphic-access-site` | One generic helper on a hot path called with many unrelated classes or literals: `getId(x)`, `serialize(entity)`, `compare(a, b)`, `deepEqual`, a visitor reading `node.kind` over many AST node classes, a loop over one array that mixes records from several factories; each shape is stable, but one site sees 5 or more | Normalize at the boundary to one class or one factory with all fields; or split the helper per type so each site sees 4 shapes or fewer (a lab limit, see Check); or keep one array per record kind | Per read a cached shape check → a generic lookup. In the lab, the site went `1 -> P` at 4 shapes and `P -> N` at 5 and at 8; the flag `--max-valid-polymorphic-map-count` defaults to 4 in V8 13.6 (printed by `node --v8-options`, defined in `flag-definitions.h`) ✅[^lab] ✅[^v8-flags]; one read with 1, 4 and 8 shapes took medians of 10.3 to 11.7, 45.2 to 54.4 and 57.5 to 67.5 ms per 10⁷ calls in six runs, measured here on Node.js 24.22.1 (the one-shape run reads the same object every step) ✅[^lab], in the first run (2026-11-26); in the re-run (2026-11-28, after the restart; load not recorded) 10.3 to 11.7, 45.0 to 57.4 and 57.6 to 91.0 ms in runs 3 to 5 (runs 1 and 2, started with the machine loaded: 17.6 and 10.4, 62.5 and 45.7, 83.5 and 59.6 ms), the order 1 < 4 < 8 in all five ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine; one-minute load average 1.93 to 2.91 at the start of the runs) 10.3, 45.2 to 46.2 and 58.3 to 59.1 ms in three runs, the order 1 < 4 < 8 in all three: the values of the re-run's runs 3 to 5, so the higher values of its runs 1 and 2 went with the load: they came in the two runs started with the machine loaded and did not come back at 1.93 to 2.91 ✅[^lab-matrix] | `node --log-ic --logfile=ic.log --no-logfile-per-isolate app.js`, then `grep ^LoadIC ic.log` for the file's line: `P -> N` before, at most `1 -> P` after ✅[^lab] |
| `type-unstable-site` | Integer math that can leave the 32-bit range with no `\| 0` or `Math.imul` (string hashes `h = h * 31 + c`, checksums); a number variable started as `undefined`, `null` or `''` (`let total;` then `total += x`); one accumulator or parameter used for numbers on most calls and strings on some | One type per site: start numbers at `0`; convert at the input boundary (`Number(x)`); for 32-bit hash math use `Math.imul(h, 31)` and `\| 0`, which gives C-like 32-bit multiplication ✅[^mdn-imul] (a change of result, so only where wrapping is intended); separate functions for the string and number paths | A deopt when the site meets a value outside what it was compiled for, then slower general code. In the lab the unbounded hash deopted with `reason: overflow` while the `Math.imul` version stayed a Smi ✅[^lab]; with pointer compression on Smis end at 2³⁰ − 1, so a 32-bit hash between 2³⁰ and 2³¹ − 1 came back as a heap number from both functions, without a deopt in the lab script, on Electron 43 (V8 15.0) and on a Node.js 24.22.3 build with V8 13.6, while V8 12.4 to 14.1 without compression returned a Smi: pointer compression is the cause of the heap number ✅[^lab-matrix]; on that V8 13.6 build the `Math.imul` function of the lab script also deopted once with `reason: not a Smi` in 7 of 12 runs in the re-run (2026-11-28, after the restart) and in 5 of 5 runs in the first run (2026-11-27) (0 of 16 on the same V8 without compression, 0 of 3 on Electron 43; the two V8 13.6 builds emulated, run with `--turbofan`); over both runs the line is a race: it comes in some runs on that build and in none without compression ✅[^lab-matrix]; a sum loop whose `+=` had once seen a string stayed slower on small integers: 0.72 to 0.78 ms against 2.08 to 2.14 ms median per 10⁶ elements in three runs, measured here ✅[^lab], in the first run (2026-11-26); in the re-run (2026-11-28, after the restart; load not recorded) 0.72 to 0.78 ms against 2.08 to 2.33 ms in runs 3 to 5 (2.7 to 3.0 times; runs 1 and 2, started loaded: 1.06 and 1.22 against 4.27 and 11.78 ms) ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine; load 2.13 to 2.89 at the start of the runs) 0.70 to 0.74 ms against 2.07 to 2.11 ms (2.9 to 3.0 times) ✅[^lab-matrix] | `node --trace-deopt app.js \| grep -o 'reason: [^)]*'`: no new reasons for the hot function after warm-up ✅[^lab] |
| `oversized-function` | Generated code compiled into one function: `new Function(body)` with a body built from a schema, grammar or template; code-generator output with thousands of statements; a giant `switch` dispatch loop | Split into functions under the limit: one per rule, state or case group; make the generator emit helpers | TurboFan code → never TurboFan for that function. V8 13.6 sets `max_optimized_bytecode_size` to `60 * KB`, which `node --v8-options` prints as `--max-optimized-bytecode-size=61440` ✅[^v8-flags] ✅[^lab]; in the lab a 60,135-byte function was TurboFan-compiled, a 62,235-byte one was refused with "Function is too big to be optimized", and on V8 13.6 Maglev still compiled both ✅[^lab]. The TurboFan limit was the same on V8 12.4, 14.1 and 15.0; Maglev differs: off by default on V8 12.4 (Node.js 22); on V8 14.1 and 15.0, read with the new bits, the script printed `Maglev=false` for all four sizes, because its second function has the same source as the first; forced alone, Maglev compiled the 3,000-statement function on V8 13.6 with and without pointer compression, on V8 14.0 (Electron 38.8.6), 14.1, 15.0 in Deno 2.9.8 and 15.8 (Chrome 158), but not on Electron 43.7.7 (V8 15.0): specific to that build among those run, cause not isolated ✅[^lab-matrix]. In Chrome 158 the limit that stopped the 3,000-statement function was 41,747 bytes of bytecode (found by bisecting `--max-optimized-bytecode-size`; a page cannot print the length), against 62,235 on V8 13.6, so TurboFan compiled it; it refused between 4,000 and 4,500 statements ✅[^lab-matrix] | `node --trace-opt app.js \| grep 'too big'`: no line after the split; `--print-bytecode --print-bytecode-filter=<name>` prints `Bytecode length` ✅[^lab] |

<details><summary>Lab: megamorphic-access-site (mega.mjs, mega.sh). One read `o.id` fed objects of 1, 4 or 8 shapes, plus 5 shapes (five.mjs)</summary>

```js
const make = (k) => { const o = { id: 1 }; o['f' + k] = k; return o; };
const objs = Array.from({ length: 8 }, (_, k) => make(k));
function id1(o) { return o.id; }
function id4(o) { return o.id; }
function id8(o) { return o.id; }
function run(f, shapes) {
  let s = 0;
  for (let i = 0; i < 1e7; i++) s += f(objs[i & (shapes - 1)]);
  return s;
}
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [f, shapes] of [[id1, 1], [id4, 4], [id8, 8]]) {
  run(f, shapes); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); run(f, shapes); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${f.name}: ${shapes} shape(s), median of 7 runs ${median(t).toFixed(1)} ms`);
}
```
```js
const a = [0, 1, 2, 3, 4].map((k) => ({ id: 1, ['f' + k]: k }));
function id5(o) { return o.id; }
for (let i = 0; i < 1e5; i++) id5(a[i % 5]);
```
```sh
node mega.mjs
node --log-ic --logfile=/tmp/ic.log --no-logfile-per-isolate mega.mjs > /dev/null
echo "IC state changes at the o.id reads of id4 (line 4) and id8 (line 5):"
grep '^LoadIC' /tmp/ic.log | awk -F, '$4==4 || $4==5 {print "line " $4 ": " $6 " -> " $7}' | sort -u
node --v8-options | grep -A1 -- '--max-valid-polymorphic-map-count'
node --log-ic --logfile=/tmp/ic5.log --no-logfile-per-isolate five.mjs
echo "five.mjs, o.id read (line 2):"; grep '^LoadIC' /tmp/ic5.log | awk -F, '$4==2 {print $6 " -> " $7}' | sort -u
```
Output of `sh mega.sh`:
```text
id1: 1 shape(s), median of 7 runs 11.1 ms
id4: 4 shape(s), median of 7 runs 45.3 ms
id8: 8 shape(s), median of 7 runs 57.6 ms
IC state changes at the o.id reads of id4 (line 4) and id8 (line 5):
line 4: 0 -> 1
line 4: 1 -> P
line 4: P -> P
line 5: 0 -> 1
line 5: 1 -> P
line 5: N -> N
line 5: P -> N
line 5: P -> P
  --max-valid-polymorphic-map-count (maximum number of valid maps to track in POLYMORPHIC state)
        type: int  default: --max-valid-polymorphic-map-count=4
  --clone-object-sidestep-transitions (support sidestep transitions for dependency tracking object clone maps)
five.mjs, o.id read (line 2):
0 -> 1
1 -> P
P -> N
P -> P
```
</details>

<details><summary>Lab: type-unstable-site (overflow.mjs, deopt-cost.mjs, overflow.sh). A hash that grows past 32 bits, and a sum loop whose `+=` once saw a string</summary>

```js
function hashGrow(s) { let h = 0; for (let i = 0; i < s.length; i++) h = h * 31 + s.charCodeAt(i); return h; }
function hashInt32(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; }
const short = 'abc', long = 'a'.repeat(40);
for (let i = 0; i < 1e5; i++) { hashGrow(short); hashInt32(short); } // trained on short keys only
hashGrow(long); hashInt32(long); // one long key arrives
for (let i = 0; i < 1e5; i++) { hashGrow(short); hashInt32(short); }
console.log('hashGrow(long) is a small integer:', %IsSmi(hashGrow(long)), '| hashInt32(long) is a small integer:', %IsSmi(hashInt32(long)));
```
```js
function clean(arr, start) { let s = start; for (let i = 0; i < arr.length; i++) s += arr[i]; return s; }
function mixed(arr, start) { let s = start; for (let i = 0; i < arr.length; i++) s += arr[i]; return s; }
const ints = Array.from({ length: 1e6 }, (_, i) => i & 1023);
for (let i = 0; i < 20; i++) mixed([1, 2], '');
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const f of [clean, mixed]) {
  for (let i = 0; i < 50; i++) f(ints, 0); // warm-up, numbers only
  const t = [];
  for (let r = 0; r < 9; r++) { const t0 = process.hrtime.bigint(); f(ints, 0); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${f.name}: median of 9 runs ${median(t).toFixed(2)} ms`);
}
```
```sh
node --allow-natives-syntax --trace-deopt overflow.mjs | grep -oE 'reason: [^)]*\).*JSFunction [A-Za-z0-9]+|^hashGrow.*' | sed -E 's/\): begin.*JSFunction/) in/'
node deopt-cost.mjs
```
Output of `sh overflow.sh`:
```text
reason: overflow) in hashGrow
hashGrow(long) is a small integer: false | hashInt32(long) is a small integer: true
clean: median of 9 runs 0.78 ms
mixed: median of 9 runs 2.12 ms
```
</details>

<details><summary>Lab: oversized-function (big.mjs, big.sh). Generated functions of k statements `s = (s + i * j) | 0;`, each forced to compile</summary>

```js
const make = (k) => new Function('i', 'let s = 0;\n' + Array.from({ length: k }, (_, j) => `s = (s + i * ${j}) | 0;`).join('\n') + '\nreturn s;');
for (const k of [1000, 2900, 3000, 6000]) {
  const f = make(k), g = make(k);
  %PrepareFunctionForOptimization(f); f(1); f(2); %OptimizeFunctionOnNextCall(f); f(3);
  %PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); g(3);
  console.log(`${k} statements: TurboFan=${!!(%GetOptimizationStatus(f) & 64)} Maglev=${!!(%GetOptimizationStatus(g) & 32)}`);
}
```
```sh
node --allow-natives-syntax big.mjs
node --allow-natives-syntax --print-bytecode big.mjs | grep -o 'Bytecode length: [0-9]*' | awk '$3 > 10000' | sort -u -t: -k2 -n
node --allow-natives-syntax --trace-opt big.mjs | grep -o 'disabled optimization.*' | sed -E 's/(0x[0-9a-f]+|[0-9A-F]{16}) //' | sort | uniq -c
```
Output of `sh big.sh`:
```text
1000 statements: TurboFan=true Maglev=true
2900 statements: TurboFan=true Maglev=true
3000 statements: TurboFan=false Maglev=true
6000 statements: TurboFan=false Maglev=true
Bytecode length: 20235
Bytecode length: 60135
Bytecode length: 62235
Bytecode length: 125235
      2 disabled optimization for <SharedFunctionInfo>, reason: Function is too big to be optimized]
```
</details>

**Features that add work per access or per call**

| Class | Signals in code | Fix | Before → after | Check |
|---|---|---|---|---|
| `direct-eval-scope` | `eval(` called by name inside a function (not `(0, eval)(…)` or `eval?.(…)`), even on a branch that rarely runs; `with (obj) { … }` in sloppy-mode code; expression or template engines that call `eval` inside the hot function | Indirect eval, which runs in the global scope ✅[^mdn-eval], or `Function(...)` built once with the needed values as parameters ✅[^mdn-eval]; `obj[name]` for a dynamic property ✅[^mdn-eval]; for `with`, a temporary variable or destructuring ✅[^mdn-with] | Per call 0 → 2 heap allocations, and variables move from registers to a heap context. MDN says direct eval makes engines disable optimizations related to inlining ✅[^mdn-eval], and that `with` repeats the property lookup each time an identifier is used ✅[^mdn-with]; in the lab a function whose `eval` never ran allocated a function context and an arguments object per call, used 15 context-slot loads and stores, and caused 1,084 scavenges where the plain function caused 0 ✅[^lab] (1,102 on V8 12.4; 542 with pointer compression on, in Electron 43 and in a Node.js 24.22.3 build with V8 13.6, where the same V8 without compression gave 1,084: pointer compression is the cause) ✅[^lab-matrix] | `--print-bytecode --print-bytecode-filter=<fn>`: no `CreateFunctionContext` after the fix; `--trace-gc` scavenge count flat with n ✅[^lab] |
| `proxy-in-hot-loop` | `new Proxy(` objects read in loops: Vue `reactive()` state iterated in a computed value or render over a large list, validation or logging wrappers, ORM or config objects built on `Proxy`, a tracing proxy left on in production | Read the raw object in the hot loop and keep the proxy at the boundary; in Vue 3, `toRaw()` reads without proxy access and tracking overhead, and `markRaw()` skips proxy conversion, which the page says can help when rendering large lists with immutable data sources ✅[^vue-raw]; copy the needed fields to locals once | Per property read an inline load → a call of the trap function. A proxy can intercept and redefine fundamental operations, its `get` trap intercepts property reads, and array methods also invoke `get` and `set` traps ✅[^mdn-proxy]; in the lab 10⁷ reads took 147.8 to 148.9 ms through a `get` trap against 3.6 to 4.1 ms on a plain object in three runs, measured here ✅[^lab], in the first run (2026-11-26); in the re-run (2026-11-28, after the restart; load not recorded) 147.7 to 149.6 ms against 3.6 ms in runs 3 to 5, 41 to 42 times (runs 1 and 2, started loaded: 217.5 and 552.4 ms against 4.3 and 7.7 ms) ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine; load 1.97 to 2.68 at the start of the runs) 147.8 to 150.6 ms against 3.5 to 3.7 ms, 41 to 42 times ✅[^lab-matrix] | CPU profile: trap frames under the hot loop before, none after; count trap calls per request: O(1) after the fix, not O(n) |
| `for-in-over-array` | `for (const k in arr)` or `for (i in list)` over arrays, typed arrays, `arguments` or `NodeList`; `parseInt(k)` or `Number(k)` in the body; `for…in` on a hot path over objects whose prototypes carry enumerable properties | Numeric `for`, `for…of` or `forEach`, which return the index as a number ✅[^mdn-forin]; `Object.keys(obj)` for own keys only ✅[^mdn-forin] | Per element an index read → a property enumeration with a string key. `for…in` also visits inherited enumerable properties ✅[^mdn-forin]; in the lab the key was the string `"0"`, and summing 10⁴ elements 1,000 times took 153.2 to 166.1 ms with `for…in` against 5.0 to 5.3 ms with numeric `for` and 5.9 to 6.8 ms with `for…of` in three runs, measured here ✅[^lab], in the first run (2026-11-26); in the re-run (2026-11-28, after the restart; load not recorded) 155.1 to 157.0 ms against 4.8 to 5.8 ms and 5.9 to 6.4 ms in runs 3 to 5, 27 to 33 times numeric `for` (runs 1 and 2, started loaded: 348.1 and 386.1 ms against 7.5 and 13.7 ms) ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine; load 1.84 to 2.78 at the start of the runs) 153.5 to 155.6 ms against 5.1 to 5.2 ms and 5.9 to 6.0 ms, 30 times numeric `for` ✅[^lab-matrix] | Scaling test at n and 2n with both loops; or grep `for (… in` and check the type of the right-hand side |

<details><summary>Lab: direct-eval-scope (evalcost.mjs, evalcost.sh). Same body; `withEval` holds a direct eval that never runs</summary>

```js
function plain(a, b) { let s = a; s += b; return s; }
function withEval(a, b, code) { let s = a; s += b; if (code) eval(code); return s; }
const median = (x) => x.sort((p, q) => p - q)[x.length >> 1];
for (const f of [plain, withEval]) {
  for (let i = 0; i < 1e5; i++) f(i, 1, ''); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 1e6; i++) f(i, 1, ''); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${f.name}: 1e6 calls, median of 7 runs ${median(t).toFixed(1)} ms, TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
}
```
```sh
node --allow-natives-syntax --trace-gc evalcost.mjs | awk '/Scavenge/ {n++} /calls/ {print $0 ", scavenges so far: " n+0}'
for f in plain withEval; do
  bc=$(node --allow-natives-syntax --print-bytecode --print-bytecode-filter=$f evalcost.mjs)
  echo "$f bytecode: allocations [$(echo "$bc" | grep -oE ' Create[A-Za-z]*(Context|Arguments)' | tr -d ' ' | tr '\n' ' ')], context-slot loads and stores: $(echo "$bc" | grep -cE ' (Lda|Sta)CurrentContextSlot')"
done
```
Output of `sh evalcost.sh`:
```text
plain: 1e6 calls, median of 7 runs 1.2 ms, TurboFan=true, scavenges so far: 0
withEval: 1e6 calls, median of 7 runs 16.6 ms, TurboFan=true, scavenges so far: 1084
plain bytecode: allocations [], context-slot loads and stores: 0
withEval bytecode: allocations [CreateFunctionContext CreateUnmappedArguments ], context-slot loads and stores: 15
```
</details>

<details><summary>Lab: proxy-in-hot-loop and the object-literal getter (access.mjs). One `o.a` read per step, 10,000 steps per call, 1,000 calls per run</summary>

```js
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
function bench(label, f, o) {
  for (let i = 0; i < 5000; i++) f(o); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) f(o); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${label}: median of 7 runs ${median(t).toFixed(1)} ms, reader TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
}
const reader = (tag) => new Function('o', `/* ${tag} */ let s = 0; for (let i = 0; i < 1e4; i++) s += o.a; return s;`);
class C { constructor() { this._a = 1; } get a() { return this._a; } }
const literal = { _a: 1, get a() { return this._a; } };
console.log('fast properties: class instance', %HasFastProperties(new C()), '| object literal with a getter', %HasFastProperties(literal));
bench('plain data property', reader(1), { a: 1 });
bench('getter on a class', reader(2), new C());
bench('getter in an object literal', reader(3), literal);
bench('Proxy with a get trap', reader(4), new Proxy({ a: 1 }, { get: (t, k) => t[k] }));
```
Output of `node --allow-natives-syntax access.mjs`:
```text
fast properties: class instance true | object literal with a getter false
plain data property: median of 7 runs 3.8 ms, reader TurboFan=true
getter on a class: median of 7 runs 3.7 ms, reader TurboFan=true
getter in an object literal: median of 7 runs 122.2 ms, reader TurboFan=true
Proxy with a get trap: median of 7 runs 148.9 ms, reader TurboFan=true
```
</details>

<details><summary>Lab: for-in-over-array (loops.mjs). Sum a 10,000-element array, 1,000 calls per run, one function per loop</summary>

```js
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const arr = Array.from({ length: 1e4 }, (_, i) => i & 1023);
const loops = {
  'for (let i = 0; ...)': (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; },
  'for...of': (a) => { let s = 0; for (const v of a) s += v; return s; },
  'forEach': (a) => { let s = 0; a.forEach((v) => { s += v; }); return s; },
  'for...in': (a) => { let s = 0; for (const k in a) s += a[k]; return s; },
};
for (const [label, f] of Object.entries(loops)) {
  for (let i = 0; i < 5000; i++) f(arr); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) f(arr); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${label}: median of 7 runs ${median(t).toFixed(1)} ms, TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
}
for (const k in [7]) console.log('for...in key:', JSON.stringify(k), typeof k);
```
Output of `node --allow-natives-syntax loops.mjs`:
```text
for (let i = 0; ...): median of 7 runs 5.0 ms, TurboFan=true
for...of: median of 7 runs 5.9 ms, TurboFan=true
forEach: median of 7 runs 25.7 ms, TurboFan=true
for...in: median of 7 runs 153.7 ms, TurboFan=true
for...in key: "0" string
```
</details>

**Prototype changes**

| Class | Signals in code | Fix | Before → after | Check |
|---|---|---|---|---|
| `builtin-prototype-patching` | Writes to built-in prototypes anywhere in the process: `Array.prototype.x = …`, `Object.prototype[k] = …`, `Array.prototype[Symbol.iterator] = …`, `Object.defineProperty(Array.prototype, …)`, `Array.prototype.constructor = …`, a `Symbol.species` override; polyfills applied without a feature check; test, monitoring or legacy libraries that patch built-ins | Do not patch: use helper functions or a subclass; polyfill only what the engine lacks, which MDN gives as the only good reason to extend a built-in prototype (to backport features of newer engines) ✅[^mdn-protochain] | One line, process-wide: a protector flips to false and every later call of the affected built-ins takes a slower path. In the lab, writing `Array.prototype.constructor` (even the same value) flipped the species protector and `a.slice()` went from 3.7 to 6.0 ms up to 236.5 to 259.8 ms; patching the array iterator flipped the iterator protector and `[...a]` went from 4.0 to 4.7 ms up to 159.0 to 166.6 ms; `Object.prototype[0] = …` flipped the no-elements protector and `a.map(f)` went from 59.4 to 70.8 ms up to 590 to 959 ms (10,000 elements, 1,000 calls), all ranges over four runs, measured here ✅[^lab], in the first run (2026-11-26); in the re-run (2026-11-28, after the restart; load not recorded), runs 3 to 5: `a.slice()` 3.7 → 238.2 to 252.3 ms, `[...a]` 3.9 to 4.0 → 166.5 to 173.7 ms, `a.map(f)` 59.1 to 60.2 → 594.6 to 611.2 ms (runs 1 and 2, started loaded: 5.4 and 13.3 → 455.8 and 327.1 ms, 10.3 and 9.9 → 280.3 and 196.6 ms, 119.3 and 185.6 → 597.5 and 872.6 ms) ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine; load 1.93 to 2.92 at the start of the runs): `a.slice()` 3.7 → 235.8 to 236.6 ms, `[...a]` 3.9 → 159.7 to 160.2 ms, `a.map(f)` 59.2 to 60.2 → 590.0 to 596.5 ms ✅[^lab-matrix] | In a test that loads the whole app: `%ArraySpeciesProtector()`, `%ArrayIteratorProtector()` and `%NoElementsProtector()` with `--allow-natives-syntax` all print `true` ✅[^lab] |
| `prototype-set-per-object` | `Object.setPrototypeOf(obj, proto)`, `obj.__proto__ = proto` or a `{ __proto__: proto, … }` literal in a factory, a `map` callback or a deserializer that revives class instances from `JSON.parse` | `class` plus `new`, or `Object.create(proto)` then assign the fields; MDN advises `Object.create()` over setting `[[Prototype]]` ✅[^mdn-setproto] | Per object a prototype change → a plain allocation. MDN calls changing `[[Prototype]]` a very slow operation in every engine ✅[^mdn-setproto]; in the lab, building 10⁶ objects took 74.0 to 79.3 ms with `setPrototypeOf` and 66.6 to 75.6 ms with a `__proto__` literal, against 2.7 to 2.9 ms with a class and 3.4 to 4.1 ms with `Object.create`, and in all four ways two objects shared one map (later reads were not timed) ✅[^lab], in the first run (2026-11-26); in the re-run (2026-11-28, after the restart; load not recorded), runs 3 to 5: 74.2 to 75.3, 66.9 to 68.3, 2.6 to 2.8 and 3.4 to 6.9 ms (`Object.create` 3.5, 3.4 and 6.9), maps shared again (runs 1 and 2, started loaded: `setPrototypeOf` 78.6 and 77.6 ms, literal 67.3 and 70.1 ms) ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine; load 1.68 to 2.70 at the start of the runs): 73.0 to 75.6, 66.4 to 69.7, 2.6 to 2.7 and 3.4 to 6.8 ms (`Object.create` 3.4, 3.4 and 6.8), maps shared again ✅[^lab-matrix] | Allocation-path CPU profile: no prototype-setting runtime frames after the fix; the creation loop scales like the class version |

<details><summary>Lab: builtin-prototype-patching (protect.mjs). Run once per patch: `<none|species|iterator|elements>`</summary>

```js
const patch = process.argv[2];
if (patch === 'species') Array.prototype.constructor = Array; // same value, still a write
if (patch === 'iterator') { const it = Array.prototype[Symbol.iterator]; Array.prototype[Symbol.iterator] = function () { return it.call(this); }; }
if (patch === 'elements') Object.prototype[0] = 'x';
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const arr = Array.from({ length: 1e4 }, (_, i) => i);
const ops = { 'spread [...a]': (a) => [...a].length, 'a.map(f)': (a) => a.map((x) => x + 1).length, 'a.slice()': (a) => a.slice().length };
const out = [];
for (const [label, f] of Object.entries(ops)) {
  for (let i = 0; i < 3000; i++) f(arr);
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) f(arr); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  out.push(`${label} ${median(t).toFixed(1)} ms`);
}
console.log(`patch=${patch}: protectors species=${%ArraySpeciesProtector()} iterator=${%ArrayIteratorProtector()} noElements=${%NoElementsProtector()} | medians of 7 runs: ${out.join(', ')}`);
```
Output of `sh -c 'for p in none species iterator elements; do node --allow-natives-syntax protect.mjs $p; done'`:
```text
patch=none: protectors species=true iterator=true noElements=true | medians of 7 runs: spread [...a] 4.7 ms, a.map(f) 63.4 ms, a.slice() 4.1 ms
patch=species: protectors species=false iterator=true noElements=true | medians of 7 runs: spread [...a] 3.9 ms, a.map(f) 258.1 ms, a.slice() 236.5 ms
patch=iterator: protectors species=true iterator=false noElements=true | medians of 7 runs: spread [...a] 166.6 ms, a.map(f) 58.1 ms, a.slice() 1.8 ms
patch=elements: protectors species=true iterator=true noElements=false | medians of 7 runs: spread [...a] 159.7 ms, a.map(f) 589.9 ms, a.slice() 627.4 ms
```
</details>

<details><summary>Lab: prototype-set-per-object (setproto.mjs). Build 10⁶ objects that inherit `getX()` four ways, then compare maps</summary>

```js
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
class Point { constructor(x) { this.x = x; } getX() { return this.x; } }
const proto = { getX() { return this.x; } };
function viaClass(n) { let o; for (let i = 0; i < n; i++) o = new Point(i); return o; }
function viaLiteral(n) { let o; for (let i = 0; i < n; i++) o = { __proto__: proto, x: i }; return o; }
function viaCreate(n) { let o; for (let i = 0; i < n; i++) { o = Object.create(proto); o.x = i; } return o; }
function viaSetPrototypeOf(n) { let o; for (let i = 0; i < n; i++) o = Object.setPrototypeOf({ x: i }, proto); return o; }
for (const f of [viaClass, viaLiteral, viaCreate, viaSetPrototypeOf]) {
  for (let i = 0; i < 200; i++) f(1e4); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); f(1e6); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${f.name}: 1e6 objects, median of 7 runs ${median(t).toFixed(1)} ms, two objects share a map: ${%HaveSameMap(f(1), f(1))}`);
}
```
Output of `node --allow-natives-syntax setproto.mjs`:
```text
viaClass: 1e6 objects, median of 7 runs 2.7 ms, two objects share a map: true
viaLiteral: 1e6 objects, median of 7 runs 68.4 ms, two objects share a map: true
viaCreate: 1e6 objects, median of 7 runs 3.7 ms, two objects share a map: true
viaSetPrototypeOf: 1e6 objects, median of 7 runs 76.1 ms, two objects share a map: true
```
</details>

## Lookup notes
- **Sizes decide.** On V8 13.6 the flag defaults `--invocation-count-for-maglev=400` and `--invocation-count-for-turbofan=3000` (the source sets Maglev to 1000 on Android) ✅[^v8-flags] ✅[^lab]; V8 12.4, 14.1 and 15.0 print the same two defaults, but Node.js 22 (V8 12.4) has Maglev off by default (`--no-maglev`) ✅[^lab-matrix]; tier-up also depends on feedback and budgets that no run here measured. Code that runs a few times per process (start-up, configuration, a CLI command) never reaches those tiers, so none of these classes is a finding there.
- **Not a problem when.**

| Class | Not a problem when |
|---|---|
| `megamorphic-access-site` | The helper is not hot (an admin page, start-up); the loop body does far more work than the read (I/O, a regex). 2 to 4 shapes stay polymorphic, not megamorphic, but 4 shapes still cost more than one in the lab (45.2 to 54.4 against 10.3 to 11.7 ms in the first run, 2026-11-26) ✅[^lab]; in the re-run (2026-11-28, after the restart) 45.0 to 57.4 against 10.3 to 11.7 ms in runs 3 to 5, 4.3 to 4.9 times ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine) 45.2 to 46.2 against 10.3 ms, 4.4 to 4.5 times ✅[^lab-matrix] |
| `type-unstable-site` | The second type arrives once at start-up and never again on the hot path; the value is legitimately a double (money in floating point, ratios): doubles throughout are one type. With pointer compression on (Electron 43 with V8 15.0; Node.js 24.22.3 with V8 13.6), a 32-bit result above 2³⁰ − 1 is a heap number even with `\| 0`; it caused no deopt in the lab script on Electron 43, but on the Node.js 24.22.3 build (V8 13.6, emulated) the `\| 0` hash deopted once (`not a Smi`) in 7 of 12 lab runs and in 1 of 6 runs of the mid-key probe in the re-run (2026-11-28, after the restart), and in 5 of 5 and 3 of 5 in the first run (2026-11-27): in some runs, not in all ✅[^lab-matrix] |
| `oversized-function` | The function runs once (a module body, generated start-up code); it is hot only in small helpers it calls, which are compiled on their own |
| `direct-eval-scope` | The function is called a handful of times (a REPL, a build script); the eval is indirect, which runs in the global scope and does not read local variables ✅[^mdn-eval] |
| `proxy-in-hot-loop` | The proxy is read a few times per request (a config object, a handler at the boundary); the loop is over a short list; the framework needs the tracking for correctness, as in a Vue template that must re-render on change |
| `for-in-over-array` | The target is a plain object used as a record with own data properties, where `for…in` lists its keys; the array has a handful of elements |
| `builtin-prototype-patching` | Rarely, because the effect is process-wide and lasts: the accepted case is a polyfill for a feature the engine lacks ✅[^mdn-protochain], loaded only on such engines; a short-lived script that does little array work |
| `prototype-set-per-object` | A few objects are built (one prototype set at start-up); objects are revived once per process, not per request |

- **Belongs to an existing class.**
  - An object literal with a getter or setter (`{ _a: 1, get a() { … } }`) is in dictionary mode on V8 13.6 (`%HasFastProperties` false), and reading its getter 10⁷ times took 122.2 to 122.8 ms against 3.5 to 4.1 ms for a getter on a class, in three runs measured here ✅[^lab] in the first run (2026-11-26), and 121.9 to 131.5 ms against 3.6 to 3.7 ms (33 to 37 times) in runs 3 to 5 of the re-run (2026-11-28, after the restart; runs 1 and 2, started loaded: 194.8 and 310.0 ms against 5.1 ms) ✅[^lab-matrix], and 124.8 to 132.9 ms against 3.5 to 3.7 ms (34 to 38 times) in the third run (2026-11-28, evening, quiet machine) ✅[^lab-matrix] → `object-shape-instability` (language-runtimes catalog): a new signal for "dictionary properties"; fix with a class or one shared prototype.
  - Two to four shapes at a site from construction order, conditional fields or `delete` → `object-shape-instability`; `megamorphic-access-site` is for many shapes that are each stable. Reads past `arr.length` and arrays mixing small integers, doubles and objects → `object-shape-instability`.
  - Closures or `bind` created per iteration and kept → `allocation-gc` (`problem-classes.md`); a regex, formatter or `new Function(sameSource)` built per call → `hot-path-constants` or `caching-recomputation` (`problem-classes.md`).
  - Arrays of `{x, y}` objects for numeric work, where typed arrays per field fit → `data-layout-locality` (`problem-classes.md`).
  - `arguments` passed on or written in sloppy mode: no class. The lab shows TurboFan still compiles such functions ✅[^lab]; spreading a large `arguments` or array into a call → `spread-args-unbounded` (`problem-classes-javascript-language.md`).
- **Corrections found while checking the sources (2026-11-26).**
  - Older advice says that `try`/`catch`, `arguments`, `eval`, `with`, `for…in` and closures stop a function from being optimized. On V8 13.6 TurboFan compiled every one of them ✅[^lab], and on V8 12.4, 14.1, 15.0 and 15.8 (Chrome 158) too (on 14.1 and later read from bit 32) ✅[^lab-matrix]. The cost of `eval` and `with` today is per-call allocation and context access (`direct-eval-scope`), not a refusal to optimize; MDN still says `with` "makes optimization impossible" ✅[^mdn-with], which the lab contradicts for V8 13.6 (TurboFan compiled the `with` function in the one-function run).
  - `const` against `let`: identical bytecode for the same function on V8 13.6 ✅[^lab]. Not a performance choice.
  - `forEach` against `for`: on this shape (a closure that adds to a captured `s`), `forEach` took 25.7 ms in all three runs against 5.0 to 5.3 ms for numeric `for`, while `for…of` took 5.9 to 6.8 ms, measured here ✅[^lab]; on V8 12.4 (Node.js 22.23.4) the gap was smaller, 9.6 to 12.4 ms against 5.2 to 6.1 ms ✅[^lab-matrix]. Those are the first run (2026-11-26 on the baseline, 2026-11-27 on V8 12.4); in the re-run (2026-11-28, after the restart; load not recorded) `forEach` took 25.7 to 25.8 ms against 4.8 to 5.8 ms for numeric `for` and 5.9 to 6.4 ms for `for…of` (runs 3 to 5; 4.4 to 5.4 times), and on V8 12.4 9.6 to 11.2 ms against 5.2 to 5.7 ms (1.8 to 2.0 times: 1.85, 1.96 and 1.87 in the three runs) ✅[^lab-matrix]. In the third run (2026-11-28, evening, quiet machine) `forEach` took 25.7 to 25.8 ms against 5.1 to 5.2 ms for numeric `for` and 5.9 to 6.0 ms for `for…of` (4.9 to 5.1 times), and on V8 12.4 9.5 to 9.6 ms against 5.0 to 5.1 ms (1.86, 1.92 and 1.90 times) ✅[^lab-matrix]. The old advice is partly true; it is not a class because the cost is a constant factor per element and the fix is a style choice. The gap seen here includes warm-up: a longer run of the same comparison found `forEach` about 1.8 to 1.9 times slower than `for` once the whole function was TurboFan code ([v8-compiler-pipeline-deep-dive.md](../../js-runtime/v8-compiler-pipeline-deep-dive.md)).
  - MDN says a `__proto__` key in an object literal is "optimized, and can even be more performant than `Object.create`" ✅[^mdn-protochain]. In the lab function, with the prototype held in a variable, the literal took 66.6 to 75.6 ms per 10⁶ objects, about the cost of `setPrototypeOf` and 16 to 22 times `Object.create` ✅[^lab]; on V8 12.4 the literal took 24.8 to 27.4 ms, still about the cost of `setPrototypeOf` but only 3.3 to 3.8 times `Object.create` ✅[^lab-matrix], in the first run; in the re-run (2026-11-28, after the restart; load not recorded) the literal took 66.9 to 68.3 ms against 74.2 to 75.3 ms for `setPrototypeOf`, 19.1 and 19.7 times `Object.create` (3.5 and 3.4 ms) in runs 3 and 4 and 9.9 times in run 5, where `Object.create` took 6.9 ms; on V8 12.4 24.7 to 25.8 ms against 28.6 to 29.6 ms, 3.6 to 3.7 times `Object.create` (6.7 to 7.2 ms) ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine) 66.4 to 69.7 ms against 73.0 to 75.6 ms for `setPrototypeOf`, 19.7 and 19.5 times `Object.create` (3.4 ms) in runs 1 and 2 and 10.3 times in run 3, where `Object.create` took 6.8 ms; on V8 12.4 24.5 to 24.7 ms against 28.4 to 29.2 ms, 3.4 to 3.7 times `Object.create` (6.7 to 7.2 ms) ✅[^lab-matrix]; so over the three runs the literal costs about what `setPrototypeOf` costs and several to about twenty times `Object.create`; this is one shape on V8 13.6, and the MDN sentence is not tested for other forms.
  - A getter is cheap on a class (about the cost of a data property in the lab) but not in an object literal (dictionary mode) ✅[^lab]: "getters are slow" and "getters are free" are both wrong as general rules.
  - Per the V8 blog post of 5 October 2017, the proxy path made at least 4 jumps between the C++ and JavaScript runtimes before a port to CodeStubAssembler ✅[^v8-proxies]; that post is old, and the lab cost above is what V8 13.6 shows.
- **What the sources do not say.**
  - The polymorphic limit is the macro `DEFAULT_MAX_POLYMORPHIC_MAP_COUNT 4` in the V8 13.6.233.17 source ✅[^v8-flags], and the Node.js 24.22.1 binary prints the same default ✅[^lab]. No V8 docs page states it, and no run here tried a build with another value.
  - No official page gives a cost per `Proxy` trap, per deopt or per protector; every number here is a lab median on one machine.
  - V8 flags and natives used in the checks may change in any Node.js release ✅[^node-cli].
  - The lab timing of a 2,900-statement against a 3,000-statement function under normal tier-up was not stable from run to run (the tier reached varied), so the doc states only the forced-compile result for `oversized-function`.

<details><summary>Lab: corrections (status.js, constlet.js, constlet.sh). Sloppy-mode script; each function is warmed up, then compiled with TurboFan on its next call</summary>

```js
function check(name, f, ...args) {
  %PrepareFunctionForOptimization(f); f(...args); f(...args);
  %OptimizeFunctionOnNextCall(f); f(...args);
  console.log(`${name}: TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
}
check('try/catch', function (o) { try { return o.a + 1; } catch (e) { return 0; } }, { a: 1 });
check('arguments passed to slice', function () { return Array.prototype.slice.call(arguments); }, 1, 2);
check('arguments[0] written (sloppy)', function (a) { arguments[0] = 2; return a; }, 1);
check('direct eval', function (x) { return eval('x + 1'); }, 1);
check('with', function (o) { with (o) { return a + 1; } }, { a: 1 });
check('for...in over an array', function (a) { let s = 0; for (const k in a) s += a[k]; return s; }, [1, 2, 3]);
check('forEach with a closure', function (a) { let s = 0; a.forEach((v) => { s += v; }); return s; }, [1, 2, 3]);
check('Proxy get', function (p) { return p.a; }, new Proxy({ a: 1 }, { get: (t, k) => t[k] }));
```
```js
function withLet(a) { let k = 3; let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * k; return s; }
function withConst(a) { const k = 3; let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * k; return s; }
withLet([1, 2]); withConst([1, 2]);
```
```sh
for f in withLet withConst; do
  node --print-bytecode --print-bytecode-filter=$f constlet.js | grep -E '@ +[0-9]+ :' | sed -E 's/.*@ +[0-9]+ : [0-9a-f ]+//; s/\((0x[0-9a-f]+|[0-9A-F]{16}) @ [0-9]+\)//' > /tmp/$f.txt
  echo "$f: $(wc -l < /tmp/$f.txt) bytecodes"
done
cmp -s /tmp/withLet.txt /tmp/withConst.txt && echo "bytecode identical" || echo "bytecode differs"
```
Output of `node --allow-natives-syntax status.js; sh constlet.sh`:
```text
try/catch: TurboFan=true
arguments passed to slice: TurboFan=true
arguments[0] written (sloppy): TurboFan=true
direct eval: TurboFan=true
with: TurboFan=true
for...in over an array: TurboFan=true
forEach with a closure: TurboFan=true
Proxy get: TurboFan=true
withLet: 23 bytecodes
withConst: 23 bytecodes
bytecode identical
```
</details>

- **Other builds and versions (2026-11-27).** Every lab script above was re-run on six more builds and in Chrome 158 (E10), and two differences on two more builds (E6, E8) ✅[^lab-matrix]:

| Id | Build | What differs from the baseline |
|---|---|---|
| E0 | Node.js 24.22.1, V8 13.6.233.17, linux arm64 Docker, pointer compression off | Baseline: the outputs above |
| E1 | Node.js 24.22.1 on macOS 26.1 arm64 | Operating system only |
| E2 | Node.js 24.22.1, linux x64 Docker, emulated on Apple M2 | CPU architecture, emulated; timings not judged |
| E3 | Node.js 22.23.4, V8 12.4.254.21, macOS arm64 | Older V8 |
| E4 | Node.js 25.7.0, V8 14.1.146.11, macOS arm64 | Newer V8 |
| E7 | Electron 43.7.7 run as Node, V8 15.0.245.31, macOS arm64 | Newer V8, pointer compression on (Smis from −2³⁰ to 2³⁰ − 1), V8 sandbox on |
| E9 | Node.js 24.22.3, V8 13.6.233.17-node.63, linux x64 Docker emulated: the Node.js project's unofficial pointer-compression build | Against E2, pointer compression on only (sandbox off); run with `--turbofan` beside E2 with `--turbofan`; timings not judged |
| E6 | Deno 2.9.8, V8 15.0.245.2, linux arm64 Docker, pointer compression off, V8 sandbox off | Narrowing runs only: V8 15.0 without Electron and without the sandbox |
| E8 | Electron 38.8.6 run as Node, V8 14.0.365.10, macOS arm64, pointer compression and V8 sandbox on | Narrowing runs only: another Electron build, older V8 |
| E10 | Google Chrome 158.0.8127.89, V8 15.8.62.31, macOS 26.1 arm64, headless, the script inlined in a `file://` page | Chrome itself: newer V8, pointer compression on; no Node.js API, V8's own trace and log output not readable; timings valid (native arm64) |

| Lab (claim it backs) | E1 | E2 | E3 | E4 | E7 | E9 | E10 | W (Windows x64: 24 · 22 · 25) |
|---|---|---|---|---|---|---|---|---|
| mega.sh (`P -> N` above 4 shapes, default 4, cost order 1 < 4 < 8) | same | same | differs | same | differs | same | same (page variant; IC log: cannot run) | same · as E3 · same |
| overflow.sh (`reason: overflow`, `Math.imul` stays a Smi, mixed sum slower) | same | differs | same | same | same | differs | same (page variant; deopt trace: cannot run) | same · same · same |
| big.sh (TurboFan refuses above 61,440 bytes, Maglev compiles) | same | differs | differs | differs | differs | same | differs (bytecode, opt trace: cannot run) | same · as E3 · as E4 |
| evalcost.sh (context and arguments per call, scavenges) | same | differs | differs | differs | differs | differs | differs (page variant; scavenges, bytecode: cannot run) | same, scavenge count unreadable (trace order) · same · as E4 |
| access.mjs (literal getter in dictionary mode, proxy cost) | same | differs | same | differs | differs | same | differs (page variant) | same · same · as E4 |
| loops.mjs (`for…in` cost, string key) | same | differs | same | differs | differs | same | differs (page variant) | same · same · as E4 |
| protect.mjs (protectors flip, built-ins slow down) | same | same | differs (`Object.prototype[0]` → `a.slice()`: no slowdown in the first run, 2.4 to 2.6 times in the re-run, 2.5 to 3.1 times in the third run ✅[^lab-matrix]) | differs (same pair: no slowdown in the first run, 2.9 times in one re-run run of three, not slower in any of three third-run runs ✅[^lab-matrix]) | differs | same | differs (page variant) | same · differs (`a.slice()` 4.0 to 4.6 times) · as E4 |
| setproto.mjs (prototype setting costs, maps shared) | same | same | same | same | same | same | same (page variant) | same · same · same |
| status.js, constlet.sh (corrections: TurboFan compiles, `let` = `const`) | same | differs | same | differs | differs | same | differs (constlet.sh: cannot run) | same (`constlet.sh` with the Windows address form) · same · as E4 |

The flag defaults were the same on all seven builds: `--max-valid-polymorphic-map-count=4`, `--max-optimized-bytecode-size=61440`, `--invocation-count-for-maglev=400`, `--invocation-count-for-turbofan=3000`. Every timing order held on E1, E3, E4, E7 and E10 in three runs each (two noisy runs re-run alone held too); E2 timings were not judged. That is the first run (2026-11-27); in the re-run (2026-11-28, after the restart; one timing run at a time, load not recorded) every order held again in three runs on each of E1, E3, E4 and E7 and in five on E0 ✅[^lab-matrix]. In the third run (2026-11-28, evening, quiet machine; one timing run at a time, one-minute load average 1.56 to 2.98 at the start of the runs) every order held again in three runs on each of E0, E1, E3, E4 and E7 and in Chrome 158, headless in both modes and in a visible window ✅[^lab-matrix]. What differs:
  - Re-run ratios per build (2026-11-28, after the restart; three runs each; E0: runs 3 to 5) ✅[^lab-matrix]: 8 shapes / 1 shape E0 5.5 to 7.8, E1 5.3 to 5.8, E3 5.3 to 5.4, E4 5.4 to 6.8, E7 5.2; mixed / clean sum E0 2.7 to 3.0, E1 2.8 to 2.9, E3 2.8, E4 2.9 to 3.9, E7 2.5 to 3.0; `withEval` / plain E0 10 to 22, E1 6.4 to 51, E3 56 to 58, E4 3.8 to 10.6, E7 7.4 to 15.9 (plain took 0.3 to 5.3 ms, a few steps of the timer at the low end, so this ratio is not stable); Proxy / plain E0 41 to 42, E1 38 to 41, E3 31 to 33, E4 39 to 48, E7 39 to 41; literal getter / class getter E0 33 to 37, E1 32 to 34, E3 24 to 25, E4 27 to 31, E7 19 to 20; `for…in` / numeric `for` E0 27 to 33, E1 29 to 30, E3 29, E4 34 to 41, E7 18 to 22; `forEach` / numeric `for` E0 4.4 to 5.4, E1 5.1 to 5.3, E3 1.8 to 2.0 (1.85, 1.96, 1.87), E4 5.4 to 6.0, E7 3.6 to 4.3; species patch, `a.slice()` E0 64 to 68 times, E1 86 to 90, E3 57 to 65, E4 62 to 97, E7 217 to 258; `__proto__` literal / `Object.create` E0 9.9 to 19.7, E1 9.7 to 10.0, E3 3.6 to 3.7, E4 10.1 to 26.5, E7 38 to 40 (`Object.create` took 6.1 to 6.9 ms in the runs that gave about 10, 3.0 to 3.5 ms in the others on E0 and E4). Scavenges: 1,084 on E0, E1 and E4, 1,102 on E3, 542 on E7, as in the first run.
  - Third-run ratios per build (2026-11-28, evening, quiet machine; three runs each, one-minute load average 1.64 to 2.96 at the start of the runs on these builds) ✅[^lab-matrix]: 8 shapes / 1 shape E0 5.7, E1 5.5 to 5.8, E3 5.2 to 5.6, E4 5.5 to 5.7, E7 5.2 to 5.3; mixed / clean sum E0 2.9 to 3.0, E1 2.8 to 3.0, E3 2.8 to 2.9, E4 2.9 to 3.0, E7 3.1; `withEval` / plain E0 13 to 18, E1 12 to 51, E3 55 to 57, E4 13 to 25, E7 6.1 to 10.2 (plain took 0.3 to 1.8 ms; `withEval` 11.0 to 20.2 ms); Proxy / plain E0 41 to 42, E1 38 to 42, E3 33 to 36, E4 42 to 44, E7 40 to 42; literal getter / class getter E0 34 to 38, E1 34 to 35, E3 26, E4 31 to 33, E7 20; `for…in` / numeric `for` E0 30, E1 30 to 31, E3 29 to 30, E4 35, E7 22 to 23; `forEach` / numeric `for` E0 4.9 to 5.1, E1 5.1 to 5.2, E3 1.9 (1.86, 1.92, 1.90), E4 5.4 to 5.5, E7 4.2 to 4.3; species patch, `a.slice()` E0 64 times, E1 86 to 88, E3 55 to 69, E4 89 to 92, E7 206 to 252; `__proto__` literal / `Object.create` E0 10.3 to 19.7, E1 9.7 to 9.9, E3 3.4 to 3.7, E4 9.8 to 22.5, E7 39 (`Object.create` took 6.1 to 6.8 ms in the runs that gave about 10, 2.7 to 3.4 ms in the others on E0 and E4). Scavenges: 1,084 on E0, E1 and E4, 1,102 on E3, 542 on E7, as in both earlier runs. The three runs together: every ratio except `withEval` / plain lies within or next to the re-run's range; the baseline values of the third run are those of the re-run's runs 3 to 5, so the higher times of its two loaded runs went with the load (they did not come back on the quiet machine); `withEval` / plain moved again (E4 3.8 to 10.6, then 13 to 25), so it stays a ratio that is not stable.
  - TurboFan bit (E4, E7, E10): `%GetOptimizationStatus` gives TurboFan as bit 32 and Maglev as bit 16 on V8 14.1, 15.0 and 15.8, against 64 and 32 on V8 12.4 and 13.6, so every `TurboFan=` line prints `false` there. Read with the new bits, every TurboFan claim held, except that the `forEach` loop function of loops.mjs was not yet TurboFan code at the end.
  - TurboFan off (E2): this emulated x64 build prints `default: --no-turbofan`, so every `TurboFan=` line is `false`, and the `reason: overflow` deopt line showed in only 1 or 2 of 9 runs. With `--turbofan`, big.mjs and status.js gave the baseline result, and the deopt line showed in 4 of 6 runs (cause not isolated).
  - `oversized-function`, Maglev: V8 12.4 prints "Maglev is not enabled." (Node.js 22 defaults to `--no-maglev`). On V8 14.1 and 15.0, read with bits 32 and 16, big.mjs prints `Maglev=false` for all four sizes, also for 1,000 and 2,900 statements where TurboFan succeeded: its two functions have the same source. With different source text for the second function, it got Maglev code at 1,000 statements on both builds and at 3,000 on V8 14.1 only. Forced alone, Maglev compiled 3,000 and 6,000 statements on V8 14.1, on V8 13.6 with and without pointer compression (E9, E2), on E6, E8 and E10, but not on Electron 43.7.7: among the builds run this is specific to that build, cause not isolated (its V8 15.0 with the sandbox on, or Electron 43's build flags, remain) ✅[^lab-matrix]. The TurboFan limit and the bytecode lengths were the same everywhere.
  - `type-unstable-site`, pointer compression (E7): the doc's script gives the baseline output (the 40-character hash is 1,042,809,472, under 2³⁰). A key whose hash is 1,183,338,240 returned a heap number from both functions on E7 and E9 and a Smi on E1, E2, E3 and E4; no deopt on E7 and E1 to E4. E9 and E2 differ only in compression, and E2 gave a Smi, so pointer compression is the cause of the heap number ✅[^lab-matrix]. New on E9: the doc's script also logs `reason: not a Smi) in hashInt32` in 7 of 12 runs (re-run (2026-11-28, after the restart); 5 of 5 in the first run (2026-11-27)), never on E2 with `--turbofan` (0 of 16 runs: 0 of 10 in the first run, 0 of 6 in the re-run) or E7 (0 of 3); the final `hashInt32(long)` is still a Smi. The mid-key probe on E9 logged the same line in 1 of 6 runs (re-run (2026-11-28, after the restart); 3 of 5 in the first run (2026-11-27); E2: 0 of 6 in the re-run and 0 of 5 in the first run); the deopt is of Maglev code, and the explanation of why a 32-bit result outside the 31-bit Smi range deopts a function trained on short keys is an inference, not shown by these runs.
  - `direct-eval-scope`, scavenges: 1,084 on V8 13.6 and 14.1, 1,102 on V8 12.4, 542 on E7 and E9; E2 with `--turbofan` gave 1,084, so pointer compression is the cause ✅[^lab-matrix]. On E9 and E2 the plain function was not yet TurboFan code at the end (emulation). Bytecode, allocations and the 15 context-slot accesses were the same.
  - Timing ratios that changed: on V8 12.4 `forEach` was about twice numeric `for` (baseline about five times), and the `__proto__` literal 3.3 to 3.8 times `Object.create` (baseline 16 to 22), in the first run; in the re-run (2026-11-28, after the restart) 1.8 to 2.0 times against 4.4 to 5.4 on the baseline, and 3.6 to 3.7 times against 9.9 to 19.7 ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine) 1.9 times against 4.9 to 5.1, and 3.4 to 3.7 times against 10.3 to 19.7 ✅[^lab-matrix]. The `Object.prototype[0]` patch slowed `a.slice()` about 150 to 200 times on V8 13.6 (E0, E1) and far less or not at all on V8 12.4, 14.1, 15.0 or 15.8: first run, with the patch, E1 585.8 to 653.9 ms, E3 10.6 to 11.6 ms, E4 1.4 to 2.4 ms, E7 0.7 to 1.7 ms; re-run, without → with the patch, E0 3.7 → 564.7 to 568.4 ms (runs 3 to 5: 568.4, 565.2, 564.7; the two early runs, left out of the ranges because the machine was loaded, gave 5.4 → 563.0 and 13.3 → 667.5 ms), E1 2.8 to 3.1 → 543.7 to 582.8 ms, E3 3.9 to 4.5 → 10.0 to 11.4 ms (2.4 to 2.6 times; the first run kept no without-patch time for E3, and its with-patch 10.6 to 11.6 ms is close to these, so its reading "not slower" cannot be checked), E4 2.8 to 4.4 → 1.3, 1.3 and 12.6 ms (one run of three 2.9 times slower), E7 0.9 to 1.1 → 0.6 to 0.7 ms ✅[^lab-matrix] (reworded on 2026-11-28 from "but not on V8 12.4, 14.1, 15.0 or 15.8": the re-run's E3 runs and one E4 run were slower with the patch, by at most 3 times); third run (2026-11-28, evening, quiet machine), without → with the patch: E0 3.7 → 558.1 to 560.8 ms, E1 2.8 to 2.9 → 543.2 to 568.6 ms, E3 3.7, 4.0 and 4.6 → 11.5, 11.3 and 11.7 ms (3.1, 2.8 and 2.5 times; load 1.94 to 2.90 at the start of these runs), E4 2.8, 2.8 and 2.7 → 1.3, 1.3 and 1.2 ms (not slower in any of the three; load 1.94 to 2.91), E7 0.9 to 1.1 → 0.7 to 0.8 ms ✅[^lab-matrix]. The three runs together: on V8 12.4 the patch slowed `a.slice()` 2.4 to 3.1 times in all six runs that kept a without-patch time, with the with-patch time at 10.0 to 11.7 ms in all three runs; on V8 14.1 the 2.9 times of one re-run run did not come again; `a.map(f)` slowed on every build, in all three runs.
  - Output only, no claim changes: V8 12.4 lists another flag after `--max-valid-polymorphic-map-count` in the `grep -A1`; E7 and E8 log an extra `X -> X` line in the five.mjs IC list, E6 and E9 do not: the extra lines are property reads at line 2 of Electron's own start-up script `node:electron/js2c/node_init` (shown by the `script-source` line of the log; keys `Promise`, `ELECTRON_NO_ASAR`, `ELECTRON_EAGER_ASAR_HOOK_FOR_TESTING`, and on E8 also `blinkfetch`), not in `five.mjs`, and the `$4==2` filter catches them because that script's code is on its line 2; the `o.id` read gave the baseline transitions everywhere ✅[^lab-matrix]; the hash deopt prints once or twice from run to run.

Narrowing runs: E6 and E8 (five.mjs three runs each, big-maglev.mjs once per size):

| Difference seen on E7 | E6 (Deno 2.9.8) | E8 (Electron 38.8.6) | What the pair shows |
|---|---|---|---|
| Maglev forced alone refuses 3,000 and 6,000 statements | baseline (Maglev) | baseline (Maglev) | Specific to Electron 43.7.7 among the builds run; cause not isolated |
| Extra `X -> X` line in the five.mjs IC list | baseline | E7 result | Common to the two Electron builds: Electron's start-up code, not the `o.id` read |

Chrome 158 (E10): `chrome --headless=new --user-data-dir=<an empty folder> --enable-precise-memory-info --js-flags="<V8 flags>" --virtual-time-budget=120000 --dump-dom file://<page>`; the page inlines the script (as a module script for `.mjs` files) after a small script that collects its `console.log` lines into the page, and they are read from the dumped page. Status bits checked first on V8 15.8: a function kept from optimizing (`%NeverOptimizeFunction`) gives 65 = 1 + 64 (bit 64: no optimized code, as for any function that only ran in the interpreter), a forced TurboFan compile 41 = 1 + 8 + 32, a forced Maglev compile 25 = 1 + 8 + 16, as on V8 14.1 and 15.0. Seven scripts ran as page variants (`process.hrtime` replaced by `performance.now()`, `process.argv` by constants), which gave the baseline result on E1. Efficiency mode: in default headless Chrome the renderer is sometimes treated as a background process, and V8 then keeps functions in Maglev and never reaches TurboFan; it is a race between runs. In the access.mjs runs with default flags, the reader was TurboFan code in 12 of 15 runs and Maglev only in 3 of 15 (Proxy / plain 1.6 to 1.8 and literal getter / class getter 8 in those 3, against 10 to 22 and 18 to 20 in the other 12), in the first run (2026-11-27); in the re-run (2026-11-28, after the restart) TurboFan code in 2 of 3 default runs (11.0 and 10.9; 19.3 and 18.5) and Maglev in 1 (1.9; 8.3), and with the flag in 6 of 6 ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine) Maglev in 3 of 3 default runs (Proxy / plain 1.8, literal getter / class getter 8.1 to 8.2; one-minute load average 1.84 to 2.75 at their start) and TurboFan code with the flag in 3 of 3 ✅[^lab-matrix]. With the Chrome flag `--disable-renderer-backgrounding` (a Chrome flag, not a V8 flag; the figures below) the reader was TurboFan code in 3 of 3 access.mjs runs and the other timing scripts printed `TurboFan=true` for their timed functions in 3 of 3 runs, except the `forEach` function of loops.mjs, which was not TurboFan code in 3 of 3 runs in either mode, so efficiency mode is not its cause. A visible (non-headless) window was run for a probe and four scripts of the compiler deep dive (`js-runtime/v8-compiler-pipeline-deep-dive.md`, §6.2, §4.2 and §6.4), where the page in the front tab reached TurboFan in every run like the flagged run and a probe in a hidden tab, a minimized window or a covered window stayed Maglev code in every run, and on 2026-11-28 for this catalog's seven timing page variants, two runs each: every order held, and the ratios were those of the flagged runs or a little lower, except `withEval` / plain: in the first run (night to 2026-11-28, before the restart) 2.5 to 6.8 in four runs and 5.9, 8.4 and 14.8 in three later runs, in the re-run (2026-11-28, after the restart) 4.9 and 15.9 (the plain function taking 2.6 and 0.7 ms, a few steps of the 0.1 ms timer, with the machine loaded; corrected on 2026-11-28 from the saved outputs: was "0.8 to 4.7 ms"), against 20 to 31 in the flagged headless runs below, so in those two runs the visible-window result differed and the cause was not found. In the third run (2026-11-28, evening, quiet machine; three runs, the window visible and focused from the start to the end of each, one-minute load average 1.56 to 2.98 at the start of the runs) the visible window gave `withEval` / plain 10.1, 7.2 and 6.9 (plain 1.1 to 1.7 ms, `withEval` 11.1 to 11.7 ms) and the flagged headless runs 5.7, 8.2 and 6.3 (plain 1.3 to 1.8 ms, `withEval` 10.3 to 10.7 ms): on the quiet machine the two modes agree, `withEval` took about 10 to 12 ms in each, and the ratio follows the plain time, a few steps of the 0.1 ms timer ✅[^lab-matrix]. The other visible-window ratios of the third run: 8 shapes / 1 shape 4.5 to 5.1, mixed / clean sum 3.4 to 3.6, Proxy / plain 10.0 to 10.3, literal getter / class getter 18.2 to 18.5, `for…in` / numeric `for` 19.6 to 20.3, species patch, `a.slice()` 0.8 to 0.9 → 220.8 to 222.0 ms, `__proto__` literal / `Object.create` 39.9 to 40.1; every order held ✅[^lab-matrix]. Timing ratios, Chrome 158 against the baseline, with `--disable-renderer-backgrounding`, measured here (default headless in brackets, then the baseline; Maglev-only runs left out of the default headless range unless stated; see **How to read the timings** above). In the re-run (2026-11-28, after the restart), three to six runs each, the baseline figures from the re-run's E0 runs 3 to 5 (load not recorded): 8 shapes / 1 shape 5.0 to 5.2 (4.9 to 5.3 in 3 default headless runs; baseline 5.5 to 7.8); mixed / clean sum 3.2 to 3.9 (3.4 to 3.6; 2.7 to 3.0 on the baseline; the clean sum took 0.7 to 0.9 ms, a few steps of the 0.1 ms timer); `withEval` / plain 8 to 35 (5.9 to 20.6; 10 to 22; plain took 0.3 to 1.4 ms, a few steps of the timer, so this ratio is not stable); Proxy / plain 11 to 12 (10.9 to 11.0 in the 2 default runs that reached TurboFan; 41 to 42); literal getter / class getter 17 to 19 (18.5 to 19.3; 33 to 37); `for…in` / numeric `for` 21 to 23 (22.2 to 22.9 in the 2 default runs whose loops were TurboFan code, 15.5 in the third, where every loop was not TurboFan code; 27 to 33); species patch, `a.slice()` 0.9 to 1.3 → 227 to 250 ms (0.9 to 1.4 → 232 to 282; 3.7 → 238 to 252); `__proto__` literal / `Object.create` 40 to 41 (41 to 43, and 8 in one run where `Object.create` took 7.0 ms; 19 to 20, and 9.9 in one run where `Object.create` took 6.9 ms; `Object.create` took 1.4 to 1.5 ms, near the timer step) ✅[^lab-matrix]. Corrected on 2026-11-28 from the saved outputs: the clean sum was given as 0.8 to 0.9 ms, the `__proto__` ratio as 40 to 42, and the baseline figures in this sentence (about 5; 2.7 to 2.9; about 14 to 22; 36 to 41; about 33; 29 to 33; 3.7 to 6.0 → 236 to 260; 16 to 22) were the first run's. In the first run (2026-11-27; the baseline figures from 2026-11-26), three runs each with the flag and 3 to 15 in default headless: 8 shapes / 1 shape 5.3 to 5.5 (4.1 to 5.4; baseline about 5); mixed / clean sum 3.4 to 4.5 (2.2 to 3.9; 2.7 to 2.9 on the baseline; the clean sum took 0.6 to 0.8 ms); `withEval` / plain 20 to 31 (5 to 31; baseline about 14; plain took 0.4 to 0.6 ms); Proxy / plain 12 to 14 (10 to 22; baseline 36 to 41); literal getter / class getter 19 (18 to 20; baseline about 33); `for…in` / numeric `for` 21 to 22 (21 to 22; baseline 29 to 33); species patch, `a.slice()` 0.9 to 1.0 → 221 to 237 ms (0.8 to 0.9 → 222 to 238; baseline 3.7 to 6.0 → 236 to 260); `__proto__` literal / `Object.create` 40 to 42 (8 to 41; baseline 16 to 22; `Object.create` took 6.9 ms in the default runs that gave 8, where its tier was not read). Every order held in both modes and in both runs ✅[^lab-matrix]. In the third run (2026-11-28, evening, quiet machine; three runs in each mode, one-minute load average 1.65 to 2.93 at the start of the headless runs; the baseline figures from the third run's E0 runs): 8 shapes / 1 shape 4.9 to 5.0 (4.0 to 5.1 in 3 default headless runs, the one-shape loop taking 15.1 and 15.2 ms in two of them; baseline 5.7); mixed / clean sum 3.4 to 3.9 (2.3 to 3.9; baseline 2.9 to 3.0; the clean sum took 0.7 to 1.2 ms); `withEval` / plain 5.7 to 8.2 (21.4 in the 1 default run at TurboFan, 14.3 and 16.8 in the 2 at Maglev; baseline 13 to 18; plain took 0.5 to 1.8 ms); Proxy / plain 10.6 to 10.8 (no default run reached TurboFan: 1.8 at Maglev; baseline 41 to 42); literal getter / class getter 18.9 to 19.4 (8.1 to 8.2 at Maglev; baseline 34 to 38); `for…in` / numeric `for` 21.3 to 21.9 (21.4 and 21.0 in the 2 default runs whose loops were TurboFan code, 15.9 in the third; baseline 30); species patch, `a.slice()` 0.8 to 0.9 → 219.5 to 230.0 ms (0.8 → 220.3 to 229.2; baseline 3.7 → 235.8 to 236.6); `__proto__` literal / `Object.create` 38.9 to 42.8 (40.5 and 42.8, and 8.2 in one run where `Object.create` took 6.8 ms; baseline 10.3 to 19.7; `Object.create` took 1.3 to 1.4 ms with the flag); every order held in both modes ✅[^lab-matrix]. Over the three runs the ratios of the flagged headless runs lie close together (8 shapes / 1 shape 4.9 to 5.5, Proxy / plain 10.6 to 14, `for…in` 21 to 23, the species patch about 170 to 290 times the unpatched `a.slice()`; the visible window's third-run ratios lay a little lower: 8 shapes / 1 shape 4.5 to 5.1, Proxy / plain 10.0 to 10.3, `for…in` 19.6 to 20.3), except `withEval` / plain (20 to 31, 8 to 35, then 5.7 to 8.2 on the quiet machine), whose plain side is a few timer steps: what all three runs support there is that `withEval` was several to tens of times slower, not a fixed ratio. What Chrome 158 does differently from the baseline:
  - `oversized-function`: the 3,000-statement function is TurboFan code: 41,747 bytes of bytecode (62,235 on V8 13.6), found by bisecting `--max-optimized-bytecode-size`; TurboFan compiled 4,000 statements and refused 4,500. Maglev: `Maglev=false` in big.mjs for all four sizes, as on V8 14.1 and 15.0 (same source); forced alone it compiled 1,000, 3,000 and 6,000 statements.
  - `builtin-prototype-patching`: only for `Object.prototype[0] = 'x'` and `a.slice()` (10,000 integers, 1,000 calls per run, median of 7 runs): 0.8 to 0.9 ms without the patch and 0.6 to 0.8 ms with it, while `%NoElementsProtector()` printed `false`, as on V8 12.4, 14.1 and 15.0, where this patch also slowed `a.slice()` far less than the 150 to 200 times of V8 13.6, or not at all: in the first run (2026-11-27) no slowdown was seen there; in the re-run (2026-11-28, after the restart; load not recorded) V8 12.4 was 2.4 to 2.6 times slower (3.9 to 4.5 → 10.0 to 11.4 ms), V8 14.1 2.9 times in one run of three (4.4 → 12.6 ms; 1.3 ms with the patch in the other two) and V8 15.0 not slower (0.9 to 1.1 → 0.6 to 0.7 ms) ✅[^lab-matrix]; in the third run (2026-11-28, evening, quiet machine) V8 12.4 2.5 to 3.1 times (3.7 to 4.6 → 11.3 to 11.7 ms), V8 14.1 not slower in any of three runs (2.7 to 2.8 → 1.2 to 1.3 ms) and V8 15.0 not slower (0.9 to 1.1 → 0.7 to 0.8 ms) ✅[^lab-matrix]; the same patch still slowed `a.map(f)`, 57 to 63 → 494 to 501 ms. The other two patches still slowed Chrome 158: the species patch took `a.slice()` from 0.8 to 0.9 to 222 to 238 ms, and the iterator patch took `[...a]` from 1.2 to 158 to 167 ms. Those are the first run (2026-11-27); in the re-run (2026-11-28, after the restart; three runs in each mode) `a.slice()` took 0.9 to 1.4 ms without the patch and 0.7 to 0.9 ms with `Object.prototype[0]`, `a.map(f)` 57.3 to 64.8 → 489.0 to 543.9 ms, the species patch 226.5 to 281.8 ms and the iterator patch 160.4 to 187.1 ms against 1.2 to 1.4 ms ✅[^lab-matrix]. In the third run (2026-11-28, evening, quiet machine; three runs in each mode) `a.slice()` took 0.8 to 0.9 ms without the patch and 0.6 to 0.8 ms with `Object.prototype[0]`, `a.map(f)` 55.8 to 57.7 → 483.2 to 498.4 ms, the species patch 219.5 to 230.0 ms and the iterator patch 157.1 to 157.6 ms against 1.1 to 1.3 ms ✅[^lab-matrix]. This is one patch on one built-in; patching built-in prototypes is not shown to be harmless in Chrome 158 or anywhere else.
  - Pointer compression on: the mid-key probe returned a heap number from both hash functions, as on E7 and E9; the doc's own key gave the baseline line.
  - `for-in-over-array` script: the `forEach` function was not TurboFan code at the end, as on E4 and E7. In the re-run (2026-11-28, after the restart) `for…in` took 149.9 to 165.2 ms against 7.1 to 7.2 ms for numeric `for` with the flag (21.1 to 22.9 times), and 157.4 and 162.8 ms against 7.1 ms in two default headless runs (22.2 and 22.9 times); in the third default run every loop was not TurboFan code, 171.8 against 11.1 ms (15.5 times) ✅[^lab-matrix]. In the third run (2026-11-28, evening, quiet machine) 145.0 to 146.5 ms against 6.7 to 6.8 ms with the flag (21.3 to 21.9 times), 145.7 and 145.1 ms against 6.8 and 6.9 ms in two default headless runs (21.4 and 21.0 times), and 166.9 against 10.5 ms (15.9 times) in the third default run, where again every loop was not TurboFan code ✅[^lab-matrix].
  - Lower ratios, same order: see the timing ratios above.

Could not be checked in Chrome: 8 parts of 5 scripts, one reason: they read V8's own output, which a headless page does not return (the `--log-ic` file of mega.sh, not written from the page; `--v8-options` flag defaults; `--trace-deopt` in overflow.sh; `--print-bytecode` and `--trace-opt` in big.sh; `--trace-gc` and `--print-bytecode` in evalcost.sh; `--print-bytecode` in constlet.sh). Scavenge counts were not replaced by heap growth: the claim is a count of collections.

<details><summary>Lab matrix: outputs that differ, and the probes (status-bits.mjs, big-maglev.mjs, overflow-pc.mjs), with E9 and E2, then E6, E8 and E10</summary>

```js
// status-bits.mjs: raw status after a forced TurboFan and a forced Maglev compile
const f = function (x) { return x + 1; }, g = function (x) { return x + 2; };
%PrepareFunctionForOptimization(f); f(1); f(2); %OptimizeFunctionOnNextCall(f); f(3);
%PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); g(3);
const bits = (v) => [...Array(20).keys()].filter((b) => v & (1 << b)).map((b) => 1 << b).join('+');
console.log(`TurboFan-forced: ${%GetOptimizationStatus(f)} = ${bits(%GetOptimizationStatus(f))} | Maglev-forced: ${%GetOptimizationStatus(g)} = ${bits(%GetOptimizationStatus(g))}`);
```
```js
// big-maglev.mjs <k>: Maglev forced alone on one function of k statements
const k = Number(process.argv[2]);
const g = new Function('i', 'let s = 0;\n' + Array.from({ length: k }, (_, j) => `s = (s + i * ${j}) | 0;`).join('\n') + '\nreturn s;');
%PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); g(3);
console.log(`${k} statements, Maglev forced alone: status ${%GetOptimizationStatus(g)}`);
```
The different-source probe is big.mjs with a different comment (`/*a*/`, `/*b*/`) at the start of each function body. overflow-pc.mjs is overflow.mjs with `long` replaced by `mid = '(((((('` and the last line printing `'mid key hash', hashGrow(mid), '| hashGrow(mid) is a small integer:', …` and the same for `hashInt32(mid)`. The different-source probe gives the first function the comment `/*a*/` and the second `/*b*/`, and reads TurboFan with bit 32 and Maglev with bit 16 on V8 14.1 and later. Each command is `node --allow-natives-syntax <script>` on the build named; E2 is `docker run --rm --network none --platform linux/amd64 … node:24.22.1-alpine-amd64 node …`.
```text
status-bits.mjs   E0, E1, E3: TurboFan-forced: 81 = 1+16+64 | Maglev-forced: 49 = 1+16+32 (E3: 129 = 1+128, "Maglev is not enabled.")
status-bits.mjs   E4, E7:     TurboFan-forced: 41 = 1+8+32 | Maglev-forced: 25 = 1+8+16
status-bits.mjs   E2:         TurboFan-forced: 129 = 1+128 | Maglev-forced: 49 = 1+16+32
big.sh            E3: Maglev is not enabled. / 1000 statements: TurboFan=true Maglev=false … 3000 statements: TurboFan=false Maglev=false
big.sh, bits 32/16, E4 and E7: 1000 and 2900 statements: TurboFan=true Maglev=false | 3000 and 6000 statements: TurboFan=false Maglev=false
big.sh, second function with different source text: E4: 1000 and 3000 statements Maglev=true | E7: 1000 Maglev=true, 3000 Maglev=false
big-maglev.mjs 3000 and 6000   E4: status 25 (Maglev) | E7: status 65 (interpreted)
overflow-pc.mjs   E1, E3, E4: mid key hash 1183338240 | hashGrow(mid) is a small integer: true | hashInt32(mid) is a small integer: true
overflow-pc.mjs   E7:         mid key hash 1183338240 | hashGrow(mid) is a small integer: false | hashInt32(mid) is a small integer: false
protect.mjs       patch=elements, a.slice(): E1 585.8 to 653.9 ms | E3 10.6 to 11.6 ms | E4 1.4 to 2.4 ms | E7 0.7 to 1.7 ms   (first run, 2026-11-27)
protect.mjs       patch=elements, a.slice(), re-run 2026-11-28 after the restart (load not recorded): E1 543.7 to 582.8 ms | E3 10.0 to 11.4 ms | E4 1.3, 1.3, 12.6 ms | E7 0.6 to 0.7 ms
E9 and E2 below: docker run --rm --network none --platform linux/amd64 … node --turbofan …; E9 mounts the pointer-compression build
overflow.sh       E9 (re-run (2026-11-28, after the restart), 12 runs: both lines in 7, neither in 5; the first run (2026-11-27) had both in 5 of 5): reason: overflow) in hashGrow / reason: not a Smi) in hashInt32 / hashGrow(long) is a small integer: false | hashInt32(long) is a small integer: true
overflow.sh       E2 (first run (2026-11-27): two sets of 5 runs; re-run (2026-11-28, after the restart): 6 runs): reason: overflow) in hashGrow in 3 of 5, 1 of 5 and 1 of 6 runs (emulation), no `not a Smi` line in 16 / the same small-integer line
overflow-pc.mjs   E9: mid key hash 1183338240 | hashGrow(mid) is a small integer: false | hashInt32(mid) is a small integer: false (--trace-deopt: reason: not a Smi) in hashInt32 in 1 of 6 runs, none in the other 5, re-run (2026-11-28, after the restart); 3 of 5 in the first run (2026-11-27); E2: none in 6, and none in 5 in the first run)
overflow-pc.mjs   E2: mid key hash 1183338240 | hashGrow(mid) is a small integer: true | hashInt32(mid) is a small integer: true (no deopt line)
evalcost.sh       E9: withEval: … scavenges so far: 542 | E2: withEval: … scavenges so far: 1084 (bytecode lines identical)
big-maglev.mjs 3000 and 6000   E9 and E2: status 49 (Maglev) | status-bits.mjs E9 and E2: TurboFan-forced 81, Maglev-forced 49
E6: `deno run -A --v8-flags=<flags> <script>` in `denoland/deno:alpine-2.9.8`; E8: `ELECTRON_RUN_AS_NODE=1 <Electron 38.8.6> <flags> <script>`; E10: as described above. Page variants, lines changed: the timing line (mega.mjs 15, deopt-cost.mjs 9, evalcost.mjs 7, access.mjs 5, loops.mjs 12, protect.mjs 12, setproto.mjs 11) `const t0 = process.hrtime.bigint();` → `const t0 = performance.now();` and `Number(process.hrtime.bigint() - t0) / 1e6` → `performance.now() - t0`; protect.mjs line 1 `process.argv[2]` → `'none'`, `'species'`, `'iterator'` or `'elements'`; big-maglev.mjs line 2 `Number(process.argv[2])` → `1000`, `3000` or `6000`; on E10 evalcost, access, loops, big and status also read `& 32` and `& 16`.
big-maglev.mjs 1000, 3000, 6000   E6, E8, E10: status 25, 25, 25 (Maglev) | E7: status 25, 65, 65
five.mjs IC list, line 2   E6 (3 runs): 0 -> 1, 1 -> P, P -> N, P -> P | E8 (3 runs): the same and X -> X; on E7 and E8 the X -> X entries read Promise, ELECTRON_NO_ASAR and ELECTRON_EAGER_ASAR_HOOK_FOR_TESTING (E8 also blinkfetch), at line 2 of `node:electron/js2c/node_init`
status bits       E10: NeverOptimizeFunction 65 = 1+64 | TurboFan-forced: 41 = 1+8+32 | Maglev-forced: 25 = 1+8+16
big.mjs, bits 32/16, E10: 1000, 2900 and 3000 statements: TurboFan=true Maglev=false | 6000 statements: TurboFan=false Maglev=false
TurboFan forced   E10: 2900, 3000, 3500, 4000 statements true | 4500, 5000, 6000 false (the same with --max-optimized-bytecode-size=61440 given)
3000 statements   E10: --max-optimized-bytecode-size=41746 false, 41747 true | E1, same method: 62234 false, 62235 true (the printed length)
overflow.mjs      E10: hashGrow(long) is a small integer: false | hashInt32(long) is a small integer: true
overflow-pc.mjs   E10: mid key hash 1183338240 | hashGrow(mid) is a small integer: false | hashInt32(mid) is a small integer: false
# first run, 2026-11-27 (load not recorded)
protect, E10 (default headless: 6 runs for none and elements, 3 for the other two; with --disable-renderer-backgrounding 3 runs: none a.map(f) 62.6 to 65.6 ms, elements a.slice() 0.6 to 0.7 ms and a.map(f) 493.8 to 518.8 ms, species a.slice() 221.3 to 237.3 ms, iterator [...a] 159.0 to 167.5 ms): patch=none a.slice() 0.8 to 0.9 ms, a.map(f) 57 to 63 ms | patch=elements a.slice() 0.6 to 0.8 ms, a.map(f) 494.0 to 501.0 ms | patch=species a.slice() 221.6 to 238 ms | patch=iterator [...a] 158 to 167 ms against 1.2 ms
access, E10 (15 runs in default headless; 3 more with --disable-renderer-backgrounding: Proxy 98.1 to 104.1 ms, plain 7.0 to 8.8 ms, TurboFan=true): Proxy with a get trap 97.4 to 104.5 ms, plain 4.6 to 9.4 ms (reader TurboFan=true, 12 runs) | 16.4 to 18.7 ms against 9.3 to 12.0 ms (TurboFan=false, 3 runs)
# re-run, 2026-11-28, after the restart, screen unlocked, one browser window at a time, one timing run at a time (load not recorded)
protect, E10 (with --disable-renderer-backgrounding 3 runs: none a.slice() 0.9 to 1.3 ms, a.map(f) 57.3 to 64.8 ms, elements a.slice() 0.7 to 0.9 ms and a.map(f) 489.0 to 543.9 ms, species a.slice() 226.5 to 250.3 ms, iterator [...a] 160.4 to 187.1 ms against 1.2 to 1.4 ms): default headless, 3 runs: patch=none a.slice() 0.9 to 1.4 ms, a.map(f) 58.6 to 63.0 ms | patch=elements a.slice() 0.7 to 0.8 ms, a.map(f) 492.5 to 540.0 ms | patch=species a.slice() 231.7 to 281.8 ms | patch=iterator [...a] 160.5 to 180.9 ms against 1.2 to 1.4 ms
access, E10 (6 runs with --disable-renderer-backgrounding: Proxy 96.3 to 102.3 ms, plain 8.0 to 9.4 ms, TurboFan=true): default headless, 3 runs: Proxy with a get trap 97.8 and 103.4 ms, plain 9.0 and 9.4 ms (reader TurboFan=true, 2 runs) | 17.3 ms against 9.1 ms (TurboFan=false, 1 run)
```
</details>

**Windows x64 and native Linux x64 (2026-12-02).** The nine labs ran again on 2026-12-02 on one x64 laptop, an Intel Core i7-10750H with 31.8 GB, on AC power, power plan "Performance". They ran on Windows 11 x64 with the official Node.js 24.22.1, 22.23.4 and 25.7.0 zips (column W of the matrix: 24.22.1 against the baseline, 22.23.4 against E3, 25.7.0 against E4). The timing scripts also ran on native Linux x64 in WSL 2: with E2's build (E2n), with E9's pointer-compression build (E9n), and with the official Node.js 24.22.3 as its control (E9c). Timing runs: three per build, round by round, one at a time, each started when a one-second CPU sample was below 15 % (3.5 to 14.3 %). Method and builds: [v8-compiler-pipeline-deep-dive.md](../../js-runtime/v8-compiler-pipeline-deep-dive.md) §6.5 ✅[^lab-windows].
  - **The `.sh` scripts on Windows.** They ran as PowerShell equivalents of each line (the same `grep`, `awk`, `sed` and `sort` patterns), calling `node.exe` directly. Every IC, flag, bytecode and trace line read as on the baseline, with two exceptions:
    - `constlet.sh` printed `bytecode differs`, because its `sed` removes `(0x… @ n)` and Windows prints addresses without `0x`; with `0x` made optional in the pattern it printed `bytecode identical` on all three versions;
    - the scavenge count of `evalcost.sh` cannot be read on Windows (1,061 to 1,092 in place of 1,084). `--trace-gc` lines reach a pipe in 4 KB blocks, after the script's own lines (cause sourced in the compiler deep dive §6.5). On native Linux x64 the count was 1,084 on E9c and 542 on E9n, as on E2 and E9.
    - **Since 2026-12-03** (tracker item T-151) the printed `.sh` scripts run in Git Bash as they stand. `mega.sh` runs from the folder of its scripts: its `cd /tmp` and the container path `/work/` are gone, and its logs stay in `/tmp/`, which Git Bash maps to the user's temporary folder and converts for `node.exe`. The address masks of `big.sh` and `constlet.sh` take both forms, `(0x[0-9a-f]+|[0-9A-F]{16})`. Run once each on 2026-12-03 with the `bash` of Git for Windows 2.56.0 and Node.js 24.22.1, and with `sh` in `node:24.22.1-alpine` on linux/amd64 next to the earlier text: on both, `constlet.sh` printed `bytecode identical`, and `big.sh` and `mega.sh` printed the baseline's lines (`mega.sh`'s three timing lines not taken); in the image the earlier text printed the same lines. `overflow.sh` and `evalcost.sh` needed no change: in Git Bash their lines without a time read as on the baseline, except that `overflow.sh` printed its deopt line after its `hashGrow(long)` line (trace order) ✅[^lab-t151].
  - **TurboFan is on by default on native x64.** This holds on the three Windows versions and on E2n, E9c and E9n, so E2's `TurboFan=false` lines and its rare `reason: overflow` line came with the emulation. W 24.22.1 printed `reason: overflow) in hashGrow` in 3 of 3 runs, and `big.mjs` gave the baseline's sizes and verdicts.
  - **`protect.mjs`, `Object.prototype[0]` patch:**
    - W 22.23.4: `a.slice()` 4.0 to 4.6 times slower (26.5 to 28.5 against 6.2 to 6.7 ms);
    - W 25.7.0: not slower (5.6 to 6.4 ms), as E4;
    - W 24.22.1: 1,485 to 1,502 ms, about 220 times.
  - **Timings on native x64, W 24.22.1** (three runs; quiet arm64 baseline in brackets). Every order held:
    - 8 shapes against 1: 6.9 to 7.4 times (5.7);
    - mixed against clean sum: 1.8 to 3.9 times, 3.2 and 3.9 in two of three runs (2.9 to 3.0);
    - literal getter against class getter: 44 to 50 times (34 to 38);
    - `Proxy` against a plain read: 62 to 65 times (41 to 42);
    - `for…in` against `for`: 47 to 50 times (30);
    - `forEach` against `for`: 4.3 to 4.5 times (4.9 to 5.1);
    - species patch, `a.slice()`: 86 to 90 times (64);
    - `__proto__` literal against `Object.create`: 14 to 24 times (10.3 to 19.7).

    E2n and E9c gave the same orders.
  - **The compute cost of pointer compression** (T-55), E9n against E9c, the same Node.js 24.22.3 and V8 13.6 with only pointer compression switched (in the build settings; the two binaries also come from different versions of GCC, the GNU Compiler Collection, found on 2026-12-03: next paragraph):
    - faster with it on:
      - `[...a]` and `a.slice()` of a 10,000-element array: 2.8 to 3.2 against 6.7 to 7.7 ms;
      - `withEval`: 22.6 to 22.7 against 32.9 to 39.0 ms, with half the scavenges;
      - the clean sum: 0.81 to 0.86 against 0.98 to 1.10 ms;
      - the index loop: 4.9 to 5.3 against 5.8 to 6.1 ms;
    - slower with it on:
      - `__proto__` literal: 220.7 to 221.7 against 143.1 to 145.4 ms;
      - `Object.setPrototypeOf`: 239.4 to 242.4 against 156.2 to 158.4 ms;
      - the `Object.prototype[0]` patch, `a.map(f)` and `a.slice()`: 1,631 to 1,681 against 1,108 to 1,189 ms;
      - the literal getter: 191.4 to 197.0 against 174.3 to 183.9 ms;
    - about the same: the megamorphic site (within 6 %) and `Proxy` (within 4 %).

    Causes not examined in that run; examined on 2026-12-03 (tracker item T-152) in the next paragraph.

**Why pointer compression slows some of these cases (tracker item T-152, 2026-12-03).** The same two builds, E9c and E9n, both reporting V8 13.6.233.17-node.63, ran natively on Linux x64 in WSL 2 (Ubuntu 24.04.5) on Windows 11 x64, on the Intel Core i7-10750H laptop of the 2026-12-02 run. 240 runs, each started on its first try when a two-second CPU sample was below 20 % (4.9 to 19.9 %, median 8.2 %), all with exit code 0 ✅[^lab-t152]. Linux `perf` was not installed in this run, so hardware counters were read through the `perf_event_open` system call by a short script of the lab. Linux `perf` ran later that evening on three of these cases (tracker item T-188): the bullet "Linux `perf` on three cases" below. *Confirmed* below means a variant made the gap appear or vanish as the explanation predicts; *partly confirmed* means the mechanism accounts for part of the gap only.
- **Reproduced** (three runs per build, the range of their medians, E9n against E9c) ✅[^lab-t152]:
  - `__proto__` literal: 221.0 to 228.5 against 142.8 to 145.6 ms;
  - `Object.setPrototypeOf`: 235.9 to 260.2 against 154.6 to 166.8 ms;
  - the `Object.prototype[0]` patch: `a.map(f)` 1,626 to 1,648 against 1,119 to 1,150 ms, `a.slice()` 1,616 to 1,624 against 1,095 to 1,108 ms;
  - the literal getter: 185.4 to 195.7 against 172.4 to 186.0 ms; the two ranges now overlap.
- **The two builds differ in more than pointer compression.** Their `process.config` differs in `v8_enable_pointer_compression`, `v8_enable_external_code_space` and `v8_enable_31bit_smis_on_64bit_arch` (0 on E9c, 1 on E9n) and in the assembler version (2.38 against 2.36). Their `.comment` sections name different compilers: GCC 12.2.1 (Red Hat 12.2.1-7) for the official E9c, GCC 15.1.0 for E9n, which comes from unofficial-builds.nodejs.org ✅[^lab-t152]. So every E9n − E9c gap mixes pointer compression, 31-bit small integers and the compiler.
- **The `odd squares` rows of the compiler lab: the 31-bit small-integer range, not compression (confirmed).** The first row's sum passes E9n's small-integer limit, 2³⁰ − 1; the add sites then record `Number`, and the functions, reused for every row, run double arithmetic in the later rows too ✅[^lab-t152]. Evidence and variants: [v8-compiler-pipeline-deep-dive.md](../../js-runtime/v8-compiler-pipeline-deep-dive.md) §6.5.
- **Prototype setting and the `Object.prototype[0]` patch: the time is in V8's C++ runtime (confirmed).**
  - Both builds compile the literal to the same bytecode, `CreateObjectLiteral` then `CallRuntime [InternalSetPrototype]`: one call into C++ per object ✅[^lab-t152].
  - V8 tick profiles (`--prof`, one sample, or tick, every 250 µs, three per build, the samples matched to C++ functions with `nm`): the C++ share of the ticks rose, and the C++ increase was the whole increase or nearly (table) ✅[^lab-t152]. The hot functions were `MapUpdater::FindTargetMap`, `Map::EquivalentToForTransition`, `JSObject::SetPrototype`, `MapUpdater::FindRootMap` and `PrototypeIterator::Advance` in the prototype cases, and `JSObject::AddDataElement`, `Object::AddDataProperty` and `LookupIterator` with the patch.

| Case | Ticks, E9c → E9n | C++ share of the ticks, E9c → E9n | C++ increase, as a share of the total increase |
|---|---|---|---|
| `__proto__` literal | 13,251 → 19,950 | 92.4 → 95.9 % | 102.8 % |
| `Object.setPrototypeOf` | 15,079 → 21,512 | 89.8 → 94.4 % | 105.1 % |
| `a.slice()` with the patch | 11,274 → 16,345 | 80.9 → 84.4 % | 92.3 % |

  The gap follows the C++ work. Variants (`p` is a prototype object with one method), three runs per build, the range of their medians; the ratio is computed here from the range ends ✅[^lab-t152]:

| Variant | E9c | E9n | E9n / E9c |
|---|---|---|---|
| `{ __proto__: p }`, no own property, 1,000,000 objects | 103.8 to 113.9 ms | 159.2 to 162.0 ms | 1.40 to 1.56 |
| `{ __proto__: p, x: i }`, the lab's literal | 143.3 to 158.8 ms | 216.8 to 227.3 ms | 1.37 to 1.59 |
| `{ __proto__: p, x: i, y: i, z: i, w: i }`, four own properties | 229.8 to 233.4 ms | 341.5 to 349.9 ms | 1.46 to 1.52 |
| `Object.setPrototypeOf({ x: i }, big)`, a prototype with 20 properties | 154.2 to 159.2 ms | 232.5 to 238.1 ms | 1.46 to 1.54 |
| `Object.setPrototypeOf`, eight prototypes in turn | 167.5 to 171.0 ms | 253.3 to 254.8 ms | 1.48 to 1.52 |
| `Object.setPrototypeOf({ x: i }, Object.prototype)`, the prototype it already has | 25.5 to 27.2 ms | 28.1 to 28.8 ms | 1.03 to 1.13 |
| `Object.create(p)`, then `o.x = i` (no C++ call per object) | 11.3 to 11.9 ms | 10.1 to 10.6 ms | 0.85 to 0.94 |
| `a.slice()` with the patch, small-integer elements | 109.1 to 120.7 ns per element | 158.8 to 161.3 ns | 1.32 to 1.48 |
| the same, double elements | 121.6 to 124.5 ns | 167.2 to 175.4 ns | 1.34 to 1.44 |
| the same, object elements | 111.0 to 112.0 ns | 158.8 to 160.3 ns | 1.42 to 1.44 |
| `a.slice()` without the patch (V8's fast path, no C++ per element) | 0.7 ns | 0.3 ns | about 0.4 |

- **Why: the code GCC emits to read the cage base (partly confirmed).** With pointer compression a heap field holds a 32-bit offset, and C++ code adds the cage base, the start address of the compressed heap, to every field it reads (like a room number that needs the building's street address before anyone can find the room). In V8 13.6 (source read at tag 13.6.233.17 on 2026-12-03) the cage base is `MainCage::base_`, declared `static thread_local uintptr_t base_ V8_CONSTINIT;` unless `V8_COMPRESS_POINTERS_IN_SHARED_CAGE` is set, and `V8_CONSTINIT` expands to nothing unless the compiler is Clang with the `require_constant_initialization` attribute ✅[^v8-ptr-compr]. E9n is a GCC build, and its symbol table lists `MainCage::base_` as a thread-local symbol ✅[^lab-t152].
  - In E9n's disassembly a register is set to 0 at function entry (`mov $0x0,%r15d` in `Map::EquivalentToForTransition`): it stands for the address of a thread-local init function that does not exist. Each read of the cage base then runs `test %r15,%r15` and `je`, always taken, a jump to a short stub that does the per-thread load, `mov %fs:(%r12),%rcx`, and a jump back, then the `add` ✅[^lab-t152]. Large functions keep the per-thread offset on the stack and reload it first: `mov -0x98(%rbp),%rax; mov %fs:(%rax),%rsi`. That GCC emits the check because `V8_CONSTINIT` is empty is our reading of the declaration and the code (analysis, ours).
  - The register saves and reloads around each check sit only on the call path that is never taken: that path got 0 ticks on all of its 819 instructions (prototype cases) and 708 (slice) ✅[^lab-t152]. An earlier reading in this investigation had counted them as run-time cost.
  - Static size of hot functions, instructions E9c → E9n, with E9n's reads through `%fs` (the per-thread segment) in brackets: `Map::EquivalentToForTransition` 113 → 298 (25), `MapUpdater::FindTargetMap` 565 → 887 (42), `JSObject::AddDataElement` 438 → 604 (20), `PrototypeIterator::Advance` 80 → 138 (7) ✅[^lab-t152]. Not every function grew: `JSObject::MigrateToMap` went 1,248 → 782, because E9n calls `MigrateFastToFast` as a separate function where E9c inlines it, and `Object::AddDataProperty` went 343 → 310 with no `%fs` read.
  - Hardware counters, user space only, per object or element: the long run minus the short run (7,000,000 objects or elements), the median of three rounds ✅[^lab-t152]. Both builds ran at about 3.7 GHz (3.66 to 3.74, cycles over task-clock time).

| Case | Cycles, E9c → E9n | Instructions, E9c → E9n | Branches, E9c → E9n | Instructions per cycle | Branch misses, E9c / E9n | Time per object or element |
|---|---|---|---|---|---|---|
| `__proto__` literal | 518 → 796 (+53.5 %) | 1,561 → 2,217 (+42.0 %) | 285 → 444 | 3.01 → 2.79 | 0.034 / 0.011 | +73.6 ns |
| `Object.setPrototypeOf` | 563 → 859 (+52.5 %) | 1,675 → 2,361 (+41.0 %) | 308 → 476 | 2.98 → 2.75 | 0.034 / 0.026 | +76.3 ns |
| `a.slice()` with the patch, per element | 393 → 579 (+47.5 %) | 1,227 → 1,661 (+35.4 %) | 220 → 313 | 3.12 → 2.87 | 0.021 / 0.014 | +52.1 ns |

  The extra instructions, run at E9c's instructions per cycle, would take 75 to 78 % of the extra cycles; the lower instructions per cycle is the rest. Branch misses stay near zero, so the always-taken check is predicted correctly.
  - Ticks on the cage-base sequences. Every instruction of the C++ functions that hold 95 % of the C++ ticks was classified by the lab's own annotator; one end counts a tick on the instruction before the sampled one, to allow for skid (the delay between an instruction and the sample that names it), the other on the sampled instruction ✅[^lab-t152]:

| Case | E9n ticks on cage-base sequences | Share of E9n's C++ ticks | Share of the E9n − E9c gap |
|---|---|---|---|
| `__proto__` literal | 2,714 to 2,791 | 14.2 to 14.6 % | 40.5 to 41.7 % |
| `Object.setPrototypeOf` | 2,721 to 2,768 | 13.4 to 13.6 % | 42.3 to 43.0 % |
| `a.slice()` with the patch | 1,578 to 1,585 | 11.4 to 11.5 % | 31.1 to 31.3 % |

  The table was corrected on 2026-12-04 from the raw files ✅[^lab-t188]. The annotator had classed the jump back of some stubs as other code: stubs after a call that does not return, stubs on the fall-through side of a `jne` check, and stubs that start by loading the offset. With that fixed, T-152's own `--prof` logs give the values above; unchanged, the annotator reproduces T-152's outputs byte for byte. Was: 2,480 to 2,675 ticks, 13.0 to 14.0 % and 37.0 to 39.9 % (literal); 2,531 to 2,629, 12.5 to 13.0 % and 39.3 to 40.9 % (`setPrototypeOf`); 1,404 to 1,489, 10.2 to 10.8 % and 27.7 to 29.4 % (slice). For `setPrototypeOf` the instruction-before end is now the higher one (2,768 against 2,721).

  E9c, the control, had 0 ticks on such sequences. Per function, in the literal case, the cage-base sequences hold 61.7 to 76.5 % of the increase of `Map::EquivalentToForTransition` (801 → 1,980 ticks), 62.1 to 91.8 % of `PrototypeIterator::Advance` (509 → 826), 33.0 to 35.3 % of `JSObject::SetPrototype` (769 → 1,290), 20 to 27 % of `MapUpdater::FindTargetMap` (1,337 → 2,061) and 16 to 24 % of `MapUpdater::FindRootMap` (675 → 989) ✅[^lab-t152] (the first three corrected on 2026-12-04 from the raw files, as the table: was 59 to 76, 61 to 75 and 25 to 35 % ✅[^lab-t188]). The shares are probably low estimates: with timer samples the `add`'s latency shows on the load that uses its result, which the annotator counts as other code (analysis, ours). T-188's measurements in the next bullet do not support that reason: the `add` holds a small part of the gap, and cycles in which nothing executes hardly grew (analysis, ours).
- **Linux `perf` on three cases (tracker item T-188, 2026-12-03 evening): T-152's shares hold or rise slightly with denser samples; the `add` is a small part; the extra cycles are more instructions and taken branches through the front end, not waits for memory.** Linux `perf` 6.8.12 ran in user space only in WSL 2 on the same laptop and the same two builds, with `perf_event_paranoid` left at 2: 180 jobs from 16:10 to 16:34 UTC (23:10 to 23:34 UTC+7), each started on its first try when the mean of two one-second CPU samples was below 20 % (4.6 to 19.3 %), all with exit code 0 ✅[^lab-t188]. The cases are T-152's single-case scripts: the `__proto__` literal, `Object.setPrototypeOf`, and `a.slice()` with the `Object.prototype[0]` patch.
  - What `perf` could do in this VM ✅[^lab-t188]. Worked: cycle samples (`cycles:u`) with frame-pointer call chains, but only with `--user-callchains` (`-g`, `--call-graph lbr` and `--call-graph dwarf` without it stop with "Access to performance monitoring and observability operations is limited"); the LBR, the last branch record (the processor logs the last 32 taken jumps, each with the cycles since the jump before, like a trip log of the last 32 turns with the time between them; `-j any,u`); and counters with `perf stat`. Refused: every precise event tried (`cycles:up`, `cycles:upp`, `cycles:uppp`, `instructions:upp`, `inst_retired.prec_dist:upp`), with "PMU Hardware doesn't support sampling/overflow-interrupts. Try 'perf stat'" (the processor reports `max_precise` 0 here; `cycles:uP` ran as a plain event), and `perf stat --topdown`. So precise sampling could not remove the skid. The LBR gives, without skid, the cycles of each block of straight-line code between two taken jumps, but not how they divide among the block's instructions.
  - Cycle samples, one every 500,009 cycles, three runs per build and case, E9c and E9n interleaved, classified by T-152's annotator with T-152's skid allowance (one end: the instruction before the sampled one; the other: the sampled one), with the stub fix of 2026-12-04 (above). The first T-188 figures, without the fix, are kept in the lab's `summary-v1.txt`; each changed figure below gives its old value. E9n had 41,219, 43,847 and 29,004 samples in the selected functions, against T-152's 18,218, 19,318 and 13,187 ticks ✅[^lab-t188]. The LBR columns turn E9n's share of time into a share of the gap with each round's sample counts. Their low bound counts only blocks made of cage-base instructions alone (the stubs: a per-thread load or an `add`, and the jump back; 1.10 cycles per run in the literal case); the split gives each block's cycles to its instructions by count ✅[^lab-t188]:

| Case | T-152 ticks, share of the gap (corrected) | T-188 cycle samples, share of the gap | The same, the three rounds | T-188, share of E9n's C++ samples | T-188 LBR, stub blocks only | T-188 LBR, block cycles split by instruction count |
|---|---|---|---|---|---|---|
| `__proto__` literal | 40.5 to 41.7 % | 40.9 to 41.0 % | 38.4 to 44.6 % | 14.1 % | 20.3 to 22.6 % | 52.1 to 57.3 % |
| `Object.setPrototypeOf` | 42.3 to 43.0 % | 45.3 to 45.9 % | 43.4 to 48.9 % | 13.8 to 14.0 % | 23.7 to 26.7 % | 60.7 to 68.2 % |
| `a.slice()` with the patch | 31.1 to 31.3 % | 31.7 to 32.2 % | 31.2 to 33.0 % | 11.5 to 11.7 % | 12.2 to 13.3 % | 42.6 to 47.4 % |

  The T-188 columns were corrected on 2026-12-04 from the raw files ✅[^lab-t188]; was, row by row: 37.5 to 39.7, 36.8 to 43.2, 12.9 to 13.6, 14.4 to 16.1 and 49.8 to 54.8 % (literal); 41.7 to 44.6, 41.1 to 47.5, 12.7 to 13.6, 16.9 to 19.2 and 58.1 to 65.4 % (`setPrototypeOf`); 28.3 to 30.8, 28.1 to 31.7, 10.3 to 11.1, 6.8 to 7.3 and 40.6 to 45.2 % (slice). The T-152 column was 37.0 to 39.9, 39.3 to 40.9 and 27.7 to 29.4 % (the previous table).

  With the same method and both corrected, T-152's share is confirmed for the literal, slightly higher for `Object.setPrototypeOf` (no T-188 round falls in T-152's range), and about the same for the slice ✅[^lab-t188]. E9c had 0 samples on cage-base sequences, and E9n's never-taken call path had 0. With the counters' cycles per object in place of the sample counts, the LBR columns read 20.7, 20.4 and 15.2 % (stub blocks) and 52.3, 52.1 and 53.6 % (split) ✅[^lab-t188] (corrected on 2026-12-04 from the raw files: was 14.7, 14.6 and 8.4 % and 50.1, 49.9 and 51.1 %). The split is not an upper bound: it charges every instruction of a block the same, a `test` as much as a load or a taken jump. The sampled shares lie between the stub-only low bound and the split; precise events, refused here, would show how a block's cycles divide (analysis, ours). Per function in the literal case, the cage-base sequences hold 78.2 to 79.5 % of the increase of `Map::EquivalentToForTransition` (1,928 → 4,225 samples; corrected on 2026-12-04 from the raw files: was 74.2 to 79.0 %), 54.1 to 82.3 % of `PrototypeIterator::Advance` (1,119 → 1,810; was 53.4 to 67.1 %), 33.6 to 36.6 % of `JSObject::SetPrototype` (1,766 → 2,943; was 28.6 to 33.1 %), 25.1 to 30.8 % of `MapUpdater::FindTargetMap` (3,102 → 4,378) and 17.4 to 24.2 % of `MapUpdater::FindRootMap` (1,532 → 2,118) ✅[^lab-t188].
  - The `add` against the check and the stub ✅[^lab-t188]. The `add` holds 4.6 to 7.5 % of the gap in the literal case (cycle samples, shifted to exact), 5.1 to 8.1 % for `setPrototypeOf` and 2.0 to 2.6 % for the slice; with the LBR split 6.3, 6.2 and 4.3 %. The check, stub, per-thread load, setup and spills hold 33.5 to 36.0 %, 37.8 to 39.9 % and 26.4 to 27.9 % (cycle samples); the check, stub and per-thread load alone 39.2, 39.2 and 36.6 % with the LBR split (corrected on 2026-12-04 from the raw files: was 32.2 to 32.6 %, 36.3 to 36.4 % and 23.1 to 26.4 %, and 36.9, 37.0 and 34.1 %; the `add` figures did not change).
  - Counters per object or element (`perf stat`, user space, T-152's method, median of three rounds) ✅[^lab-t188]. A uop is one of the micro-operations the processor splits each instruction into. The uop cache keeps uops already decoded, like a pre-chopped ingredient tray; the legacy decoders decode the instructions again, fewer per cycle. An issue slot is one of the 4 uops the processor can start per cycle.

| Case | Cycles, E9c → E9n | Instructions | Taken branches | Uops from the legacy decoders | Uops from the uop cache | Cycles with no uop executing: extra (share of the extra cycles) | Extra issue slots: retiring / front end / back end |
|---|---|---|---|---|---|---|---|
| `__proto__` literal | 530.4 → 809.6 (+52.7 %) | 1,561 → 2,214 (+41.8 %) | 166.0 → 313.1 | 872.1 → 1,471.5 | 567.1 → 538.1 | +14.3 (5.1 %) | 58.5 / 49.5 / −7.7 % |
| `Object.setPrototypeOf` | 558.8 → 862.2 (+54.3 %) | 1,675 → 2,361 (+40.9 %) | 177.1 → 334.1 | 977.8 → 1,633.2 | 571.9 → 508.1 | +19.6 (6.5 %) | 60.7 / 57.4 / −18.1 % |
| `a.slice()` with the patch, per element | 443.5 → 595.0 (+34.2 %) | 1,226 → 1,661 (+35.4 %) | 141.4 → 227.8 | 550.3 → 959.2 | 609.1 → 586.2 | +4.1 (2.7 %) | 57.9 / 48.4 / −6.0 % |

  The literal and `setPrototypeOf` rows agree with T-152's counters (+53.5 and +52.5 % cycles); the slice gap per element is smaller than T-152's +47.5 %, with E9c's rounds at 415 to 451 cycles against T-152's 393 ✅[^lab-t188]. Instruction-cache stalls grew by 0.5 to 0.6 cycles per object, and branch misses stayed near zero ✅[^lab-t188].
  - Taken branches. In the LBR, 44.6 % of E9n's taken branches in the literal case end on a cage-base instruction (the check's `je` 28.5 %, the stub's jump back 15.7 %): about 140 per object, 95.0 % of the 147.1 extra; about 150 of 157.0 (95.6 %) for `setPrototypeOf`, and 75 of 86.5 (87.0 %) for the slice ✅[^lab-t188] (corrected on 2026-12-04 from the raw files: was 38.9 % with the jump back 10.0 %, about 122 per object, 82.8 %; 132, 83.8 %; 65, 75.0 %). The LBR agrees with the counters: 0.402 against 0.389 taken branches per cycle on E9n (literal). The cage-base instructions are about 426 of the 653 extra instructions per object (literal; 460 of 686 and 245 of 435) ✅[^lab-t188] (corrected: was 407, 440 and 234).
  - So the extra cycles go to retiring more instructions and to the front end, not to waiting for data: cycles with no uop executing grew by 2.7 to 6.5 % of the extra cycles, and back-end slots fell (analysis, ours). The cage-base sequences bring most of the extra instructions and nearly all the extra taken branches, and the legacy decoders delivered 599.4 more uops per object while the uop cache delivered 29.0 fewer (literal). That fits a front-end cost of the always-taken jump to a short stub and back, beyond the instruction count; which code the legacy decoders served was not measured (analysis, ours).
- **The rest of the gap: not split between compression and the compiler.** About 58 % of the gap in the prototype cases and about 69 % in the slice case lie in other instructions of the same functions and in different inlining ✅[^lab-t152] (100 % minus the corrected shares above; corrected on 2026-12-04 from the raw files: was about 60 % and about 71 % ✅[^lab-t188]):
  - E9n calls `MigrateFastToFast` as its own function (801 ticks in the literal case), which E9c inlines into `JSObject::MigrateToMap`: together 636 → 1,475 ticks, of which 68 to 105 E9n ticks are on cage-base sequences (corrected on 2026-12-04 from the raw files: was 43 to 105).
  - In the slice path E9n calls an out-of-line helper for map reads, `TaggedField<MapWord,0,V8HeapCompressionSchemeImpl<MainCage>>::Relaxed_Load_Map_Word` (63 bytes, 10 call sites, 290 ticks), where E9c reads the map with one inline load.
  - T-188's cycle samples split the gap the same way ✅[^lab-t188]: other instructions of the functions selected in both builds 39.3 to 40.0 % (literal), 36.5 to 37.1 % (`setPrototypeOf`) and 43.2 to 43.4 % (slice); functions selected in one build only, net, 20.3, 18.7 and 19.6 %. With the LBR split by count, the other instructions hold 29.5, 22.8 and 38.1 %, and the one-build functions 18.9, 20.4 and 20.3 % (corrected on 2026-12-04 from the raw files: the other instructions were 41.3 to 42.8, 37.9 to 40.7 and 44.6 to 46.8 %, and 31.9, 25.4 and 40.2 % with the LBR split).
  - Code that reads no V8 heap fields ran as fast or faster on E9n: `absl::Mutex::Lock` and `Unlock` together 1,416 → 1,218 ticks (literal) and 1,473 → 1,261 (`setPrototypeOf`), and the controls below (three runs per build, the range of their medians) ✅[^lab-t152]. `JSON.stringify`, which reads V8 heap fields in C++, was 4 to 12 % slower.

| Control | E9c | E9n |
|---|---|---|
| zlib `deflateSync`, level 6, 8 MiB of text | 135.1 to 146.9 ms | 133.3 to 142.9 ms |
| zlib `inflateSync` of that | 19.7 to 20.0 ms | 18.2 to 20.2 ms |
| `Intl.Collator('de').compare`, 1,000,000 calls (ICU, International Components for Unicode) | 104.9 to 106.9 ms | 101.6 to 105.7 ms |
| `Math.sin`, 10,000,000 calls (V8's C++ port of the fdlibm math library) | 145.4 to 154.2 ms | 137.9 to 151.9 ms |
| SHA-256 of 64 MiB (OpenSSL) | 138.6 to 142.6 ms | 138.7 to 144.9 ms |
| `JSON.parse` of 7.8 MiB, 100,000 objects | 57.8 to 64.5 ms | 61.0 to 64.7 ms |
| `JSON.stringify` of those objects | 35.8 to 37.6 ms | 39.3 to 40.1 ms |

  So the newer compiler does not slow E9n's native code in general, but it inlines differently in V8's runtime, and a share of the rest from GCC 15.1.0 against 12.2.1 is not ruled out. Candidate effects, none measured in T-152: the register the cage base occupies in every function that reads heap fields, the `add` lengthening chains of dependent loads, and larger functions being inlined less (analysis, ours). T-188 measured the second and does not support it: cycles with no uop executing grew by 2.7 to 6.5 % of the extra cycles ✅[^lab-t188]; it found a front-end cost instead (the bullet "Linux `perf` on three cases"). The other two stay unmeasured (analysis, ours).
- **The literal getter: unexplained.** In one profile per build (`--prof`, one tick per millisecond), the `LoadIC` built-in, V8's generic property-load code, took 1,197 of 2,075 ticks on E9c (57.7 %) and 1,337 of 2,215 on E9n (60.4 %) ✅[^lab-t152]. The gap follows dictionary mode: the same getter after `%ToFastProperties` showed none (4.0 to 4.3 against 3.9 to 4.0 ms), a dictionary-mode data property without a getter about 5 % (65.1 to 66.6 against 61.6 to 63.1 ms), and the lab's getter object 183.3 to 193.8 against 170.1 to 180.4 ms in the same series ✅[^lab-t152]. Built-ins such as `LoadIC` are generated by V8's own code generator when V8 is built, not compiled by GCC, so the compiler change is a less likely cause there (analysis, ours; not checked in V8's source); the mechanism was not found.
- **Not run, and what each would settle.**
  - Precise sampling. T-152 could not run Linux `perf` (not installed); T-188 ran it with call stacks and the LBR, but this VM refuses the processor's precise events (above), so the skid stays. Precise samples, for example on Linux installed directly on the laptop, would show how each block's cycles divide among its instructions, which T-188's stub-only low bound and even split leave open (analysis, ours).
  - A same-compiler pair, the same Node.js version built by one GCC version with and without pointer compression (not available here): it would split the rest between compression and the compiler. A Clang build would show whether the per-read check disappears where `V8_CONSTINIT` is defined (analysis, ours).
  - Not examined: why `[...a]` and the unpatched `a.slice()` are faster on E9n, and the slower `gc()` pause of [v8-memory-and-startup-deep-dive.md](../../js-runtime/v8-memory-and-startup-deep-dive.md).

**Electron 45.6.0 on Windows (E7w, 2026-12-03).** The npm Electron 45.6.0 (Node.js 24.23.0 API, V8 15.6.75.63, pointer compression and V8 sandbox on, not Authenticode-signed) ran as Node (`ELECTRON_RUN_AS_NODE=1`) on the same laptop, Windows 11 x64 native with Smart App Control off. It ran every part of the nine labs that prints no timing, with the `.sh` scripts as the PowerShell equivalents above; `overflow.sh`'s deopt line ran three times. `big.mjs` and `status.js` also ran as copies that read TurboFan as bit 32 and Maglev as bit 16, and the probes `status-bits.mjs` and `big-maglev.mjs` ran too ✅[^lab-windows-electron]. Against E7:
  - **As E7.**
    - `overflow.sh` printed `hashGrow(long) is a small integer: false | hashInt32(long) is a small integer: true` and `reason: overflow) in hashGrow` in 3 of 3 runs.
    - The `evalcost.sh` bytecode had the allocations `CreateFunctionContext` and `CreateUnmappedArguments` and 15 context-slot loads and stores.
    - `status.js`, read with bits 32 and 16, printed `TurboFan=true` on all eight lines.
    - `constlet.sh` printed `bytecode identical` with the pattern as written.
    - `status-bits.mjs` printed `TurboFan-forced: 41 = 1+8+32 | Maglev-forced: 25 = 1+8+16`, as on V8 14.1, 15.0 and 15.8.
    - five.mjs logged the extra `X -> X` line of Electron's start-up code, as E7 and E8 did.
  - **`megamorphic-access-site`: `P -> H` where every other build logged `P -> N`.** The 8-shape read of `mega.sh` logged `line 5: 0 -> 1`, `1 -> P`, `P -> H` and `P -> P`, with no `N`. The 5-shape read of five.mjs logged `0 -> 1`, `1 -> P`, `P -> H`, `P -> P` and `X -> X`. The 4-shape read logged `0 -> 1`, `1 -> P` and `P -> P`, as everywhere. In V8's source on the main branch, `H` is the HOMOMORPHIC state, "Many receiver types have been seen with the same handler", and `IC::TransitionMarkFromState` logs that state as `H` ✅[^v8-ic-states]; the V8 15.6 tag itself was not read.
    - In both scripts `id` is the first property of every shape. That these shapes therefore share one handler is an inference from the definition, not shown by this run.
    - The timing part of `mega.sh` was not run in that pass. It ran later that day (the timings below): 8 shapes still cost 7.30 to 7.42 times 1 shape on V8 15.6 (E7: 5.2 to 5.3), so the `H` state did not make the 8-shape read as cheap as the 1-shape read ✅[^lab-windows-electron].
  - **`oversized-function`: smaller bytecode.** `big.mjs` printed bytecode lengths of 13,747, 40,347, 41,747 and 83,747 bytes for 1,000, 2,900, 3,000 and 6,000 statements, against 20,235, 60,135, 62,235 and 125,235 on the baseline and E7. 41,747 bytes at 3,000 statements is the length Chrome 158 (V8 15.8) printed.
    - Read with bits 32 and 16, it printed `TurboFan=true` at 1,000, 2,900 and 3,000 statements and `false` at 6,000 (E7: true at 1,000 and 2,900 only), and `Maglev=false` at every size, as on V8 14.1 and 15.0.
    - `--trace-opt` logged `Function is too big to be optimized` once, for 6,000 statements; the baseline logs it twice.
    - The size limit is the same, 61,440 bytes; on V8 15.6 more statements fit under it.
  - **Maglev forced alone** (`big-maglev.mjs`): status 25 at 1,000, 3,000 and 6,000 statements. Electron 45.6.0 compiles all three sizes, as E6, E8 and E10 do; Electron 43.7.7 refused the two larger ones.
  - **Not run in that pass:** the timing labs (`access.mjs`, `loops.mjs`, `protect.mjs`, `setproto.mjs`) and the timing parts of `mega.sh`, `overflow.sh` and `evalcost.sh` (with its scavenge count), because other jobs ran on the machine. They ran later that day: next bullet.
  - **Timings (2026-12-03, 15:41 to 15:50).** The same Electron 45.6.0 (V8 15.6.75.63) as Node, Windows 11 x64: three runs of each timing lab and of each timing part (`protect.mjs` three times per patch), every run started on its first try when a one-second CPU sample was below 20 % (start CPU 4.4 to 14.3 % for these 30 runs); ranges are over the three runs' medians ✅[^lab-windows-electron]. W 24.22.1 ran on the same laptop, so its milliseconds compare; E7's third run (macOS arm64) only in ratios and verdicts. Every order held, as on E7; every `TurboFan=` line printed `false`, which on V8 14.1 and later is the bit-numbering artifact above, as on E4 and E7.
    - `mega.sh`: 1, 4 and 8 shapes 11.8 to 12.1, 75.4 to 83.2 and 86.5 to 88.3 ms; 8 shapes 7.30 to 7.42 times 1 (E7 5.2 to 5.3; W 24.22.1 6.88 to 7.35, with 13.6 to 14.6 and 98.1 to 100.5 ms).
    - `overflow.sh`: clean sum 0.75 to 0.80 ms, mixed 3.23 to 3.32 ms, 4.15 to 4.31 times (E7 3.1; W 24.22.1 1.76 to 3.93).
    - `evalcost.sh`: plain 0.5, 1.1 and 1.0 ms, `withEval` 19.5 to 19.9 ms, 17.7 to 39.8 times, a ratio that is not stable here either (E7 6.1 to 10.2; W 24.22.1 11.8 to 16.0, `withEval` 27.2 to 28.9 ms). The printed scavenge count (518, 540, 540) is unreadable, as on W (trace order); the saved output of each run holds 542 `Scavenge` lines, E7's and E9's count (pointer compression), against 1,084 in each W 24.22.1 output.
    - `access.mjs`: plain read 3.5 to 3.7 ms, class getter 3.6 to 3.8, literal getter 134.0 to 138.1, `Proxy` 264.9 to 269.1; literal getter / class getter 36.3 to 37.2 (E7 20; W 24.22.1 44.8 to 49.4), Proxy / plain 72.1 to 75.7 (E7 40 to 42; W 24.22.1 61.7 to 65.0, `Proxy` 252.9 to 254.8 ms).
    - `loops.mjs`: numeric `for` 4.8 to 5.1 ms, `for…of` 6.0 to 6.3, `forEach` 24.6 to 25.3, `for…in` 297.2 to 306.2; `for…in` / `for` 58.3 to 61.9 (E7 22 to 23; W 24.22.1 47.8 to 49.1), `forEach` / `for` 5.0 to 5.1 (E7 4.2 to 4.3; W 24.22.1 4.3 to 4.5).
    - `protect.mjs`: each patch flipped its protector (`species`, `iterator`, `noElements` false after their patch). Without a patch, `[...a]` 2.3 to 2.5 ms, `a.map(f)` 98.1 to 100.1, `a.slice()` 2.5 to 2.6. Species patch: `a.slice()` 453.9 to 492.2 ms, 182 to 189 times (E7 206 to 252; W 24.22.1 86 to 90). Iterator patch: `[...a]` 261.6 to 270.0 ms (W 24.22.1 270.7 to 278.7). `Object.prototype[0]` patch: `a.map(f)` 1,135.7 to 1,159.4 ms, slowed as on every build; `a.slice()` 3.1 to 3.3 ms, 1.19 to 1.32 times, so not the 150 to 200 times of V8 13.6 (E7 not slower; W 24.22.1 1,485.2 to 1,502.0 ms).
    - `setproto.mjs`: class 2.4 to 2.6 ms, `__proto__` literal 100.7 to 108.2, `Object.create` 3.2 to 3.4, `Object.setPrototypeOf` 107.8 to 109.8; literal / `Object.create` 30.0 to 31.8 (E7 39; W 24.22.1 13.6 to 24.2); the maps shared.

    Against E7 the orders are the same and the ratios differ (higher for `for…in`, the literal getter, `Proxy`, the mixed sum and 8 shapes; lower for the species patch and the `__proto__` literal). Against W 24.22.1, run by run, the orders are the same and most times are shorter on E7w (`[...a]` and `a.slice()` without a patch 0.34 to 0.39 times W's); `Proxy` is 4 to 6 % and `for…in` 5 to 8 % slower, the 4-shape read, the mixed sum, the class getter and `forEach` about the same (0.86 to 1.05 times), and the `Object.prototype[0]` patch no longer slows `a.slice()` ✅[^lab-windows-electron].

**Calibration state (2026-11-26).** Each class of this catalog has one known-bad sample in round 3 of the review-agent calibration, and some of its "Not a problem when" rows have a trap sample. In that round (one run per arm) the agent with the skill filed all 96 planted problems of the thirteen domain catalogs under the right class id, and without the skill 86 of them. Results per catalog, and the limits of the round: [perf-reviewer-calibration.md](perf-reviewer-calibration.md) §6.5.

## Takeaways
- A read site on a hot path should see one object shape, and never more than 4, and each value site one type; check with `--log-ic` and `--trace-deopt`, not by reading code. [rule-candidate]
- Flag any write to a built-in prototype and any per-object `setPrototypeOf` or `__proto__`: one line can slow every array operation in the process. [rule-candidate]
- Folklore about `try`/`catch`, `arguments`, `const` and closures blocking optimization is out of date for V8 13.6; ask for a lab run or a profile before accepting such a change.

## Verification status
- Verified: 168 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03
- Re-run on 2026-11-28, after a restart of the lab machine: the scripts and probes were extracted from this doc and run again (screen unlocked, one browser window at a time, timing runs one at a time). Results re-run for this doc: 9 baseline results (E0, five runs: two early runs were taken while the machine was loaded and were left out of the ranges), 54 matrix cells on E1, E2, E3, E4, E7 and E9 (three runs on E1, E3, E4 and E7, one on E2 and E9 with `--turbofan`, 12 and 6 extra runs of the deopt probes on E9 and E2), 9 on E10 (page variants; default headless three runs, with `--disable-renderer-backgrounding` three to six, and a visible window two), and the E6 and E8 narrowing runs (five.mjs three runs each, big-maglev.mjs once per size); 74 results in all, all 74 matching in verdict (same, differs) and in every count that does not depend on time, and the timing orders held. Numbers that changed: how often the E9 deopt line `not a Smi` shows (7 of 12 runs, 1 of 6 for the mid-key probe, against 5 of 5 and 3 of 5: it is a race under emulation), and six Chrome 158 flagged-headless ratio ranges (the `withEval` / plain ratio the widest, 8 to 35, because plain takes a few timer steps). The visible-window `withEval` / plain difference was seen again and its cause is still not found. Not re-run: Firefox and Safari engines (other documents). The doc's scripts were rebuilt from the doc alone; the probes status-bits.mjs, big-maglev.mjs, overflow-pc.mjs and the different-source big.mjs are described, not printed, and needed guesses, now stated in the probe block. A later pass on 2026-11-28 put the re-run's own timings next to the first run's in the Catalog, the Lookup notes and the "Other builds and versions" lines, from the saved outputs, and corrected four re-run statements: the Chrome clean sum (0.7 to 0.9 ms, was 0.8 to 0.9), the Chrome `__proto__` / `Object.create` range (40 to 41, was 40 to 42), the baseline figures quoted beside the Chrome re-run ratios (they were the first run's), and the plain time of the visible-window `withEval` runs (2.6 and 0.7 ms, was 0.8 to 4.7); the `Object.prototype[0]` sentence was reworded to what both runs show. The 12 E9 and 6 E2 extra deopt-probe runs have no saved output; the saved runs (one `overflow.sh` trace on E9 with neither line, one count run with two deopt lines, and one mid-key probe run with `not a Smi`) do not contradict the counts.
- Third run on 2026-11-28, evening, quiet machine: the seven timing scripts only (`protect.mjs` with four patches), with the re-run's commands, three runs on E0, E1, E3, E4, E7 and Chrome 158 (headless by default, headless with `--disable-renderer-backgrounding`, a visible window): 240 runs, all 240 completed (exit code 0), at a one-minute load average of 1.56 to 2.98 at their start (median 2.435); the visible-window runs reported the screen unlocked and the page visible and focused from start to end. 24 timing places now carry three runs. The third run lies outside the range of both earlier runs here: in flagged headless Chrome, `withEval` / plain 5.7, 8.2 and 6.3 (loads 1.88, 2.54, 2.66) against 20 to 31 and 8 to 35, Proxy / plain 10.6 to 10.8 (loads 1.91 to 2.73) against 12 to 14 and 11 to 12, and 8 shapes / 1 shape 4.9 to 5.0 (loads 2.24 to 2.57) against 5.3 to 5.5 and 5.0 to 5.2; in default headless Chrome the access.mjs reader stayed Maglev code in 3 of 3 runs (3 of 15, then 1 of 3); on the baseline, `Proxy` 150.6 ms and the literal getter 132.9 ms in one run each (just above 148.9 and 149.6, and 122.8 and 131.5), and `Object.prototype[0]` `a.slice()` 558.1 to 560.8 ms (below the re-run's 564.7 to 568.4). Outside the re-run's range where the first run gave no value per build: `Object.prototype[0]` on E3 3.1 times in one run (load 2.29), `withEval` / plain on E4 13 to 25 (against 3.8 to 10.6). On a quiet machine the visible window and the flagged headless runs gave the same `withEval` / plain (6.9 to 10.1 against 5.7 to 8.2), and the higher values of the re-run's two loaded baseline runs went with the load: the third run's baseline values, at 1.56 to 2.98, are those of the re-run's runs 3 to 5 ✅[^lab-matrix].
- Matrix re-run on 2026-11-27: 9 lab scripts on 6 more builds, 143 lab runs (three per script on E1, E3, E4 and E7, one on E2, then 13 each on E9 and on E2 with `--turbofan`); of 54 script-and-build cells 29 same, 25 differ, 0 could not run, plus four probes. Then in Chrome 158 (E10): 41 runs of the 9 scripts (three per timing script, six for access.mjs; seven page variants, checked by 10 runs on E1): 3 same, 6 differ, 0 could not run as a whole, 8 parts that read V8's own output not run; and 12 narrowing runs on E6 and E8. Totals: 63 cells, 32 same, 31 differ. Still not run on 2026-11-28: Windows; native x64 hardware (E2 and E9 are emulated, and both default to `--no-turbofan` there) (both run with Node.js on 2026-12-02: Lookup notes and the bullet below); a pointer-compression build on arm64 other than Chrome and Electron; Firefox and Safari themselves, and this doc's own scripts on their engines (an engine-neutral cross-check of the rules on SpiderMonkey and JavaScriptCore, run on 2026-11-28, is in `../../js-runtime/v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md`); V8 versions outside 12.4 to 15.8.
- Windows x64 and native Linux x64, run of 2026-12-02 (tracker items T-53, Node.js part, and T-55; Lookup notes): the nine labs and four probes on Windows 11 x64 with Node.js 22.23.4, 24.22.1 and 25.7.0, the `.sh` scripts as PowerShell equivalents of their lines; the timing labs three times on each Windows version and on E2n, E9c and E9n (native Linux x64 in WSL 2); `overflow.sh`'s deopt line three times per version. Column W on 24.22.1: 9 same, with `evalcost.sh`'s scavenge count unreadable on Windows (trace order in a pipe) and `constlet.sh` needing the Windows address form. Not run here: Chrome on Windows (tracker item T-53, another run), arm64 Windows.
- Electron 45.6.0 natively on Windows x64 (E7w), run of 2026-12-03 (tracker item T-53, Electron part; Lookup notes): the npm package `electron@45.6.0` (not Authenticode-signed) as Node on Windows 11 x64 with Smart App Control off: the parts of the nine labs that print no timing, once each (`overflow.sh`'s deopt line three times), `big.mjs` and `status.js` also read with bits 32 and 16, and the probes `status-bits.mjs` and `big-maglev.mjs`. Against E7: 3 labs as E7 (`overflow.sh`, the `evalcost.sh` bytecode, `status.js` with `constlet.sh`), 2 differ (`mega.sh`: `P -> H` in place of `P -> N`; `big.sh`: smaller bytecode, TurboFan at 3,000 statements); probes: `status-bits.mjs` as E7, `big-maglev.mjs` as E6, E8 and E10. Source read for the `H` state: V8's `globals.h` and `ic.cc` on the main branch. The four timing labs and the timing parts of three others, not run in that pass because other jobs shared the machine, ran later that day (15:41 to 15:50): three runs each (`protect.mjs` three times per patch), every run started below 20 % CPU (start CPU 4.4 to 14.3 %). Against E7: every order held, the ratios differ (8 shapes / 1 shape 7.3 to 7.4 against 5.2 to 5.3; `for…in` / `for` 58 to 62 against 22 to 23; species patch 182 to 189 times against 206 to 252), the `Object.prototype[0]` patch slows `a.slice()` 1.2 to 1.3 times, and the scavenge count read from the saved output is E7's 542. Not run here: arm64 Windows.
- Portable `.sh` scripts, run of 2026-12-03 (tracker item T-151; Lookup notes): `big.sh`, `constlet.sh` and `mega.sh` as printed after the change, once each in Git Bash on Windows 11 x64 with Node.js 24.22.1 and in `node:24.22.1-alpine` on linux/amd64, plus their earlier text in the same image; the lines without a time of `overflow.sh` and `evalcost.sh` once in Git Bash. 3 of 3 as the baseline on both, and as the earlier text in the image; `overflow.sh` in the other order on Windows (trace order). Not run here: the timing parts, macOS, Node.js 22.23.4 and 25.7.0.
- Why pointer compression slows some cases, run of 2026-12-03 (tracker item T-152; Lookup notes): E9c and E9n natively in WSL 2 on the laptop of the 2026-12-02 run, 240 runs (each started below 20 % CPU): the catalog's `setproto.mjs`, `protect.mjs` (`elements` patch) and `access.mjs` and the compiler lab's `loops-var.mjs` three times per build; single-case copies and variants (prototype setting, the patch with three element kinds and without it, the getter in fast and dictionary mode, odd squares with other value ranges, row orders and fresh functions) three times per build; controls without V8 heap reads; V8 traces (`%DebugPrint`, `--print-opt-code`, `--trace-deopt`, `--trace-gc`, `--print-bytecode`) once; `--prof` tick profiles (one per case at 1 ms, three per case at 250 µs) resolved to C++ functions with `nm`; `objdump` disassembly of the hot functions; user-space hardware counters through `perf_event_open`, three rounds. Every figure in the Lookup-notes paragraph was re-derived from the saved outputs by a script before writing. Results: the reproduction held (the literal getter's ranges now overlap); C++ runtime as the place, confirmed; the cage-base reads, partly confirmed (31 to 43 % of the gap; corrected on 2026-12-04 from the raw files with the stub fix of the T-188 entry below: was 28 to 41 %); the compiler difference not ruled out; the getter unexplained. Source read: V8's `src/common/ptr-compr.h` and `include/v8config.h` at tag 13.6.233.17. Not run: Linux `perf` (not installed), a same-compiler build pair.
- Linux `perf` on three cases, run of 2026-12-03 evening (tracker item T-188; Lookup notes): `perf` 6.8.12 in user space only in WSL 2 on E9c and E9n, the laptop of the T-152 run, `perf_event_paranoid` 2 left unchanged; probes of each sampling mode first (precise events and `--topdown` refused, call chains only with `--user-callchains`, the LBR works); then 180 jobs, each started on its first try when the mean of two one-second CPU samples was below 20 %, all with exit code 0: per case and build, three `perf record` runs with call chains, three with LBR branch stacks, and four counter sets on the short and the long run in three rounds, E9c and E9n interleaved. Every figure in the T-188 bullets was re-derived from the raw `perf script` exports and counter outputs by the lab's `summary.mjs`. Results: T-152's cage-base shares confirmed for the literal, slightly higher for `setPrototypeOf`, about the same for the slice; the `add` a small part; the extra cycles in retiring and front-end slots, with most of the extra taken branches on the cage-base checks and stubs. Stub fix, 2026-12-04: a check of the first results from the raw files found stub jumps that the annotator (T-152's classifier) classed as other code; one added rule fixed them, the analysis ran again on the same exports, and T-152's annotator, re-run on T-152's logs, reproduced T-152's outputs byte for byte unchanged and gave the corrected T-152 shares with the fix; every changed figure gives its old value. Not run: precise events (refused in WSL 2), a same-compiler build pair.

## References
- Lab run — Docker image `node:24.22.1-alpine` (Node.js v24.22.1, V8 13.6.233.17-node.58, linux arm64, pointer compression off, Maglev on) on Apple M2, `--network none`, 2026-11-26; scripts and outputs are in the `<details>` blocks of this doc. Other builds: see the next line. Rank 1 (primary measurement). Backs: Catalog, all classes; Lookup notes. [^lab]
- Lab matrix — the same scripts plus four probes on E1 (Node.js 24.22.1, macOS 26.1 arm64), E2 (Node.js 24.22.1, linux x64 Docker emulated on Apple M2), E3 (Node.js 22.23.4, V8 12.4.254.21-node.57, macOS arm64), E4 (Node.js 25.7.0, V8 14.1.146.11-node.20, macOS arm64) and E7 (Electron 43.7.7 as Node, V8 15.0.245.31-electron.0, pointer compression and V8 sandbox on, macOS arm64), then E9 (Node.js 24.22.3, V8 13.6.233.17-node.63, linux x64 emulated, pointer compression on, sandbox off) beside E2, both with `--turbofan`, then E10 (Google Chrome 158.0.8127.89, V8 15.8.62.31, headless page, pointer compression on, macOS arm64) and, for two differences, E6 (Deno 2.9.8, V8 15.0.245.2, linux arm64 Docker) and E8 (Electron 38.8.6 as Node, V8 14.0.365.10), compared with the baseline E0 above, 2026-11-27. Rank 1 (primary measurement). Backs: Scope; Catalog, type-unstable-site, oversized-function, direct-eval-scope; Lookup notes. [^lab-matrix]
- Lab, Windows x64 and native Linux x64 — 2026-12-02: the labs on Windows 11 Pro 10.0.26300 x64 (ASUS ROG Strix G512LI, Intel Core i7-10750H, 31.8 GB, AC power, power plan "Performance") with the official Node.js 22.23.4, 24.22.1 and 25.7.0 `win-x64` zips, the `.sh` scripts as PowerShell equivalents; the timing labs three times each there and in WSL 2 (Ubuntu 24.04.5) with Node.js 24.22.1 `linux-x64`, 24.22.3 `linux-x64` and 24.22.3 `linux-x64-pointer-compression` (tarballs checked against their SHASUMS256.txt), each timing run started with a one-second CPU sample below 15 %; method in `../../js-runtime/v8-compiler-pipeline-deep-dive.md` §6.5; outputs and run log in [`research/js-runtime/v8-windows-lab-2026-12/matrix-w/`](../../../research/js-runtime/v8-windows-lab-2026-12/matrix-w/README.md) and [`research/js-runtime/v8-windows-lab-2026-12/t55-wsl/`](../../../research/js-runtime/v8-windows-lab-2026-12/t55-wsl/README.md). [^lab-windows]
- Lab, portable `.sh` scripts, 2026-12-03 (tracker item T-151): `big.sh`, `constlet.sh` and `mega.sh` as printed after the change, each run once from the folder of the scripts: on Windows 11 Pro 10.0.26300 x64 (Smart App Control off; the laptop of the 2026-12-02 run) with the `bash` of Git for Windows 2.56.0 and the Node.js 24.22.1 on the `PATH` (Git Bash's `/tmp` is the user's temporary folder: `cygpath -w /tmp`), and with `sh` in `node:24.22.1-alpine` (digest `sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`, linux/amd64, Docker Desktop 29.9.2 on that laptop, `--network none`, the folder mounted at `/work`), next to the earlier text in the same image; the lines without a time of `overflow.sh` and `evalcost.sh` once in Git Bash. Outputs compared line by line with the quoted ones; `mega.sh`'s timing lines masked, no timing taken (other jobs shared the machine); outputs in [`research/js-runtime/v8-windows-lab-2026-12/t151-portable/`](../../../research/js-runtime/v8-windows-lab-2026-12/t151-portable/README.md). [^lab-t151]
- [V8 source: src/common/globals.h and src/ic/ic.cc on the main branch](https://github.com/v8/v8/blob/main/src/common/globals.h) — V8 project, living, read 2026-12-03. Rank 1. Backs: the `H` state of the 2026-12-03 Electron 45.6.0 run (`InlineCacheState::HOMOMORPHIC`, "Many receiver types have been seen with the same handler"; `IC::TransitionMarkFromState` in `src/ic/ic.cc` logs it as `H`); the V8 15.6 tag itself was not read. [^v8-ic-states]
- Lab, Electron 45.6.0 on Windows x64, 2026-12-03: Windows 11 x64 native (Smart App Control off, `VerifiedAndReputablePolicyState` 0), the laptop of the 2026-12-02 run; `npm install electron` (45.6.0) in a lab folder, unpacked by the package's own `install.js` run with Node.js 24.22.1, from the cached `electron-v45.6.0-win32-x64.zip` (SHA-256 `db3d574a51ccedc5b113002b364a9f5d89def2764dc42f9c3bbcf4fb49759ce9`, the value in the package's `checksums.json`); `electron.exe` `NotSigned` (`Get-AuthenticodeSignature`); its fuse wire read from the file: `RunAsNode` on and every fuse at the default listed on Electron's Fuses page (read 2026-12-03; linked in the References of `../../js-runtime/v8-object-and-value-representation-deep-dive.md`); `process.versions`: electron 45.6.0, node 24.23.0, v8 15.6.75.63-electron.46fec525e2404bf6; run as Node with `ELECTRON_RUN_AS_NODE=1`, called directly, on the Windows copies of the scripts (method in `../../js-runtime/v8-compiler-pipeline-deep-dive.md` §6.5), once per script (three times where the 2026-12-02 run repeated one), while other jobs ran on the machine, so no timing script in that pass; later the same day, from 15:41 to 15:50, the timing parts of this doc's engine labs and the timing scripts of the three V8 deep dives (`v8-compiler-pipeline-deep-dive.md`, `v8-memory-and-startup-deep-dive.md`, `v8-object-and-value-representation-deep-dive.md`), 87 runs (three per script), on AC power with the power plan "Performance", each run started on its first try when a one-second sample of `\Processor(_Total)\% Processor Time` was below 20 % (start CPU 4.2 to 15.4 %, median 7.9 %; the run log lists the processes running at each start); outputs and run log in [`research/js-runtime/v8-windows-lab-2026-12/electron-runs/`](../../../research/js-runtime/v8-windows-lab-2026-12/electron-runs/README.md). [^lab-windows-electron]
- Lab, why pointer compression slows some cases (tracker item T-152) — 2026-12-03: E9c (the official Node.js 24.22.3 `linux-x64`, GCC 12.2.1) and E9n (`linux-x64-pointer-compression` from unofficial-builds.nodejs.org, GCC 15.1.0), both V8 13.6.233.17-node.63, natively in WSL 2 (Ubuntu 24.04.5) on Windows 11 Pro 10.0.26300 x64, the Intel Core i7-10750H laptop of the 2026-12-02 run; the timing labs, single-case copies, variants and controls three times per build, V8 traces once, `--prof` tick profiles resolved with `nm`, `objdump` disassembly, and user-space hardware counters read through `perf_event_open` (Linux `perf` not installed); 240 runs, each started on its first try below 20 % CPU (two-second sample, 4.9 to 19.9 %), all with exit code 0; outputs, scripts, profiles and the run log in [`research/js-runtime/v8-windows-lab-2026-12/t152/`](../../../research/js-runtime/v8-windows-lab-2026-12/t152/README.md). Rank 1 (primary measurement). Backs: Lookup notes, the paragraph "Why pointer compression slows some of these cases". [^lab-t152]
- Lab, Linux `perf` on the pointer-compression gap (tracker item T-188) — 2026-12-03, 16:09 to 16:34 UTC: E9c and E9n as in the T-152 lab, natively in WSL 2 (Ubuntu 24.04, kernel 6.18.58.1-microsoft-standard-WSL2) on the same laptop; `perf` 6.8.12 (`linux-tools-6.8.0-151-generic`) in user space only, `perf_event_paranoid` 2 and `kptr_restrict` 0 left unchanged; T-152's cases `proto-one.mjs literal`, `proto-one.mjs spo` and `protect-one.mjs elements slice 10000 smi 300`; `perf record -e cycles:u -c 500009 -g --user-callchains` and `perf record -e cycles:u -c 2000003 -j any,u` three times per build and case, `perf stat` counter sets on the short and the long run in three rounds; 180 jobs, each started on its first try when the mean of two one-second CPU samples was below 20 % (4.6 to 19.3 %), all with exit code 0; T-152's annotator with a `perf script` reader and an LBR block attribution; probes, outputs, text exports, `perf.data` files, scripts and the run log in [`research/js-runtime/v8-windows-lab-2026-12/t188/`](../../../research/js-runtime/v8-windows-lab-2026-12/t188/README.md). Rank 1 (primary measurement). Backs: Lookup notes, the bullet "Linux `perf` on three cases" and the T-188 lines of the bullets after it. [^lab-t188]
- [V8 source: src/common/ptr-compr.h and include/v8config.h at 13.6.233.17](https://github.com/v8/v8/blob/13.6.233.17/src/common/ptr-compr.h) — V8 project, tag 13.6.233.17, read 2026-12-03. Rank 1. Backs: Lookup notes, T-152: `MainCage::base_` is `static thread_local uintptr_t base_ V8_CONSTINIT;` unless `V8_COMPRESS_POINTERS_IN_SHARED_CAGE` is set (`ptr-compr.h`); `V8_CONSTINIT` is `__attribute__((require_constant_initialization))` only when `V8_HAS_ATTRIBUTE_CONSTINIT`, which only the Clang branch defines, and empty otherwise (`include/v8config.h`). [^v8-ptr-compr]
- [V8 src/runtime/runtime.h, OptimizationStatus](https://github.com/v8/v8/blob/13.6.233.17/src/runtime/runtime.h) — V8 project, tag 13.6.233.17. Rank 1. Backs: Scope, terms. [^v8-runtime]
- [V8 src/ic/ic.cc, TransitionMarkFromState](https://github.com/v8/v8/blob/13.6.233.17/src/ic/ic.cc) — V8 project, tag 13.6.233.17. Rank 1. Backs: Scope, terms. [^v8-ic]
- [V8 src/flags/flag-definitions.h](https://github.com/v8/v8/blob/13.6.233.17/src/flags/flag-definitions.h) — V8 project, tag 13.6.233.17. Rank 1. Backs: Catalog, megamorphic-access-site, oversized-function; Lookup notes. [^v8-flags]
- [Command-line API: V8 options](https://nodejs.org/docs/latest-v24.x/api/cli.html) — Node.js, v24.x. Rank 1. Backs: Scope; Lookup notes. [^node-cli]
- [Reactivity API: Advanced (toRaw, markRaw)](https://vuejs.org/api/reactivity-advanced.html) — Vue, Vue 3, living. Rank 1. Backs: Catalog, proxy-in-hot-loop. [^vue-raw]
- [Proxy](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Proxy) — MDN, living. Rank 3. Backs: Catalog, proxy-in-hot-loop. [^mdn-proxy]
- [for...in](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/for...in) — MDN, living. Rank 3. Backs: Catalog, for-in-over-array. [^mdn-forin]
- [eval()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/eval) — MDN, living. Rank 3. Backs: Catalog, direct-eval-scope; Lookup notes. [^mdn-eval]
- [with](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/with) — MDN, living. Rank 3. Backs: Catalog, direct-eval-scope; Lookup notes, corrections. [^mdn-with]
- [Object.setPrototypeOf()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/setPrototypeOf) — MDN, living. Rank 3. Backs: Catalog, prototype-set-per-object. [^mdn-setproto]
- [Inheritance and the prototype chain](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Inheritance_and_the_prototype_chain) — MDN, living. Rank 3. Backs: Catalog, builtin-prototype-patching; Lookup notes, corrections. [^mdn-protochain]
- [Math.imul()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math/imul) — MDN, living. Rank 3. Backs: Catalog, type-unstable-site. [^mdn-imul]
- [Optimizing ES2015 proxies in V8](https://v8.dev/blog/optimizing-proxies) — V8 team, 2017. Rank 4. Backs: Lookup notes, corrections. [^v8-proxies]

## Related
- [../../js-runtime/v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md](../../js-runtime/v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md) — which of the rules measured on V8 also hold on SpiderMonkey (Firefox 161) and JavaScriptCore (the macOS framework's shell, Bun, a WebKit page): 33 engine-neutral checks.
- [problem-classes.md](problem-classes.md) — the first catalog of 39 classes; several shapes found here belong to its classes.
- [perf-reviewer-calibration.md](perf-reviewer-calibration.md) — the review agent built on these catalogs, and how it scored.
- [problem-classes-language-runtimes.md](problem-classes-language-runtimes.md) — `object-shape-instability` and the other runtime-hidden costs.
- [problem-classes-javascript-language.md](problem-classes-javascript-language.md) — JavaScript and TypeScript language and built-in patterns.
- [../../js-runtime/v8-hidden-classes.md](../../js-runtime/v8-hidden-classes.md) — how V8 shapes and inline caches work.
- [../../js-runtime/v8-compiler-pipeline-deep-dive.md](../../js-runtime/v8-compiler-pipeline-deep-dive.md) — Ignition, Sparkplug, Maglev, TurboFan and deoptimization.
- [../../js-runtime/v8-object-and-value-representation-deep-dive.md](../../js-runtime/v8-object-and-value-representation-deep-dive.md) — Smis, heap numbers, elements kinds and dictionary mode.
- [../../javascript/prototypes/prototypal-inheritance.md](../../javascript/prototypes/prototypal-inheritance.md) — the prototype chain, `Object.create` and `setPrototypeOf`.
