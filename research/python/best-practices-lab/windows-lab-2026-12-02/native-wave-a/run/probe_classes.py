"""Probes for python/best-practices/classes-and-data-modeling.md (PY-C). Run: run.sh python3.15 probe_classes.py"""
import abc, copy, dataclasses, enum, functools, gc, statistics, sys, timeit
from typing import NamedTuple

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version)

head("PY-C1 a dataclass writes __init__, __repr__ and __eq__")
class PlainPoint:
    def __init__(self, x, y): self.x, self.y = x, y
@dataclasses.dataclass
class Point:
    x: float
    y: float
print(repr(PlainPoint(1, 2))[:28] + "...", "| equal:", PlainPoint(1, 2) == PlainPoint(1, 2))
print(Point(1, 2), "| equal:", Point(1, 2) == Point(1, 2))

head("PY-C2 frozen value objects, slots, replace")
@dataclasses.dataclass(frozen=True, slots=True)
class Money:
    amount: int
    currency: str = "EUR"
m = Money(500)
try:
    m.amount = 1
except dataclasses.FrozenInstanceError as e:
    print("FrozenInstanceError:", e)
print(hash(m) == hash(Money(500)), dataclasses.replace(m, amount=700), copy.replace(m, currency="USD"))
print("has __dict__:", hasattr(m, "__dict__"), "| __slots__:", Money.__slots__)

head("PY-C3 mutable defaults")
class Team:
    members = []
    def add(self, name): self.members.append(name)
t1, t2 = Team(), Team()
t1.add("ana")
print("t2.members:", t2.members)
try:
    @dataclasses.dataclass
    class Bad:
        tags: list = []
except ValueError as e:
    print("ValueError:", e)
@dataclasses.dataclass
class Good:
    tags: list = dataclasses.field(default_factory=list)
g1, g2 = Good(), Good(); g1.tags.append("x"); print("g2.tags:", g2.tags)

head("PY-C4 hash and equality")
@dataclasses.dataclass
class Tag:
    name: str
try:
    {Tag("a")}
except TypeError as e:
    print("TypeError:", e)
class Key:
    def __init__(self, v): self.v = v
    def __eq__(self, o): return isinstance(o, Key) and self.v == o.v
    def __hash__(self): return hash(self.v)
k = Key(1); s = {k}; k.v = 2
print("mutated key still found:", k in s, "| equal object found:", Key(1) in s, "| set size:", len(s))

head("PY-C5 a property keeps call sites unchanged")
class Thermostat:
    def __init__(self, celsius): self.celsius = celsius
class CheckedThermostat:
    def __init__(self, celsius): self.celsius = celsius
    @property
    def celsius(self): return self._celsius
    @celsius.setter
    def celsius(self, v):
        if not -50 <= v <= 60: raise ValueError(f"celsius out of range: {v!r}")
        self._celsius = v
for cls in (Thermostat, CheckedThermostat):
    t = cls(20); t.celsius = 22; print(cls.__name__, t.celsius, end=" | ")
try:
    CheckedThermostat(20).celsius = 99
except ValueError as e:
    print("ValueError:", e)

head("PY-C6 classmethod constructors build the subclass")
class Temperature:
    def __init__(self, celsius): self.celsius = celsius
    @classmethod
    def from_fahrenheit(cls, f): return cls((f - 32) * 5 / 9)
class RoomTemperature(Temperature): pass
r = RoomTemperature.from_fahrenheit(212)
print(type(r).__name__, r.celsius)

head("PY-C8 enums reject unknown values")
class Status(enum.StrEnum):
    ACTIVE = enum.auto()
    SUSPENDED = enum.auto()
print(list(Status), Status("active") is Status.ACTIVE, Status.ACTIVE == "active")
try:
    Status("activ")
except ValueError as e:
    print("ValueError:", e)
try:
    @enum.unique
    class Level(enum.Enum):
        LOW = 1
        MINOR = 1
except ValueError as e:
    print("ValueError:", e)

head("PY-C9 __init_subclass__ registers subclasses without a metaclass")
class Plugin:
    registry = {}
    def __init_subclass__(cls, /, name, **kwargs):
        super().__init_subclass__(**kwargs)
        Plugin.registry[name] = cls
