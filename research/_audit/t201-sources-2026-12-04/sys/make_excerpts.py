"""Write T-201 sys excerpt files: exact source lines with their line numbers.

Usage: python -I make_excerpts.py <downloaded-sources-dir> <output-dir>
"""
import sys
from pathlib import Path

SRC = Path(sys.argv[1])
OUT = Path(sys.argv[2])
READ = "2026-12-04"

GLIBC = ("bminor/glibc (GitHub mirror of sourceware.org glibc.git; sourceware.org serves a bot challenge to automated reads)",
         "tag glibc-2.39 (commit ef321e23c20eebc6d6fb4044425c00e6df27b05f)")
CPY312 = ("python/cpython", "tag v3.12.3 (commit f6650f9ad73359051f3e558c2431a109bc016664)")
LINUX = ("torvalds/linux", "tag v6.18 (commit 7d0a66e4bb9081d75c82ec4957c50034cb0ea449)")
CARGO = ("rust-lang/cargo", "commit 3acc79c0c841844675bc53a605922dbfc441e750 = tag 0.101.0 = the src/tools/cargo submodule of rust-lang/rust tag 1.100.1 (`cargo 1.100.1 (3acc79c0c 2026-11-05)`)")
PG = ("postgres/postgres", "tag REL_18_7 (commit f5c41f6681c910b3f69951bf6fb97c6d74605d25), the release the labs ran (18.7)")

def gh(repo, ref):
    return lambda path: f"https://github.com/{repo.split(' ')[0]}/blob/{ref}/{path}"

