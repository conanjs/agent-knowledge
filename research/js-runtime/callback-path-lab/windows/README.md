# Callback-path lab on Windows (2026-12-20)

Five Node.js scripts about libuv, run once each on Windows. The scripts are exactly as the macOS session gave them.
Raw output only; nothing here is interpreted.

## Versions and machine
- `node -v`: `v24.22.1` (already the active version through nvm for Windows; no switch needed).
- `node -p "process.versions.uv"`: `1.52.1`.
- `ver`: `Microsoft Windows [Version 10.0.26300.10251]` (Windows 11 Pro, 64-bit).
- CPU: Intel(R) Core(TM) i7-10750H CPU @ 2.60GHz, 12 logical processors; `process.arch`: `x64`.
- Date: 2026-12-20, about 16:30 UTC (23:30 local, UTC+7).
- Run by a Claude Code agent from Git Bash, in this folder.

## Commands, in the order run
| # | Command | Exit code | Wall time |
|---|---|---|---|
| 1 | `node win-handles.cjs      > win-handles-output.txt 2>&1` | 0 | 678 ms |
| 2 | `node win-raw-stacks.cjs   > win-raw-stacks-output.txt 2>&1` | 0 | 756 ms |
| 3 | `node big-write.cjs        > big-write-output.txt 2>&1` | 0 | 1,220 ms |
| 4 | `node race-write.cjs 30    > race-write-output.txt 2>&1` | 0 | 8,247 ms |
| 5 | `node race-write.cjs 100 4096,6144,8192 > race-write-mid-sizes-output.txt 2>&1` | 0 | 5,277 ms |

Each command ran inside `timeout 600 sh -c '<command>'` (Git Bash), to stop a hung run; none reached the limit.
Wall time is Git Bash `date +%s%N` before and after, Node.js start-up included.
Before command 3, `netstat -ano` showed nothing on port 47003, so `big-write.cjs` used its default port 47003.

Machine fact that shows in the output: this machine's `C:\Windows\System32\drivers\etc\hosts` maps `127.0.0.1`
to `kubernetes.docker.internal` (an entry Docker Desktop adds), which is the `host` name in `win-handles-output.txt`.

## Output files
| File | Content |
|---|---|
| `win-handles-output.txt` | Versions, libuv handles at start, `_handle.fd` of the server, accepted and client sockets, the `tcp` handles from `process.report`, stdin/stdout fds |
| `win-raw-stacks-output.txt` | The unfiltered `process.report` native stack (first 30 frames) inside five callbacks |
| `big-write-output.txt` | A 5-byte write, then a 64 MiB write to a client that does not read for 500 ms: what `handle.writeBuffer` returned, libuv's write queue, the stacks at both callbacks |
| `race-write-output.txt` | 30 writes per size, 16 KiB to 16 MiB, to a reader in another process: count of kinds A, B, C per size |
| `race-write-mid-sizes-output.txt` | The same with 100 writes per size, for 4096, 6144 and 8192 KiB |

## Scripts
`win-handles.cjs`, `win-raw-stacks.cjs`, `stack.cjs` (helpers used by the next two), `big-write.cjs`, `race-write.cjs`.