class CsvExport(Plugin, name="csv"): pass
class JsonExport(Plugin, name="json"): pass
print({k: v.__name__ for k, v in Plugin.registry.items()}, "| type(Plugin):", type(Plugin).__name__)

head("PY-C10 an ABC refuses incomplete subclasses")
class Storage(abc.ABC):
    @abc.abstractmethod
    def save(self, key, data): ...
    @abc.abstractmethod
    def load(self, key): ...
class HalfStorage(Storage):
    def save(self, key, data): pass
try:
    HalfStorage()
except TypeError as e:
    print("TypeError:", e)

head("PY-C11 NotImplemented lets the other operand answer")
class Meters:
    def __init__(self, v): self.v = v
    def __add__(self, o):
        if not isinstance(o, Meters): return NotImplemented
        return Meters(self.v + o.v)
class StrictMeters(Meters):
    pass
class Feet:
    def __init__(self, v): self.v = v
    def __radd__(self, o):
        if isinstance(o, Meters): return Meters(o.v + self.v * 0.3048)
        return NotImplemented
print("Meters(1) + Feet(10) ->", round((Meters(1) + Feet(10)).v, 3))
class RaisingMeters:
    def __init__(self, v): self.v = v
    def __add__(self, o):
        if not isinstance(o, RaisingMeters): raise TypeError("only RaisingMeters")
        return RaisingMeters(self.v + o.v)
try:
    RaisingMeters(1) + Feet(10)
except TypeError as e:
    print("raising instead: TypeError:", e)
try:
    Meters(1) + 5
except TypeError as e:
    print("Meters(1) + 5: TypeError:", e)

head("PY-C12 total_ordering costs time on the derived operators")
@functools.total_ordering
class VersionTO:
    __slots__ = ("n",)
    def __init__(self, n): self.n = n
    def __eq__(self, o): return self.n == o.n
    def __lt__(self, o): return self.n < o.n
class VersionFull:
    __slots__ = ("n",)
    def __init__(self, n): self.n = n
    def __eq__(self, o): return self.n == o.n
    def __lt__(self, o): return self.n < o.n
    def __gt__(self, o): return self.n > o.n
    def __le__(self, o): return self.n <= o.n
    def __ge__(self, o): return self.n >= o.n
@dataclasses.dataclass(order=True, slots=True)
class VersionDC:
    n: int
pairs = {"total_ordering": (VersionTO(1), VersionTO(2)), "all five written": (VersionFull(1), VersionFull(2)), "dataclass(order=True)": (VersionDC(1), VersionDC(2))}
res = {(k, op): [] for k in pairs for op in (">=", "<")}
for _ in range(7):
    for k, (a, b) in pairs.items():
        for op in (">=", "<"):
            res[(k, op)].append(min(timeit.repeat(f"a {op} b", globals={"a": a, "b": b}, number=200_000, repeat=3)))
for op in (">=", "<"):
    base = statistics.median(res[("all five written", op)])
    for k in pairs:
        v = res[(k, op)]
        print(f"{k:24s} a {op:2s} b: median {statistics.median(v) / 200_000 * 1e9:6.1f} ns, ratio {statistics.median(v) / base:.2f}")

head("PY-C13 __del__ timing is not a cleanup contract; with is")
class Handle:
    def __init__(self, name): self.name = name; self.peer = None
    def close(self): print(f"  close {self.name}")
    def __enter__(self): return self
    def __exit__(self, *exc): self.close(); return False
    def __del__(self): print(f"  __del__ {self.name}")
with Handle("A") as h:
    print("  inside with")
print("after with")
a, b = Handle("B1"), Handle("B2"); a.peer, b.peer = b, a
del a, b
print("after del of a reference cycle (nothing printed yet)")
print("gc.collect() found", gc.collect(), "unreachable objects")

head("PY-C14 a NamedTuple is still a tuple")
class PointNT(NamedTuple):
    x: int
    y: int
@dataclasses.dataclass(frozen=True)
class PointDC:
    x: int
    y: int
p = PointNT(1, 2)
x, y = p
print("PointNT(1, 2) == (1, 2):", p == (1, 2), "| PointDC(1, 2) == (1, 2):", PointDC(1, 2) == (1, 2), "| p[0]:", p[0], "| len:", len(p))
