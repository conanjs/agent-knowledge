---
schema: deep-dive/v1
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 (V8 13.6.233.17, libuv 1.52.1), measured 2026-12-04 natively on Windows 11 Pro x64 and in node:24.22.1-bookworm-slim (linux amd64, Docker Desktop on WSL2)", "Node.js 22.x, 25.x and 26.14.0: docs and source only, not run"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: js-runtime/node-permission-model.md, on: 2026-12-04 }
tags: [node, permission-model, security, sandbox, audit-mode, diagnostics-channel, worker-threads, child-process, symlinks, npx]
ranked-sources: true
---

# The Node.js permission model on Node.js 24: what it restricts and where it leaks

## Summary
**TL;DR:** `node --permission` turns on a stable "seat belt" that makes file reads and writes, child processes, worker threads, native addons, WebAssembly System Interface (WASI) instances and the inspector throw `ERR_ACCESS_DENIED` unless an `--allow-*` flag grants them; the docs say plainly that it does not stop malicious code ✅[^perm24]. On Node.js 24.22.1 the lab found every documented gap it tested (all but the OpenSSL STORE loaders and `v8.setFlagsFromString`, which were not run; corrected on 2026-12-04: this read "every documented gap", but §5 lists those two as not run) and three more that a reader of the docs would not expect: a worker started with `--allow-worker` can read anything, even with `--permission` in its `execArgv`; `--permission` together with `--permission-audit` runs in audit mode (nothing denied), the opposite of what the docs say; and calling `process.permission.has()` in audit mode publishes a "violation" message ✅[^lab] ✅[^env-src]. Node.js 24 has no network scope: a process under `--permission` opened and used a TCP (Transmission Control Protocol) socket; the network scope (`--allow-net`) arrives in Node.js 25.0.0 ✅[^lab] ✅[^cli26].

**Use this when:** you consider `--permission` for a service, a build tool or a script runner; you want to find out which permissions an application needs (audit mode); you review code that relies on `process.permission`; you ask whether the model can contain untrusted code (it cannot).

**Depth:** every scope and flag on Node.js 24.22.1 with the version that added it; enforce and audit mode, including the diagnostics channels and their messages; `process.permission.has()` and `drop()`; how grants are matched (folders, wildcards, the implicit entry-point grant); inheritance to workers and child processes; the documented and measured escape hatches (symbolic links, file descriptors, `--env-file`, `node:sqlite`, `process._debugProcess`, workers); `npx`; what Node.js 25 and 26 change, from their docs. A 25-case lab ran on Windows 11 and in a Linux container.

## 1. Mental model

**Analogy (analysis, ours):** the permission model is a seat belt, which is the docs' own word ✅[^perm24]. It stops trusted code from doing something by accident (a log rotation writing to the wrong folder, a dependency spawning a shell), the way a seat belt stops a passenger from going through the windscreen. It is not a cage: a passenger who wants to unbuckle can. The docs say malicious code "can bypass the permission model" ✅[^perm24].

**Concrete artifact:**

```console
$ node --permission app/read.js secret/secret.txt
read secret/secret.txt: ERR_ACCESS_DENIED permission=FileSystemRead resource=secret/secret.txt
```

