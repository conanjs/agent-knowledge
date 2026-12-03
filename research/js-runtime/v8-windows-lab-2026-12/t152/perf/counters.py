#!/usr/bin/env python3
# counters.py (T-152, phase A2): a minimal `perf stat` for one command, written because installing perf was not
# possible in this session. It opens Linux hardware and software counters with the perf_event_open system call
# (syscall 298 on x86-64) on a forked child, enabled when the child calls exec (enable_on_exec) and inherited by the
# threads it starts (inherit), user space only (exclude_kernel, as perf_event_paranoid=2 requires), then runs the
# command and prints the totals after it exits. Standard library only (ctypes).
# Run: python3 counters.py <command> [args...]      (stdout and stderr of the command pass through)
import ctypes, os, struct, sys, time

libc = ctypes.CDLL(None, use_errno=True)
NR_perf_event_open = 298
# (name, type, config): PERF_TYPE_HARDWARE = 0, PERF_TYPE_SOFTWARE = 1
EVENTS = [('cycles', 0, 0), ('instructions', 0, 1), ('branches', 0, 4), ('branch-misses', 0, 5),
          ('task-clock-ns', 1, 1)]
DISABLED, INHERIT, EXCLUDE_KERNEL, EXCLUDE_HV, ENABLE_ON_EXEC = 1 << 0, 1 << 1, 1 << 5, 1 << 6, 1 << 12
# read_format: TOTAL_TIME_ENABLED (1) | TOTAL_TIME_RUNNING (2), to see whether the kernel multiplexed a counter
READ_FORMAT = 1 | 2

def attr(type_, config):
    # struct perf_event_attr, PERF_ATTR_SIZE_VER0 = 64 bytes: type, size, config, sample_period, sample_type,
    # read_format, flags, wakeup_events, bp_type, config1
    flags = DISABLED | INHERIT | EXCLUDE_KERNEL | EXCLUDE_HV | ENABLE_ON_EXEC
    return struct.pack('<IIQQQQQIIQ', type_, 64, config, 0, 0, READ_FORMAT, flags, 0, 0, 0)

def main():
    cmd = sys.argv[1:]
    r, w = os.pipe()
    pid = os.fork()
    if pid == 0:  # child: wait until the parent has attached the counters, then exec the command
        os.close(w); os.read(r, 1); os.close(r)
        os.execvp(cmd[0], cmd)
    os.close(r)
    fds = []
    for name, t, c in EVENTS:
        buf = ctypes.create_string_buffer(attr(t, c), 64)
        fd = libc.syscall(NR_perf_event_open, buf, pid, -1, -1, 0)
        if fd < 0:
            e = ctypes.get_errno(); print(f'# counters.py: {name}: perf_event_open failed: {os.strerror(e)}', file=sys.stderr)
        fds.append((name, fd))
    t0 = time.monotonic()
    os.write(w, b'x'); os.close(w)
    _, status = os.waitpid(pid, 0)
    wall = time.monotonic() - t0
    out = []
    for name, fd in fds:
        if fd < 0: out.append(f'{name}=n/a'); continue
        value, enabled, running = struct.unpack('<QQQ', os.read(fd, 24))
        scaled = value if running == enabled or running == 0 else int(value * enabled / running)
        out.append(f'{name}={scaled}' + ('' if running == enabled else f'(multiplexed {running / max(enabled, 1):.2f})'))
        os.close(fd)
    print(f'# counters: exit={os.waitstatus_to_exitcode(status)} wall-s={wall:.3f} ' + ' '.join(out), file=sys.stderr)

main()
