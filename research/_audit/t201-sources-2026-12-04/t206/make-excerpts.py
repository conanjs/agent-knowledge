"""T-206: write the source excerpts from the fetched files.

Usage: python -I make-excerpts.py <folder of fetched files> <this folder>
Each fetched file is saved under its repository path with "/" replaced by "_" (man pages: the HTML page with tags removed,
as man7-<name>.txt). Each excerpt file lists, per source, the repository and pinned ref, the URL, how it was fetched,
the date read, what it backs, and the quoted lines numbered as in the fetched file.
"""
import os
import sys

SRC, OUT = sys.argv[1], sys.argv[2]
DATE = "2026-12-04"
NODE = ("https://github.com/nodejs/node", "tag v24.22.1 (tag object d01285110044365f0ad4fec24482a585646640e2, commit ce7aaf1cee78b8cf0ce17364260535c418d3ed26)",
        "https://github.com/nodejs/node/blob/v24.22.1/{p}", "https://raw.githubusercontent.com/nodejs/node/v24.22.1/{p} (curl, HTTP 200)")
LINUX = ("https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git", "tag v6.18 (tag object f7b88edb52c8dd01b7e576390d658ae6eef0e134, commit 7d0a66e4bb9081d75c82ec4957c50034cb0ea449); the lab's kernel is 6.18.58.1-microsoft-standard-WSL2, Microsoft's WSL 2 kernel based on 6.18, whose own source was not read",
         "https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/tree/{p}?h=v6.18", "https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/plain/{p}?h=v6.18 (curl, HTTP 200; raw.githubusercontent.com answered HTTP 429)")
GLIBC = ("https://sourceware.org/git/glibc.git (read from the GitHub mirror bminor/glibc)", "tag glibc-2.36 (tag object 340c063213cc1a112ce3009550fbcf66f8184fe4, commit c804cd1c00adde061ca51711f63068c103e94eef); the image has Debian's libc6 2.36-9+deb12u14, whose patches were not read",
         "https://github.com/bminor/glibc/blob/glibc-2.36/{p}", "https://raw.githubusercontent.com/bminor/glibc/glibc-2.36/{p} (curl, HTTP 200)")
LIBUV = ("https://github.com/libuv/libuv", "tag v1.52.1 (tag object 48dbd851fe4ad7d1252b75ac907c725a437e1634, commit 1cfa32ff59c076ffb6ed735bbc8c18361558661f), the libuv of Node.js 24.22.1",
         "https://github.com/libuv/libuv/blob/v1.52.1/{p}", "https://raw.githubusercontent.com/libuv/libuv/v1.52.1/{p} (curl, HTTP 200)")


def man(name, footer):
    return ("Linux man-pages (man7.org)", footer, "https://man7.org/linux/man-pages/" + name, "the same URL (curl, HTTP 200), HTML tags removed")


def block(repo, path, local, backs, ranges):
    lines = open(os.path.join(SRC, local), encoding="utf-8").read().split("\n")
    out = [f"Repository: {repo[0]}", f"Ref: {repo[1]}", f"File: {path}", f"URL: {repo[2].format(p=path)}",
           f"Fetched: {repo[3].format(p=path)}", f"Date read: {DATE}", f"Backs: {backs}",
           "Lines quoted: " + ", ".join(f"{a}-{b}" for a, b in ranges), ""]
    for a, b in ranges:
        for n in range(a, b + 1):
            out.append(f"{n:>6} | {lines[n - 1]}")
        out.append("")
    return "\n".join(out)


def write(name, blocks):
    with open(os.path.join(OUT, name), "w", encoding="utf-8", newline="\n") as f:
        f.write(("\n" + "=" * 100 + "\n\n").join(blocks))


def nf(p):
    return p.replace("/", "_")


write("node-permission-publish.txt", [
    block(NODE, "src/permission/permission.cc", nf("src/permission/permission.cc"),
          "the channel name per scope (35-56); has() calls is_granted (97-118); is_scope_granted publishes { permission, resource, drop } on the scope's channel whenever the check fails and the channel has subscribers, with no test of warning_only_ (248-279)",
          [(35, 56), (97, 118), (248, 279)]),
    block(NODE, "src/permission/permission.h", nf("src/permission/permission.h"),
          "the guard macros call is_granted first, and throw ERR_ACCESS_DENIED only when warning_only() is false (32-61); is_granted returns true at once when the model is off, else calls is_scope_granted (100-107)",
          [(32, 61), (100, 111)]),
    block(NODE, "doc/api/permissions.md", nf("doc/api/permissions.md"),
          "the docs describe the channel messages for audit mode only (51-60, 143-172) and say --permission takes precedence over --permission-audit (187-188); they say nothing about enforce mode publishing",
          [(51, 60), (143, 172), (187, 188)]),
])

