---
schema: deep-dive/v1
topic: js-runtime/node-security
status: verified
applies-to: ["Node.js 22.x (< 22.24.0), 24.x (< 24.24.0), 26.x (< 26.15.0); lab measured on Node.js 24.22.1, 24.24.0, and 26.15.0"]
last-updated: 2026-12-25
last-verified: 2026-12-25
synthesized-into:
  - { path: js-runtime/node-security/node-q4-2026-security-matrix.md, on: 2026-12-25 }
tags: [nodejs, security, permission-model, toctou, heapsnapshot, worker-threads, blocklist, net-server]
ranked-sources: true
---

# Node.js Permission Model Check-vs-Use Bypasses and Worker-Transferred `net.Server` `blockList` Drop (Q4 2026)

## Summary

**TL;DR:** Three December 9, 2026 Node.js vulnerabilities—`CVE-2026-143946` (Node.js 26.x `ReadFileJob`/`WriteFileJob` double-copy TOCTOU), `CVE-2026-123873` (`v8.setHeapSnapshotNearHeapLimit()` missing write-time `--allow-fs-write` check), and `CVE-2026-143949` (`net.Server` silently dropping `blockList` on `worker_threads` transfer)—all stem from the same architectural flaw: a security policy is checked or attached on one representation or lifecycle stage, while the actual operation executes against a different copy, a lazily re-resolved destination, or a reconstructed object that omitted the policy ✅[^dec26]. Together with the October and November 2026 Permission Model fixes (`CVE-2026-106071`, `CVE-2026-106073`, `CVE-2026-123829`), they map out the recurring failure modes of user-space access controls in Node.js ✅[^oct26] ✅[^nov26]. Upgrading to Node.js `v22.24.0`, `v24.24.0`, or `v26.15.0` (or later) closes all three defects ✅[^dec26].

**Use this when:** you run Node.js with `--permission` or `net.BlockList` (especially with transferable `net.Server` handles across `worker_threads`), triage Q4 2026 security advisories across the 22.x/24.x/26.x release lines, or review native C++ / JS boundaries for check-placement and serialization-loss invariants.

**Depth:** root-cause source walkthroughs and before/after diffs across `src/node_file.cc`, `lib/fs.js`, `lib/internal/fs/promises.js`, `src/env.cc`, `src/node_v8.cc`, `src/permission/permission.cc`, `lib/net.js`, and `lib/internal/blocklist.js`; why `CVE-2026-143946` is 26.x-only and `CVE-2026-143949` is 24.x/26.x-only; reproducible lab measurements on Node.js `24.22.1`, `24.24.0`, and `26.15.0`; contextual tie-in to the October/November 2026 Permission Model CVEs and the existing Permission Model deep dive; invariants and operational pitfalls.

## 1. Mental model

**Analogy (analysis, ours):** Imagine a courthouse security desk that enforces access rules in three different ways, and each one fails because the check is detached from the door that actually opens:

1. **Double-read form (`CVE-2026-143946`):** You hand the clerk a dry-erase whiteboard with a room number. The clerk copies the number into a sealed work order for the custodian, hands the whiteboard back to the desk, and a moment later reads the whiteboard a *second* time to check whether you are allowed in that room. If a runner wipes and rewrites the whiteboard between the two reads, the guard approves an allowed room while the custodian unlocks a restricted vault.
2. **Stale hall pass (`CVE-2026-123873`):** You ask permission to dump an emergency box in the hallway you are currently standing in. Security checks your current hallway and hands you an open-ended voucher that says "dump wherever you happen to be standing when the fire alarm rings." Later you walk into a restricted archive—or your pass for the original hallway is revoked—and pull the alarm; nobody checks the archive door before dumping the box.
3. **Dropped guest ban list (`CVE-2026-143949`):** A nightclub bouncer holding a banned-guests clipboard hands the front door keys to a colleague taking over the shift, transferring the door rules (dress code, capacity, timeouts) on a handover sheet that simply forgets the banned-guests clipboard. The new bouncer opens the door to everyone on the ban list without realizing any list ever existed.

**Concrete artifact (measured in Lab 1 on Node.js `24.22.1` vs `24.24.0`, Linux `x64` container with `--network none`) ✅[^lab1]:**

```text
# Node.js v24.22.1 (vulnerable): blockList blocks 127.0.0.1 before transfer, fails open after transfer
before_transfer.blockList.rules=["Address: IPv4 127.0.0.1"]
before_transfer.mainConnections=0
after_transfer.workerHasBlockList=false
after_transfer.workerConnections=1
after_transfer.clientProbe={"connected":true,"data":"REACHED_WORKER_HANDLER","errorCode":null,"timedOut":false}

# Node.js v24.24.0 (patched): blockList is cloned with the server and stays enforced
after_transfer.workerHasBlockList=true
after_transfer.workerRules=["Address: IPv4 127.0.0.1"]
after_transfer.workerConnections=0
after_transfer.clientProbe={"connected":true,"data":"","errorCode":null,"timedOut":false}
```

## 2. Concept architecture

All three December 2026 vulnerabilities—and three closely related October/November 2026 Permission Model vulnerabilities—occupy the boundary between **policy evaluation (check time)** and **resource execution (use time)** across JavaScript, C++ bindings, libuv worker threads, V8 GC callbacks, and `worker_threads` transfer serialization ✅[^dec26] ✅[^nov26] ✅[^oct26].

```mermaid
flowchart LR
    subgraph P1["1. Double-Copy TOCTOU (CVE-2026-143946, 26.x)"]
        B["JS Buffer/Uint8Array path"] -->|"Copy 1: new Read/WriteFileJob()"| C1["C++ job->path_"]
        B -->|"Copy 2: job.run(path) [26.8-26.14]"| C2["OpenPermissionError(Copy 2)"]
        C1 -->|"uv_fs_open(path_)"| Pool["libuv thread pool"]
    end

    subgraph P2["2. Lazy Destination (CVE-2026-123873, 22/24/26)"]
        Reg["v8.setHeapSnapshotNearHeapLimit()"] -->|"Checks current dir once"| V8CB["V8 NearHeapLimitCallback"]
        State["process.chdir() or permission.drop()"] -.->|"Mutates state before OOM"| V8CB
        V8CB -->|"Re-resolves GetCwd() -> WriteSnapshot()"| Disk["Unchecked .heapsnapshot write"]
    end

    subgraph P3["3. Transfer Loss (CVE-2026-143949, 24/26)"]
        Srv1["Main net.Server + blockList"] -->|"Server[kTransfer] omits blockList"| Wire["Structured clone payload"]
        Wire -->|"Server[kDeserialize] leaves blockList=undefined"| Srv2["Worker net.Server (fail-open)"]
    end
```

