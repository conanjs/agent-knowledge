"""pickle probes (tracker item T-86): protocols, what pickles, __reduce__, state, safety. No timing.

Run: python -I probe_pickle.py
"""
import builtins
import copyreg
import io
import pickle
import pickletools
import socket
import sys
from dataclasses import dataclass


def p(pid, *args):
    print(pid, *args, flush=True)


def outcome(fn):
    try:
        return ("ok", fn())
    except Exception as e:  # noqa: BLE001 - every outcome is reported
        notes = getattr(e, "__notes__", [])
        return (f"{type(e).__module__}.{type(e).__qualname__}: {e}",) + ((notes,) if notes else ())


p("P00", sys.version.split()[0], "DEFAULT_PROTOCOL", pickle.DEFAULT_PROTOCOL,
  "HIGHEST_PROTOCOL", pickle.HIGHEST_PROTOCOL)

# P01 the same object at every protocol: size and first bytes
obj = {"id": 7, "tags": ["a", "b"], "blob": b"\x00\x01"}
for proto in range(pickle.HIGHEST_PROTOCOL + 1):
    data = pickle.dumps(obj, protocol=proto)
    p("P01", "protocol", proto, "bytes", len(data), "head", data[:12], "round trip equal", pickle.loads(data) == obj)
p("P01", "dumps() with no protocol starts with", pickle.dumps(obj)[:2])

# P02 what pickles by reference, and what does not
def top_level():
    return "top"


class Outer:
    class Inner:
        pass

    def method(self):
        return "m"


p("P02", "top-level function", outcome(lambda: pickle.loads(pickle.dumps(top_level))()))
p("P02", "lambda", outcome(lambda: pickle.dumps(lambda: 1)))
p("P02", "nested class Outer.Inner", outcome(lambda: type(pickle.loads(pickle.dumps(Outer.Inner()))).__qualname__))
p("P02", "bound method", outcome(lambda: pickle.loads(pickle.dumps(Outer().method))()))
with open(__file__, "rb") as fh, socket.socket() as sk:
    p("P02", "open file", outcome(lambda: pickle.dumps(fh)))
    p("P02", "socket", outcome(lambda: pickle.dumps(sk)))
p("P02", "generator", outcome(lambda: pickle.dumps(x for x in [1])))
p("P02", "function pickle text", [op.name + (" " + repr(arg) if arg is not None else "")
                                  for op, arg, _ in pickletools.genops(pickle.dumps(top_level, protocol=4))
                                  if op.name in ("SHORT_BINUNICODE", "STACK_GLOBAL", "GLOBAL")])

# P03 shared references and cycles survive
shared = [1]
pair = pickle.loads(pickle.dumps([shared, shared]))
cyc = []
cyc.append(cyc)
back = pickle.loads(pickle.dumps(cyc))
p("P03", "shared list still one object", pair[0] is pair[1], "cycle preserved", back[0] is back)

# P04 default state, __getstate__/__setstate__, and __reduce__
@dataclass
class Point:
    x: int
    y: int


class Conn:
    """Holds an unpicklable handle; drops it from the state and rebuilds it on load."""

    def __init__(self, dsn):
        self.dsn = dsn
        self.handle = socket.socket()  # an unpicklable resource (never connected)

    def __getstate__(self):
        state = self.__dict__.copy()
        del state["handle"]
        return state

    def __setstate__(self, state):
        self.__dict__.update(state)
        self.handle = socket.socket()


class Temp:
    """Rebuilt by calling its constructor with arguments, via __reduce__."""

    def __init__(self, celsius):
        self.celsius = celsius

    def __reduce__(self):
        return (Temp, (self.celsius,))


p("P04", "dataclass", pickle.loads(pickle.dumps(Point(1, 2))), "object.__getstate__",
  outcome(lambda: Point(1, 2).__getstate__()))
c2 = pickle.loads(pickle.dumps(Conn("db://x")))
p("P04", "__getstate__/__setstate__", c2.dsn, type(c2.handle).__name__)
p("P04", "__reduce__", Temp(21.5).__reduce__(), pickle.loads(pickle.dumps(Temp(21.5))).celsius)

# P05 unpickling runs code: a payload whose __reduce__ calls print at load time
class Payload:
    def __reduce__(self):
        return (print, ("P05 >>> this line was printed by pickle.loads <<<",))


evil = pickle.dumps(Payload())
p("P05", "payload opcodes", [f"{op.name} {arg!r}" if arg is not None else op.name
                             for op, arg, _ in pickletools.genops(evil)])
pickle.loads(evil)


class Restricted(pickle.Unpickler):
    def find_class(self, module, name):
        if module == "builtins" and name in {"range", "complex", "set", "frozenset", "slice"}:
            return getattr(builtins, name)
        raise pickle.UnpicklingError(f"global '{module}.{name}' is forbidden")


p("P05", "restricted unpickler", outcome(lambda: Restricted(io.BytesIO(evil)).load()))
p("P05", "restricted unpickler, plain data", outcome(lambda: Restricted(io.BytesIO(pickle.dumps(obj))).load() == obj))

# P06 copyreg for a class you cannot edit
class Legacy:
    def __init__(self, v):
        self.v = v


copyreg.pickle(Legacy, lambda o: (Legacy, (o.v * 10,)))
p("P06", "copyreg reducer applied on load", pickle.loads(pickle.dumps(Legacy(4))).v)

# P07 protocol 5 out-of-band buffers
big = bytearray(b"z" * 1_000_000)
bufs = []
data = pickle.dumps(pickle.PickleBuffer(big), protocol=5, buffer_callback=bufs.append)
again = pickle.loads(data, buffers=bufs)
p("P07", "in-band size", len(pickle.dumps(pickle.PickleBuffer(big), protocol=5)), "out-of-band pickle size",
  len(data), "buffers", len(bufs), "round trip equal", bytes(again) == bytes(big))
p("P07", "loads without buffers", outcome(lambda: pickle.loads(data)))

# P08 an error while pickling a nested attribute
class Box:
    def __init__(self):
        self.inner = {"fn": lambda: 0}


p("P08", "error with location", outcome(lambda: pickle.dumps(Box())))

# P09 an object that holds a socket, without __getstate__
class RawConn:
    def __init__(self, dsn):
        self.dsn = dsn
        self.handle = socket.socket()  # never connected


rc = RawConn("db://x")
p("P09", "object holding a socket", outcome(lambda: pickle.dumps(rc)))
rc.handle.close()
