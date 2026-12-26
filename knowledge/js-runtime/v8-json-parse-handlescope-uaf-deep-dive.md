---
schema: deep-dive/v1
topic: js-runtime
status: verified
applies-to: ["Node.js 26.15.0 (V8 14.6.202.34-node.58, vulnerable), Node.js 26.15.1 (V8 14.6.202.34-node.59, patched), and Node.js 24.22.1 (V8 13.6.233.17-node.58, unaffected), measured 2026-12-25 in official *-bookworm-slim Linux x64 containers (libstdc++.so.6)", "Node.js 26.0.0–26.15.0, Node.js 27.0.0-alpha.0.3.0 / 27.0.0-alpha.0.4.0, and Node.js 22.x: from official Node.js advisory, CVE record and source tags, not run"]
last-updated: 2026-12-25
last-verified: 2026-12-25
synthesized-into:
  - { path: js-runtime/v8-json-parse-handlescope-uaf.md, on: 2026-12-25 }
tags: [v8, nodejs, nodejs-26, security, cve-2026-143945, json-parse, handlescope, use-after-free, cwe-416, memory-corruption, cpp, stl]
ranked-sources: true
---

# V8 `JSON.parse()` `HandleScope` use-after-free in Node.js 26 (CVE-2026-143945)

## Summary
**TL;DR:** CVE-2026-143945 (CVSS 9.8 Critical, CWE-416) is a use-after-free in V8 14.6's iterative JSON parser (`JsonParser::ParseJsonValue()`) that affects Node.js `26.0.0` through `26.15.0` and Node.js 27 alpha releases up to `27.0.0-alpha.0.3.0`, fixed in `26.15.1` and `27.0.0-alpha.0.4.0` ✅[^advisory] ✅[^cve]. When deeply nested, malformed JSON triggers any of six `EXPECT_*_RETURN_ON_ERROR` early returns introduced in V8 commit `50eba5e6c269`, `ParseJsonValue()` exits without unwinding `std::vector<JsonContinuation> cont_stack` in LIFO order ✅[^v8-reg] ✅[^jp26]. On `libstdc++` (Linux Node.js) and MSVC STL (Windows), `~std::vector()` destroys elements front-to-back, closing the outermost `HandleScope` first and invoking `HandleScopeImplementer::DeleteExtensions()`, which frees active handle blocks (`kHandleBlockSize = 1022` pointers) while leaving the isolate's `HandleScopeData` pointing into freed or unrooted memory ✅[^libstdcxx] ✅[^msvcstl] ✅[^handles] ✅[^apih] ✅[^apic]. `JSON.parse()` still throws a normal `SyntaxError`, so `try/catch`, framework JSON body parsers, `--no-maglev --no-turbofan`, and `--permission` do not stop the corruption; upgrading to `26.15.1` or later (which backports V8's RAII `JsonContinuations` fix `c00d450dc609`) and restarting all Node.js processes is the only fix ✅[^advisory] ✅[^v8-fix] ✅[^lab].

**Use this when:**
- investigating why CVE-2026-143945 turns a caught `JSON.parse()` `SyntaxError` into silent heap corruption, crash (DoS), or potential remote code execution (RCE);
- checking which Node.js release lines, input shapes, and build toolchains are affected and why Node.js 22 and 24 are not;
- assessing whether application-level controls (`try/catch`, body parsers, reverse proxies, `--permission`) mitigate the flaw;
- studying how V8 `HandleScope` LIFO invariants interact with C++ container destruction order and RAII.

**Depth:** V8 `Handle` and `HandleScope` memory architecture; the two-stage JSON parser (`ParseJsonValueRecursive` → `ParseJsonValue`) and the reviver entry path (`collect_source_strings`); exact C++ line trace from commit `50eba5e6c269` through `CloseScope`, `DeleteExtensions`, and GC root scanning (`IterateThis`); why `libstdc++` and MSVC STL trigger the bug while Chromium's `libc++` masked it; why release Node.js build flags (`V8_ENABLE_CHECKS`, pointer compression, V8 Sandbox) amplify impact; how handle-block UAF leads to DoS and why the Node.js security team confirmed RCE under specific conditions; 41 reproducible lab runs across `node:24.22.1`, `node:26.15.0`, and `node:26.15.1` covering all six vulnerable sites, counter-cases, depth cliffs, the 3-argument and cold 2-argument reviver shortcuts, and an HTTP server; the `JsonContinuations` fix (`c00d450dc609`); and the CVSS scoring divergence between OpenJS CNA (9.8) and Red Hat (8.1).

## 1. Mental model

**One idea explains the whole vulnerability:** V8 manages temporary C++ references to JavaScript objects (`Handle<T>`) on a **strictly nested stack of arenas** (`HandleScope`). Every inner scope must close before its enclosing scope closes (Last-In, First-Out — LIFO). Closing an outer scope first tears down the arena slabs allocated for inner scopes; when those inner scopes then close afterwards, they rewind the isolate's live cursor straight back onto the slabs that were just freed ✅[^handles] ✅[^apih].

**Analogy:** Picture a construction crew stacking temporary scaffolding floors (`B0`, `B1`, `B2`) on top of one another, where each sub-contractor writes down the floor number they started on and promises to dismantle every floor above theirs when they finish. Normally the top crew dismantles `B2`, then the middle crew dismantles `B1`, leaving `B0` intact. If the ground-floor crew accidentally leaves first, they tear down `B2` and `B1` and haul the planks away. Next, the top crew finishes and resets the site's active work marker to "floor `B2`" — pointing workers onto empty air where another contractor's materials are about to be unloaded — and tears down `B0` (the foundation still holding the building's main supports) because `B0` does not match `B2`.

**Concrete artifact** (measured on official `node:26.15.0-bookworm-slim` vs `node:26.15.1-bookworm-slim`, lab case `L04-depth-8000` ✅[^lab]):

```console
# Input: '[1,\n'.repeat(8000) + '1]' (32,002 bytes), parsed inside try { JSON.parse(t); } catch {}
# Immediately followed by: const parts = t.split('\n');

# node:26.15.0-bookworm-slim (vulnerable, V8 14.6.202.34-node.58):
{"case":"L04-depth-8000",...,"caught":"SyntaxError: Expected ',' or ']'...",
 "splitIsArray":false,"splitLength":"\u0000\u0000\u0000","splitType":"string","splitCtor":"String"}
# node[1]: Assertion failed: result->IsPromise() at ../src/module_wrap.cc:937
# Exit code: 139 (SIGSEGV)

# node:26.15.1-bookworm-slim (patched, V8 14.6.202.34-node.59):
{"case":"L04-depth-8000",...,"caught":"SyntaxError: Expected ',' or ']'...",
 "splitIsArray":true,"splitLength":8001,"splitType":"object","splitCtor":"Array"}
# Exit code: 0
```

Notice that `JSON.parse()` threw the exact expected `SyntaxError` and the `try/catch` block caught it cleanly — yet on the very next line `t.split('\n')` returned a corrupted `String` instead of an `Array`, and Node.js crashed inside module teardown with `Assertion failed: result->IsPromise()` ✅[^lab].

### Words first

| Term | Plain meaning | Analogy | Concrete artifact (Node.js 26.15.0 / V8 14.6) |
|---|---|---|---|
| `Handle<T>` (`IndirectHandle<T>`) | A C++ pointer (`Address* location_`) to a slot in a handle block that holds a tagged V8 heap pointer; GC updates the slot if the object moves ✅[^handlesh] | A coat-check ticket whose rack slot the attendant updates if coats are rearranged | `Handle<Object> value;` inside `ParseJsonValue()` ✅[^jp26] |
| `HandleScope` | A stack-disciplined guard that saves `next` and `limit` on construction and rewinds them (freeing overflow blocks) on destruction ✅[^handles] | A checkpoint bookmark on a shared scratchpad | Each `JsonContinuation` owns a `HandleScope scope;` member (`json-parser.h:251`) ✅[^jph26] |
| `HandleScopeData` | Per-isolate state tracking `next` (next free slot), `limit` (end of current block), and nesting `level` ✅[^handles] | The current page and line cursor of the scratchpad | `isolate->handle_scope_data()` updated in `CreateHandle()` and `CloseScope()` ✅[^handles] |
| `HandleScopeImplementer` | Per-isolate manager owning `blocks_` (vector of active heap-allocated blocks) and `spare_` (one cached freed block) ✅[^apih] | The binder holding active scratchpad pages plus one recycled sheet | `blocks_.back()` and `spare_` in `DeleteExtensions()` (`api.h:481–509`) ✅[^apih] |
| `kHandleBlockSize` | Number of `Address` slots in one handle block (`i::KB - 2` = `1022` pointers = `8,176` bytes on 64-bit) ✅[^apih] | Lines per page of the scratchpad | `const int kHandleBlockSize = i::KB - 2;` (`api.h:446`) ✅[^apih] |
| `JsonContinuation` | One saved nesting frame (`kReturn`, `kObjectProperty`, or `kArrayElement`) for the iterative JSON parser, owning a per-level `HandleScope` ✅[^jph26] | An index card recording which enclosing `{` or `[` to resume | `std::vector<JsonContinuation> cont_stack;` (`json-parser.cc:1916`) ✅[^jp26] |
| LIFO invariant | Innermost `HandleScope` must be destroyed before any enclosing `HandleScope` ✅[^handles] | Unstacking nested boxes from the top down | `CHECK_EQ(scope_level_, isolate_->handle_scope_data()->level)` (`handles-inl.h:201`, gated on `V8_ENABLE_CHECKS`) ✅[^handles] |
| Use-after-free (CWE-416) | Reading or writing memory through a pointer after that memory was returned to the allocator and potentially reallocated for another purpose ✅[^cve] | Writing on a recycled whiteboard that someone else is now using for billing | `current->next`/`limit` pointing into a block freed by `DeleteArray()` (`api.h:502`) ✅[^apih] |

## 2. Concept architecture

Seven layers interact to turn a syntax error in a malformed JSON string into process-wide memory corruption in Node.js 26:

```mermaid
flowchart TD
    JS["JavaScript caller / HTTP body parser<br/>try { JSON.parse(input) } catch {}"] --> Entry["JsonParser::Parse()<br/>collect_source_strings check"]
    Entry -->|"no reviver / warm 1-2 arg reviver"| Rec["Recursive parser<br/>ParseJsonValueRecursive()"]
    Entry -->|"3-arg reviver or cold 2-arg reviver"| Iter["Iterative parser<br/>ParseJsonValue&lt;true&gt;()"]
    Rec -->|"StackLimitCheck::HasOverflowed()"| IterF["Iterative parser<br/>ParseJsonValue&lt;false&gt;()"]
    Iter --> Cont["std::vector&lt;JsonContinuation&gt; cont_stack<br/>+ local JsonContinuation cont"]
    IterF --> Cont
    Cont -->|"6 EXPECT_*_RETURN_ON_ERROR sites"| Early["Bare 'return {};'<br/>skips manual LIFO unwind"]
    Early -->|"libstdc++ / MSVC STL"| Fwd["~vector() destroys index 0..N-1<br/>(FIFO, opposite of LIFO)"]
    Fwd --> HS["HandleScope::CloseScope()<br/>V8_ENABLE_CHECKS = 0"]
    HS --> Del["HandleScopeImplementer::DeleteExtensions()<br/>frees active blocks, empties blocks_"]
    Del --> Corrupt["Isolate handle_scope_data points to freed/unrooted block;<br/>GC IterateThis() misses outer handles"]
```

| Actor / layer | Role in CVE-2026-143945 | Where in source / runtime |
|---|---|---|
| JavaScript caller (`try/catch`, Express/Fastify JSON body parser) | Supplies untrusted JSON to `JSON.parse()` and catches the resulting `SyntaxError`; operates *above* V8's C++ memory state and cannot roll back corrupted native pointers ✅[^advisory] ✅[^lab] | User code / web framework |
| V8 recursive JSON parser (`ParseJsonValueRecursive`, `ParseJsonObject`, `ParseJsonArray`) | Fast default path for normal JSON; allocates one C++ stack frame per nesting level, so stack unwinding is always LIFO; hands off to `ParseJsonValue<false>()` when `StackLimitCheck::HasOverflowed()` fires ✅[^jp26] | `deps/v8/src/json/json-parser.cc` lines 1506–1910 ✅[^jp26] |
| V8 iterative JSON parser (`ParseJsonValue<should_track_json_source>`) | Heap-backed continuation loop (`cont_stack` + `cont`) avoiding C++ stack overflow; also entered directly from depth 0 when `collect_source_strings` is `true` (3-argument or cold 2-argument reviver) ✅[^jp26] | `deps/v8/src/json/json-parser.cc` lines 588–594, 1916–2239, 2610–2640 ✅[^jp26] |
| C++ standard library `std::vector<T>::~vector()` | ISO C++ leaves element destruction order unspecified ✅[^cppstd]; `libstdc++` (Linux Node.js) and MSVC STL (Windows) destroy elements front-to-back (`0 → N-1`), whereas `libc++` (Chromium/macOS) destroys back-to-front (`N-1 → 0`) ✅[^libstdcxx] ✅[^msvcstl] ✅[^libcxx] | `libstdc++.so.6` confirmed via `ldd $(which node)` in official `node:26.15.0-bookworm-slim` ✅[^lab] |
| V8 `HandleScope` & `HandleScopeImplementer` | Maintains `HandleScopeData` (`next`, `limit`, `level`) and heap-allocated `Address[1022]` blocks (`blocks_` + `spare_`); assumes strict LIFO closing ✅[^handles] ✅[^apih] | `src/handles/handles-inl.h`, `src/handles/handles.cc`, `src/api/api.h` ✅[^handles] ✅[^handlescc] ✅[^apih] |
| V8 GC root scanner (`HandleScopeImplementer::IterateThis`) | Visits handle roots strictly by walking `blocks_` (never `spare_` or popped blocks) ✅[^apic] | `deps/v8/src/api/api.cc` lines 12102–12154 ✅[^apic] |
| Node.js 26 release build flags (`features.gypi`) | Compiles with `v8_enable_v8_checks=0` (disabling `CHECK_EQ(scope_level_, ...)`), `v8_enable_pointer_compression=0`, `v8_enable_sandbox=0`, and handle zapping disabled ✅[^gypi] ✅[^lab] | `tools/v8_gypfiles/features.gypi` lines 133, 160, 177, 239 ✅[^gypi] |

## 3. How it works

### 3.1 Two paths into the iterative parser `ParseJsonValue()`

V8's `JsonParser<Char>::Parse()` enters the iterative parser in two distinct ways ✅[^jp26]:

1. **Stack-overflow fallback (no reviver, or warmed-up 1–2 argument reviver).** `ParseJson(false)` calls `ParseJsonValueRecursive()` (`json-parser.cc:592`). Each nested `{` or `[` calls `ParseJsonObject()` or `ParseJsonArray()` recursively, placing a single `JsonContinuation` or `HandleScope` on the native C++ call stack. At the start of both functions, V8 runs `StackLimitCheck check(isolate_); if (check.HasOverflowed()) return ParseJsonValue<false>();` (`json-parser.cc:1747–1752`, `1801–1806`) ✅[^jp26]. Once the nesting exceeds the available C++ stack budget (controlled by `--stack-size`), parsing switches cleanly to the iterative heap-backed loop `ParseJsonValue<false>()` without throwing a `RangeError`.
2. **Direct reviver entry (no stack overflow required).** When a callable `reviver` is passed to `JSON.parse(text, reviver)`, `JsonParser::Parse()` initializes `bool collect_source_strings = IsCallable(*reviver);` (`json-parser.cc:2614`) so it can preserve raw source substrings for the ECMAScript JSON.parse source text access `context` third argument ✅[^jp26]. It clears `collect_source_strings = false` only if `reviver` is a `JSFunction` whose `SharedFunctionInfo` has `CanOnlyAccessFixedFormalParameters()` set and fewer than 3 formal parameters (`json-parser.cc:2615–2628`) ✅[^jp26]. As the V8 source comment notes, on a function's first (cold) call the compiler has not yet populated that metadata, so both a **3-argument reviver** `(k, v, ctx) => v` (always) and a **cold 2-argument reviver** `(k, v) => v` (before optimization) enter `ParseJsonValue<true>()` immediately at nesting depth 0 (`json-parser.cc:590`) ✅[^jp26] ✅[^lab].

### 3.2 How V8 `HandleScope` manages blocks and why LIFO is mandatory

An indirect V8 `Handle<T>` is a raw pointer (`Address*`) to a slot inside a heap-allocated array of `kHandleBlockSize = 1022` pointers (`8,176` bytes on 64-bit platforms; `api.h:446`) ✅[^handlesh] ✅[^apih].

1. **Opening a scope:** `HandleScope::HandleScope(Isolate* isolate)` (`handles-inl.h:177–186`) saves the isolate's current `data->next` into `prev_next_` and `data->limit` into `prev_limit_`, then increments `data->level++` ✅[^handles].
2. **Allocating handles:** `HandleScope::CreateHandle()` (`handles-inl.h:276–302`) bumps `data->next` by one `Address`. When `data->next == data->limit`, it calls `HandleScope::Extend()` (`handles.cc:184–215`), which obtains a new `Address[1022]` block from `impl->GetSpareOrNewBlock()` (reusing `spare_` or calling `NewArray<Address>(1022)`), appends it to `impl->blocks_`, and sets `current->limit = &result[1022]` ✅[^handles] ✅[^handlescc] ✅[^apih].
3. **Closing a scope:** `HandleScope::~HandleScope()` (`handles-inl.h:198–204`) checks `CHECK_EQ(scope_level_, isolate_->handle_scope_data()->level)` **only** when `V8_ENABLE_CHECKS` is defined, then calls `CloseScope(isolate_, prev_next_, prev_limit_)` (`handles-inl.h:225–251`) ✅[^handles]:
   - `CloseScope` sets `current->next = prev_next` and decrements `current->level--`.
   - If `current->limit != prev_limit`, it sets `current->limit = prev_limit` and calls `HandleScopeImplementer::DeleteExtensions(prev_limit)` (`api.h:481–509`) ✅[^handles] ✅[^apih].
4. **Freeing extension blocks:** `DeleteExtensions(prev_limit)` loops backward from `blocks_.back()`, popping every block whose range `(block_start, block_start + 1022]` does **not** contain `prev_limit`. Each popped block replaces `spare_`, and if `spare_` was already occupied, the previous `spare_` is freed to the C++ heap allocator via `DeleteArray(spare_)` (`delete[]`) ✅[^apih].

This design relies on one strict invariant: **every `prev_limit` passed to `DeleteExtensions` belongs to a block still present in `blocks_`, and every block above it belongs strictly to scopes already finished.** If an outer scope closes first, `DeleteExtensions` pops and frees the blocks belonging to inner scopes; if an inner scope closes afterwards, its `prev_limit` no longer matches *any* block in `blocks_`, so the `while (!blocks_.empty())` loop runs all the way to the bottom and pops **every remaining block in the entire isolate** ✅[^apih].

### 3.3 The regression (`50eba5e6c269`) and the six broken error paths

In **Node.js 24 (`v24.22.1`, V8 13.6.233.17)**, `JsonParser::Expect()` and `ExpectNext()` returned `void` (`v24.22.1` `json-parser.h:240–258`). On a syntax error they called `ReportUnexpectedToken()`, which scheduled a `SyntaxError` and set `cursor_ = end_`, then let `ParseJsonValue()` continue to its normal pop path or to `case JsonToken::EOS:`, where lines 1791–1797 manually unwound `cont_stack` in LIFO order before returning ✅[^jp24] ✅[^jph24].

On **2025-10-16**, V8 commit `50eba5e6c269` (*"[json] Parser: Early return if Expect() fails"*, fixing Chromium issue 452296415 because allocating the `SyntaxError` object could trigger a GC) changed `Expect()` and `ExpectNext()` to return `bool` and introduced two early-return macros (`json-parser.cc:133–140`) ✅[^v8-reg] ✅[^jp26]:

```cpp
#define EXPECT_RETURN_ON_ERROR(token, msg, ret) \
  if (V8_UNLIKELY(!Expect<token>(msg))) {       \
    return ret;                                 \
  }
#define EXPECT_NEXT_RETURN_ON_ERROR(token, msg, ret) \
  if (V8_UNLIKELY(!ExpectNext<token>(msg))) {        \
    return ret;                                      \
  }
```

In the recursive parser (`ParseJsonObject`, `ParseJsonArray`), returning early is safe because each recursion level owns one C++ stack-allocated `HandleScope`, so normal C++ stack unwinding destroys them in LIFO order ✅[^jp26]. Inside the iterative `ParseJsonValue()`, however, the local variables were declared in this order (`json-parser.cc:1916–1920`) ✅[^jp26]:

```cpp
std::vector<JsonContinuation> cont_stack;                       // destroyed SECOND
cont_stack.reserve(16);
JsonContinuation cont(isolate_, JsonContinuation::kReturn, 0);  // destroyed FIRST
```

Commit `50eba5e6c269` placed those macros at **six** sites inside `ParseJsonValue()` (`v26.15.0` `json-parser.cc` lines `2017`, `2025`, `2123`, `2132`, `2154`, and `2206`) ✅[^v8-reg] ✅[^jp26]. Meanwhile, only `case JsonToken::EOS:` / unexpected-character (lines `2081–2087`) retained the explicit LIFO unwind loop ✅[^jp26]:

```cpp
// Pop the continuation stack to correctly tear down handle scopes.
while (!cont_stack.empty()) {
  cont = std::move(cont_stack.back());
  cont_stack.pop_back();
}
return MaybeHandle<Object>();
```

Every time one of the six `EXPECT_*_RETURN_ON_ERROR` macros fails inside `ParseJsonValue()`, it executes `return {};` directly — completely bypassing that manual unwind loop ✅[^jp26].

### 3.4 Step-by-step memory corruption trace on `libstdc++` and MSVC STL

Assume `ParseJsonValue()` is entered while the outer caller's handles reside in block `B0` (`next = P0`, `limit = B0_end`). As the parser descends through nested structures that allocate handles (for example `[1,[1,...` or `{"k":1,"a":{"k":1,...`), handles spill past `kHandleBlockSize = 1022` into new blocks `B1`, `B2`, ..., `Bk`. Thus `blocks_ = [B0, B1, ..., Bk]`, `cont_stack[0]` (`kReturn`) recorded `prev_limit_ = B0_end`, and `cont_stack[N-1]` recorded `prev_limit_ = Bk_end`, `prev_next_ = Pk`.

Now one of the six `EXPECT_*_RETURN_ON_ERROR` macros fails and executes `return {};`:

1. **Local `cont` (level N, innermost) is destroyed first.** Its `~HandleScope()` closes normally inside `Bk`. `blocks_` is still `[B0, B1, ..., Bk]`.
2. **`~std::vector<JsonContinuation>()` runs on `cont_stack`.**
   - ISO C++ `[container.reqmts]` §23.2.2.2 ¶25 requires `~vector()` to destroy every element without specifying an order ✅[^cppstd].
   - GNU `libstdc++` (`stl_vector.h:733` → `stl_construct.h:162`: `for (; __first != __last; ++__first)`) and MSVC STL (`vector:2048` → `xmemory:1066`: `for (; _First != _Last; ++_First)`) destroy elements **front-to-back**, starting at **`cont_stack[0]`** ✅[^libstdcxx-vec] ✅[^libstdcxx] ✅[^msvcstl-vec] ✅[^msvcstl].
3. **`cont_stack[0]` (level 0, outermost) closes first.**
   - Because `V8_ENABLE_CHECKS` is `0` in release Node.js builds (`features.gypi:177`), `CHECK_EQ(scope_level_, level)` is not compiled in ✅[^handles] ✅[^gypi].
   - `CloseScope(isolate_, P0, B0_end)` sees `current->limit (Bk_end) != B0_end`, sets `current->limit = B0_end`, and calls `DeleteExtensions(B0_end)` ✅[^handles] ✅[^apih].
   - `DeleteExtensions(B0_end)` pops `Bk, B(k-1), ..., B1` off `blocks_`: blocks `Bk` down to `B2` are immediately freed via **`DeleteArray()` (`delete[]`)**, and `B1` is parked in `spare_`. Now `blocks_ = [B0]` ✅[^apih].
4. **`cont_stack[1] ... cont_stack[N-1]` are destroyed in ascending order.**
   - When the first continuation that lived in `B1` (with `prev_limit_ = B1_end`) runs `CloseScope`, `current->limit` (`B0_end`) `!= B1_end`, so it sets `current->limit = B1_end` and calls `DeleteExtensions(B1_end)` ✅[^handles] ✅[^apih].
   - `DeleteExtensions(B1_end)` inspects `blocks_.back()` = `B0`. Since `B1_end` is **not** inside `(B0, B0_end]`, it **pops `B0` itself**, calls **`DeleteArray(B1)`** (freeing `B1` to `malloc` while `current->limit` now points to `B1_end`!), and puts `B0` into `spare_`. **`blocks_` is now completely empty (`[]`)** ✅[^apih].
   - Subsequent elements `cont_stack[...]` through `cont_stack[N-1]` overwrite `current->next = Pk` and `current->limit = Bk_end` — both **dangling pointers into the freed C++ heap block `Bk`** — while `DeleteExtensions` loops zero times because `blocks_` is already empty ✅[^handles] ✅[^apih].
   - Because each `CloseScope` decremented `current->level--`, the final `level` counter matches the caller's expected level (addition/subtraction commutes), hiding the bug from any level-only check ✅[^handles].
5. **Control returns to JavaScript with a caught `SyntaxError`, leaving two simultaneous memory-safety failures:**
   - **If returning straight from `ParseJsonValue<true>()` (reviver path) or after outer scopes rewind:** `isolate->handle_scope_data()` points into either a **`delete[]`'d block (`Bk`)** or **`B0` which is no longer in `blocks_` and is simultaneously stored in `spare_`** ✅[^apih].
   - **GC root blindness (`api.cc:12102–12142`):** `HandleScopeImplementer::IterateThis()` visits only `blocks_` ✅[^apic]. With `blocks_` empty (or missing `B0`), live handles belonging to enclosing Node.js/V8 frames (`t`, the active `v8::Context`, `ModuleWrap` promises, etc.) are **invisible to the garbage collector** and are never updated when objects move ✅[^apic].
   - **Block aliasing and C++ heap UAF:** The next `HandleScope::Extend()` returns `spare_` (`B0`) and appends it as a "fresh" block, causing new handle writes to **overwrite still-live outer handles in `B0`** (producing type confusion such as `t.split('\n')` turning into a 3-byte `String` `"\u0000\u0000\u0000"`, or `ModuleWrap::EvaluateSync` reading a non-Promise) ✅[^apih] ✅[^lab]. Meanwhile, pointers into any `delete[]`'d handle block (`B1..Bk`) form a classic CWE-416 use-after-free once the system allocator reuses that `8,176`-byte chunk for other C++ or I/O allocations ✅[^cve] ✅[^apih].

### 3.5 Why Chromium masked the bug while Node.js 26 release binaries exposed it

Four build and platform differences explain why commit `50eba5e6c269` lived in V8 from October 2025 to October 2026 before Node.js 26.15.1 patched it:

1. **C++ standard library destruction order:** LLVM `libc++` (`libcxx/include/vector`, `llvmorg-19.1.7`, lines `982–987`, `__base_destruct_at_end`) explicitly destroys elements backward (`while (__new_last != __soon_to_be_end) destroy(--__soon_to_be_end);`) — accidentally preserving LIFO order ✅[^libcxx]. Chromium ships `libc++`, whereas official Linux Node.js builds link `libstdc++.so.6` (verified by `ldd` in `node:26.15.0-bookworm-slim`) and Windows builds use MSVC STL, both of which destroy forward ✅[^lab] ✅[^libstdcxx] ✅[^msvcstl].
2. **Runtime checks disabled:** Node.js builds V8 with `'v8_enable_v8_checks%': 0` (`features.gypi:177`, confirmed in `process.config.variables` on `26.15.0`) ✅[^gypi] ✅[^lab]. With `V8_ENABLE_CHECKS` off, `CHECK_EQ(scope_level_, ...)` in `~HandleScope()` is omitted, so out-of-order destruction does not immediately abort ✅[^handles].
3. **No pointer compression and no V8 Sandbox:** Official Node.js 26 builds set `'v8_enable_pointer_compression%': 0` and `'v8_enable_sandbox%': 0` (`features.gypi:160, 239`, confirmed in `process.config.variables`) ✅[^gypi] ✅[^lab]. Handles hold full 64-bit pointers, and corrupted V8 heap objects are not confined inside a V8 Sandbox cage.
4. **Handle zapping off:** `ENABLE_HANDLE_ZAPPING` is commented out in `features.gypi:133, 441–443` ✅[^gypi], so closed handle slots keep their stale tagged pointers instead of being poisoned with `kHandleZapValue`.

### 3.6 Why this leads to security issues (DoS and RCE)

- **Why `try/catch` and framework body parsers cannot defend against it:** `JSON.parse()` runs C++ code inside V8. The `SyntaxError` is created by `ReportUnexpectedToken()` *before* `ParseJsonValue()` returns `{}`; the out-of-order `~HandleScope()` teardown executes as `ParseJsonValue()` exits its C++ stack frame, *before* the JavaScript `catch` block runs ✅[^jp26] ✅[^handles]. Catching the exception only lets the Node.js process keep executing with corrupted `HandleScopeData` and dangling/aliased handle blocks ✅[^advisory] ✅[^cve].
- **Denial of Service (remote unauthenticated crash):** Any internet-facing endpoint on Node.js `26.0.0`–`26.15.0` that passes untrusted request bodies to `JSON.parse()` (directly or via Express, Fastify, Koa, or Next.js JSON body parsers) can be crashed or placed into an inconsistent state by a single crafted payload — measured on `node:26.15.0-bookworm-slim` (Linux x64, default `--stack-size`) at `4,202` bytes with a 3-argument reviver (`rev3-depth-1050`) and `30,002` bytes without a reviver (`arr-depth-7500`) ✅[^advisory] ✅[^lab] ✅[^lab2].
- **Escalation from memory corruption to Remote Code Execution (RCE):** Because the bug frees `8,176`-byte (`1022 * sizeof(Address)`) handle blocks back to the native C++ heap allocator while V8 still reads and writes `Address*` object handles through pointers into those blocks, an attacker who can cause the allocator to reclaim the freed block with attacker-influenced bytes (or confuse live handle slots with attacker-controlled V8 values) gains memory-corruption primitives over raw V8 tagged pointers ✅[^cve] ✅[^apih] ✅[^redhat]. The Node.js security team confirmed and reproduced a working RCE exploit reported against an official `26.15.0` binary running a minimal HTTP application ✅[^advisory]. In the project's tests, that demonstrated exploit required three conditions together ✅[^advisory]:
  1. an endpoint that sends the parsed JSON back in its response (as is or wrapped in another object) so the attacker controls response size;
  2. the exact target Node.js binary build (needing adaptation for any other binary, alongside overcoming platform protections such as ASLR and NX as noted by Red Hat ✅[^redhat]);
  3. a direct connection to Node.js without an HTTP reverse proxy such as nginx in between.
  The Node.js advisory explicitly warns that these three conditions describe only the single exploit demonstrated to the project — applications outside those conditions (including those behind nginx) remain crashable and other exploitation techniques for the same memory corruption may exist ✅[^advisory].

### 3.7 How the fix (`c00d450dc609`) closes the bug

V8 commit `c00d450dc6098c50b94569ec8ae8a5c0ca77cb7f` (landed 2026-10-01 by Patrick Thier, backported to Node.js `v26.15.1` and `v27.0.0-alpha.0.4.0`) replaces the raw `std::vector<JsonContinuation> cont_stack` + local `JsonContinuation cont` with an RAII container class `JsonContinuations` (`v26.15.1` `deps/v8/src/json/json-parser.h:257–336`) ✅[^v8-fix] ✅[^jph26fix] ✅[^rel26151] ✅[^rel27a4]:

```cpp
class JsonContinuations {
 public:
  explicit JsonContinuations(Isolate* isolate)
      : isolate_(isolate), cont_(isolate, JsonContinuation::kReturn, 0) {
    stack_.reserve(16);
  }
  ~JsonContinuations() {
    while (!stack_.empty()) {
      Pop();  // cont_ = std::move(stack_.back()); stack_.pop_back();
    }
  }
  ...
 private:
  void Pop() {
    DCHECK(!stack_.empty());
    cont_ = std::move(stack_.back());
    stack_.pop_back();
  }
  Isolate* isolate_;
  std::vector<JsonContinuation> stack_;
  JsonContinuation cont_;
};
```

Because `~JsonContinuations()` runs automatically on **every** exit path from `ParseJsonValue()` — normal return, `case JsonToken::EOS:`, or any of the six `EXPECT_*_RETURN_ON_ERROR` early returns — it explicitly pops `stack_` back-to-front via `Pop()`, destroying each `HandleScope` in strict LIFO order regardless of the C++ standard library's `std::vector` destructor order; when `stack_` itself is later destroyed it is already empty ✅[^v8-fix] ✅[^jph26fix].

## 4. Worked examples

All runs below executed on 2026-12-25 inside isolated `--network none` Linux x64 Docker containers (`node:24.22.1-bookworm-slim`, `node:26.15.0-bookworm-slim`, and `node:26.15.1-bookworm-slim`), all dynamically linked against `/lib/x86_64-linux-gnu/libstdc++.so.6` ✅[^lab]. Each probe parses the malformed JSON inside `try { JSON.parse(...); } catch {}`, then calls `const parts = payload.split('\n')` and inspects `Array.isArray(parts)` and `parts.length` ✅[^lab].

### 4.1 All six `EXPECT_*_RETURN_ON_ERROR` sites vs. counter-cases

| Case | Input shape | Error site reached in `ParseJsonValue()` | `24.22.1` | `26.15.0` (vulnerable) | `26.15.1` (patched) |
|---|---|---|---|---|---|
| `L01-array-rbrack` | `'[1,\n'.repeat(10000) + '1]'` (40,002 B) | `json-parser.cc:2206` `EXPECT_RETURN_ON_ERROR(RBRACK)` ✅[^jp26] | exit `0`, `Array(10001)` ✅[^lab] | **exit `139` (SIGSEGV)** ✅[^lab] | exit `0`, `Array(10001)` ✅[^lab] |
| `L02b` *(counter-case)* | `'[\n'.repeat(10000)` (20,000 B) | `json-parser.cc:2081` `case JsonToken::EOS:` (has manual LIFO unwind) ✅[^jp26] | exit `0`, `Array(10001)` ✅[^lab] | **exit `0`, `Array(10001)` (no corruption)** ✅[^lab] | exit `0`, `Array(10001)` ✅[^lab] |
| `L03a`–`L03e` *(counter-case: 0 handles/level)* | `'{"a":\n'.repeat(10000)` + 5 object syntax errors | Object `EXPECT_*` sites, but `ScanJsonPropertyKey` allocates 0 handles → stays inside `B0` ✅[^jp26] | exit `0`, `Array(10001)` ✅[^lab] | **exit `0`, `Array(10001)` (no `DeleteExtensions`)** ✅[^lab] | exit `0`, `Array(10001)` ✅[^lab] |
| `obj-first-key` | `'{"k":1,"a":\n'.repeat(10000) + '{1}'` | `json-parser.cc:2017` `EXPECT_RETURN_ON_ERROR(STRING)` ✅[^jp26] | — | **exit `139`** ✅[^lab2] | exit `0`, `Array(10001)` ✅[^lab2] |
| `obj-first-colon` | `'{"k":1,"a":\n'.repeat(10000) + '{"x" 1}'` | `json-parser.cc:2025` `EXPECT_NEXT_RETURN_ON_ERROR(COLON)` ✅[^jp26] | — | **exit `139`** ✅[^lab2] | exit `0`, `Array(10001)` ✅[^lab2] |
| `obj-next-key` | `'{"k":1,"a":\n'.repeat(10000) + '{"x":1, 2}'` | `json-parser.cc:2123` `EXPECT_NEXT_RETURN_ON_ERROR(STRING)` ✅[^jp26] | — | **exit `139`** ✅[^lab2] | exit `0`, `Array(10001)` ✅[^lab2] |
| `obj-next-colon` | `'{"k":1,"a":\n'.repeat(10000) + '{"x":1,"y" 2}'` | `json-parser.cc:2132` `EXPECT_NEXT_RETURN_ON_ERROR(COLON)` ✅[^jp26] | — | **exit `139`** ✅[^lab2] | exit `0`, `Array(10001)` ✅[^lab2] |
| `obj-rbrace` | `'{"k":1,"a":\n'.repeat(10000) + '1}'` | `json-parser.cc:2154` `EXPECT_RETURN_ON_ERROR(RBRACE)` ✅[^jp26] | — | **exit `139`** ✅[^lab2] | exit `0`, `Array(10001)` ✅[^lab2] |

The two counter-cases (`L02b` and `L03a`–`L03e` without `"k":1,`) confirm both halves of the mechanism: corruption requires **both** hitting one of the six early-return macros **and** allocating enough handles inside `ParseJsonValue()` to cross a `kHandleBlockSize` (`1022`) block boundary so `DeleteExtensions()` runs ✅[^lab] ✅[^lab2].

### 4.2 Depth cliff, `--stack-size`, and the reviver shortcut

| Mode | Depth tested | Payload bytes | `26.15.0` result | `26.15.1` result | Why |
|---|---|---|---|---|---|
| Default `--stack-size`, no reviver | `1000`–`7000` | `4,002`–`28,002` | exit `0`, `Array(depth+1)` ✅[^lab] ✅[^lab2] | exit `0`, `Array(depth+1)` ✅[^lab] ✅[^lab2] | Either stays in recursive parser or does not spill past one handle block inside `ParseJsonValue<false>()` |
| Default `--stack-size`, no reviver | `7500`, `8000` | `30,002`, `32,002` | **exit `139`**, `splitIsArray: false`, `splitLength: "\u0000\u0000\u0000"`, `Assertion failed: result->IsPromise()` ✅[^lab] ✅[^lab2] | exit `0`, `Array(depth+1)` ✅[^lab] ✅[^lab2] | Recursive frames overflow stack; iterative parser allocates past `kHandleBlockSize` |
| `--stack-size=100`, no reviver | `1500`, `2000` | `6,002`, `8,002` | **exit `139`**, `splitIsArray: false`, `splitLength: "\u0000\u0000\u0000"` ✅[^lab] | exit `0`, `Array(depth+1)` ✅[^lab] | Smaller C++ stack triggers `StackLimitCheck::HasOverflowed()` much earlier |
| 3-arg reviver `(k, v, ctx) => v` | `300`–`1000` | `1,202`–`4,002` | exit `0`, `Array(depth+1)` ✅[^lab] ✅[^lab2] | exit `0`, `Array(depth+1)` ✅[^lab] ✅[^lab2] | Enters `ParseJsonValue<true>()` at depth 0, but stays within `≤ 1022` block slots |
| 3-arg reviver `(k, v, ctx) => v` | `1050`, `1100` | **`4,202`**, `4,402` | **exit `139`**, `splitIsArray: false`, `splitLength: "\u0000\u0000\u0000"` ✅[^lab] ✅[^lab2] | exit `0`, `Array(depth+1)` ✅[^lab] ✅[^lab2] | Crosses `kHandleBlockSize = 1022` immediately with zero stack overflow needed |
| Cold 2-arg reviver `(k, v) => v` (first call) | `1100` | `4,402` | **exit `139`**, `splitIsArray: false`, `splitLength: "\u0000\u0000\u0000"` ✅[^lab2] | exit `0`, `Array(1101)` ✅[^lab2] | `CanOnlyAccessFixedFormalParameters()` not yet set on cold call → takes `ParseJsonValue<true>()` ✅[^jp26] |
| Warmed-up 2-arg reviver (200 prior calls) | `1100` | `4,402` | **exit `0`, `Array(1101)`** ✅[^lab2] | exit `0`, `Array(1101)` ✅[^lab2] | Optimization disables `collect_source_strings` → stays in recursive parser ✅[^jp26] |

### 4.3 HTTP server with `try/catch`, GC, JIT flags, and `--permission`

- **HTTP JSON API with `try/catch` (`L06-http-server`):** A local `node:http` server handled three sequential POST requests (`{"hello":"world"}`, then `'[1,\n'.repeat(10000) + '1]'`, then `{"after":"attack"}`) inside `try { JSON.parse(body); } catch (err) { ... }` ✅[^lab].
  - On `24.22.1` and `26.15.1`, request 2 returned HTTP 400 with `{"ok":false,"error":"SyntaxError","bodyLinesIsArray":true,"bodyLinesLength":10001}` ✅[^lab].
  - On `26.15.0`, request 2 caught `SyntaxError`, kept running, and returned HTTP 400 with **silently corrupted values** `{"ok":false,"error":"SyntaxError","bodyLinesIsArray":false,"bodyLinesLength":3}` — proving that a vulnerable HTTP server does not always crash immediately and can continue serving with corrupted V8 state ✅[^lab].
- **GC (`L09-gc-probe` with `--expose-gc`), JIT disabled (`L10a` with `--no-maglev --no-turbofan`), and Permission Model (`L10b` with `--permission`):** All three still corrupted `split()` and/or exited `139` on `26.15.0`, and all three exited `0` with intact results on `24.22.1` and `26.15.1` ✅[^lab].

## 5. Reference & invariants

### Version status matrix

| Node.js line | V8 version | Affected by CVE-2026-143945? | Fixed in | Source |
|---|---|---|---|---|
| `22.x` | Older V8 line (pre-`50eba5e6c269`) | No | Not affected | Official advisory ✅[^advisory] |
| `24.x` (`24.22.1` inspected & run) | `13.6.233.17` (pre-`50eba5e6c269`) | No (`Expect` returns `void`, no early return) | Not affected | Source & lab ✅[^advisory] ✅[^jp24] ✅[^lab] |
| `26.0.0` – `26.15.0` | `14.6.202.33` – `14.6.202.34-node.58` | **Yes** (all 6 `EXPECT_*` sites present) | **`26.15.1`** (`14.6.202.34-node.59`) | Advisory, source & lab ✅[^advisory] ✅[^v8v260] ✅[^jp26] ✅[^rel26151] ✅[^lab] |
| `27.0.0-alpha.0.0.0` – `27.0.0-alpha.0.3.0` | V8 pre-backport | **Yes** | **`27.0.0-alpha.0.4.0`** | Advisory & release tag ✅[^advisory] ✅[^rel27a4] |

### All six vulnerable early-return sites in `v26.15.0/deps/v8/src/json/json-parser.cc`

| Line (`v26.15.0`) | Context inside `ParseJsonValue()` | Macro | Syntax error that triggers it |
|---|---|---|---|
| `2017` | `case JsonToken::LBRACE:` | `EXPECT_RETURN_ON_ERROR(STRING)` | Non-string, non-`}` token right after `{` ✅[^jp26] |
| `2025` | `case JsonToken::LBRACE:` | `EXPECT_NEXT_RETURN_ON_ERROR(COLON)` | Missing `:` after object's first property key ✅[^jp26] |
| `2123` | `case kObjectProperty:` (after `,`) | `EXPECT_NEXT_RETURN_ON_ERROR(STRING)` | Non-string token after `,` in object ✅[^jp26] |
| `2132` | `case kObjectProperty:` (after `,`) | `EXPECT_NEXT_RETURN_ON_ERROR(COLON)` | Missing `:` after subsequent property key ✅[^jp26] |
| `2154` | `case kObjectProperty:` | `EXPECT_RETURN_ON_ERROR(RBRACE)` | Missing `,` or `}` after property value ✅[^jp26] |
| `2206` | `case kArrayElement:` | `EXPECT_RETURN_ON_ERROR(RBRACK)` | Missing `,` or `]` after array element ✅[^jp26] |

### Necessary conditions to corrupt `HandleScope` state (on vulnerable V8 14.6)

| Condition | Requirement | Holds on official Node.js 26.15.0 Linux x64? |
|---|---|---|
| C1 | Execution enters `ParseJsonValue()` (via `StackLimitCheck::HasOverflowed()` or `collect_source_strings == true`) ✅[^jp26] | Yes (depth ~7,500 at default `--stack-size`, or depth 0 with 3-arg / cold 2-arg reviver) ✅[^lab] ✅[^lab2] |
| C2 | Handles allocated across nested continuations exceed `kHandleBlockSize = 1022` so `HandleScope::Extend()` adds at least one extension block ✅[^apih] | Yes (~1,050 levels with 3-arg reviver + `1` element; 0 handles/level objects like `{"a":` do not trigger) ✅[^lab] ✅[^lab2] |
| C3 | Malformed input fails at one of the 6 `EXPECT_*_RETURN_ON_ERROR` sites (not `case JsonToken::EOS:`) ✅[^jp26] | Yes (verified on all 6 sites; `case EOS` verified safe) ✅[^lab] ✅[^lab2] |
| C4 | C++ `std::vector::~vector()` destroys elements front-to-back (`0 → N-1`) ✅[^libstdcxx] ✅[^msvcstl] | Yes (`libstdc++.so.6` on Linux; MSVC STL on Windows; *not* `libc++` on macOS/Chromium) ✅[^lab] ✅[^libcxx] |
| C5 | `V8_ENABLE_CHECKS` is off (otherwise `~HandleScope()` aborts immediately on `CHECK_EQ(scope_level_, level)`) ✅[^handles] | Yes (`v8_enable_v8_checks: 0` in `features.gypi` and `process.config.variables`) ✅[^gypi] ✅[^lab] |

### Remediation invariants

1. Check runtime version with `node --version` inside the actual running container/host; any `v26.x.x` below `v26.15.1` (or `v27.0.0-alpha.*` below `27.0.0-alpha.0.4.0`) is vulnerable ✅[^advisory].
2. Upgrade the Node.js binary/base image to **`26.15.1` or later**, rebuild container images (do not rely on cached `node:26` layers), and **restart every running Node.js process** (including workers and CI runners), because patching files on disk does not replace the vulnerable V8 image already mapped into memory ✅[^advisory].

## 6. Trade-offs, pitfalls & misconceptions

- **Misconception: "Wrapping `JSON.parse()` in `try/catch` or using Express/Fastify's JSON body parser protects the service."** Both catch the JavaScript `SyntaxError` *after* V8 has already corrupted `HandleScopeData` and freed/unrooted handle blocks ✅[^advisory] ✅[^lab]. In lab `L06-http-server`, the HTTP handler caught `SyntaxError` cleanly and still returned corrupted values from `body.split('\n')` ✅[^lab].
- **Misconception: "Putting nginx (or another HTTP reverse proxy) in front of Node.js eliminates CVE-2026-143945."** The official advisory notes that the single RCE exploit demonstrated to the project did not work behind nginx, but explicitly warns that services behind nginx can still be crashed (DoS) and that other exploitation paths for the same memory corruption may exist ✅[^advisory] ✅[^redhat]. A reverse proxy is defense in depth, not a substitute for upgrading.
- **Misconception: "Any deeply nested malformed JSON string triggers the corruption."** Two counter-cases in the lab disprove this on `26.15.0`: `'[\n'.repeat(10000)` exits `0` cleanly because it hits `case JsonToken::EOS:` (which has the manual LIFO unwind loop), and `'{"a":\n'.repeat(10000) + '1}'` exits `0` cleanly because scanning bare object keys allocates zero handles per level and never calls `DeleteExtensions()` ✅[^jp26] ✅[^lab].
- **Misconception: "Only huge payloads (~10,000 nesting levels) can reach the bug."** With default `--stack-size` and no reviver, the lab cliff on `26.15.0` Linux x64 fell between 7,000 and 7,500 levels (~30 KB). However, passing a 3-argument reviver `(k, v, ctx) => v` — or a cold 2-argument reviver on its first call — enters `ParseJsonValue<true>()` at depth 0 and triggers SIGSEGV at **depth 1,050 (4,202 bytes)** ✅[^jp26] ✅[^lab2]. Lowering `--stack-size=100` similarly drops the non-reviver cliff to 1,500 levels (6,002 bytes) ✅[^lab].
- **Misconception: "Disabling V8 JIT (`--no-maglev --no-turbofan`) or enabling `--permission` mitigates the bug."** Both failed in the lab (`L10a`, `L10b` exited `139` on `26.15.0`): the defect lives in V8's C++ JSON parser, outside both JIT compilers and Node's permission checks ✅[^lab].
- **Misconception: "Node.js 22.x and 24.x are also vulnerable."** Both lines ship older V8 versions (`24.22.1` ships V8 `13.6.233.17`) written before commit `50eba5e6c269`; all lab cases exited `0` cleanly on `node:24.22.1-bookworm-slim` ✅[^advisory] ✅[^jp24] ✅[^lab].
- **CVSS severity discrepancy (OpenJS CNA 9.8 Critical vs. Red Hat 8.1 Important):** OpenJS CNA (the CVE assigner, Rank 1) scores CVE-2026-143945 at **9.8 Critical** (`CVSS:3.0/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H`) because memory corruption is network-reachable without authentication and RCE was reproduced upstream ✅[^cve]. Red Hat Product Security (Rank 4) scores it at **8.1 Important** (`CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H`), arguing that under CVSS v3.1 rules one attack chain must be scored consistently: DoS is `AC:L`, whereas reliable RCE requires binary-specific adaptation and bypassing ASLR/NX (`AC:H`) ✅[^redhat]. Both assessments agree on the remediation: upgrade Node.js 26 to `26.15.1`+ immediately.
- **Public-bug-to-advisory timeline pitfall:** An initial public bug report describing `t.split('\n')` returning `false 3` followed by `FATAL ERROR: Context::GetNumberOfEmbedderDataFields Not a native context` was filed as `nodejs/node` issue `#67287` on 2026-11-06 — more than five weeks before the backport PR `#68338` landed in `26.15.1` on 2026-12-17 and its security impact was confirmed ✅[^issue67287] ✅[^pr68338] ✅[^advisory]. Memory-corruption symptoms in parser bug reports ("corrupts a string then aborts") should be triaged as potential security issues rather than routine crashes.
- **Scope limits of our lab:** Measured on Linux x64 (`bookworm-slim`, `libstdc++.so.6`) only; native Windows (MSVC STL) and macOS (`libc++`) Node.js 26 builds were not run, and Node.js 27 alpha was verified from its release notes rather than executed ✅[^lab] ✅[^rel27a4].

## References
- [Node.js 26.15.1 fixes a critical vulnerability in JSON.parse](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability) — The Node.js Project, 2026-12-17. Rank 1. Backs: Summary, §2, §3.6, §5, §6 (affected/fixed versions, `try/catch` and body-parser ineffectiveness, reproduced RCE conditions, nginx caveat, upgrade steps). [^advisory]
- [CVE-2026-143945 JSON record (CVE 5.2)](https://cveawg.mitre.org/api/cve/CVE-2026-143945) — OpenJS Foundation CNA via MITRE CVE API, 2026-12-17. Rank 1. Backs: Summary, §1, §3.4, §3.6, §6 (CWE-416, OpenJS CVSS 3.0 9.8 Critical vector, root-cause description, reporter credits, affected range `< 26.15.1`). [^cve]
- [V8 commit `50eba5e6c269`: `[json] Parser: Early return if Expect() fails`](https://github.com/v8/v8/commit/50eba5e6c269c71d6e0e758b84fafe8d5c37d210) — Patrick Thier (V8 team), 2025-10-16. Rank 1. Backs: Summary, §3.3 (introduction of `EXPECT_RETURN_ON_ERROR` / `EXPECT_NEXT_RETURN_ON_ERROR` macros in `ParseJsonValue()`). [^v8-reg]
- [V8 commit `c00d450dc609`: `[json] Encapsulate continuation stack in JsonContinuations`](https://github.com/v8/v8/commit/c00d450dc6098c50b94569ec8ae8a5c0ca77cb7f) — Patrick Thier (V8 team), 2026-10-01. Rank 1. Backs: Summary, §3.7 (RAII `JsonContinuations` fix guaranteeing LIFO `HandleScope` teardown on early returns). [^v8-fix]
- [`deps/v8/src/json/json-parser.cc` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/json/json-parser.cc) — Node.js / V8 project, 2026. Rank 1. Backs: Summary, §1, §2, §3.1, §3.3, §3.6, §4.1–§4.2, §5, §6 (lines 133–140 macros, 588–594 `ParseJson`, 1747–1752 & 1801–1806 `StackLimitCheck`, 1916–2239 `ParseJsonValue` and its six `EXPECT_*` sites at lines 2017, 2025, 2123, 2132, 2154, 2206 vs. manual unwind at 2081–2087, 2610–2640 reviver `collect_source_strings`). [^jp26]
- [`deps/v8/src/json/json-parser.h` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/json/json-parser.h) — Node.js / V8 project, 2026. Rank 1. Backs: §1 (`JsonContinuation` owning `HandleScope scope` at line 251). [^jph26]
- [`deps/v8/src/json/json-parser.h` (Node.js v26.15.1)](https://github.com/nodejs/node/blob/v26.15.1/deps/v8/src/json/json-parser.h) — Node.js / V8 project, 2026. Rank 1. Backs: §3.7 (`JsonContinuations` class and `~JsonContinuations()` LIFO `Pop()` loop at lines 257–336). [^jph26fix]
- [`deps/v8/src/handles/handles-inl.h` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/handles/handles-inl.h) — Node.js / V8 project, 2026. Rank 1. Backs: Summary, §1, §2, §3.2, §3.4–§3.6, §5 (`HandleScope` constructor 177–186, `~HandleScope` and `#ifdef V8_ENABLE_CHECKS` 198–204, `CloseScope` 225–251, `CreateHandle` 276–302). [^handles]
- [`deps/v8/src/handles/handles.h` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/handles/handles.h) — Node.js / V8 project, 2026. Rank 1. Backs: §1, §3.2 (`Handle<T>` indirect location pointer and `HandleScope` lifetime contract). [^handlesh]
- [`deps/v8/src/handles/handles.cc` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/handles/handles.cc) — Node.js / V8 project, 2026. Rank 1. Backs: §2, §3.2 (`HandleScope::Extend()` allocating blocks and appending to `impl->blocks()` at lines 184–215). [^handlescc]
- [`deps/v8/src/api/api.h` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/api/api.h) — Node.js / V8 project, 2026. Rank 1. Backs: Summary, §1, §2, §3.2, §3.4, §3.6, §5 (`kHandleBlockSize = i::KB - 2` at line 446, `GetSpareOrNewBlock` 473–479, `DeleteExtensions` 481–509). [^apih]
- [`deps/v8/src/api/api.cc` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/api/api.cc) — Node.js / V8 project, 2026. Rank 1. Backs: Summary, §2, §3.4 (`HandleScopeImplementer::IterateThis()` walking only `blocks()` at lines 12102–12154). [^apic]
- [`tools/v8_gypfiles/features.gypi` (Node.js v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/tools/v8_gypfiles/features.gypi) — Node.js project, 2026. Rank 1. Backs: §2, §3.4, §3.5, §5 (`v8_enable_v8_checks=0`, `v8_enable_pointer_compression=0`, `v8_enable_sandbox=0`, handle zapping disabled). [^gypi]
- [`deps/v8/include/v8-version.h` (Node.js v26.0.0)](https://github.com/nodejs/node/blob/v26.0.0/deps/v8/include/v8-version.h) — Node.js / V8 project, 2026. Rank 1. Backs: §5 (V8 `14.6.202.33` in Node.js `26.0.0`). [^v8v260]
- [`deps/v8/src/json/json-parser.cc` (Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/json/json-parser.cc) — Node.js / V8 project, 2026. Rank 1. Backs: §3.3, §5, §6 (no `EXPECT_*_RETURN_ON_ERROR` early returns in V8 13.6). [^jp24]
- [`deps/v8/src/json/json-parser.h` (Node.js v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/json/json-parser.h) — Node.js / V8 project, 2026. Rank 1. Backs: §3.3 (`void Expect` and `void ExpectNext` in V8 13.6). [^jph24]
- [Node.js v26.15.1 release notes](https://github.com/nodejs/node/releases/tag/v26.15.1) — Node.js project, 2026-12-17. Rank 1. Backs: §3.7, §5 (cherry-pick commit `d89041a063` of V8 `c00d450dc609`). [^rel26151]
- [Node.js v27.0.0-alpha.0.4.0 release notes](https://github.com/nodejs/node/releases/tag/v27.0.0-alpha.0.4.0) — Node.js project, 2026-12-17. Rank 1. Backs: §3.7, §5, §6 (cherry-pick commit `7cc626d987` of V8 `c00d450dc609`). [^rel27a4]
- [ISO C++ Working Draft: Container requirements (`[container.reqmts]`)](https://eel.is/c++draft/container.reqmts) — ISO/IEC JTC1/SC22/WG21, living (read 2026-12-25). Rank 1. Backs: §2, §3.4 (`a.~X()` §23.2.2.2 ¶25 specifies no element destruction order). [^cppstd]
- [GNU `libstdc++` `stl_vector.h` (line 733) at GCC 14.2.0](https://github.com/gcc-mirror/gcc/blob/releases/gcc-14.2.0/libstdc++-v3/include/bits/stl_vector.h) — GNU GCC project, 2024. Rank 1. Backs: §3.4 (`~vector()` calling `std::_Destroy(_M_start, _M_finish, ...)`). [^libstdcxx-vec]
- [GNU `libstdc++` `stl_construct.h` (line 162) at GCC 14.2.0](https://github.com/gcc-mirror/gcc/blob/releases/gcc-14.2.0/libstdc++-v3/include/bits/stl_construct.h) — GNU GCC project, 2024. Rank 1. Backs: Summary, §2, §3.4, §3.5, §5 (forward loop `for (; __first != __last; ++__first)` in `std::_Destroy`). [^libstdcxx]
- [MSVC STL `vector` (line 2048) at `vs-2022-17.12`](https://github.com/microsoft/STL/blob/vs-2022-17.12/stl/inc/vector) — Microsoft, 2024. Rank 1. Backs: §3.4 (`_Tidy()` calling `_Destroy_range(_Myfirst, _Mylast, _Al)`). [^msvcstl-vec]
- [MSVC STL `xmemory` (line 1066) at `vs-2022-17.12`](https://github.com/microsoft/STL/blob/vs-2022-17.12/stl/inc/xmemory) — Microsoft, 2024. Rank 1. Backs: Summary, §2, §3.4, §3.5, §5 (forward loop `for (; _First != _Last; ++_First)` in `_Destroy_range`). [^msvcstl]
- [LLVM `libc++` `libcxx/include/vector` (lines 982–987) at `llvmorg-19.1.7`](https://github.com/llvm/llvm-project/blob/llvmorg-19.1.7/libcxx/include/vector) — LLVM project, 2025. Rank 1. Backs: §2, §3.5, §5 (backward loop `--__soon_to_be_end` in `__base_destruct_at_end`). [^libcxx]
- Lab Part 1: `research/js-runtime/cve-2026-143945-2026-12-25/` (`lab/run-lab.mjs`, `lab/run-cases.mjs`, `out/node-24.22.1.txt`, `out/node-26.15.0.txt`, `out/node-26.15.1.txt`), 2026-12-25: official `*-bookworm-slim` containers (linux/amd64, `--network none`), 26 cases on 26.15.0/26.15.1 and 14 core cases on 24.22.1. Rank 1. Primary measurement. Backs: every ✅[^lab]. [^lab]
- Lab Part 2: `research/js-runtime/cve-2026-143945-2026-12-25/` (`lab/run-lab-part2.mjs`, `lab/run-cases-part2.mjs`, `out/node-26.15.0-part2.txt`, `out/node-26.15.1-part2.txt`), 2026-12-25: 15 targeted follow-up cases on 26.15.0 and 26.15.1 (all 5 object error sites with sibling handles, exact depth cliffs, cold vs. warm 2-arg reviver). Rank 1. Primary measurement. Backs: every ✅[^lab2]. [^lab2]
- [CVE-2026-143945 - Red Hat Customer Portal](https://access.redhat.com/security/cve/cve-2026-143945) — Red Hat Product Security, 2026. Rank 4. Backs: §3.6, §6 (Red Hat CVSS 3.1 8.1 Important / `AC:H` rationale citing ASLR/NX and binary-specific adaptation; reverse-proxy crash caveat). [^redhat]
- [`nodejs/node` issue #67287: `JSON.parse failure on deeply nested input corrupts the string; later split() returns non-array, then FATAL 'Not a native context' (v26)`](https://github.com/nodejs/node/issues/67287) — sam-cingulum (GitHub issue), 2026-11-06. Rank 6. Backs: §6 (initial public bug report timeline). [^issue67287]
- [`nodejs/node` PR #68338: `[v26.x backport] deps: V8: cherry-pick c00d450dc609`](https://github.com/nodejs/node/pull/68338) — RafaelGSS (GitHub pull request), 2026-12-16. Rank 6. Backs: §6 (backport PR timeline). [^pr68338]

## Related
- [v8-json-parse-handlescope-uaf.md](v8-json-parse-handlescope-uaf.md) — synthesized case study of CVE-2026-143945
- [v8-memory-and-startup-deep-dive.md](v8-memory-and-startup-deep-dive.md) — V8 heap spaces, garbage collection, and roots
- [node-permission-model.md](node-permission-model.md) — why `--permission` is not a security boundary against engine or native-layer flaws
- [js-runtime index](index.md)