### Why each vulnerability hits a different set of release lines

The release-line matrix is not accidental; it tracks the exact versions where performance optimizations and transferability features landed in Node.js:

| CVE | Affected lines | Fixed in | Why other active lines are unaffected |
|---|---|---|---|
| `CVE-2026-143946` | 26.x (`26.8.0`–`26.14.0` for read; `26.9.0`–`26.14.0` for write) ✅[^cl26] ✅[^dec26] | `v26.15.0` ✅[^dec26] | `ReadFileJob` (`77fedbd350`, v26.8.0) and `WriteFileJob` (`6ac1bc040f`, v26.9.0) one-round-trip fast paths were never backported to 24.x or 22.x ✅[^cl26] ✅[^nf24] |
| `CVE-2026-123873` | 22.x, 24.x, 26.x ✅[^dec26] | `v22.24.0`, `v24.24.0`, `v26.15.0` ✅[^dec26] | `v8.setHeapSnapshotNearHeapLimit()` (added in v18.10.0) and lazy `GetCwd()` resolution in `NearHeapLimitCallback` exist on all three LTS lines ✅[^v8doc24] ✅[^env24v] |
| `CVE-2026-143949` | 24.x (`24.20.0`–`24.23.0`), 26.x (`26.6.0`–`26.14.0`) ✅[^cl24] ✅[^cl26] ✅[^dec26] | `v24.24.0`, `v26.15.0` ✅[^dec26] | Transferable TCP `net.Server` (`Server.prototype[kTransfer]`) landed in v26.6.0 (`4df4a3fc61`) and was backported to v24.20.0 (`fb8a7e15ca`); 22.x (`v22.24.0`) has no `Server.prototype[kTransfer]` ✅[^cl26] ✅[^cl24] ✅[^net22] |

*(Release-note anomaly: `CVE-2026-123873` appears in the Notable Changes bullet lists of `v24.22.3` and `v26.13.1` in `CHANGELOG_V24.md` and `CHANGELOG_V26.md`, but inspecting `v24.22.3/src/env.cc` confirms its bytes are identical to `v24.22.1/src/env.cc` with no write-time permission check; the actual fix commits `55b87211d6` and `f816112767` shipped on December 9, 2026 in `v24.24.0`, `v26.15.0`, and `v22.24.0` ✅[^cl24] ✅[^cl26] ✅[^env24223] ✅[^env24p].)*

### Contextual tie-in: Q4 2026 Permission Model failure modes

For the baseline Permission Model flags, scopes, audit channels, and documented escape hatches (`--allow-worker`, symlinks, open file descriptors, `node:sqlite`, `process._debugProcess`), see [node-permission-model-deep-dive.md](../node-permission-model-deep-dive.md). Across October–December 2026, five Permission Model CVEs exposed four distinct architectural failure classes in how checks interact with runtime state:

| Failure class | CVE (Release) | Exact mechanism |
|---|---|---|
| **Missing check on alternate API path** | `CVE-2026-106073` (Oct 21, 2026: v22.23.4 / v24.22.1 / v26.12.1) ✅[^oct26] | Earlier `CVE-2026-21715` guarded `fs.realpathSync.native()` but left JS `fs.realpathSync()` unchecked, letting restricted code probe existence and resolve symlinks outside `--allow-fs-read` ✅[^oct26] |
| **Prefix-matching bug in grant store** | `CVE-2026-106071` (Oct 21 & Nov 11, 2026: v22.23.5 / v24.22.3 / v26.12.1–26.13.1) ✅[^oct26] ✅[^nov26] | When a requested path was shorter than a root-level wildcard grant prefix, the radix-tree lookup stopped early and matched (e.g., `--allow-fs-read=/etc/passwd.*` permitted `/etc/passwd`) ✅[^oct26] ✅[^nov26] |
| **Check once at setup, unguarded async deliveries** | `CVE-2026-123829` (Nov 11, 2026: v22.23.5 / v24.22.3 / v26.13.1) ✅[^nov26] | On macOS and Windows, `FSEventWrap::Start()` checked `kFileSystemRead` only on the watched root, while `FSEventWrap::OnEvent()` forwarded every relative descendant path from libuv without re-checking; fixed by storing `watched_path_` and checking `watched_path_ + sep + filename` on each event, blanking `filename` to `nullptr` when denied ✅[^nov26] ✅[^fsev24p] |
| **Check-time vs use-time divergence** | `CVE-2026-143946` & `CVE-2026-123873` (Dec 9, 2026) ✅[^dec26] | Either the check reads a second copy of a mutable `Buffer` path (`ReadFileJob`/`WriteFileJob`) or the operation resolves `CWD` lazily after registration (`NearHeapLimitCallback`) without re-checking at use time ✅[^dec26] |

## 3. How it works

### 3.1 CVE-2026-143946: `ReadFileJob` / `WriteFileJob` double-copy TOCTOU (Node.js 26.x only)

#### Why Node.js 26.x introduced `ReadFileJob` and `WriteFileJob`

On Node.js 24.x (verified in `v24.22.1/src/node_file.cc` and `v24.24.0/src/node_file.cc`—zero occurrences of `ReadFileJob` or `WriteFileJob`), `fs.readFile()` and `fs.promises.readFile()` schedule separate libuv thread-pool round trips: `open` (or `openFileHandle`), `fstat`, one or more `read` calls, and `close` ✅[^nf24] ✅[^lab3s]. In `binding.open()`, the JS path is converted to a native `BufferValue` once, checked against the Permission Model on that single native copy, and submitted to `uv_fs_open`.

To cut thread-pool round trips for typical small files, Node.js `v26.8.0` added `ReadFileJob` (`open + fstat + read + close` in one libuv job) and `v26.9.0` added `WriteFileJob` (`open + write + close` in one libuv job) for both callback (`lib/fs.js`) and promises (`lib/internal/fs/promises.js`) APIs ✅[^cl26] ✅[^nf26v].

#### The two-copy race window in `v26.8.0`–`v26.14.0`

In `v26.14.0`, both `lib/fs.js` (lines 461–464 for `readFile`, lines 2966–2972 for `writeFile`) and `lib/internal/fs/promises.js` (lines 2252–2261 for `writeFileInOneRoundTrip`, lines 2329–2339 for `readFileInOneRoundTrip`) validated the path via `getValidatedPath(path)`—which returns a `Buffer` or `Uint8Array` **in place without copying**—and then passed that same mutable view twice into C++ ✅[^fs26v] ✅[^fsp26v].

