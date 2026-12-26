# gdb commands. Stops the process at every write() system call that writes a line starting with "MARK " to
# file descriptor 2 (stderr), prints the native call stack of that thread, and goes on.
#
# gdb's own "bt" stops at the first V8 frame (machine code that V8 made at run time has no unwind tables),
# so the stack is walked by hand through the chain of frame records instead: on arm64 every frame stores
# the caller's frame pointer at [x29] and the return address at [x29 + 8]. Each return address is turned
# into a function name with gdb's symbol table. Addresses with no name are code that V8 generated
# (JavaScript functions); they are printed once as "… V8 (running JavaScript) …". The one nameless line below
# node::Start is not V8: it is start-up code of the C library, which has no name in this image. The binary's
# main() does not show because it jumps to node::Start without making a frame.
# gdb 13 prints C names that hold two underscores, such as uv__io_poll, as uv.io_poll (it reads them as names
# of the Ada language); the script turns the leading "uv." back into "uv__". Functions that the compiler placed
# inside their caller (inlined) show under the caller's name, so equal names in a row are printed once.
set pagination off
set confirm off
set print thread-events off
set print inferior-events off
handle SIGPROF nostop noprint pass
catch syscall write
commands 1
  silent
  python
import re
frame = gdb.selected_frame()
if 'aarch64' not in frame.architecture().name():
    raise gdb.GdbError('this script walks arm64 frame records only')
def is_mark():
    # arm64: x0 = file descriptor, x1 = address of the bytes. At the exit of the system call x0 holds the
    # result instead, so the test is false there unless a write returned 2.
    if int(gdb.parse_and_eval('$x0')) != 2:
        return False
    try:
        head = gdb.selected_inferior().read_memory(int(gdb.parse_and_eval('$x1')), 5).tobytes()
    except gdb.MemoryError:
        return False
    return head == b'MARK '
if is_mark():
    def name(addr):
        s = gdb.execute('info symbol %d' % addr, to_string=True).strip()
        if s.startswith('No symbol'):
            return None
        s = re.sub(r' in section .*$', '', s)
        s = re.sub(r' \+ \d+$', '', s)
        s = s.replace('(anonymous namespace)::', '')
        s = re.sub(r'\(.*$', '', s).strip()
        return re.sub(r'^uv\.', 'uv__', s)
    out = []
    # Frames gdb can unwind itself (libc and libuv code compiled with unwind tables).
    f = gdb.newest_frame()
    last = f
    while f is not None and f.pc() != 0:
        out.append(name(f.pc()))
        last = f
        f = f.older()
    # From the last frame gdb reached, follow the frame records.
    fp = int(last.read_register('x29'))
    ptr = gdb.lookup_type('unsigned long').pointer()
    for _ in range(200):
        if fp == 0:
            break
        try:
            lr = int(gdb.Value(fp + 8).cast(ptr).dereference())
            nxt = int(gdb.Value(fp).cast(ptr).dereference())
        except gdb.MemoryError:
            break
        out.append(name(lr))
        if nxt <= fp:
            break
        fp = nxt
    prev = None
    for n in out:
        if n is None or n.startswith('Builtins_'):
            n = '… V8 (running JavaScript) …'
        if n != prev:
            print('   ' + n)
        prev = n
    print('--- end of stack (innermost first); the MARK line that this write() prints follows')
end
  continue
end
run
