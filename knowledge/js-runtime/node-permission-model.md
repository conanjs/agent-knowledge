---
schema: knowledge-doc/v1
type: concept
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1, measured 2026-12-04 on Windows 11 x64 and in node:24.22.1-bookworm-slim (linux amd64)", "Node.js 22.13+, 25 and 26.14.0 from their docs and source, not run"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [node, permission-model, security, audit-mode, diagnostics-channel, worker-threads, symlinks]
derived-from: [js-runtime/node-permission-model-deep-dive.md]
ranked-sources: true
---

# The Node.js permission model: a seat belt, not a sandbox

## Summary
**TL;DR:** `node --permission` makes file access, child processes, workers, native addons, WebAssembly System Interface (WASI) instances and the inspector throw `ERR_ACCESS_DENIED` unless an `--allow-*` flag grants them; it is stable since v23.5.0 and v22.13.0 and is meant to stop accidents by trusted code, not attacks ✅[^perm24]. On Node.js 24.22.1 a granted worker, a symbolic link inside a granted folder, an open file descriptor, `--env-file`, `node:sqlite` and `process._debugProcess` all reached past the grants, the network was not restricted at all, and `--permission` plus `--permission-audit` enforced nothing ✅[^lab] ✅[^env-src].
**Use this when:** deciding whether to run a service, tool or script under `--permission`; using audit mode to list the permissions an application needs; reviewing code that calls `process.permission`.
**Not this doc:** the full lab, every case and the Node.js 25–26 differences → [node-permission-model-deep-dive.md](node-permission-model-deep-dive.md).

## Problem
Teams read "permission model" as "sandbox" and run third-party code under it. The docs say that malicious code can bypass it ✅[^perm24], and the lab shows the bypasses need no exploit: a worker started with `--allow-worker` read a file outside every grant on Node.js 24.22.1 ✅[^lab]. A second trap: adding `--permission-audit` to a `--permission` run to "log and enforce" turned enforcement off ✅[^lab].