1. **Copy #1 (use-time path), stored in C++:** `new ReadFileJob(path, ...)` / `new WriteFileJob(path, ...)` called `BufferValue path(env->isolate(), args[0])`, applied `ToNamespacedPath(env, &path)`, and saved `path.ToString()` into `std::string path_` on the native job object (`src/node_file.cc` lines 3604–3634, 3876–3896) ✅[^nf26v]. Later, `DoThreadPoolWork()` opened `path_.c_str()` on the libuv thread pool (`uv_fs_open(nullptr, &req, path_.c_str(), ...)`) ✅[^nf26v].
2. **Copy #2 (check-time path), read again from JS:** Next, JS set `job.ondone = ...` and called `job.run(path)`. In `ReadFileJob::Run` (line 3629) and `WriteFileJob::Run` (line 3898), C++ extracted a **fresh** `BufferValue path(env->isolate(), args[0])`, namespaced it, and passed **Copy #2** to `OpenPermissionError(env, path, job->flags_)` ✅[^nf26v].

Although `new ReadFileJob(path, ...)` and `job.run(path)` execute consecutively on the JavaScript main thread, a `Buffer` or `Uint8Array` backing store can be mutated concurrently from another thread—most notably via an in-flight `fs.read()` on the libuv thread pool targeting the same `Buffer` (which requires only a read grant on an allowed file, not `--allow-worker`) ✅[^dec26]. If `path` holds a denied path during Copy #1 and the concurrent libuv thread overwrites its bytes with an allowed path before Copy #2:

- `OpenPermissionError()` checks Copy #2 (allowed path) and returns empty (`undefined` to JS) ✅[^nf26v].
- `job->ScheduleWork()` dispatches `DoThreadPoolWork()`, which opens Copy #1 (`job->path_`, the denied path) and either returns its contents (`ReadFileJob`) or creates/truncates/writes it (`WriteFileJob`) ✅[^nf26v] ✅[^dec26].

#### Exact fix in `v26.15.0` (`e37945795c`)

`v26.15.0` deletes the second copy completely: `job.run()` takes no arguments in `lib/fs.js` and `lib/internal/fs/promises.js`, and `OpenPermissionError()` takes `std::string_view path_view` directly from `job->path_` (`src/node_file.cc` lines 3636–3651, 3831–3848, 3919–3933) ✅[^nf26p] ✅[^fs26p] ✅[^fsp26p].

```diff
--- a/src/node_file.cc (v26.14.0)
+++ b/src/node_file.cc (v26.15.0)
@@ -3629,12 +3636,10 @@ class ReadFileJob final : public AsyncWrap, public ThreadPoolWork {
   static void Run(const FunctionCallbackInfo<Value>& args) {
     ReadFileJob* job;
     ASSIGN_OR_RETURN_UNWRAP(&job, args.This());
     Environment* env = job->AsyncWrap::env();
     CHECK(!job->scheduled_);
-    BufferValue path(env->isolate(), args[0]);
-    CHECK_NOT_NULL(*path);
-    ToNamespacedPath(env, &path);
     Local<Value> access_error;
-    if (OpenPermissionError(env, path, job->flags_).ToLocal(&access_error)) {
+    if (OpenPermissionError(env, job->path_, job->flags_)
+            .ToLocal(&access_error)) {
       args.GetReturnValue().Set(access_error);
       return;
     }
```

The identical three-line removal and `job->path_` check applies to `WriteFileJob::Run` (`src/node_file.cc` lines 3919–3933) ✅[^nf26p].

---

### 3.2 CVE-2026-123873: `v8.setHeapSnapshotNearHeapLimit()` lazy write-path bypass (Node.js 22.x / 24.x / 26.x)

#### Registration-time check vs write-time execution

Node.js `v24.20.0` (`9f9a96030d`) and `v26.7.0` (`999a928822`) added a registration-time permission check inside `SetHeapSnapshotNearHeapLimit()` in `src/node_v8.cc` (lines 198–213 in `v24.24.0`) ✅[^cl24] ✅[^cl26] ✅[^v8cc24].

```cpp
// src/node_v8.cc (v24.22.1 and v24.24.0, lines 204-212)
std::string dir = env->options()->diagnostic_dir;
if (dir.empty()) {
  dir = Environment::GetCwd(env->exec_path());
}
THROW_IF_INSUFFICIENT_PERMISSIONS(
    env, permission::PermissionScope::kFileSystemWrite, dir);
env->AddHeapSnapshotNearHeapLimitCallback();
env->set_heap_snapshot_near_heap_limit(limit);
```

Notice what `SetHeapSnapshotNearHeapLimit()` does **not** do: it does not pin `dir` into the callback state. When V8 later approaches its heap limit and invokes `Environment::NearHeapLimitCallback()` (in 22.x/24.x) or its helper `Environment::HeapSnapshotNearHeapLimitCallback()` (in 26.x, dispatched from `NearHeapLimitCallback()`), `src/env.cc` re-computes the output directory lazily from `env->options()->diagnostic_dir` or `Environment::GetCwd(env->exec_path_)` ✅[^env24v] ✅[^env26p]:

1. In `v24.22.1` (`src/env.cc` lines 2328–2339), immediately after constructing `filename = dir + kPathSeparator + (*name)`, the callback called `heap::WriteSnapshot(env, filename.c_str(), options)` with **no permission check** ✅[^env24v].
2. Two runtime state transitions invalidate the registration-time check before the callback fires:
   - **`process.chdir(deniedDir)`** (when `--diagnostic-dir` is unset): `process.chdir()` requires `FileSystemRead` (`--allow-fs-read`), **not** `FileSystemWrite` ✅[^lab2]. Any process holding `--allow-fs-read=*` (or read access to `deniedDir`) and `--allow-fs-write=<allowedDir>` can register `v8.setHeapSnapshotNearHeapLimit(1)` in `allowedDir`, `chdir()` to `deniedDir`, and grow the heap to dump a complete `.heapsnapshot` (containing all JS heap strings, objects, and in-memory secrets) inside `deniedDir` ✅[^dec26] ✅[^lab2].
   - **`process.permission.drop('fs.write', allowedDir)`**: even without changing directories, revoking the write grant after registration leaves the callback armed; on `v24.22.1`, the snapshot still writes into `allowedDir` after `has('fs.write', allowedDir)` returns `false` ✅[^lab2].

#### Exact fix in `v22.24.0` / `v24.24.0` / `v26.15.0` — and why it needed `is_granted_quiet()` + `SetImmediate()`

