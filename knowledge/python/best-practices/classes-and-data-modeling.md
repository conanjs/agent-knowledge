---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 (python3.15), lab of 2026-12-01 on macOS 26.1 arm64", "Python 3.15 documentation and PEP 487 as served on 2026-12-01"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [python, best-practices, classes, dataclasses, frozen, slots, hash, eq, property, classmethod, enum, strenum, init-subclass, abc, notimplemented, total-ordering, context-manager, namedtuple]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: classes and data modeling

## Summary
**TL;DR:** Fourteen practices for modeling data and behaviour with classes: records as dataclasses, values as frozen dataclasses, mutable defaults through `default_factory`, equality and hashing that agree, properties instead of getters, class-method constructors, enums for closed sets, `__init_subclass__` instead of metaclasses, abstract base classes when subclasses must implement methods, `NotImplemented` from operators, and `with` instead of `__del__` for cleanup. Two lab results show the traps: a key changed after it went into a set could no longer be found, even by an equal object, and comparisons derived by `functools.total_ordering` took 1.65–1.70 times as long as written methods, while `dataclass(order=True)` took 1.85–1.92 times as long ✅[^lab].
**Use this when:** you design a class that holds data, compares, hashes, owns a resource, or is extended by subclasses.
**Not this doc:** how classes, the method resolution order (MRO) and special methods work → `python/classes/`; descriptors, `__slots__` internals and metaclasses → `python/metaprogramming/`; memory per instance → `python/best-practices/memory.md`; annotations (`Self`, `@override`, `Protocol` typing) → `python/best-practices/type-hints.md`; design principles such as composition over inheritance → `software-design/`.