SPECS = [
 ("linux-1-glibc-pthread-join.txt",
  "knowledge/linux/processes/threads-and-futexes-deep-dive.md §3.1 step 5: a thread joiner waits on the CLONE_CHILD_CLEARTID word",
  [ (GLIBC, "glibc-2.39", "nptl/pthread_join.c", "glibc_pthread_join.c", [(21, 26)]),
    (GLIBC, "glibc-2.39", "nptl/pthread_join_common.c", "glibc_pthread_join_common.c", [(35, 41), (84, 104)]),
    (GLIBC, "glibc-2.39", "nptl/pthread_create.c", "glibc_pthread_create.c", [(271, 293)]),
  ]),
 ("linux-2-cpython-lock-acquire.txt",
  "knowledge/linux/processes/threads-and-futexes-deep-dive.md §3.4: which glibc function CPython 3.12.3's threading.Lock.acquire() calls to reach FUTEX_WAIT_BITSET|FUTEX_PRIVATE_FLAG|FUTEX_CLOCK_REALTIME (0x189) with expected value 0",
  [ (CPY312, "v3.12.3", "Modules/_threadmodule.c", "cpy_threadmodule.c", [(82, 101), (129, 137), (173, 180)]),
    (CPY312, "v3.12.3", "Python/thread_pthread.h", "cpy_thread_pthread.h", [(99, 106), (380, 393), (433, 456), (473, 491)]),
    (GLIBC, "glibc-2.39", "nptl/sem_init.c", "glibc_sem_init.c", [(58, 59)]),
    (GLIBC, "glibc-2.39", "nptl/sem_wait.c", "glibc_sem_wait.c", [(23, 45)]),
    (GLIBC, "glibc-2.39", "nptl/sem_waitcommon.c", "glibc_sem_waitcommon.c", [(104, 118)]),
    (GLIBC, "glibc-2.39", "nptl/futex-internal.c", "glibc_futex_internal.c", [(66, 84)]),
  ]),
 ("linux-3-kernel-futex-key.txt",
  "knowledge/linux/processes/threads-and-futexes-deep-dive.md §6.2: private and shared futex operations look up different keys, so mixing them never matches",
  [ (LINUX, "v6.18", "kernel/futex/futex.h", "linux_futex.h", [(29, 30), (45, 57), (248, 260)]),
    (LINUX, "v6.18", "include/linux/futex.h", "linux_include_futex.h", [(14, 30)]),
    (LINUX, "v6.18", "kernel/futex/core.c", "linux_futex_core.c", [(135, 142), (521, 546), (608, 631), (705, 729), (760, 764)]),
  ]),
 ("python-1-psabi-return-registers.txt",
  "knowledge/python/extending/c-extensions-and-ctypes-deep-dive.md §4.5: a double comes back in a floating-point register, an int in the integer register (x86-64 Linux, the python:3.15 amd64 image)",
  [ (("x86-psABIs/x86-64-ABI on gitlab.com (System V Application Binary Interface, AMD64 Architecture Processor Supplement, LaTeX source)",
      "master at commit e1ce098331da5dbd66e1ffc74162380bcc213236 (2025-03-12), the newest commit on 2026-12-04"),
     None, "x86-64-ABI/low-level-sys-info.tex", "psabi_lowlevel.tex", [(576, 582), (736, 742), (758, 759), (806, 825)]),
  ]),
 ("python-2-http-client.txt",
  "knowledge/python/standard-library/sockets-and-network-clients.md Trade-offs: http.client has no redirect or proxy handling",
  [ (("python/cpython", "tag v3.13.0 (Doc/library/http.client.rst is identical at v3.12.7: `diff` printed nothing)"),
     "v3.13.0", "Doc/library/http.client.rst", "httpclient_v3.13.0.rst", [(17, 19), (350, 357), (369, 376), (612, 624)]),
    (("python/cpython", "tag v3.13.0 (Lib/http/client.py is identical at v3.12.7: `diff` printed nothing)"),
     "v3.13.0", "Lib/http/client.py", "httpclient_v3.13.0.py", [(783, 793), (888, 896)]),
  ]),
 ("python-3-xterm-bracketed-paste.txt",
  "knowledge/python/tooling/interactive-shell-deep-dive.md §4.8: \\x1b[?2004h is the xterm code that turns on bracketed paste",
  [ (("invisible-island.net, XTerm Control Sequences (ctlseqs), the xterm maintainer's own page; HTML lines as served",
      "page header: \"updated for XTerm Patch #413 (2026/12/01)\""),
     "URL:https://invisible-island.net/xterm/ctlseqs/ctlseqs.html", "ctlseqs.html", "ctlseqs.html", [(22, 35), (207, 208), (939, 940), (1065, 1065), (1207, 1207), (2851, 2860)]),
  ]),
 ("rust-1-async-trait-expansion.txt",
  "knowledge/rust/async/async-traits-and-closures-deep-dive.md §3.4: the async-trait crate expands to the same boxed-future signature",
  [ (("dtolnay/async-trait", "tag 0.1.92 (commit c6d97ac5bdafe9b0e8483108308c5cf1570b2843; latest release, published 2026-08-08)"),
     "0.1.92", "README.md", "asynctrait_README.md", [(119, 139), (144, 148)]),
  ]),
 ("rust-2-cargo-build-script-rerun.txt",
  "knowledge/rust/project-structure/cargo-config-build-cache-deep-dive.md §3.7: the mechanism of the \"always Dirty\" row (build script without rerun-if, which directories the package scan skips)",
  [ (CARGO, "3acc79c0c841844675bc53a605922dbfc441e750", "doc/book/src/reference/build-scripts.md", "cargo_build-scripts.md", [(51, 54), (395, 404), (419, 424)]),
    (CARGO, "3acc79c0c841844675bc53a605922dbfc441e750", "src/compiler/fingerprint/mod.rs", "cargo_fingerprint_mod.rs", [(258, 274), (818, 824), (1124, 1135), (1863, 1893), (2093, 2101)]),
    (CARGO, "3acc79c0c841844675bc53a605922dbfc441e750", "src/compiler/fingerprint/dirty_reason.rs", "cargo_dirty_reason.rs", [(190, 191)]),
    (CARGO, "3acc79c0c841844675bc53a605922dbfc441e750", "src/sources/path.rs", "cargo_path.rs", [(199, 206), (583, 598), (639, 647), (651, 654), (685, 694), (866, 911), (973, 998)]),
  ]),
 ("pg-1-nondeterministic-like-index.txt",
  "knowledge/postgresql/collations-deep-dive.md §3.4: a prefix LIKE on a nondeterministic column does not get an index range",
  [ (PG, "REL_18_7", "doc/src/sgml/charset.sgml", "pg187_charset.sgml", [(1220, 1226)]),
    (PG, "REL_18_7", "doc/src/sgml/func.sgml", "pg187_func.sgml", [(5594, 5600)]),
    (PG, "REL_18_7", "src/backend/utils/adt/like_support.c", "pg187_like_support.c", [(72, 74), (382, 420)]),
  ]),
 ("pg-2-jsonb-path-ops.txt",
  "knowledge/postgresql/jsonb-querying-and-indexing.md §4: the low jsonb_path_ops buffer counts fit its one-hash-per-path design",
  [ (PG, "REL_18_7", "doc/src/sgml/json.sgml", "pg187_json.sgml", [(402, 402), (526, 537), (541, 568)]),
  ]),
 ("pg-3-pipeline-implicit-begin.txt",
  "knowledge/postgresql/pipelining-deep-dive.md §3.3: in a pipeline segment, an implicit statement sent before BEGIN joins the explicit block (case C3)",
  [ (PG, "REL_18_7", "doc/src/sgml/protocol.sgml", "pg187_protocol.sgml", [(777, 778), (812, 840), (1136, 1136), (1172, 1177)]),
    (PG, "REL_18_7", "src/backend/tcop/postgres.c", "pg187_postgres.c", [(2316, 2322), (2790, 2808)]),
    (PG, "REL_18_7", "src/backend/access/transam/xact.c", "pg187_xact.c", [(3938, 3963), (4336, 4358)]),
  ]),
]

