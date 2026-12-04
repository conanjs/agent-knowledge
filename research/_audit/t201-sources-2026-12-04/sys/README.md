# T-201 source excerpts: Linux, Python, Rust and PostgreSQL (sys group)

**What.** The source-only claims of tracker item T-201 for the Linux, Python, Rust and PostgreSQL docs (plan `research/_audit/t200-plan-2026-12-04/README.md` §4, B list), settled by reading the official source or spec, not by a lab run.

**How.** Each file below holds the exact lines relied on, with the URL, the repository, the tag or commit, the date read (2026-12-04), how it was fetched, and the line numbers. Source repositories were read with `gh api repos/<owner>/<repo>/contents/<path>?ref=<tag>` (raw); the psABI with `curl` from gitlab.com at a pinned commit; the xterm page with `curl`. sourceware.org serves a bot challenge to automated reads, so glibc was read from the GitHub mirror `bminor/glibc` at tag `glibc-2.39`. The excerpt files were written by a script that copies the given line ranges from the downloaded files; `...` marks a gap between ranges.

**Versions.**

| Source | Version read | Why this version |
|---|---|---|
| glibc (bminor/glibc mirror) | tag `glibc-2.39`, commit `ef321e23c20eebc6d6fb4044425c00e6df27b05f` | the lab's glibc 2.39 (Ubuntu 24.04) |
| CPython | tag `v3.12.3`, commit `f6650f9ad73359051f3e558c2431a109bc016664` | the lab's Python 3.12.3 |
| Linux | tag `v6.18`, commit `7d0a66e4bb9081d75c82ec4957c50034cb0ea449` | the tag the doc's other kernel references use; the lab kernel was Microsoft's 6.18.58.1 WSL 2 build |
| x86-64 psABI | gitlab `x86-psABIs/x86-64-ABI` commit `e1ce098331da5dbd66e1ffc74162380bcc213236` (2025-03-12) | newest commit on 2026-12-04, read pinned to that commit |
| CPython docs and `http.client` | tag `v3.13.0` (identical at `v3.12.7`); live 3.15.2 page checked for `set_tunnel` | the doc's measured versions |
| XTerm Control Sequences | page "updated for XTerm Patch #413 (2026/12/01)" | the living page on the date read |
| async-trait | tag `0.1.92`, commit `c6d97ac5bdafe9b0e8483108308c5cf1570b2843` | latest release (2026-08-08) |
| Cargo and the Cargo Book source | commit `3acc79c0c841844675bc53a605922dbfc441e750` = tag `0.101.0` = the `src/tools/cargo` submodule of rust-lang/rust tag `1.100.1` | the lab's `cargo 1.100.1 (3acc79c0c 2026-11-05)` |
| PostgreSQL docs source and server source | tag `REL_18_7`, commit `f5c41f6681c910b3f69951bf6fb97c6d74605d25` | the labs' PostgreSQL 18.7; `charset.sgml`, `json.sgml` and `like_support.c` are identical on `REL_18_STABLE` at `6af1c08e` |

**Claims and results.**