write("node-oom-abort-exit-code.txt", [
    block(NODE, "src/node_errors.cc", nf("src/node_errors.cc"),
          "OOMErrorHandler prints FATAL ERROR, writes the report when --report-on-fatalerror is set, then ABORT_WITH_DETAILS (617-651); the default abort handler prints the native and JavaScript backtraces, then ABORT_NO_BACKTRACE (405-410)",
          [(405, 410), (617, 651)]),
    block(NODE, "src/util.h", nf("src/util.h"),
          "ABORT_NO_BACKTRACE() is abort() outside Windows; ABORT_WITH_DETAILS calls the abort handler, then ABORT_NO_BACKTRACE (132-151)",
          [(132, 151)]),
    block(GLIBC, "stdlib/abort.c", "glibc-2.36_stdlib_abort.c",
          "abort(): raise(SIGABRT) (79), then again with the default action restored (86-101), then ABORT_INSTRUCTION (104-108), then _exit(127) (111-115)",
          [(46, 122)]),
    block(GLIBC, "sysdeps/x86_64/abort-instr.h", "glibc-2.36_sysdeps_x86_64_abort-instr.h",
          "on x86_64 ABORT_INSTRUCTION is hlt", [(1, 2)]),
    block(LINUX, "kernel/fork.c", "linux-6.18_kernel_fork.c",
          "the first process of a PID namespace (its child reaper) gets SIGNAL_UNKILLABLE", [(2383, 2386)]),
    block(LINUX, "kernel/signal.c", "linux-6.18_kernel_signal.c",
          "a signal with the default action sent to a SIGNAL_UNKILLABLE task is ignored unless forced and SIGKILL/SIGSTOP (84-104); a forced signal (force_sig) resets the action to default and clears SIGNAL_UNKILLABLE (1282-1327, 1635-1646); get_signal drops other signals for such a task (2950-2961)",
          [(84, 104), (1282, 1327), (1635, 1646), (2950, 2961)]),
    block(LINUX, "arch/x86/kernel/traps.c", "linux-6.18_arch_x86_kernel_traps.c",
          "a general protection fault in user mode logs 'traps: <comm>[<pid>] general protection fault … in <file>[…]' and sends a forced SIGSEGV (227-239, 783-790, 815-823)",
          [(227, 239), (783, 790), (815, 823)]),
    block(LINUX, "mm/memory.c", "linux-6.18_mm_memory.c",
          "the '<file>[<offset>,<start>+<size>]' part of that log line: the offset is ip - vm_start + vm_pgoff pages, an offset into the file",
          [(7069, 7090)]),
    block(man("man7/pid_namespaces.7.html", "Linux man-pages 6.19, 2026-05-13"), "man7/pid_namespaces.7", "man7-pid_namespaces.7.txt",
          "only signals for which the namespace's init has a handler can be sent to it by members of the namespace", [(113, 117)]),
    block(man("man7/signal.7.html", "Linux man-pages 6.19, 2026-02-08"), "man7/signal.7", "man7-signal.7.txt",
          "signal numbers on x86 (first number column): SIGTRAP 5, SIGABRT 6, SIGSEGV 11; SIGABRT comes from abort(3), SIGSEGV is an invalid memory reference",
          [(326, 326), (350, 350), (357, 357), (405, 414), (421, 422), (429, 429)]),
])

write("v8-abort-on-uncaught-exception.txt", [
    block(NODE, "deps/v8/src/execution/isolate.cc", nf("deps/v8/src/execution/isolate.cc"),
          "with --abort-on-uncaught-exception, an uncaught exception prints the message, 'FROM' and the stack, then base::OS::Abort()",
          [(2064, 2086)]),
    block(NODE, "deps/v8/src/init/v8.cc", nf("deps/v8/src/init/v8.cc"),
          "with --hard-abort the abort mode is kImmediateCrash", [(173, 177)]),
    block(NODE, "deps/v8/src/flags/flag-definitions.h", nf("deps/v8/src/flags/flag-definitions.h"),
          "--hard-abort defaults to true", [(2615, 2615)]),
    block(NODE, "deps/v8/src/base/platform/platform-posix.cc", nf("deps/v8/src/base/platform/platform-posix.cc"),
          "OS::Abort: kImmediateCrash runs IMMEDIATE_CRASH(), not abort()", [(736, 749)]),
    block(NODE, "deps/v8/src/base/immediate-crash.h", nf("deps/v8/src/base/immediate-crash.h"),
          "on x64 Linux the crash sequence is int3 then ud2", [(45, 59)]),
])

write("node-report-rss-unit.txt", [
    block(NODE, "src/node_report.cc", nf("src/node_report.cc"),
          "resourceUsage.rss is uv_resident_set_memory() written as is (645-649); maxRss is ru_maxrss * 1024 (673)",
          [(629, 657), (673, 673)]),
    block(LIBUV, "src/unix/linux.c", "libuv-1.52.1_src_unix_linux.c",
          "on Linux uv_resident_set_memory reads field 24 of /proc/self/stat and multiplies it by the page size: bytes",
          [(1640, 1673)]),
    block(NODE, "doc/api/report.md", nf("doc/api/report.md"),
          "the docs' example report shows rss and maxRss but states no unit", [(214, 220)]),
    block(man("man2/getrusage.2.html", "Linux man-pages 6.19, 2026-02-08"), "man2/getrusage.2", "man7-getrusage.2.txt",
          "ru_maxrss is in KiB", [(139, 141)]),
    block(man("man5/proc_pid_stat.5.html", "Linux man-pages 6.19, 2026-02-08"), "man5/proc_pid_stat.5", "man7-proc_pid_stat.5.txt",
          "field 24 (rss) is a number of pages and counts text, data and stack pages", [(241, 247)]),
    block(LINUX, "Documentation/admin-guide/cgroup-v2.rst", "linux-6.18_cgroup-v2.rst",
          "memory is charged to the cgroup that instantiated it; a memory area used by processes of several cgroups is charged to one of them",
          [(1938, 1954)]),
])
print("wrote 4 excerpt files to", OUT)