## Scope
Practices `PY-C1` to `PY-C14`, run in CPython 3.15.2 on 2026-12-01; the script and its full output are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.3 ✅[^lab]. The comparison timings ran three times with the 1-minute load average at 6.12; their ratios held within ±0.04 across the runs ✅[^lab]. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Dataclass | A class whose `__init__`, `__repr__` and `__eq__` are generated from its annotated fields | A form whose layout is printed for you once you list the fields |
| Value object | An object defined only by its values, never changed after creation, so two equal ones are interchangeable | A banknote: any 10-euro note is as good as another |
| Hashable | Usable as a dict key or set member: its hash never changes, and equal objects hash equal | A locker number that must not change while your coat is inside |
| Property | A method that is read and written like an attribute (`t.celsius = 22`) | A thermostat display that checks the value you dial in |
| Abstract base class | A base class that refuses to be instantiated until a subclass implements its abstract methods | A job description: nobody is hired until every duty has someone doing it |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-C1` | A hand-written `__init__`, `__repr__` and `__eq__`; records passed around as dicts or index-based tuples | `@dataclass` with annotated fields | always | The plain class printed `<__main__.PlainPoint object …>` and two equal points compared unequal; the dataclass printed `Point(x=1, y=2)` and compared equal ✅[^lab] |
| `PY-C2` | A "value" class whose fields callers change after creation | `@dataclass(frozen=True)` whose fields hold immutable values (numbers, strings, tuples, `frozenset`, other frozen objects); derive changed copies with `dataclasses.replace()` or `copy.replace()`; add `slots=True` separately when instances are numerous | always; `slots` min version 3.10, `copy.replace` 3.13 | Assignment raised `FrozenInstanceError`; equal values hashed equal; `replace` returned new objects; a frozen object's list field could still be appended to, after which `hash()` raised `TypeError` ✅[^lab]; `slots` added in 3.10 ✅[^dataclasses], `copy.replace` in 3.13 ✅[^copy] |
| `PY-C3` | `members = []` at class level; a list or dict as a dataclass default | Create mutable state in `__init__`, or use `field(default_factory=list)` | always | The tutorial warns that a class-level list is shared ✅[^tut-classes]; two instances shared one list, and the dataclass refused a list default ✅[^lab] |
| `PY-C4` | `__eq__` without a matching `__hash__`; a `__hash__` over fields that change | Keep the two consistent: base them on fields that never change and are hashable themselves, or keep the default identity-based `__eq__` and `__hash__` | always | A mutable class with `__eq__` should not define `__hash__` ✅[^datamodel]; a dataclass with `eq=True` and no `frozen` is unhashable ✅[^dataclasses]; a key mutated inside a set was lost, while an object with the default identity hash was still found after it changed ✅[^lab] |
| `PY-C5` | `get_x()` / `set_x()` methods; validation scattered over callers | Start with a plain attribute; switch to `@property` when you need to compute or validate | always | A `property` turns methods into attribute access ✅[^functions]; `t.celsius = 22` worked on both versions, and the property rejected 99 ✅[^lab] |
| `PY-C6` | `__init__` with flags such as `from_fahrenheit=True` | Alternative constructors as `@classmethod` (`Temperature.from_fahrenheit(212)`) | always | A class method called on a subclass receives the subclass ✅[^functions]; `RoomTemperature.from_fahrenheit(212)` built a `RoomTemperature` ✅[^lab] |
| `PY-C7` | The default `repr` (`<… object at 0x…>`) in logs and errors | A `__repr__` that shows the values, ideally as an expression that would recreate the object; dataclasses write one | always | The data model's guidance for `__repr__` ✅[^datamodel]; lab outputs in `PY-C1` ✅[^lab] |
| `PY-C8` | String or integer constants for a closed set of choices | `enum.Enum`, `StrEnum` (3.11) or `IntFlag`; `@enum.unique` to forbid aliases | always; `StrEnum` min version 3.11 | `StrEnum` members are strings ✅[^enum]; `Status("activ")` raised `ValueError`, and `@unique` rejected a duplicate value ✅[^lab] |
| `PY-C9` | A metaclass written only to register or check subclasses | `__init_subclass__` (or a class decorator) | always | PEP 487 added the hook to avoid custom metaclasses and their conflicts ✅[^pep487]; subclasses registered themselves while `type(Plugin)` stayed `type` ✅[^lab] |
| `PY-C10` | A base class whose methods raise `NotImplementedError` only when called | `abc.ABC` with `@abstractmethod` when subclasses must implement; a `Protocol` when callers only need the shape | always | An ABC cannot be instantiated until every abstract method is overridden ✅[^abc]; `HalfStorage()` raised `TypeError` at creation ✅[^lab] |
| `PY-C11` | `__add__` that raises `TypeError` for unknown types | Return `NotImplemented` so Python can try the other operand's reflected method | always | Returning `NotImplemented` is the documented signal ✅[^datamodel]; `Meters(1) + Feet(10)` worked through `Feet.__radd__`, and the raising version blocked it ✅[^lab] |
| `PY-C12` | `@functools.total_ordering` or `order=True` on objects compared in a hot loop or a large sort | Write the comparison methods the code uses, or sort with `key=` | hot path | The docs warn that `total_ordering` is slower ✅[^functools]; over three runs `>=` took 1.62–1.69 times as long, and comparisons through `dataclass(order=True)` 1.82–2.10 times ✅[^lab] |
| `PY-C13` | Cleanup in `__del__`; resources released "when the object is collected" | Implement `__enter__`/`__exit__` (and `close()`) and use `with` | always | `__del__` may never run for objects alive at exit ✅[^datamodel]; a cycle's `__del__` ran only at `gc.collect()`, another only at exit ✅[^lab] |
| `PY-C14` | A `NamedTuple` used where tuple behaviour is unwanted, or a dataclass where it is wanted | `NamedTuple` for records that should unpack, index and compare like tuples; a dataclass otherwise | always | Named tuples work wherever tuples do ✅[^collections]; `PointNT(1, 2) == (1, 2)` was `True`, `PointDC(1, 2) == (1, 2)` was `False` ✅[^lab] |

## Lookup notes
### `PY-C1` Records as dataclasses
**Prefer:** `@dataclass class Point: x: float; y: float`
**Avoid:** a class with three hand-written methods; `{"x": 1, "y": 2}` passed between modules
**Why:** the generated methods are correct by construction and follow the fields when they change. A plain class compares by identity, so two equal points were unequal, and its default `repr` showed an address ✅[^lab]. Options and generated methods: `python/classes/dataclasses-enums-and-abcs.md`.

### `PY-C2` Values as frozen dataclasses
**Prefer:** `@dataclass(frozen=True, slots=True) class Money: amount: int; currency: str = "EUR"`, then `dataclasses.replace(m, amount=700)`
**Avoid:** `m.amount = 700` on an object other code also holds
**Why:** a value that cannot change can be shared and used as a dict key safely. `frozen=True` makes assigning to a field raise, which the docs describe as emulating read-only instances ✅[^dataclasses]; it does not freeze the objects the fields refer to. Assignment raised `FrozenInstanceError: cannot assign to field 'amount'`; equal values had equal hashes; the slotted instance had no `__dict__` ✅[^lab]. A frozen `Box` holding a list still let `b.items.append(1)` change it, and `hash()` then raised `TypeError: unhashable type: 'list'`; with a tuple field it hashed ✅[^lab]. `slots` arrived in 3.10 ✅[^dataclasses] and `copy.replace()` in 3.13 ✅[^copy].
**Exceptions:** `slots=True` is a separate choice, worth it for classes with many instances (`python/best-practices/memory.md`).

### `PY-C3` Mutable defaults
**Prefer:** `def __init__(self): self.members = []` · `tags: list[str] = field(default_factory=list)`
**Avoid:** `class Team: members = []` · `tags: list = []`
**Why:** a class attribute is one object shared by all instances, as the tutorial's `tricks` example warns ✅[^tut-classes]; `t1.add("ana")` showed up in `t2.members` ✅[^lab]. `@dataclass` refuses a list default with `ValueError: mutable default <class 'list'> for field tags is not allowed: use default_factory` ✅[^lab].

### `PY-C4` Equality and hashing agree
**Prefer:** `@dataclass(frozen=True)` with hashable, unchanging field values for value-like keys; the default identity-based `__eq__` and `__hash__` for objects that are keys by identity; no field-based `__hash__` on mutable classes
**Avoid:** `def __hash__(self): return hash(self.v)` on a class whose `v` changes
**Why:** sets and dicts store an item under its hash at insertion time ✅[^datamodel]. After `k.v = 2`, the set held the item under the old hash, so neither `k` nor an object equal to the old value found it ✅[^lab]. A dataclass with `eq=True` and `frozen=False` sets `__hash__` to `None` on purpose ✅[^dataclasses]. The default methods compare by identity, so `x == y` implies `x is y` and the hash never changes ✅[^datamodel]: the lab's `Session` was still found in a dict after its `hits` changed ✅[^lab]. The hash invariant: `python/classes/data-model-special-methods.md`.

### `PY-C5` Properties instead of getters and setters
**Prefer:** `self.celsius = celsius` first; later, `@property def celsius(self)` plus a setter that validates
**Avoid:** `get_celsius()` / `set_celsius()` written "in case validation is needed later"
**Why:** a property keeps the attribute syntax, so callers do not change when validation is added: `t.celsius = 22` worked on both classes and the property raised `ValueError` for 99 ✅[^lab] ✅[^functions]. How properties work: `python/metaprogramming/descriptors-and-attribute-lookup.md`.

### `PY-C6` Class-method constructors
**Prefer:** `@classmethod def from_fahrenheit(cls, f): return cls((f - 32) * 5 / 9)`
**Avoid:** `def __init__(self, value, unit="C")` with branches per unit
**Why:** `cls` is the class the method was called on ✅[^functions], so subclasses inherit working constructors: the lab got a `RoomTemperature`, not a `Temperature` ✅[^lab].

### `PY-C7` A useful `repr`
**Prefer:** `def __repr__(self): return f"Account(id={self.id!r}, owner={self.owner!r})"`, or let `@dataclass` write it
**Avoid:** relying on `<__main__.Account object at 0x…>` in logs
**Why:** the data model asks `__repr__` to look like an expression that recreates the object when possible, and otherwise to give a useful description in angle brackets ✅[^datamodel]. Keep secrets out of it (`python/best-practices/security.md`).

### `PY-C8` Enums for closed sets
**Prefer:** `class Status(StrEnum): ACTIVE = auto(); SUSPENDED = auto()` · `@enum.unique`
**Avoid:** `STATUS_ACTIVE = "active"` constants compared as strings
**Why:** a mistyped value fails at once: `Status("activ")` raised `ValueError: 'activ' is not a valid Status` ✅[^lab]. `StrEnum` (3.11) members are also strings ✅[^enum], so `Status.ACTIVE == "active"` held and they serialize as text ✅[^lab]. Enum details: `python/classes/dataclasses-enums-and-abcs.md`.

### `PY-C9` `__init_subclass__` before metaclasses
**Prefer:** `def __init_subclass__(cls, /, name, **kwargs): super().__init_subclass__(**kwargs); registry[name] = cls`
**Avoid:** `class PluginMeta(type)` written only to register subclasses
**Why:** PEP 487 added `__init_subclass__` so that class customisation no longer needs a custom metaclass, which persists for the class's whole life and can conflict with others ✅[^pep487]. The lab registered two subclasses while `type(Plugin)` stayed `type` ✅[^lab]. Class creation step by step: `python/metaprogramming/metaclasses-and-class-creation.md`.

### `PY-C10` Abstract base classes when implementation is required
**Prefer:** `class Storage(ABC):` with `@abstractmethod def save(...)` and `def load(...)`
**Avoid:** `def load(self, key): raise NotImplementedError` in a plain base class
**Why:** the check moves from "when someone calls `load`" to "when someone creates the object" ✅[^abc]: `HalfStorage()` raised `TypeError: Can't instantiate abstract class HalfStorage without an implementation for abstract method 'load'` ✅[^lab]. When callers only need an object with the right methods and no shared base, use a `Protocol` (`python/best-practices/type-hints.md`).

