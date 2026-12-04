"""Probes for the C extension module spam (two builds) and for ctypes.
Each output line starts with its probe id. Nothing is timed."""
import ctypes, importlib, importlib.machinery, sys, sysconfig
from concurrent import interpreters


def out(pid, *a):
    print(pid, *a, flush=True)


out("E00", sys.version.split()[0], "| GIL enabled", sys._is_gil_enabled(),
    "| Py_GIL_DISABLED", sysconfig.get_config_var("Py_GIL_DISABLED"))
out("E00", "EXT_SUFFIX", sysconfig.get_config_var("EXT_SUFFIX"))
out("E00", "EXTENSION_SUFFIXES", importlib.machinery.EXTENSION_SUFFIXES)

build_dir = sys.argv[1]           # holds the .so files compiled by run.sh
for sub in ("full", "abi3"):
    sys.path.insert(0, f"{build_dir}/{sub}")
    sys.modules.pop("spam", None)
    spam = importlib.import_module("spam")
    out("E01", sub, "| file", spam.__file__.rsplit("/", 1)[1], "| build", spam.build)
    out("E01", sub, "| add(2, 3) ->", spam.add(2, 3))
    try:
        spam.add(sys.maxsize, 1)
    except spam.OverflowError as e:
        out("E01", sub, "| add(maxsize, 1) ->", type(e).__module__ + "." + type(e).__name__,
            "| is ArithmeticError", isinstance(e, ArithmeticError), "|", e)
    try:
        spam.add("2", 3)
    except TypeError as e:
        out("E01", sub, "| add('2', 3) -> TypeError |", e)
    sys.path.pop(0)

# E06 the 3.15 export hook
sys.path.insert(0, f"{build_dir}/full")
import spam315
out("E06", "spam315 | build", spam315.build, "| doc", repr(spam315.__doc__), "| add(40, 2) ->", spam315.add(40, 2))
sys.path.pop(0)

# E02 the multi-phase module loads in an isolated subinterpreter
sub = interpreters.create()
sub.exec(f"import sys; sys.path.insert(0, {build_dir + '/full'!r}); import spam, spam315; print('E02 sub spam.add ->', spam.add(20, 22), '| spam315.add ->', spam315.add(1, 1), flush=True)")
sub.close()

# E03 ctypes: argtypes and restype
lib = ctypes.CDLL(f"{build_dir}/libdemo.so")
try:
    lib.half(3.0)
except ctypes.ArgumentError as e:
    out("E03", "half(3.0) with no argtypes -> ArgumentError |", e)
lib.half.argtypes = [ctypes.c_double]
out("E03", "half(3.0) with argtypes only, restype default ->", lib.half(3.0), "| default restype", lib.half.restype)
lib.half.restype = ctypes.c_double
out("E03", "half(3.0) with argtypes and restype ->", lib.half(3.0))
out("E03", "big() with default restype ->", lib.big(), "| expected", (1 << 40) + 1)
lib.big.restype = ctypes.c_int64
out("E03", "big() with restype c_int64 ->", lib.big())
lib.greet.restype = ctypes.c_char_p
out("E03", "greet() with restype c_char_p ->", lib.greet())

# E04 structures, pointers, buffers, callbacks, errno
class Point(ctypes.Structure):
    _fields_ = [("x", ctypes.c_int), ("y", ctypes.c_int)]

lib.manhattan.argtypes = [ctypes.POINTER(Point)]
p = Point(3, -4)
out("E04", "manhattan(byref(Point(3, -4))) ->", lib.manhattan(ctypes.byref(p)))
buf = ctypes.create_string_buffer(32)
lib.fill.argtypes = [ctypes.c_char_p, ctypes.c_size_t]
n = lib.fill(buf, ctypes.sizeof(buf))
out("E04", "fill(buf) ->", n, "| buf.value", buf.value, "| sizeof", ctypes.sizeof(buf))
CB = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_int)
keep = CB(lambda v: v * 10)       # keep a reference while C may call it
lib.apply.argtypes = [CB, ctypes.c_int]
out("E04", "apply(lambda v: v * 10, 4) ->", lib.apply(keep, 4))
lib_e = ctypes.CDLL(f"{build_dir}/libdemo.so", use_errno=True)
r = lib_e.fail_with_errno()
out("E04", "fail_with_errno() ->", r, "| ctypes.get_errno()", ctypes.get_errno())

# E05 3.14 and 3.15 additions
mv = ctypes.memoryview_at(ctypes.addressof(buf), 6)
out("E05", "memoryview_at(buf, 6) ->", bytes(mv), "| readonly", mv.readonly)
for name in ("c_float_complex", "c_double_complex", "c_longdouble_complex"):
    t = getattr(ctypes, name, None)
    out("E05", name, "_type_ =", repr(t._type_) if t else "not available")
z = ctypes.c_double_complex(1 + 2j)
out("E05", "c_double_complex(1+2j).value ->", z.value)
out("E05", "find_library('c') ->", __import__("ctypes.util").util.find_library("c"))
out("E99", "done")