Fixing a permission check inside V8's `NearHeapLimitCallback` has two subtle V8 constraints that a naive `THROW_IF_INSUFFICIENT_PERMISSIONS` macro would break:

1. **No JS execution during V8's near-heap-limit callback:** Standard `Permission::is_scope_granted()` publishes `{ permission, resource, drop }` to `node:permission-model:fs` via `diagnostics_channel`, which allocates V8 objects and runs JS subscriber callbacks (`src/permission/permission.cc` lines 263–286) ✅[^perm24p]. Inside V8's GC/near-OOM callback, running arbitrary JavaScript is unsafe. Therefore, the fix introduces `Permission::is_granted_quiet()` (`src/permission/permission.cc` lines 248–261), which queries the permission tree without publishing to `diagnostics_channel` ✅[^perm24p] ✅[^env24p].
2. **Deferred throw + mandatory heap-limit increase:** Throwing a JS exception directly inside V8's near-heap-limit callback interferes with V8's heap-limit machinery, and returning a limit `<= current_heap_limit` can crash V8 (`src/env.cc` lines 2324–2325, 2342–2349) ✅[^env24p]. So on denial (when not in `--permission-audit` / `warning_only()` mode), the fix removes the callback, schedules `ThrowAccessDenied` via `env->SetImmediate(...)`, and returns `new_limit`:

```diff
--- a/src/env.cc (v24.22.1)
+++ b/src/env.cc (v24.24.0)
@@ -2328,11 +2333,26 @@ size_t Environment::NearHeapLimitCallback(void* data,
   std::string dir = env->options()->diagnostic_dir;
   if (dir.empty()) {
     dir = Environment::GetCwd(env->exec_path_);
   }
   DiagnosticFilename name(env, "Heap", "heapsnapshot");
   std::string filename = dir + kPathSeparator + (*name);
 
+  auto* permissions = env->permission();
+  // V8 may not allow JavaScript here, so check without publishing to the
+  // diagnostics channel.
+  if (!permissions->is_granted_quiet(
+          env, permission::PermissionScope::kFileSystemWrite, filename) &&
+      !permissions->warning_only()) {
+    env->RemoveHeapSnapshotNearHeapLimitCallback(0);
+    // Defer throwing to avoid interfering with V8's heap-limit handling.
+    env->SetImmediate([filename = std::move(filename)](Environment* env) {
+      HandleScope handle_scope(env->isolate());
+      permission::Permission::ThrowAccessDenied(
+          env, permission::PermissionScope::kFileSystemWrite, filename);
+    });
+    return new_limit;
+  }
+
   // Take the snapshot synchronously.
   env->is_in_heapsnapshot_heap_limit_callback_ = true;
```

The same guard appears in `Environment::HeapSnapshotNearHeapLimitCallback` in `v26.15.0/src/env.cc` (lines 2454–2470) and in `v22.24.0/src/env.cc` (lines 2173–2185) ✅[^env26p] ✅[^env22p].

---

### 3.3 CVE-2026-143949: `net.Server` `blockList` dropped on Worker transfer (Node.js 24.x / 26.x)

#### How `net.Server` enforces `blockList` and how Worker transfer broke it

When a `net.Server` is constructed with `{ blockList }`, it validates `BlockList.isBlockList(options.blockList)` and stores `this.blockList = options.blockList`. On every inbound TCP connection, `onconnection(err, clientHandle)` (`lib/net.js` lines 2799–2808 in `v24.24.0`) calls `clientHandle.getpeername(remoteInfo)` and checks `self.blockList.check(remoteInfo.address, 'ipv' + addressType)`—closing `clientHandle` and returning early before constructing a `Socket` or emitting `'connection'` ✅[^net24p].

Node.js `v26.6.0` and `v24.20.0` made listening TCP `net.Server` instances transferable to a `worker_threads` `Worker` via `worker.postMessage({ server }, [server])` ✅[^cl26] ✅[^cl24]. Although `net.BlockList` already implemented structured cloning (`markTransferMode(this, true, false)` with `[kClone]()` and `[kDeserialize]()` in `lib/internal/blocklist.js` lines 470–482) ✅[^bl24p], `Server.prototype[kTransfer]` in `lib/net.js` (lines 2439–2460 in `v24.22.1`) copied six socket options (`allowHalfOpen`, `pauseOnConnect`, `noDelay`, `keepAlive`, `keepAliveInitialDelay`, `highWaterMark`) and **omitted `blockList`** ✅[^net24v].

On the receiving Worker thread, `Server.prototype[kDeserialize]` reconstructed those six options and re-armed `this.listen(handle)` with `this.blockList === undefined`—emitting **zero errors and zero warnings** ✅[^net24v] ✅[^lab1]. Because `onconnection()` guards the blocklist check with `if (self.blockList && ...)`, every blocked client IP bypassed the check and reached the Worker's `'connection'` listener (**silent fail-open**) ✅[^net24v] ✅[^dec26].

#### Exact fix in `v24.24.0` / `v26.15.0` — plus the subtle deserialization ordering detail

```diff
--- a/lib/net.js (v24.22.1)
+++ b/lib/net.js (v24.24.0)
@@ -2450,6 +2450,7 @@ Server.prototype[kTransfer] = function() {
     keepAlive: this.keepAlive,
     keepAliveInitialDelay: this.keepAliveInitialDelay * 1000,
     highWaterMark: this.highWaterMark,
+    blockList: this.blockList,
   };
   // Detach so the source server no longer references the handle being moved.
   this._handle = null;
@@ -2470,6 +2471,10 @@ Server.prototype[kDeserialize] = function(data) {
   this.keepAlive = Boolean(options.keepAlive);
   this.keepAliveInitialDelay = ~~(options.keepAliveInitialDelay / 1000);
   this.highWaterMark = options.highWaterMark ?? getDefaultHighWaterMark();
+  // Use instanceof because isBlockList() needs the cloned handle populated later.
+  if (options.blockList instanceof module.exports.BlockList) {
+    this.blockList = options.blockList;
+  }
   // Adopt the transferred listening handle (mirrors the child_process server
   // hand-off path), which re-arms accept() on this thread's event loop.
   this.listen(handle);
```