| Doc (section) | Claim | Excerpt file | Result |
|---|---|---|---|
| `knowledge/linux/processes/threads-and-futexes-deep-dive.md` §3.1 step 5 | A thread joiner waits on the `CLONE_CHILD_CLEARTID` word | `linux-1-glibc-pthread-join.txt` | ✅ `pthread_join` loops on a shared futex wait on `pd->tid` (`pthread_join_common.c` 94–103), the address `create_thread` passes as `child_tid` with `CLONE_CHILD_CLEARTID` (`pthread_create.c` 279–292) |
| same, §3.4 | Which glibc function CPython 3.12.3's `Lock.acquire()` calls to reach op `0x189`, value 0 | `linux-2-cpython-lock-acquire.txt` | ✅ `sem_wait` (`thread_pthread.h` 489–491) → `__new_sem_wait_slow64(…, CLOCK_REALTIME, NULL)` (`sem_wait.c` 41–43) → futex wait for 0 with the semaphore's private flag (`sem_waitcommon.c` 104–118, `sem_init.c` 58–59) → `FUTEX_WAIT_BITSET` with the clock and private flags (`futex-internal.c` 83–84). Ubuntu's `pyconfig.h` (whether `USE_SEMAPHORES` is defined) not read |
| same, §6.2 | Private and shared futex operations look up different keys, so mixing them never matches | `linux-3-kernel-futex-key.txt` | ✅ no private flag sets `FLAGS_SHARED` (`kernel/futex/futex.h` 49–50); `get_futex_key` builds (mm, address) for private, adds `FUT_OFF_MMSHARED` for shared anonymous memory, (inode sequence, page offset) with `FUT_OFF_INODE` for shared file-backed memory (`core.c` 608–631, 712–728, 761–763); `futex_match` compares all fields (`futex.h` 255–260) |
| `knowledge/python/extending/c-extensions-and-ctypes-deep-dive.md` §4.5 | `double` returned in a floating-point register, `ctypes` read the integer register | `python-1-psabi-return-registers.txt` | ✅ for the registers (`double` class SSE → `%xmm0`, `int` class INTEGER → `%rax`; lines 577–582, 821–825). What `%rax` held (the `1`) stays ⚠️: the psABI does not define it and the register was not inspected |
| `knowledge/python/standard-library/sockets-and-network-clients.md` Trade-offs | `http.client`: no redirect or proxy handling | `python-2-http-client.txt` | Corrected: no redirect following is right (the docs' `302 Found` example, no `Location` code in `client.py`), but `set_tunnel()` gives HTTP CONNECT through a proxy you name (`http.client.rst` 350–376) |
| `knowledge/python/tooling/interactive-shell-deep-dive.md` §4.8 | `\x1b[?2004h` turns on xterm bracketed paste | `python-3-xterm-bracketed-paste.txt` | ✅ `ESC [` is CSI (207–208), `CSI ? Pm h` is DECSET (939–940), `Ps = 2004` sets bracketed paste mode (1065), what that mode sends (2851–2858) |
| `knowledge/rust/async/async-traits-and-closures-deep-dive.md` §3.4 | The `async-trait` crate expands to the same boxed-future signature | `rust-1-async-trait-expansion.txt` | ✅ README 0.1.92 shows `Pin<Box<dyn Future<Output = ()> + Send + 'async_trait>>` with `Box::pin(async move { … })` (121–137); `?Send` (146–148). README expansion only; the crate was not compiled |
| `knowledge/rust/project-structure/cargo-config-build-cache-deep-dive.md` §3.7 | The "always Dirty" mechanism: rerun without `rerun-if`, which directories the package scan skips | `rust-2-cargo-build-script-rerun.txt` | ✅ Book: no `rerun-if` → scan the whole package (51–54, 396–401, 420–423); source: `Precalculated` fingerprint = newest file's mtime and path (`fingerprint/mod.rs` 268–274, 1874–1892; `path.rs` 199–206, 973–998); the walk (used when git does not track `Cargo.toml`) skips dot-names, sub-packages and a root directory named `target` only (`path.rs` 583–598, 685–694, 871–911) |
| `knowledge/postgresql/collations-deep-dive.md` §3.4 | A prefix `LIKE` on a nondeterministic column gets no index range | `pg-1-nondeterministic-like-index.txt` | ✅ `like_support.c` builds no index condition for a non-exact pattern under a nondeterministic collation (414–420); an exact pattern gets `=` only on an index of the same collation (391–410) |
| `knowledge/postgresql/jsonb-querying-and-indexing.md` §4 | Low `jsonb_path_ops` buffer counts fit its one-hash-per-path design | `pg-2-jsonb-path-ops.txt` | ✅ §8.14.4: one hash per value and its keys, an "extremely specific" search, `jsonb_ops` less specific and slower when many rows contain any one item, index usually much smaller (`json.sgml` 526–537, 541–568). The docs do not speak of buffer counts |
| `knowledge/postgresql/pipelining-deep-dive.md` §3.3 | In case C3 the insert before `BEGIN` joined the explicit block | `pg-3-pipeline-implicit-begin.txt` | ✅ a completed Execute sets `XACT_FLAGS_PIPELINING` and the next command opens an implicit block (`postgres.c` 2319–2322, 2799–2808); `BEGIN` turns it into a regular block (`xact.c` 3956–3963); protocol docs: earlier statements are "retroactively included" (`protocol.sgml` 832–839) |

**Files.**

| File | Content |
|---|---|
| `README.md` | this file |
| `linux-1-glibc-pthread-join.txt` | glibc 2.39 `pthread_join.c`, `pthread_join_common.c`, `pthread_create.c` |
| `linux-2-cpython-lock-acquire.txt` | CPython 3.12.3 `_threadmodule.c`, `thread_pthread.h`; glibc 2.39 `sem_init.c`, `sem_wait.c`, `sem_waitcommon.c`, `futex-internal.c` |
| `linux-3-kernel-futex-key.txt` | Linux v6.18 `kernel/futex/futex.h`, `include/linux/futex.h`, `kernel/futex/core.c` |
| `python-1-psabi-return-registers.txt` | x86-64 psABI `low-level-sys-info.tex` |
| `python-2-http-client.txt` | CPython `Doc/library/http.client.rst` and `Lib/http/client.py` at v3.13.0, plus the source search and the live-page check |
| `python-3-xterm-bracketed-paste.txt` | XTerm Control Sequences (HTML lines) |
| `rust-1-async-trait-expansion.txt` | async-trait 0.1.92 `README.md` |
| `rust-2-cargo-build-script-rerun.txt` | Cargo Book `build-scripts.md`; Cargo `fingerprint/mod.rs`, `dirty_reason.rs`, `sources/path.rs` |
| `pg-1-nondeterministic-like-index.txt` | PostgreSQL REL_18_7 `charset.sgml`, `func.sgml`, `like_support.c` |
| `pg-2-jsonb-path-ops.txt` | PostgreSQL REL_18_7 `json.sgml` |
| `pg-3-pipeline-implicit-begin.txt` | PostgreSQL REL_18_7 `protocol.sgml`, `postgres.c`, `xact.c` |
| `make_excerpts.py` | the script that wrote the excerpt files: `python -I make_excerpts.py <folder of downloaded sources> <output folder>`; the downloaded sources themselves are not committed (re-fetch them with the commands under **How**) |
| `httpclient_search.txt` | the `http.client` source search and live-page check, as run; the script appends it to `python-2-http-client.txt` |
| `url-check.txt`, `urlcheck.mjs` | the review's URL check of the 9 changed docs (the validator's method) and its script |