### `PY-C11` `NotImplemented` from binary operators
**Prefer:** `if not isinstance(o, Meters): return NotImplemented`
**Avoid:** `raise TypeError("only Meters")` inside `__add__`
**Why:** returning `NotImplemented` tells Python to try the other operand's reflected method ✅[^datamodel]. `Meters(1) + Feet(10)` gave 4.048 through `Feet.__radd__`; the raising version stopped that, and `Meters(1) + 5` still got Python's standard `TypeError` ✅[^lab]. Operator dispatch: `python/classes/data-model-special-methods.md`.

### `PY-C12` The cost of derived comparisons
**Prefer:** write the operators the code uses when instances are compared in a hot loop; sort with `key=` (`python/best-practices/performance.md`)
**Avoid:** assuming `@total_ordering` or `order=True` cost nothing
**Why:** `total_ordering` fills in the missing methods at the cost of slower execution and longer stack traces ✅[^functools]. Measured per comparison over three runs: `>=` through `total_ordering` took 1.62–1.69 times as long as a written method, while the `<` control, the same hand-written method in both classes, showed no stable difference (0.95–1.00); `dataclass(order=True)` took 1.85–2.10 times as long for `>=` and 1.82–1.89 times for `<` ✅[^lab]; its generated methods compare the instances as tuples of their fields ✅[^dataclasses].
**Exceptions:** outside hot paths, the convenience wins: `order=True` is the clearer choice.