## Mental model
**Analogy:** a seat belt (the docs' own term ✅[^perm24]). It keeps a passenger who means no harm in the seat during a crash; anyone who wants to get out unbuckles. Here the passenger is your own code and its dependencies, and the crash is a bug that writes to the wrong folder or spawns an unexpected shell (analysis, ours).

**Artifact** (lab case c02, Linux) ✅[^lab]:

```console
$ node --permission --allow-fs-read=granted app/read.js granted/inside.txt secret/secret.txt
read granted/inside.txt: OK "granted file"
read secret/secret.txt: ERR_ACCESS_DENIED permission=FileSystemRead resource=secret/secret.txt
```

## How it works
Actors: the command-line flags (set once at start), the C++ permission checks, `node:diagnostics_channel` (one message per failed check, in audit and in enforce mode; step 4) and `process.permission` (JavaScript view). Corrected on 2026-12-04 (T-206): the channel's role read "(audit messages)".

1. **Start.** Node.js sets up the environment, then enables the model; anything read before that, such as `--env-file` and `--openssl-config`, is not checked ✅[^perm24].
2. **Default deny.** With `--permission`, the `fs` module, child processes, worker threads, addons, WASI, the inspector and OpenSSL STORE loaders are denied ✅[^perm24]. Node.js 24 has no network scope; `--allow-net` arrives in v25.0.0 ✅[^cli26] ✅[^lab].
3. **Grants.** `--allow-fs-read` / `--allow-fs-write` take `*`, relative or absolute paths, one path per flag; an existing folder becomes `folder/*` ✅[^perm24]. The entry file and `-r` modules are readable implicitly (v24.2.0 / v22.17.0) ✅[^cli26]; only that file, not its folder ✅[^lab].
4. **Check.** Each guarded call throws `ERR_ACCESS_DENIED` with `permission` (for example `FileSystemRead`) and `resource` ✅[^perm24] ✅[^lab]. Just before it throws, the failed check publishes `{ permission, resource }` on `node:permission-model:<scope>` if that channel has a subscriber, because the check that publishes is the one audit mode uses, and the mode is tested only afterwards ✅[^perm-src]; under `--permission` with no grants, a subscriber printed `{"permission":"FileSystemRead","resource":"secret/secret.txt"}` and then the read threw ✅[^t203]. The 24.22.1 docs mention these messages for audit mode only ✅[^perm24] (added on 2026-12-04, T-206).
5. **Audit instead of enforce.** `--permission-audit` (v24.20.0 on the 24 line) runs the same checks but never throws; each violation is published on `node:permission-model:<scope>` as `{ permission, resource }` ✅[^perm24] ✅[^cli24]. That is the docs' wording, and the lab's file, child-process and worker calls fit it; on 24.22.1 the source still turns native addons off in audit mode ✅[^env-src], and in a re-run in the Linux container `process.dlopen()` under `--permission-audit` threw `ERR_DLOPEN_DISABLED` and published nothing on `node:permission-model:addon`, while `--allow-addons` let the call past that gate ✅[^n2]. The library loaded was glibc, not a Node.js addon, so this shows the gate, not a real addon load ([deep dive §3](node-permission-model-deep-dive.md#audit-mode), step 5; updated on 2026-12-04: this read "so an addon load probably fails instead (analysis, ours, from the source; not run; …)"). The source enables this warning-only mode whenever the audit flag is present, so it wins over `--permission`, although the docs say the reverse ✅[^env-src] ✅[^perm24] ✅[^lab].
6. **Asking and giving up.** `process.permission.has(scope[, path])` asks; `drop(scope[, path])` (Stability 1.1) removes the exact grant for future checks only ✅[^proc24].
7. **Inheritance.** Child processes get the flags through `NODE_OPTIONS` (spawn) or `execArgv` (`fork`) and stay restricted ✅[^lab] ✅[^cli24]. Workers do not: the model "does not inherit to a worker thread" ✅[^perm24], and the lab's worker read outside the grants even with `--permission` in its `execArgv` ✅[^lab].

## Worked example
Goal: run a report script that reads `./data` and writes `./out`, on Node.js 24.22.1 (paths as in the lab: `secret/` stands for files the script should not touch). The `report.js`, `data` and `out` commands are the recipe, not a run: each result quoted comes from the lab case named in that step, where the script was a lab case file and the grant was `granted` (corrected on 2026-12-04: the steps read as one measured run of `report.js`, which the lab never ran).

1. Discover: `node --permission-audit report.js` with a subscriber on `node:permission-model:fs` printed one message per access, for example `{"permission":"FileSystemRead","resource":"secret/secret.txt"}`, and the script ran to the end (case c04, `app/audit.js`) ✅[^lab].
2. Ignore messages caused by `has()` calls: in audit mode `has('fs.read', 'secret/secret.txt')` returned `false` and published a message (0 before, 1 after; case c06c) ✅[^lab]. This is not limited to audit mode: in the re-run, `has('addon')` published an `Addon` message under `--permission` as well as under `--permission-audit` ✅[^n2].
3. Enforce: `node --permission --allow-fs-read=data --allow-fs-write=out report.js`, without `--permission-audit` (with both flags, a read of `secret/secret.txt` succeeded; cases c06 and c06b) ✅[^lab].
4. Check the grants' folders contain no symbolic links pointing out: a link `granted/link-rel -> ../secret/secret.txt` was followed and `has()` said `true` (case c07, Linux) ✅[^lab] ✅[^perm24].
5. After start-up, `process.permission.drop('fs.read', 'data')` blocks later reads by path, but a file descriptor opened earlier still reads: in case c12, `drop('fs.read', 'granted')` made `readFileSync('granted/inside.txt')` throw while an fd opened before the drop still read the file ✅[^lab].

## Edge cases
| Case | What happens (24.22.1) | Why |
|---|---|---|
| Worker with `--allow-worker` | Reads any file; default `execArgv`, `[]` and explicit `--permission` alike ✅[^lab] | The model does not inherit to workers ✅[^perm24] |
| `new Worker` without `--allow-worker` | `ERR_ACCESS_DENIED … Use --allow-worker` ✅[^lab] | Worker scope denied by default ✅[^perm24] |
| Symbolic link or junction in a granted folder | Followed to the target outside the grant (Linux links; Windows junction) ✅[^lab] | Documented limitation ✅[^perm24] |
| fd opened before `drop()` | Still readable ✅[^lab] | Drops affect future checks only ✅[^perm24] |
| `drop()` on a file inside a granted folder | No effect, no error ✅[^lab] | Only the exact grant can be dropped ✅[^proc24] |
| `fsync`, `fdatasync`, `fchmod`, `futimes` on an fd | `ERR_ACCESS_DENIED` ✅[^lab] | fd-only operations are disabled ✅[^perm24] |
| `--env-file` outside the grant | Variables loaded; `readFileSync` of the same file denied ✅[^lab] | Read before the model starts ✅[^perm24] |
| `node:sqlite` on a file outside the grant | Opened and queried ✅[^lab] | Coverage of other modules is not guaranteed ✅[^perm24] |
| `process._debugProcess(pid)` | Another process of the same user opened its inspector ✅[^lab] | Not gated by any scope ✅[^perm24] |
| TCP (Transmission Control Protocol) on loopback | Works ✅[^lab] | No network scope before v25.0.0 ✅[^cli26] |
| `npx --node-options=--permission <bin>` | `FileSystemRead` on `node_modules/<bin>`; works with a matching `--allow-fs-read` ✅[^lab] | Node.js needs read access to locate the package ✅[^perm24] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `--permission` with narrow grants | Catches accidental file, process and worker use with a clear error ✅[^lab] | No containment of hostile code; Node.js 24 leaves the network open ✅[^perm24] ✅[^lab] |
| `--permission-audit` | Lists needed permissions without breaking a run ✅[^lab] | Must not be combined with `--permission` ✅[^lab]; `has()` adds false messages ✅[^lab] |
| Operating-system isolation (separate OS user, OS-level process isolation, seccomp, AppArmor) | The docs name separate OS users, OS-level isolation and seccomp or AppArmor as the way to stop `_debugProcess` reaching other processes, and tell developers who rely on `--permission` to sandbox untrusted code to use different OS users or "OS-level isolation mechanisms outside of Node.js" ✅[^perm24]. Neither these docs nor the threat model in `SECURITY.md` at v24.22.1 name containers ✅[^perm24] ✅[^sec24] (corrected on 2026-12-04: the cell read "Contains untrusted code, including `_debugProcess`" with only the docs as source; corrected again on 2026-12-04 by T-203, narrowed to what the sources name: the option read "(separate user, container, seccomp, AppArmor)" and the cell ended "; that it contains untrusted code in general, and containers as one form of it, is our analysis", marked unverified) | More setup outside Node.js (analysis, ours) |

## Takeaways
- Do not run untrusted code under `--permission` alone; isolate it at the operating-system level. [rule-candidate]
- Never pass `--permission` and `--permission-audit` together; on 24.22.1 the pair enforces nothing. [rule-candidate]
- Treat `--allow-worker` as full file-system read access on Node.js 24 (the lab tested reads only; writes from a worker were not run; corrected on 2026-12-04: this said "full file-system access"). [rule-candidate]
- Keep symbolic links out of granted folders, and drop grants by the exact path they were granted with.

## Verification status
- Verified: 70 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Node.js permissions docs (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/permissions.md) — Node.js project, 2026. Rank 1. Backs: Summary, Problem, Mental model, How it works, Worked example, Edge cases, Trade-offs. [^perm24]
- [Node.js command-line API (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/cli.md) — Node.js project, 2026. Rank 1. Backs: How it works 5 and 7. [^cli24]
- [Node.js process docs, `process.permission` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/doc/api/process.md#processpermission) — Node.js project, 2026. Rank 1. Backs: How it works 6, Edge cases. [^proc24]
- [Node.js command-line API (current, v26.14.0)](https://nodejs.org/api/cli.html) — Node.js project, living (read 2026-12-04, v26.14.0). Rank 1. Backs: How it works 2–3, Edge cases (network from v25.0.0, entry-point grant backport). [^cli26]
- [`src/env.cc` (v24.22.1), lines 1060–1075](https://github.com/nodejs/node/blob/v24.22.1/src/env.cc#L1060-L1075) — Node.js project, 2026. Rank 1. Backs: Summary, How it works 5. [^env-src]
- Lab: `research/js-runtime/node-permission-model-2026-12-04/` (`run-lab.mjs`, `cases/`, `README.md`, `out/linux-24.22.1/results.txt`, `out/win-24.22.1/results.txt`), 2026-12-04, Node.js 24.22.1 on Windows 11 x64 and in `node:24.22.1-bookworm-slim`, 25 cases, one run each. Rank 1. Primary measurement. Backs: every ✅[^lab]. [^lab]
- Lab re-run for T-200, case N2: `research/js-runtime/node-permission-model-2026-12-04/t200-rerun/`, 2026-12-04, Node.js 24.22.1 in `node:24.22.1-bookworm-slim` (`sha256:be8204d4…`, `--network none`), `process.dlopen()` of the image's glibc (not a Node.js addon), one run per flag set. Raw output `out/n2-results.txt`: `--permission-audit` gives `ERR_DLOPEN_DISABLED` and 0 messages at lines 45–47; `--permission-audit --allow-addons` gives `ERR_DLOPEN_FAILED` (`Module did not self-register`) at lines 62–64; `has('addon')` publishing an `Addon` message under `--permission` at lines 31–32 and under `--permission-audit` at lines 48–49. Rank 1. Primary measurement. Backs: How it works 5, Worked example 2. [^n2]
- [Node.js security policy and threat model, `SECURITY.md` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/SECURITY.md) — Node.js project, 2026. Rank 1. Backs: Trade-offs (no mention of containers in the threat model). Excerpt: `research/_audit/t201-sources-2026-12-04/t203-node/node-permission-isolation.txt`. [^sec24]
- [`src/permission/permission.cc` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/permission/permission.cc) and [`src/permission/permission.h` (v24.22.1)](https://github.com/nodejs/node/blob/v24.22.1/src/permission/permission.h) — Node.js project, 2026. Rank 1. Backs: How it works 4: a failed check publishes on its scope's channel without testing the mode (`permission.cc` 248–279), and the guard macros throw only afterwards, when `warning_only()` is false (`permission.h` 32–61). Excerpt: `research/_audit/t201-sources-2026-12-04/t206/node-permission-publish.txt`. [^perm-src]
- Lab re-run for T-203: `research/js-runtime/node-permission-model-2026-12-04/t203-rerun/`, 2026-12-04, Node.js 24.22.1 in `node:24.22.1-bookworm-slim` (`sha256:be8204d4…`, `--network none`), one run per case. Raw output `out/grants-results.txt`: under `--permission` with no grants, the subscriber's `FileSystemRead` message (line 60) and then `ERR_ACCESS_DENIED` for the same resource (lines 56–79). Rank 1. Primary measurement. Backs: How it works 4. [^t203]
- `knowledge/js-runtime/node-permission-model-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- [node-permission-model-deep-dive.md](node-permission-model-deep-dive.md)
- [node-diagnostics-channel-and-reports.md](node-diagnostics-channel-and-reports.md) — the channel mechanism the permission checks publish on (audit mode, and enforce mode before each denial)
- [windows-home-links-and-modes.md](windows-home-links-and-modes.md) — symbolic links and junctions on Windows
- [js-runtime index](index.md)