Notice the subtle ordering constraint documented right in the fix (`lib/net.js` line 2473): `Server.prototype[kDeserialize]` checks `options.blockList instanceof module.exports.BlockList` rather than `BlockList.isBlockList(options.blockList)` ✅[^net24p]. During structured-clone deserialization, V8 allocates the nested `InternalBlockList` object (whose prototype is `BlockList.prototype`, `lib/internal/blocklist.js` lines 484–493) before running its `[kDeserialize]()` hook to attach `this[kHandle]` ✅[^bl24p]. Because `BlockList.isBlockList()` checks `value?.[kHandle] !== undefined` (line 80), calling `isBlockList()` inside `Server[kDeserialize]` would return `false` and silently drop the cloned `BlockList` again! Checking `instanceof` succeeds on the shell object, and its native handle is populated before any inbound connection callback runs ✅[^net24p] ✅[^bl24p].

*(Related hardening in `v24.23.0` (`fbe987cadc`) and `v26.14.0` (`a12ec11d7b`): `onconnection()` was also tightened from `if (addressType && self.blockList.check(...))` to `if (!addressType || self.blockList.check(...))` (`lib/net.js` lines 2801–2807), failing closed if `getpeername()` fails—for example when a peer resets a connection immediately after `accept()` ✅[^net24p] ✅[^cl24] ✅[^cl26].)*

## 4. Worked examples

All Docker runs below executed on Linux `x64` inside official `node:*-bookworm-slim` images with `--network none`; Lab 1 also ran natively on Windows `x64` (`v24.22.1`).

### Example 1: Verifying `CVE-2026-143949` (`net.Server` `blockList` across Worker transfer)

`lab1-blocklist-transfer.mjs` creates a `net.Server` with `blockList.addAddress('127.0.0.1', 'ipv4')`, probes `127.0.0.1` before transfer, transfers `[server]` to a `Worker`, inspects `server.blockList` inside the Worker, and probes `127.0.0.1` again ✅[^lab1].

| Runtime | Before transfer (`mainConnections`) | Worker `blockList` present? | Worker `rules` | After transfer (`workerConnections`) | Client received data | Outcome |
|---|---:|---|---|---:|---|---|
| `node:24.22.1-bookworm-slim` (Linux) | `0` | `false` | `null` | `1` | `"REACHED_WORKER_HANDLER"` | Vulnerable (fail-open) ✅[^lab1] |
| Native Windows `v24.22.1` | `0` | `false` | `null` | `1` | `"REACHED_WORKER_HANDLER"` | Vulnerable (fail-open) ✅[^lab1] |
| `node:24.24.0-bookworm-slim` (Linux) | `0` | `true` | `["Address: IPv4 127.0.0.1"]` | `0` | `""` | Patched (enforced) ✅[^lab1] |
| `node:26.15.0-bookworm-slim` (Linux) | `0` | `true` | `["Address: IPv4 127.0.0.1"]` | `0` | `""` | Patched (enforced) ✅[^lab1] |

Notice that even when `blockList` blocks the connection (before transfer on all versions, and after transfer on `24.24.0`/`26.15.0`), the client's `connected` flag is `true` with empty data (`data: ""`)—because TCP's kernel 3-way handshake completes before Node.js runs `onconnection()` and closes the accepted file descriptor ✅[^lab1] ✅[^net24p].

### Example 2: Verifying `CVE-2026-123873` (`v8.setHeapSnapshotNearHeapLimit()` write-time enforcement)

`lab2-heapsnapshot-bypass.mjs` starts in `/tmp/allowed` under:

```console
$ node --permission --allow-fs-read='*' --allow-fs-write=/tmp/allowed --max-old-space-size=64 \
    /labs/lab2-heapsnapshot-bypass.mjs /tmp/allowed /tmp/denied <chdir|drop>
```

It first confirms `fs.writeFileSync('/tmp/denied/direct-write.txt', ...)` fails with `ERR_ACCESS_DENIED (FileSystemWrite)`, calls `v8.setHeapSnapshotNearHeapLimit(1)`, plants a synthetic marker string (`SYNTHETIC_HEAP_SECRET_LAB2_9f3c7a`) on the V8 heap, then either changes directory to `/tmp/denied` (`chdir` mode) or calls `process.permission.drop('fs.write', '/tmp/allowed')` (`drop` mode), and grows the heap incrementally with `setImmediate()` ✅[^lab2].

| Runtime | Mode | Snapshot file written? | Snapshot size (bytes) | Marker string in snapshot? | Runtime exception |
|---|---|---|---|---|---|
| `node:24.22.1-bookworm-slim` | `chdir` | Yes: `/tmp/denied/Heap.*.heapsnapshot` | `176,709,486` | Yes (`1` match) | None (`completed_without_throw=true`) ✅[^lab2] |
| `node:24.22.1-bookworm-slim` | `drop` | Yes: `/tmp/allowed/Heap.*.heapsnapshot` | `169,901,812` | Yes (`1` match) | None (`completed_without_throw=true`) ✅[^lab2] |
| `node:24.24.0-bookworm-slim` | `chdir` | No (0 files) | — | — | `ERR_ACCESS_DENIED` (`FileSystemWrite`, `/tmp/denied/Heap.*.heapsnapshot`) ✅[^lab2] |
| `node:24.24.0-bookworm-slim` | `drop` | No (0 files) | — | — | `ERR_ACCESS_DENIED` (`FileSystemWrite`, `/tmp/allowed/Heap.*.heapsnapshot`) ✅[^lab2] |
| `node:26.15.0-bookworm-slim` | `chdir` | No (0 files) | — | — | `ERR_ACCESS_DENIED` (`FileSystemWrite`, `/tmp/denied/Heap.*.heapsnapshot`) ✅[^lab2] |
| `node:26.15.0-bookworm-slim` | `drop` | No (0 files) | — | — | `ERR_ACCESS_DENIED` (`FileSystemWrite`, `/tmp/allowed/Heap.*.heapsnapshot`) ✅[^lab2] |

*(Control check during lab development: running `chdir` mode with `--allow-fs-read=/labs` instead of `--allow-fs-read='*'` threw `ERR_ACCESS_DENIED` with `permission: 'FileSystemRead'` on `process.chdir('/tmp/denied')` across all three versions—confirming that the `chdir` path requires read permission on the target directory, whereas the `drop` path requires only the initial `--allow-fs-write` grant ✅[^lab2].)*

### Example 3: Verifying the 24.x vs 26.x `readFile` execution path (`CVE-2026-143946`)

Unpatched `v26.14.0` was verified from its C++ and JavaScript source diff against `v26.15.0` (not executed in a container) ✅[^nf26v] ✅[^nf26p]. On the local patched images, running a denied `fs/promises.readFile()` demonstrates the exact code-path divergence between 24.x and 26.x, and `lab3-buffer-path-check.mjs` confirms `Buffer`-typed paths enforce `--allow-fs-read` and `--allow-fs-write` on both callback and promises APIs ✅[^lab3s] ✅[^lab3].