That is case c01 of the lab on Linux; on Windows the `resource` is the absolute path with a `\\?\` prefix ✅[^lab].

**Three questions to keep apart (analysis, ours):**

| Question | Answer on Node.js 24.22.1 |
|---|---|
| Does a denied call throw? | In enforce mode, yes: `ERR_ACCESS_DENIED` with `permission` and `resource` properties ✅[^perm24] ✅[^lab]. In audit mode, never, per the docs ✅[^perm24]; the lab's file reads, `spawnSync` and `Worker` did not throw ✅[^lab]. Native addons are the exception: without `--allow-addons`, `process.dlopen()` threw `ERR_DLOPEN_DISABLED` in audit mode too (Linux container) ✅[^n2]; see §3, Audit mode, step 5 (updated on 2026-12-04: this read "Native addons are the exception the source suggests", before the re-run that measured it) |
| What is covered? | `fs` paths, child processes, workers, addons, WASI, inspector, OpenSSL STORE loaders ✅[^perm24]. Not the network ✅[^lab] |
| Is a granted capability contained? | No. A granted worker, a followed symbolic link, an already-open file descriptor (fd) or `node:sqlite` reach past the `fs` grants ✅[^perm24] ✅[^lab] |

## 2. Concept architecture

### Scopes, flags and versions

| Scope (`has()` name) | Error `permission` value | Grant flag | Flag added (docs) |
|---|---|---|---|
| `fs.read` | `FileSystemRead` | `--allow-fs-read=<path>` (repeatable; `*` = all) | v20.0.0; stable in v23.5.0 / v22.13.0 ✅[^cli24] |
| `fs.write` | `FileSystemWrite` | `--allow-fs-write=<path>` | v20.0.0; stable in v23.5.0 / v22.13.0 ✅[^cli24] |
| `child` | `ChildProcess` | `--allow-child-process` | v20.0.0 ✅[^cli24] |
| `worker` | `WorkerThreads` | `--allow-worker` | v20.0.0 ✅[^cli24] |
| `addon` | (throws `ERR_DLOPEN_DISABLED` ✅[^n2]; the message `has('addon')` published carried `Addon` ✅[^n2]) | `--allow-addons` | v21.6.0 / v20.12.0 ✅[^cli24] |
| `wasi` | `WASI` | `--allow-wasi` | v22.3.0 / v20.16.0 ✅[^cli24] |
| `inspector` | — | `--allow-inspector` | v24.12.0 (v25.0.0 on the 25 line) ✅[^cli24] ✅[^cli26] |
| `openssl.store` | — | `--allow-openssl-store` | v24.21.0 (v26.7.0 on the 26 line) ✅[^cli24] ✅[^cli26] |
| `net` (25+) | — | `--allow-net` | v25.0.0; absent from the 24.22.1 docs ✅[^cli26] ✅[^cli24] |
| FFI (foreign function interface), 26+ | — | `--allow-ffi` | v26.1.0 ✅[^cli26] |
| virtual file system (VFS) mounting, 26+ | — | `--allow-fs-vfs` | v26.9.0 ✅[^cli26] |

`--permission` itself was added in v20.0.0 and became stable (Stability 2) in v23.5.0 and v22.13.0 ✅[^perm24]. `--permission-audit` is listed as added in v24.20.0 in the 24.22.1 docs and in v25.8.0 in the 26.14.0 docs ✅[^cli24] ✅[^cli26]. `process.permission.drop()` is Stability 1.1 (active development), added in v24.20.0 per the 24 docs and in v26.3.0 and v24.20.0 per the 26 docs, where v26.12.0 also accepts a `URL` or `Uint8Array` reference ✅[^proc24] ✅[^proc26].

`has()` with a scope and no path asks whether the whole scope is granted: with only `--allow-fs-read=granted`, `has('fs.read')` was `false` while `has('fs.read', 'granted/inside.txt')` was `true` ✅[^proc24] ✅[^lab]. An unknown scope name such as `'net'` on Node.js 24 returned `false` without throwing ✅[^lab].

### Actors

| Actor | Role |
|---|---|
| The CLI (command-line interface) flags | Fix the grants once, when the environment is set up ✅[^perm24] |
| The permission object in C++ | Checks each guarded call; in audit mode it only warns (`EnableWarningOnly()`) ✅[^env-src] |
| `node:diagnostics_channel` | Carries one message on `node:permission-model:<scope>` for each failed permission check that has a subscriber, in audit mode and in enforce mode alike; in enforce mode the message is published before `ERR_ACCESS_DENIED` is thrown ✅[^perm-src] ✅[^t203]. "Check" here means the permission object's check that guarded calls and `has()` use; the native-addon gate (`ERR_DLOPEN_DISABLED`, §3 Audit mode step 5) is a separate switch ✅[^env-src] and published nothing under `--permission` or `--permission-audit` ✅[^n2]. The 24.22.1 docs describe these messages for audit mode only ✅[^perm24]. The source also maps the `openssl.store` scope to `node:permission-model:openssl-store`, which the docs' channel list leaves out ✅[^perm-src]. Corrected on 2026-12-04 (T-206): this read "Carries audit-mode violations on `node:permission-model:<scope>` ✅[^perm24]"; the T-203 re-run saw enforce-mode messages (`t203-rerun/out/grants-results.txt:60`, `:115`, `:145`), and the source publishes inside the shared check, before it looks at the mode (§3, Enforce mode, step 5) |
| `process.permission` | JavaScript view: `has()` to ask, `drop()` to give up a grant for good ✅[^proc24] |

## 3. How it works

### Enforce mode

1. Node.js sets up the environment, then turns on the permission model; flags that read files before that point (`--env-file`, `--openssl-config`) are not checked ✅[^perm24].
2. Without `--allow-addons` and `--allow-inspector`, addons and the inspector are blocked from the start ✅[^env-src].
3. The entry file and every `-r` module get an implicit read grant (since v24.2.0 / v22.17.0) ✅[^cli24] ✅[^cli26]. The grant is for that file, not its folder: `has('fs.read', 'app/has.js')` was `true` for the entry file and `false` for `app/read.js` next to it ✅[^lab].
4. A path grant of an existing folder becomes `folder/*`; a wildcard ends the pattern (`/home/*.js` acts like `/home/*`) ✅[^perm24].
5. Each guarded call checks its scope and resource, and throws `ERR_ACCESS_DENIED` when it is not granted ✅[^perm24] ✅[^lab]. Before the throw, a failed check publishes `{ permission, resource }` on `node:permission-model:<scope>` if that channel has a subscriber: the guard macros call the same check as audit mode, which publishes on failure without testing the mode, and only then test `warning_only()` to decide whether to throw (`src/permission/permission.cc` lines 248–279, `src/permission/permission.h` lines 32–61) ✅[^perm-src]. Measured in the T-203 re-run (Linux container): under `--permission` with no grants, `app/audit.js` printed `{"permission":"FileSystemRead","resource":"secret/secret.txt"}` from its subscriber and then exited 1 with `ERR_ACCESS_DENIED` for the same resource; with only the child-process or only the worker grant missing, the `ChildProcess` or `WorkerThreads` message came just before that call threw ✅[^t203] (`t203-rerun/out/grants-results.txt:56–79`, `:110–135`, `:139–162`). Added on 2026-12-04 (T-206).

### Audit mode

1. `--permission-audit` turns on the same checks but never denies (per the docs; on 24.22.1 native addons are denied anyway, step 5); each violation is published on `node:permission-model:fs`, `:child`, `:worker`, `:inspector`, `:wasi` or `:addon` as `{ permission, resource }` ✅[^perm24]; the 24.22.1 source also has `:openssl-store` for the OpenSSL store scope (`PermissionScope::kOpenSSLStore`, `permission.cc` lines 51–52), which that list leaves out (§2 Actors) ✅[^perm-src] (added on 2026-12-04, T-207; updated on 2026-12-04: the parenthetical read "per the docs; see step 5 for native addons").
2. Measured: with a subscriber, a read outside any grant printed `{"permission":"FileSystemRead","resource":"secret/secret.txt"}` and then the file's text; a `spawnSync` printed a `ChildProcess` message with the binary as resource; a `Worker` printed `WorkerThreads` with an empty resource; all three ran ✅[^lab].
3. Without a subscriber, nothing is printed and the read succeeds ✅[^lab].
4. Calling `process.permission.has('fs.read', 'secret/secret.txt')` in audit mode returned `false` and also published a `FileSystemRead` message (0 messages before the call, 1 after) ✅[^lab]. Not only in audit mode: in the re-run (Linux container), `has('addon')` under `--permission` (enforce mode) also returned `false` and published `{"permission":"Addon","resource":""}` on `node:permission-model:addon`, as it did under `--permission-audit` ✅[^n2]. The source explains both: `has()` runs the same check that guarded calls run, and that check publishes whenever it fails, in either mode ✅[^perm-src] (added on 2026-12-04, T-206). A tool that calls `has()` to decide what to do will log violations that never happened.
5. Native addons: on 24.22.1 `src/env.cc` sets `allow_native_addons = false` whenever `--allow-addons` is missing, in audit mode too ✅[^env-src]; the 26.14.0 source skips that line in audit mode, with the comment "In audit mode addon loading must stay enabled" ✅[^env-src26]. Measured on 24.22.1 (a re-run of the lab on 2026-12-04, case N2, in the Linux container only): under `--permission-audit`, `process.dlopen()` threw `ERR_DLOPEN_DISABLED` (`Cannot load native addon because loading addons is disabled.`), exactly as under `--permission`, and published no message on `node:permission-model:addon` or any other permission channel ✅[^n2]. With `--permission-audit --allow-addons` the same call got past the gate and failed only with `ERR_DLOPEN_FAILED` (`Module did not self-register`), as it did with no flags ✅[^n2]. The `:addon` channel itself works: `process.permission.has('addon')` returned `false` and published `{"permission":"Addon","resource":""}` there ✅[^n2]. Limit: the library loaded was the image's glibc (`libc.so.6`), not a Node.js addon, so the run shows which gate fires before the library is used, not that a real addon loads; Node.js 26.14.0 was not run (updated on 2026-12-04: this read "So on 24.22.1 an addon load in audit mode probably fails with `ERR_DLOPEN_DISABLED` instead of publishing a message (analysis, ours, from the source; addons were not run in the lab).").

### Inheritance

| Started from a `--permission` process | What the lab saw on 24.22.1 | Docs |
|---|---|---|
| `child_process.spawnSync(process.execPath, …)` with `--allow-child-process` | The child got `NODE_OPTIONS=--permission --allow-child-process --allow-fs-read=app`; reading outside `app` failed ✅[^lab] | Flags pass through `NODE_OPTIONS` since v24.4.0 / v22.18.0 ✅[^cli26] |
| `child_process.fork()` | The child's `execArgv` held the same three flags; reading outside failed ✅[^lab] | `fork()` inherits the execution arguments ✅[^cli24] |
| `new Worker(code, { eval: true })` with `--allow-worker`, default `execArgv` | The worker's `execArgv` showed the parent's flags and `process.permission` existed, but `has('fs.read', 'secret/secret.txt')` was `true` and the read succeeded ✅[^lab] | "The model does not inherit to a worker thread." ✅[^perm24] |
| Same, `execArgv: []` | No `process.permission`; the read succeeded ✅[^lab] | — |
| Same, `execArgv: ['--permission', '--allow-fs-read=granted']` | `process.permission` existed, `has()` said `true`, the read succeeded ✅[^lab] | — |
| `new Worker` without `--allow-worker` | `ERR_ACCESS_DENIED … Use --allow-worker to manage permissions.` ✅[^lab] | ✅[^cli24] |

The 26.14.0 docs add that a default worker receives the parent's flags and that `execArgv` replaces them; they do not say, as the 24.22.1 run shows, that the flags have no effect inside the worker on 24 ✅[^perm26] ✅[^lab]. Whether a worker is restricted on 26 was not run. Node.js prints `[PERM0006] SecurityWarning: The flag --allow-worker must be used with extreme caution. It could invalidate the permission model.` (and `PERM0002` for `--allow-child-process`) ✅[^lab].

### `drop()`

- `drop('fs.read', 'granted')` with the grant `--allow-fs-read=granted` made `has()` `false` and a later `readFileSync('granted/inside.txt')` throw, but an fd opened before the drop still read the file ✅[^lab]. The docs say the same: a drop affects future checks only ✅[^perm24].
- `drop('fs.read', 'granted/inside.txt')` (a file inside the granted folder) silently changed nothing: `has()` stayed `true` and the read worked ✅[^lab]. Only the exact grant can be dropped ✅[^proc24].

### Why both flags give audit mode

`src/env.cc` enables the permission model when either flag is set, then calls `EnableWarningOnly()` whenever `permission_audit` is set, without looking at `--permission` ✅[^env-src]. The same lines are in v26.14.0 ✅[^env-src26]. So `node --permission --permission-audit` (either order) read a file outside any grant on both Windows and Linux ✅[^lab], while both the 24 and 26 docs say `--permission` takes precedence ✅[^perm24] ✅[^perm26].

## 4. Worked examples

### Finding the permissions an application needs

```console
$ node --permission-audit app/audit.js
channel node:permission-model:fs: {"permission":"FileSystemRead","resource":"secret/secret.txt"}
read: secret outside the grant
channel node:permission-model:child: {"permission":"ChildProcess","resource":"<node>"}
spawnSync status: 0
channel node:permission-model:worker: {"permission":"WorkerThreads","resource":""}
worker ran
```

(lab case c04 on Linux; `<node>` is the binary path) ✅[^lab]. Turning each message into a grant gives `--allow-fs-read=secret --allow-child-process --allow-worker` ✅[^t203]: under `--permission` with exactly these three grants, `app/audit.js` read the file, ran `spawnSync` and the worker with no `ERR_ACCESS_DENIED`; the app folder needed no grant of its own (the entry file is granted implicitly); and with any one of the three left out, that call threw `ERR_ACCESS_DENIED` ✅[^t203] (settled on 2026-12-04 by the T-203 re-run; this was marked unverified). The `has()` caveat above means messages from `has()` calls should be ignored (analysis, ours).

### `npx` with `--node-options=--permission`

| Command (run in the project with the local bin `hello-bin`, `--offline`) | Result on 24.22.1 |
|---|---|
| `npx hello-bin` | Ran ✅[^lab] |
| `npx --node-options=--permission hello-bin` | Exit 1: `ERR_ACCESS_DENIED`, `FileSystemRead` on `<project>/node_modules/hello-bin`, thrown from `realpathSync` while the loader resolved the main path ✅[^lab] |
| `npx "--node-options=--permission --allow-fs-read=<work folder>" hello-bin` | Ran, with `process.permission` present ✅[^lab] |

The docs predict this error and suggest granting `$(npm prefix -g)` or `$(npm config get cache)`; `--node-options` sets `NODE_OPTIONS` for the Node.js processes `npx` starts, not for `npx` itself ✅[^perm24]. For a local bin, granting the project's folder is enough only when the package is a real folder inside the project's `node_modules`: with `hello-bin` installed from a tarball, `npx "--node-options=--permission --allow-fs-read=<project>" hello-bin` ran; with the lab's own install (`npm install ../hello-src`, which npm made a symbolic link to `../../hello-src`, outside the project), the same grant failed with `ERR_ACCESS_DENIED` on the link's target `<WORK>/hello-src/cli.js`, and granting that folder too made it run. The npm cache, outside every grant, needed none in either run ✅[^t203]. `npm link`, workspaces, registry installs and Windows were not run (corrected on 2026-12-04 by the T-203 re-run: this read "For a local bin the folder to grant is the project's (analysis, ours, from the error's `resource`)", marked unverified).

## 5. Reference & invariants

### Escape hatches, documented and measured

| Hatch | Docs (24.22.1) | Lab, 24.22.1 |
|---|---|---|
| Symbolic link inside a granted folder pointing outside | Followed; relative links "may allow access to arbitrary files" ✅[^perm24] | Linux: absolute, relative and directory links all read `secret/secret.txt`, and `has()` said `true` for each. Windows: a directory junction did the same; file symlinks could not be created without Developer Mode (`EPERM`) ✅[^lab] |
| An fd that is already open | "Using existing file descriptors via the `node:fs` module bypasses the Permission Model." ✅[^perm24] | `readSync` on an fd opened before `drop()` worked ✅[^lab] |
| fd-only operations | `fsync`, `fdatasync`, `fchmod`, `fchown` are disabled ✅[^perm24]; 26 adds `futimes` ✅[^perm26] | `fsyncSync`, `fdatasyncSync`, `fchmodSync` and also `futimesSync` threw `ERR_ACCESS_DENIED` on 24.22.1 ✅[^lab] |
| `--env-file`, `--openssl-config` | Read before the model starts ✅[^perm24] | `--env-file=secret/app.env` set the variable; `readFileSync` of the same file was denied ✅[^lab] |
| `node:sqlite` | The model does not guarantee other modules are covered, naming `node:sqlite` ✅[^perm24] | Opened and queried a database outside every grant ✅[^lab] |
| `process._debugProcess(pid)` | Not gated by any scope; makes another Node.js process of the same OS (operating system) user open its inspector ✅[^perm24] | `inspector.open()` was denied in the restricted process, but `_debugProcess` made an unrestricted process print `Debugger listening on ws://127.0.0.1:…`, on Windows and Linux ✅[^lab] |
| Workers | "does not inherit to a worker thread" ✅[^perm24] | Full read access in every `execArgv` variant ✅[^lab] |
| Network | Not a scope on 24 ✅[^cli24] | A TCP server and client on loopback worked ✅[^lab] |
| OpenSSL STORE loaders (with the grant) | Not limited by `fs` scopes ✅[^perm24] | Not run |
| V8 flags set at run time (`v8.setFlagsFromString`) | Not subject to the model ✅[^perm24] | Not run |

### Node.js 25 and 26 changes (docs only, not run)

- `--allow-net`: network access denied by default under `--permission`, error `ERR_ACCESS_DENIED … Use --allow-net to manage permissions.` ✅[^cli26]
- The inspector restriction also skips the `SIGUSR1` listener ✅[^perm26].
- Audit messages may carry `drop: true` when `drop()` published them ✅[^perm26].
- A directory as entry point (`node --permission .`) grants the whole directory; an entry without extension (`node --permission index`) does not grant the resolved `index.js` ✅[^perm26].
- A `permission` object in a `--config-file` JSON (JavaScript Object Notation) file turns on `--permission` by itself; `--config-file` is stable from v26.12.0 ✅[^perm26] ✅[^cli26].

## 6. Trade-offs, pitfalls & misconceptions

- **"`--permission` sandboxes untrusted code."** No: the docs call it a seat belt for trusted code and point at the security policy, which trusts any code Node.js is asked to run ✅[^perm24]. For untrusted code use operating-system isolation: separate OS users per process, OS-level process isolation, or seccomp or AppArmor profiles, which the docs name for the `_debugProcess` case, adding "OS-level isolation mechanisms outside of Node.js" for developers who rely on `--permission` to sandbox untrusted code ✅[^perm24]. Neither the permissions docs nor the threat model in `SECURITY.md` at v24.22.1 name containers; `SECURITY.md` says the model is "**not** to act as a security boundary against intentional misuse" ✅[^perm24] ✅[^sec24] (corrected on 2026-12-04: the list read "separate users, containers, seccomp or AppArmor" as if the docs named containers, which they do not; corrected again on 2026-12-04 by T-203, narrowed to what the sources name: the sentence ended "; containers are one form of that isolation (analysis, ours; …)", marked unverified).
- **"Add `--permission-audit` next to `--permission` to log and enforce."** On 24.22.1 the pair does not enforce anything ✅[^lab] ✅[^env-src]. Docs say otherwise ✅[^perm24]; the source agrees with the lab. Use one flag per run.
- **"A message on `node:permission-model:*` means the process runs in audit mode."** No: under `--permission` a failed check publishes the same message, when the channel has a subscriber, just before it throws, and so does a `has()` call that returns `false` ✅[^perm-src] ✅[^t203] ✅[^n2]. The message itself does not say which mode published it: its fields are `permission`, `resource` and `drop`, and a failed check leaves `drop` undefined ✅[^perm-src] (added on 2026-12-04, T-206).
- **"`--allow-worker` only allows creating workers."** On 24.22.1 it allows code in the worker to read any file ✅[^lab]. Treat it as `--allow-fs-read=*` (analysis, ours).
- **"Dropping a file inside a granted folder revokes it."** It is a silent no-op ✅[^lab] ✅[^proc24].
- **"Node.js 24 blocks outbound connections."** Only from 25.0.0 ✅[^cli26] ✅[^lab].
- **Windows error resources** are absolute `\\?\` paths, while Linux shows the path as passed ✅[^lab]: compare paths after normalizing, not as strings (analysis, ours).
- Every measured result comes from one run per case on 24.22.1 only ✅[^lab] ✅[^n2] ✅[^t203] (updated on 2026-12-04: `✅[^t203]` added for the T-203 re-run).

## References
- [Node.js permissions docs (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/permissions.md) — Node.js project, 2026. Rank 1. Backs: §1–§6: seat belt, modes, channels and message shape, `drop()`, grants and wildcards, fd operations, config file, `npx`, constraints, `_debugProcess`, symbolic links, `node:sqlite`. [^perm24]
- [Node.js command-line API (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/cli.md) — Node.js project, 2026. Rank 1. Backs: §2 scope and flag table with version history, §3 `fork()` inheritance, §5 no network scope. [^cli24]
- [Node.js process docs, `process.permission` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/process.md#processpermission) — Node.js project, 2026. Rank 1. Backs: §2 `has()` scopes and `drop()` stability, §3 exact-grant rule. [^proc24]
- [Node.js permissions docs (current, v26.14.0)](https://nodejs.org/api/permissions.html) — Node.js project, living (read 2026-12-04, v26.14.0). Rank 1. Backs: §3 worker `execArgv` note, §5 Node.js 25 and 26 changes, `futimes`, §3 and §6 precedence wording. [^perm26]
- [Node.js command-line API (current, v26.14.0)](https://nodejs.org/api/cli.html) — Node.js project, living (read 2026-12-04, v26.14.0). Rank 1. Backs: §2 version history of `--allow-net`, `--allow-inspector`, `--allow-openssl-store`, `--allow-ffi`, `--allow-fs-vfs`, `--permission-audit`, `--config-file`; §3 `NODE_OPTIONS` and entry-point backports. [^cli26]
- [Node.js process docs, `process.permission.drop()` (current, v26.14.0)](https://nodejs.org/api/process.html#processpermissiondropscope-reference) — Node.js project, living (read 2026-12-04, v26.14.0). Rank 1. Backs: §2 `drop()` version history. [^proc26]
- [`src/env.cc` (v24.22.1), lines 1060–1075](https://github.com/nodejs/node/blob/v24.22.1/src/env.cc#L1060-L1075) — Node.js project, 2026. Rank 1. Backs: §2 actors, §3 audit precedence, default addon and inspector blocks, and addons turned off in audit mode (§3 Audit mode step 5). [^env-src]
- [`src/env.cc` (v26.14.0), lines 1110–1130](https://github.com/nodejs/node/blob/v26.14.0/src/env.cc#L1110-L1130) — Node.js project, 2026. Rank 1. Backs: §3 the same audit precedence on 26.14.0, and addon loading kept on in audit mode (Audit mode step 5). [^env-src26]
- Lab: `research/js-runtime/node-permission-model-2026-12-04/` (`run-lab.mjs`, `cases/`, `README.md`, raw outputs in `out/linux-24.22.1/results.txt` and `out/win-24.22.1/results.txt`), 2026-12-04: Node.js 24.22.1 natively on Windows 11 Pro 10.0.26300 x64 and in `node:24.22.1-bookworm-slim` (linux amd64, `--network none`), 25 cases, one run each. Rank 1. Primary measurement. Backs: every ✅[^lab]. [^lab]
- Lab re-run for T-200, case N2: `research/js-runtime/node-permission-model-2026-12-04/t200-rerun/` (`run.sh`, `run-n2.mjs`, `cases/dlopen.js`, `README.md`), 2026-12-04: Node.js 24.22.1 in `node:24.22.1-bookworm-slim` (`sha256:be8204d4…`, linux amd64, `--network none`), `process.dlopen()` of `/usr/lib/x86_64-linux-gnu/libc.so.6` (glibc 2.36, not a Node.js addon) under four flag sets, one run each. Raw output `out/n2-results.txt`: audit mode `ERR_DLOPEN_DISABLED` and 0 messages lines 45–47, `has('addon')` message lines 48–49; enforce mode lines 28–30 and its `has('addon')` message lines 31–32; `--allow-addons` `ERR_DLOPEN_FAILED` lines 62–64; no flags lines 13–15. Rank 1. Primary measurement. Backs: every ✅[^n2]. [^n2]
- Lab re-run for T-203: `research/js-runtime/node-permission-model-2026-12-04/t203-rerun/` (`run.sh`, `run-t203.mjs`, `README.md`), 2026-12-04: Node.js 24.22.1 and npm 11.19.1 in `node:24.22.1-bookworm-slim` (`sha256:be8204d4…`, linux amd64, `--network none`), one run per case. Raw output `out/grants-results.txt`: c04 repeated in audit mode lines 13–20; the three grants in enforce mode lines 25–31 (and with `--allow-fs-read=app` added, 41–47); each grant left out lines 84–106, 111–135, 140–164; with no grants, lines 56–79; the enforce-mode channel messages printed before each throw at lines 60, 87, 115 and 145 (cited from 2026-12-04, T-206). Raw output `out/npx-results.txt`: install layout lines 10–13; project grant with the linked install lines 24–42; project grant with the tarball install lines 55–58; project plus link target lines 63–66. Rank 1. Primary measurement. Backs: every ✅[^t203]. [^t203]
- [`src/permission/permission.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/permission/permission.cc) and [`src/permission/permission.h` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/permission/permission.h) — Node.js project, 2026. Rank 1. Backs: §2 actors (messages in both modes, the `openssl-store` channel), §3 Enforce mode step 5 and Audit mode step 4, §6: `is_scope_granted` publishes `{ permission, resource, drop }` on a failed check with a subscriber, without testing the mode (`permission.cc` 248–279); the channel per scope (35–56); `has()` calls the same check (97–118); the guard macros check first and throw only when `warning_only()` is false (`permission.h` 32–61). Excerpt: `research/_audit/t201-sources-2026-12-04/t206/node-permission-publish.txt`. [^perm-src]
- [Node.js security policy and threat model, `SECURITY.md` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/SECURITY.md) — Node.js project, 2026. Rank 1. Backs: §6 the permission model is not a security boundary against intentional misuse; no mention of containers. Excerpt: `research/_audit/t201-sources-2026-12-04/t203-node/node-permission-isolation.txt`. [^sec24]

## Related
- [node-permission-model.md](node-permission-model.md) — the concept doc synthesized from this deep dive
- [node-diagnostics-channel-and-reports.md](node-diagnostics-channel-and-reports.md) — the channel mechanism the permission checks publish on (audit mode, and enforce mode before each denial)
- [windows-home-links-and-modes.md](windows-home-links-and-modes.md) — symbolic links and junctions on Windows
- [js-runtime index](index.md)