EXTRA = {"python-2-http-client.txt": "httpclient_search.txt"}

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for fname, claim, parts in SPECS:
        out = [f"T-201 source excerpt (sys group), read {READ}",
               f"Claim: {claim}", ""]
        for (repo, tag), ref, path, local, ranges in parts:
            lines = (SRC / local).read_text(encoding="utf-8", errors="replace").splitlines()
            if ref is None:
                url = "https://gitlab.com/x86-psABIs/x86-64-ABI/-/blob/e1ce098331da5dbd66e1ffc74162380bcc213236/" + path
                how = "curl of https://gitlab.com/x86-psABIs/x86-64-ABI/-/raw/e1ce098331da5dbd66e1ffc74162380bcc213236/" + path
            elif ref.startswith("URL:"):
                url = ref[4:]
                how = "curl (HTTP 200, 295,776 bytes)"
            else:
                url = f"https://github.com/{repo.split(' ')[0]}/blob/{ref}/{path}"
                how = f"gh api repos/{repo.split(' ')[0]}/contents/{path}?ref={ref} (raw)"
            out += ["=" * 72,
                    f"Source:  {url}",
                    f"Repo:    {repo}",
                    f"Version: {tag}",
                    f"File:    {path}",
                    f"Read:    {READ}, {how}",
                    f"Lines:   {', '.join(f'{a}-{b}' if a != b else str(a) for a, b in ranges)}",
                    "-" * 72]
            for a, b in ranges:
                for n in range(a, b + 1):
                    out.append(f"{n:>5}: {lines[n - 1]}")
                out.append("  ...")
            out.append("")
        extra = SRC.parent / EXTRA.get(fname, "-")
        if fname in EXTRA:
            out += ["=" * 72, "Search and checks run on " + READ + " (commands and their output):", "-" * 72]
            out += extra.read_text(encoding="utf-8").splitlines()
            out.append("")
        (OUT / fname).write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")
        print(fname, len(out))

main()