### `PY-C13` Release resources with `with`, not `__del__`
**Prefer:** `def __enter__(self): return self` / `def __exit__(self, *exc): self.close()`, used as `with Handle(...) as h:`
**Avoid:** closing files, sockets or locks in `__del__`
**Why:** `__del__` may never run for objects that are still alive when the interpreter exits ✅[^datamodel], and objects in a reference cycle wait for the garbage collector. In the lab, `with` called `close()` at the end of the block, the cycle's `__del__` ran only at `gc.collect()`, and the other object's `__del__` only at exit ✅[^lab]. Mechanisms: `python/errors-and-resources/context-managers-and-file-io.md`, `python/runtime/memory-management-and-garbage-collection.md`.

### `PY-C14` `NamedTuple` or dataclass
**Prefer:** `NamedTuple` when callers unpack, index or compare with plain tuples; a dataclass for everything else
**Avoid:** a `NamedTuple` for a domain record that must not equal an arbitrary tuple
**Why:** a named tuple is still a tuple and can be used wherever one is ✅[^collections]: `PointNT(1, 2) == (1, 2)` was `True`, `len()` and `p[0]` worked, while the frozen dataclass compared unequal to the tuple ✅[^lab].

## Takeaways
- Use `@dataclass` for records and `@dataclass(frozen=True)` with immutable field values for values used as keys or shared. [rule-candidate]
- Never use a mutable class attribute or dataclass default for per-instance state; use `default_factory`. [rule-candidate]
- Do not define `__hash__` on a mutable class.
- Return `NotImplemented`, not `TypeError`, from binary special methods for unsupported operands.
- Release resources through `with`; never rely on `__del__`. [rule-candidate]
- Avoid `total_ordering` and `order=True` on types compared in hot loops; measure first.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- Lab: CPython 3.15.2 (`python3.15 -I`), macOS 26.1 arm64 (Apple M2), 2026-12-01; scripts `probe_classes.py` (comparison timings run three times, 1-minute load average 4.54 to 4.64) and `probe_frozen.py`, with their outputs, in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.3. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- [dataclasses — Data Classes](https://docs.python.org/3/library/dataclasses.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-C2`, `PY-C4`; Lookup notes `PY-C2` (`frozen`), `PY-C4`, `PY-C12` (`order=True`). [^dataclasses]
- [copy — Shallow and deep copy operations](https://docs.python.org/3/library/copy.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-C2` (`copy.replace`, 3.13). [^copy]
- [9. Classes](https://docs.python.org/3/tutorial/classes.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-C3` (shared class variables). [^tut-classes]
- [3. Data model](https://docs.python.org/3/reference/datamodel.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-C4`, `PY-C7`, `PY-C11`, `PY-C13`; Lookup notes `PY-C4` (default identity hash). [^datamodel]
- [Built-in functions](https://docs.python.org/3/library/functions.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-C5` (`property`), `PY-C6` (`classmethod`). [^functions]
- [enum — Support for enumerations](https://docs.python.org/3/library/enum.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-C8`. [^enum]
- [PEP 487 – Simpler customisation of class creation](https://peps.python.org/pep-0487/) — Martin Teichmann, 2015. Rank 1. Backs: Catalog `PY-C9`. [^pep487]
- [abc — Abstract Base Classes](https://docs.python.org/3/library/abc.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-C10`. [^abc]
- [functools — Higher-order functions and operations on callable objects](https://docs.python.org/3/library/functools.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-C12` (`total_ordering`). [^functools]
- [collections — Container datatypes](https://docs.python.org/3/library/collections.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-C14` (named tuples). [^collections]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the script and output behind every row (§4.3).
- `python/classes/dataclasses-enums-and-abcs.md` — what `@dataclass`, enums and ABCs generate and check.
- `python/classes/data-model-special-methods.md` — special methods, `NotImplemented` and the hash invariant.
- `software-design/` — composition over inheritance and other design principles, language-neutral.