```text
# Node.js v24.24.0: multi-round-trip openFileHandle path (no ReadFileJob)
Error: Access to this API has been restricted. Use --allow-fs-read to manage permissions.
    at open (node:internal/fs/promises:1346:13)
    at Object.readFile (node:internal/fs/promises:2003:20)

# Node.js v26.15.0: one-round-trip ReadFileJob fast path (patched job.run() checks job->path_)
Error: Access to this API has been restricted. Use --allow-fs-read to manage permissions.
    at Object.readFile (node:internal/fs/promises:2309:49)
```

## 5. Reference & invariants

### Vulnerability & remediation matrix

| CVE | Severity | Component | Vulnerable versions | Fixed versions | Root cause | Lab / source verification scope |
|---|---|---|---|---|---|---|
| `CVE-2026-143946` | Medium ✅[^dec26] | Permission Model (`fs.readFile`/`writeFile` & `fs.promises`) | `26.8.0`–`26.14.0` (read), `26.9.0`–`26.14.0` (write) ✅[^cl26] ✅[^dec26] | `v26.15.0` ✅[^dec26] | `ReadFileJob`/`WriteFileJob` copy JS `Buffer` path twice; check Copy #2, open Copy #1 ✅[^nf26v] | Source diff `v26.14.0` vs `v26.15.0` + `v24.22.1`; patched `v26.15.0` & `v24.24.0` run in Docker ✅[^nf26v] ✅[^nf26p] ✅[^lab3] |
| `CVE-2026-123873` | Low ✅[^dec26] | Permission Model (`v8.setHeapSnapshotNearHeapLimit`) | `< 22.24.0`, `< 24.24.0`, `< 26.15.0` ✅[^dec26] | `v22.24.0`, `v24.24.0`, `v26.15.0` ✅[^dec26] | Output path resolved lazily at near-OOM time with no write-time `kFileSystemWrite` check ✅[^env24v] | Source diff + Docker lab (`chdir` & `drop`) on `24.22.1`, `24.24.0`, `26.15.0` ✅[^env24p] ✅[^lab2] |
| `CVE-2026-143949` | Medium ✅[^dec26] | `net.Server` + `worker_threads` transfer | `24.20.0`–`24.23.0`, `26.6.0`–`26.14.0` ✅[^cl24] ✅[^cl26] ✅[^dec26] | `v24.24.0`, `v26.15.0` ✅[^dec26] | `Server.prototype[kTransfer]` omitted `blockList`; Worker rebuilt server with `blockList = undefined` ✅[^net24v] | Source diff + Docker lab (`24.22.1`, `24.24.0`, `26.15.0`) + Windows native (`24.22.1`) ✅[^net24p] ✅[^lab1] |

### Security invariants (check-time vs use-time & transfer serialization)

1. **Single-copy invariant for mutable JS inputs (C++ bindings):** When a native binding accepts a mutable JS buffer (`Buffer`, `Uint8Array`, `ArrayBufferView`) representing a security-sensitive identifier (such as a filesystem path), convert it into an owned, immutable C++ value (`std::string`) **once**, perform permission checks against that exact owned value, and pass that same owned value to the syscall/thread-pool job (`src/node_file.cc` `OpenPermissionError(env, job->path_, ...)` ✅[^nf26p]).
2. **Use-time check invariant for deferred or recurring callbacks:** Any callback registered once but triggered asynchronously later—V8 near-heap-limit callbacks (`NearHeapLimitCallback` ✅[^env24p]), recursive filesystem watchers (`FSEventWrap::OnEvent` ✅[^fsev24p]), or timers—must re-verify permissions against the **final resolved resource** at execution time (or pin and enforce an immutable pre-validated target without allowing revocation bypass). When running inside a V8 GC/OOM hook where JS execution is unsafe, query permissions quietly (`is_granted_quiet()`) and defer error throwing via `SetImmediate()` ✅[^perm24p] ✅[^env24p].
3. **Transfer-serialization completeness invariant (`[kTransfer]` / `[kDeserialize]`):** Whenever an object carrying a security policy (access-control list, TLS options, `blockList`) becomes transferable across `worker_threads`, its `[kTransfer]` payload must preserve every security-relevant property, and `[kDeserialize]` must fail closed if the policy cannot be restored—accounting for nested structured-clone initialization order (e.g., `instanceof` vs handle-dependent predicates like `BlockList.isBlockList()` ✅[^net24p] ✅[^bl24p]).

## 6. Trade-offs, pitfalls & misconceptions

