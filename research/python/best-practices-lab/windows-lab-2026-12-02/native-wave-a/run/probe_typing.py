"""Probes for python/best-practices/type-hints.md (PY-Y). Run: run.sh python3.15 probe_typing.py"""
import annotationlib, sys, typing
from typing import Final, NewType, TypeIs, assert_never, cast, override

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version)

head("PY-Y7 annotations are not enforced at run time")
def double(x: int) -> int:
    return x * 2
print(repr(double("ab")), double.__annotations__)

head("PY-Y2 built-in generics and | work at run time")
print(list[int], dict[str, list[int]], int | None, isinstance(3, int | str))
print("typing.List[int] still works:", typing.List[int], "| is a deprecated alias of list:", typing.List.__origin__ is list)

head("PY-Y6 annotations are lazy since 3.14")
def ship(order: Order, carrier: Carrier) -> Receipt:   # none of these names exist yet
    return None
print("def succeeded without quotes or a __future__ import")
try:
    ship.__annotations__
except NameError as e:
    print("reading __annotations__ now: NameError:", e)
print(annotationlib.get_annotations(ship, format=annotationlib.Format.FORWARDREF))
print(annotationlib.get_annotations(ship, format=annotationlib.Format.STRING))
class Order: pass
class Carrier: pass
class Receipt: pass
print("after the classes exist:", ship.__annotations__)

head("PY-Y6 TYPE_CHECKING is False at run time")
print(typing.TYPE_CHECKING)

head("PY-Y5 PEP 695 generics and the type statement")
def first[T](items: list[T]) -> T:
    return items[0]
type Pair[T] = tuple[T, T]
type Json = dict[str, Json] | list[Json] | str | int | float | bool | None
print(first.__type_params__, Pair.__type_params__, Pair.__value__, type(Pair).__name__)
print("recursive alias value:", Json.__value__)

head("PY-Y12 NewType costs nothing at run time")
UserId = NewType("UserId", int)
uid = UserId(42)
print(type(uid).__name__, uid == 42, UserId.__supertype__)

head("PY-Y8 assert_never fails loudly when a case is missed")
def label(kind: typing.Literal["a", "b"]) -> str:
    match kind:
        case "a": return "alpha"
        case "b": return "beta"
        case _: assert_never(kind)
print(label("a"))
try:
    label("c")
except AssertionError as e:
    print("AssertionError:", e)

head("PY-Y10 and PY-Y11 override only sets a marker; Final and cast check nothing at run time")
class Base:
    def save(self) -> None: ...
class Child(Base):
    @override
    def save(self) -> None: ...
print("Child.save.__override__:", Child.save.__override__)
RATE: Final = 0.2
RATE = 0.5
print("Final reassigned at run time:", RATE)
print("cast(int, 'x') ->", repr(cast(int, "x")))

head("PY-Y9 a TypeIs function is an ordinary bool function at run time")
def is_str_list(val: object) -> TypeIs[list[str]]:     # list[str] must be assignable to the parameter type
    return isinstance(val, list) and all(isinstance(x, str) for x in val)
print(is_str_list(["a", "b"]), is_str_list(["a", 1]), is_str_list("ab"), is_str_list.__annotations__["return"])
