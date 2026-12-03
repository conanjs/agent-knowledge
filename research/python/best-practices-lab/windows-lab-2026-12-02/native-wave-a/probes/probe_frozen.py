"""PY-C2 and PY-C4: frozen=True stops rebinding a field, not changes inside a mutable field value; a hash needs hashable
field values; an object hashed by identity stays a valid key when it changes.
Run: run.sh python3.15 probe_frozen.py"""
import dataclasses, sys
print(sys.version.split()[0])

@dataclasses.dataclass(frozen=True)
class Box:
    items: list

b = Box([])
try:
    b.items = [1]
except dataclasses.FrozenInstanceError as e:
    print("rebinding a field:", type(e).__name__, e)
b.items.append(1)
print("appending to the list inside the frozen object worked:", b)
try:
    hash(b)
except TypeError as e:
    print("hash(Box([1])):", type(e).__name__, e)

@dataclasses.dataclass(frozen=True)
class Tag:
    names: tuple
print("a frozen dataclass with a tuple field is hashable:", isinstance(hash(Tag(("a", "b"))), int))

class Session:                       # no __eq__: equality and hash are by identity
    def __init__(self): self.hits = 0
s = Session(); cache = {s: "kept"}; s.hits += 1
print("an object hashed by identity is still found after it changed:", cache[s])