- **"Node.js 24 LTS is affected by the `fs.readFile`/`writeFile` Buffer TOCTOU (`CVE-2026-143946`)."** No: `ReadFileJob` (`v26.8.0`) and `WriteFileJob` (`v26.9.0`) exist only in Node.js 26.x ✅[^cl26] ✅[^nf24]. However, Node.js 24 LTS *is* affected by `CVE-2026-123873` (`< 24.24.0`) and `CVE-2026-143949` (`24.20.0`–`24.23.0`) ✅[^dec26] ✅[^cl24].
- **"The Permission Model now stops untrusted code once these December 2026 CVEs are patched."** No. As documented in the Node.js security policy and verified in [node-permission-model-deep-dive.md](../node-permission-model-deep-dive.md), `--permission` is a defense-in-depth "seat belt" for trusted code, not a sandbox against malicious code; documented bypasses (such as open file descriptors, symlinks within granted directories, `node:sqlite`, `process._debugProcess`, and worker permission inheritance gaps on 24.x) remain by design. Use OS-level isolation (separate OS users, seccomp/AppArmor, containers/microVMs) for untrusted code.
- **"`v8.setHeapSnapshotNearHeapLimit()` cannot dump outside `--allow-fs-write` if `--diagnostic-dir` is set."** Setting `--diagnostic-dir=<allowedDir>` blocks the `process.chdir()` vector because `env->options()->diagnostic_dir` takes precedence over `GetCwd()` ✅[^env24v]—**but** on unpatched versions (`< 22.24.0`, `< 24.24.0`, `< 26.15.0`) it does **not** stop the `process.permission.drop('fs.write', <allowedDir>)` vector, because the write-time check was missing altogether ✅[^lab2]. Patch to `v22.24.0` / `v24.24.0` / `v26.15.0`.
- **"`is_granted_quiet()` in the `CVE-2026-123873` fix still publishes to `node:permission-model:fs` diagnostics channel."** No: `is_granted_quiet()` deliberately skips `diagnostics_channel` publication because V8 may forbid executing JavaScript inside `NearHeapLimitCallback` ✅[^env24p] ✅[^perm24p]. In `--permission-audit` mode (`warning_only()`), a denied near-heap-limit snapshot therefore proceeds without emitting a `node:permission-model:fs` audit event, whereas in enforce mode it suppresses the snapshot and throws `ERR_ACCESS_DENIED` on the next `SetImmediate` tick ✅[^env24p].
- **"Transferring a `net.Server` with `blockList` to a Worker would throw if `blockList` weren't supported."** On vulnerable `24.20.0`–`24.23.0` and `26.6.0`–`26.14.0`, `worker.postMessage({ server }, [server])` succeeded silently and left `server.blockList === undefined` in the Worker ✅[^net24v] ✅[^lab1]. On any unpatched runtime where immediate upgrade is not possible, either pass the `BlockList` alongside the server (`worker.postMessage({ server, blockList }, [server])`) and re-assign `server.blockList = blockList` (or enforce `blockList.check()` in the connection handler) before listening, or avoid transferring `net.Server` instances carrying a `blockList`.
- **"`net.BlockList` replaces an OS firewall (`nftables`/`iptables`/security groups)."** No. As `doc/api/net.md` and Lab 1 show, `net.BlockList` runs in user space inside `onconnection()` *after* the kernel completes the TCP three-way handshake and returns a file descriptor from `accept()` ✅[^netdoc24] ✅[^lab1]. It does not prevent SYN/connection floods, kernel socket table exhaustion, or accept-queue saturation, and any runtime/serialization bug (like `CVE-2026-143949`) fails open in user space. Enforce network boundaries at the OS/network layer and treat `net.BlockList` only as defense in depth.
- **Measurement scope limits:** Lab 1 (`CVE-2026-143949`) was executed on `24.22.1` (Linux Docker + native Windows `x64`), `24.24.0` (Linux Docker), and `26.15.0` (Linux Docker). Lab 2 (`CVE-2026-123873`) was executed on `24.22.1`, `24.24.0`, and `26.15.0` (Linux Docker `--network none`). Lab 3 (`CVE-2026-143946`) verified the patched path on `24.24.0` and `26.15.0` in Linux Docker, while the vulnerable `v26.14.0` double-copy TOCTOU window was verified by source diff against `v26.15.0` rather than by executing a live race on `v26.14.0`. Node.js 22.x was verified from source (`v22.24.0`) only.

## References

- [Wednesday, December 9, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: Summary, §2–§3, §5–§6 CVE descriptions, severities, and fixed versions for `CVE-2026-143946`, `CVE-2026-123873`, and `CVE-2026-143949`. [^dec26]
- [Wednesday, November 11, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: Summary, §2 contextual tie-in for `CVE-2026-123829` and `CVE-2026-106071`. [^nov26]
- [Wednesday, October 21, 2026 Security Releases](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases) — The Node.js Project, 2026. Rank 1. Backs: Summary, §2 contextual tie-in for `CVE-2026-106071` and `CVE-2026-106073`. [^oct26]
- [`src/node_file.cc` (v26.14.0)](https://github.com/nodejs/node/blob/v26.14.0/src/node_file.cc) — The Node.js Project, 2026. Rank 1. Backs: §3.1, §4, §5 vulnerable `ReadFileJob::Run` (L3629–L3645) and `WriteFileJob::Run` (L3898–L3914) copying `args[0]` a second time for `OpenPermissionError`. [^nf26v]
- [`src/node_file.cc` (v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/src/node_file.cc) — The Node.js Project, 2026. Rank 1. Backs: §3.1, §4, §5 patched `ReadFileJob::Run` (L3636–L3651), `OpenPermissionError(env, std::string_view, flags)` (L3831–L3848), and `WriteFileJob::Run` (L3919–L3933) checking `job->path_`. [^nf26p]
- [`src/node_file.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/node_file.cc) — The Node.js Project, 2026. Rank 1. Backs: §2, §3.1, §6 absence of `ReadFileJob` and `WriteFileJob` in Node.js 24.x. [^nf24]
- [`lib/fs.js` (v26.14.0)](https://github.com/nodejs/node/blob/v26.14.0/lib/fs.js) — The Node.js Project, 2026. Rank 1. Backs: §3.1 vulnerable `job.run(path)` calls in `readFile` (L461–L464) and `writeFile` (L2966–L2972). [^fs26v]
- [`lib/fs.js` (v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/lib/fs.js) — The Node.js Project, 2026. Rank 1. Backs: §3.1 patched zero-argument `job.run()` calls in `readFile` and `writeFile`. [^fs26p]
- [`lib/internal/fs/promises.js` (v26.14.0)](https://github.com/nodejs/node/blob/v26.14.0/lib/internal/fs/promises.js) — The Node.js Project, 2026. Rank 1. Backs: §3.1 vulnerable `job.run(path)` calls in `writeFileInOneRoundTrip` (L2252–L2261) and `readFileInOneRoundTrip` (L2329–L2339). [^fsp26v]
- [`lib/internal/fs/promises.js` (v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/lib/internal/fs/promises.js) — The Node.js Project, 2026. Rank 1. Backs: §3.1 patched zero-argument `job.run()` calls in `fs.promises`. [^fsp26p]
- [`src/env.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/env.cc) — The Node.js Project, 2026. Rank 1. Backs: §2, §3.2, §5, §6 vulnerable `Environment::NearHeapLimitCallback` (L2238–L2345) resolving `GetCwd()` lazily and calling `heap::WriteSnapshot` without checking `--allow-fs-write`. [^env24v]
- [`src/env.cc` (v24.22.3)](https://github.com/nodejs/node/blob/v24.22.3/src/env.cc) — The Node.js Project, 2026. Rank 1. Backs: §2 verification that `v24.22.3` still lacked the write-time check despite the changelog bullet. [^env24223]
- [`src/env.cc` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/src/env.cc) — The Node.js Project, 2026. Rank 1. Backs: §2, §3.2, §5, §6 patched `Environment::NearHeapLimitCallback` (L2333–L2359) calling `permissions->is_granted_quiet()` and deferring `ThrowAccessDenied` via `SetImmediate`. [^env24p]
- [`src/env.cc` (v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/src/env.cc) — The Node.js Project, 2026. Rank 1. Backs: §3.2 `Environment::HeapSnapshotNearHeapLimitCallback` (L2363–L2478) write-time `is_granted_quiet()` check on 26.x. [^env26p]
- [`src/env.cc` (v22.24.0)](https://github.com/nodejs/node/blob/v22.24.0/src/env.cc) — The Node.js Project, 2026. Rank 1. Backs: §3.2 write-time `is_granted_quiet()` check in `NearHeapLimitCallback` (L2173–L2185) on 22.x. [^env22p]
- [`src/node_v8.cc` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/src/node_v8.cc) — The Node.js Project, 2026. Rank 1. Backs: §3.2 registration-time `THROW_IF_INSUFFICIENT_PERMISSIONS` check in `SetHeapSnapshotNearHeapLimit` (L198–L213). [^v8cc24]
- [`src/permission/permission.cc` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/src/permission/permission.cc) — The Node.js Project, 2026. Rank 1. Backs: §3.2, §5, §6 `Permission::is_granted_quiet()` (L248–L261) vs `Permission::is_scope_granted()` (L263–L286). [^perm24p]
- [`lib/net.js` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/lib/net.js) — The Node.js Project, 2026. Rank 1. Backs: §3.3, §5, §6 vulnerable `Server.prototype[kTransfer]` (L2439–L2460) and `Server.prototype[kDeserialize]` (L2461–L2475) omitting `blockList`. [^net24v]
- [`lib/net.js` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/lib/net.js) — The Node.js Project, 2026. Rank 1. Backs: §3.3, §4, §5 patched `Server.prototype[kTransfer]`/`[kDeserialize]` (L2439–L2480) preserving `blockList` via `instanceof`, plus fail-closed `onconnection()` (L2799–L2808). [^net24p]
- [`lib/net.js` (v22.24.0)](https://github.com/nodejs/node/blob/v22.24.0/lib/net.js) — The Node.js Project, 2026. Rank 1. Backs: §2 absence of `Server.prototype[kTransfer]` in Node.js 22.x. [^net22]
- [`lib/internal/blocklist.js` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/lib/internal/blocklist.js) — The Node.js Project, 2026. Rank 1. Backs: §3.3, §5 `BlockList.isBlockList()` (L79–L81), `[kClone]()`/`[kDeserialize]()` (L470–L482), and `InternalBlockList` prototype setup (L484–L493). [^bl24p]
- [`src/fs_event_wrap.cc` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/src/fs_event_wrap.cc) — The Node.js Project, 2026. Rank 1. Backs: §2, §5 `CVE-2026-123829` fix storing `watched_path_` (L82, L158) and checking descendants in `FSEventWrap::OnEvent` (L226–L238). [^fsev24p]
- [`doc/changelogs/CHANGELOG_V26.md` (v26.15.0)](https://github.com/nodejs/node/blob/v26.15.0/doc/changelogs/CHANGELOG_V26.md) — The Node.js Project, 2026. Rank 1. Backs: §2, §3, §5, §6 landing versions for transferable `net.Server` (v26.6.0), `setHeapSnapshotNearHeapLimit` permission check (v26.7.0), `ReadFileJob` (v26.8.0), `WriteFileJob` (v26.9.0), fail-closed `BlockList` (v26.14.0), and Dec 9 fixes (v26.15.0). [^cl26]
- [`doc/changelogs/CHANGELOG_V24.md` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/doc/changelogs/CHANGELOG_V24.md) — The Node.js Project, 2026. Rank 1. Backs: §2, §3, §5, §6 landing versions for transferable `net.Server` and `setHeapSnapshotNearHeapLimit` check (v24.20.0), fail-closed `BlockList` (v24.23.0), and Dec 9 fixes (v24.24.0). [^cl24]
- [`doc/api/v8.md` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/doc/api/v8.md) — The Node.js Project, 2026. Rank 1. Backs: §2 `v8.setHeapSnapshotNearHeapLimit()` added in v18.10.0 and marked stable in v24.0.0. [^v8doc24]
- [`doc/api/net.md` (v24.24.0)](https://github.com/nodejs/node/blob/v24.24.0/doc/api/net.md) — The Node.js Project, 2026. Rank 1. Backs: §6 `net.BlockList` user-space enforcement model. [^netdoc24]
- Lab 1 (`CVE-2026-143949`): `research/js-runtime/node-q4-2026-security-2026-12-25/track4-perm-net/labs/lab1-blocklist-transfer.mjs` and raw output `labs/out/lab1-blocklist-results.txt`, 2026-12-25 (Docker `--network none` on `node:24.22.1-bookworm-slim`, `node:24.24.0-bookworm-slim`, `node:26.15.0-bookworm-slim`, plus native Windows `v24.22.1`). Rank 1. Primary measurement. Backs: §1, §3.3, §4, §5, §6. [^lab1]
- Lab 2 (`CVE-2026-123873`): `research/js-runtime/node-q4-2026-security-2026-12-25/track4-perm-net/labs/lab2-heapsnapshot-bypass.mjs`, `labs/run-lab2.sh`, and raw output `labs/out/lab2-heapsnapshot-results.txt`, 2026-12-25 (Docker `--network none` on `node:24.22.1-bookworm-slim`, `node:24.24.0-bookworm-slim`, `node:26.15.0-bookworm-slim`, `chdir` and `drop` modes). Rank 1. Primary measurement. Backs: §3.2, §4, §5, §6. [^lab2]
- Lab 3 (`CVE-2026-143946` patched & 24.x comparison): `research/js-runtime/node-q4-2026-security-2026-12-25/track4-perm-net/labs/lab3-buffer-path-check.mjs` and raw output `labs/out/lab3-buffer-path-results.txt`, 2026-12-25 (Docker `--network none` on `node:24.24.0-bookworm-slim` and `node:26.15.0-bookworm-slim`). Rank 1. Primary measurement. Backs: §4, §5. [^lab3]
- Lab 3 stack-trace capture: `research/js-runtime/node-q4-2026-security-2026-12-25/track4-perm-net/labs/out/lab3-stack-comparison.txt`, 2026-12-25 (Docker `--network none` on `node:24.24.0-bookworm-slim` vs `node:26.15.0-bookworm-slim`). Rank 1. Primary measurement. Backs: §3.1, §4. [^lab3s]

## Related

- [node-q4-2026-security-matrix.md](./node-q4-2026-security-matrix.md) — unified Q4 2026 Node.js CVE triage and root-cause matrix

- [node-permission-model-deep-dive.md](../node-permission-model-deep-dive.md) — full Node.js 24 Permission Model architecture, flags, audit mode, and documented escape hatches
- [node-permission-model.md](../node-permission-model.md) — synthesized concept reference for `--permission`
- [js-runtime index](../index.md)
