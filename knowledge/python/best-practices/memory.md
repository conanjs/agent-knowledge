---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 default build (python3.15) and free-threaded build (python3.15t), macOS 26.1 arm64 (Apple M2), lab of 2026-12-01", "Both builds of CPython 3.15.2 on Linux x86-64 in a container, 2026-12-02, for the cross-architecture check of PY-M12", "Both python.org builds of CPython 3.15.2 natively on Windows 11 x64, 2026-12-02, for the same check", "Python 3.15 documentation as served on 2026-12-01"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [python, best-practices, memory, tracemalloc, generators, slots, dataclass-slots, array, memoryview, lru-cache, cached-property, weakref, reference-cycles, getsizeof, intern, free-threading, gc-freeze]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: memory

## Summary
**TL;DR:** Thirteen practices for keeping Python processes small: eleven measured on the default and the free-threaded build (sizes with `tracemalloc` or `sys.getsizeof`, lifetimes with `weakref` and `gc`), and two, `PY-M6` and `PY-M13`, taken from the documentation. Stream instead of materializing (a list comprehension of a million squares peaked at 40.45 megabytes (MB), the generator at 0.00 MB), give many small objects `__slots__` (48 bytes per instance instead of 88), keep large numeric data in `array` or `bytes` (8.2 MB instead of 40.4 MB for a million integers), slice large buffers through `memoryview`, intern repeated strings (54.2 MB down to 8.4 MB), and bound caches whose keys come from open-ended input, remembering that `lru_cache` on a method keeps instances alive until they leave the cache ✅[^lab]. Two popular beliefs did not hold in 3.15: setting attributes in a different order did not grow instances, while merely reading `vars(obj)` added 64 bytes to each ✅[^lab].
**Use this when:** a process uses more memory than expected or keeps growing, you design objects that will exist by the hundreds of thousands, or you add a cache.
**Not this doc:** how reference counting, the cyclic collector, `weakref` and `tracemalloc` work → `python/runtime/memory-management-and-garbage-collection.md`; CPU time → `python/best-practices/performance.md`; `__slots__` mechanics → `python/metaprogramming/descriptors-and-attribute-lookup.md`; streaming files → `python/best-practices/text-files-and-data-formats.md`.

## Scope
Practices `PY-M1` to `PY-M13`; all except `PY-M6` and `PY-M13`, which rest on the documentation, were measured in CPython 3.15.2 on both builds on 2026-12-01; the script and both outputs are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.7 ✅[^lab]. Sizes come from `tracemalloc`, which counts the memory blocks Python allocates, and are per object after subtracting the list that holds the objects; `sys.getsizeof()` is used only where a row says so, and object lifetimes are checked with `weakref` and `gc`. Memory measurements do not depend on machine load. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Peak memory | The most memory a piece of code held at any moment while it ran | The highest water mark on a harbour wall, not the level now |
| `__slots__` | A class declaration of its fields, so instances get fixed slots instead of a dictionary | A pre-printed form with labelled boxes instead of a blank notebook |
| Buffer protocol | The way objects such as `bytes`, `bytearray` and `array` expose their raw memory | Lending someone your filing cabinet's key instead of photocopying the files |
| Reference cycle | Objects that refer to each other, so their reference counts never drop to zero by themselves | Two people each holding the other's coat: neither can leave the cloakroom |
| Weak reference | A reference that does not keep its target alive | A forwarding address that stops working once the person moves out |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-M1` | `sum([f(x) for x in big])`; building a list only to iterate it once | Pass a generator expression, or iterate a generator | large data | Peak 40.45 MB for the list version against 0.00 MB for the generator, at 1,000,000 items (61.02 MB on the free-threaded build) ✅[^lab] |
| `PY-M2` | Hundreds of thousands of small instances of a plain class or dataclass | `__slots__`, or `@dataclass(slots=True)` | large data | `__slots__` removes the per-instance `__dict__` ✅[^datamodel]; 48 bytes per instance instead of 88 (48.1 and 88.1 on the free-threaded build); a `NamedTuple` took 72, a tuple 64, a dict 184 ✅[^lab] |
| `PY-M3` | A list of millions of numbers | `array.array` with a fixed type code, or `bytes` / `bytearray` for values 0–255 | large data | `array` stores basic values compactly ✅[^array]; a million integers: 40.4 MB as a list (56.4 MB free-threaded), 8.2 MB as `array('q')`, 1.0 MB as `bytes` ✅[^lab] |
| `PY-M4` | `data[offset:offset + n]` on large `bytes` in a parser or protocol loop | Slice a `memoryview(data)`; copy out only what must outlive the buffer | large data | A memoryview reads the data without copying ✅[^stdtypes]; a 40 MB `bytes` slice copied 40.0 MB, the view cost 0.4 kilobytes (kB) but kept the 50 MB buffer alive ✅[^lab] |
| `PY-M5` | `@functools.cache` or `@lru_cache(maxsize=None)` on an instance method | `@functools.cached_property` for argument-less methods; a bounded `lru_cache(maxsize=N)` only where keeping up to N instances alive is acceptable; or a cache owned by the instance | always | The FAQ: `lru_cache` keeps instances alive until they age out of the cache, `cached_property` does not reference the instance ✅[^faq-programming]; with `maxsize=None` the lab's instance survived `del`, with `cached_property` it was freed ✅[^lab] |
| `PY-M6` | `@lru_cache(maxsize=None)` or a module-level dict cache keyed by unbounded input | Give such a cache a bound (`maxsize=N`); for caches of objects, a `weakref.WeakValueDictionary` | always | With `maxsize=None` the cache grows without bound ✅[^functools]; weak mappings do not keep their values alive ✅[^weakref] |
| `PY-M7` | Child objects holding a strong reference to their parent (trees, observers, caches of owners) | Hold the back-reference with `weakref.ref`, so the structure is freed as soon as it is unreachable | large data | With a strong back-reference the root survived `del` until `gc.collect()`; with a weak one it was freed at once ✅[^lab] |
| `PY-M8` | Guessing which code leaks | `tracemalloc` snapshots before and after, then `compare_to(…, "lineno")` | always | The comparison API ✅[^tracemalloc]; the top entry named the leaking line, +3.08 MB in 20,001 blocks ✅[^lab] |
| `PY-M9` | `sys.getsizeof(container)` used as the container's memory | Measure with `tracemalloc`, or add up the contents; `getsizeof` counts only the object itself | always | `getsizeof` excludes referenced objects ✅[^sys]; a list of 1,000 strings: 8,856 bytes by `getsizeof`, 64,856 with its strings ✅[^lab] |
| `PY-M10` | Millions of repeated short strings kept in memory (parsed tokens, column values, keys) | `sys.intern()` them, or map them to a small set of shared objects | large data | Interning stores one copy per distinct string ✅[^sys]; one million tokens of four distinct words took 54.2 MB from `split()` and 8.4 MB interned (70.2 MB against 8.4 MB free-threaded) ✅[^lab] |
| `PY-M11` | `vars(obj)` or `obj.__dict__` read on many live instances; attribute order "optimized" for memory | Avoid reading `__dict__` on large populations; do not reorder attribute assignments for memory | no gain | Instances of one class can share their keys (PEP 412) ✅[^pep412]; 96 bytes per instance whether attributes were set in `__init__`, later or in varying order; 160 bytes after `vars(o)` ✅[^lab] |
| `PY-M12` | Moving a memory-heavy service to the free-threaded build | Re-measure: plan for more memory | free-threaded | The free-threaded build typically uses more memory ✅[^free-threading]; `int`, `float` and `str` objects reported 16 bytes more each, and a million-integer list took 56.4 MB instead of 40.4 MB ✅[^lab] |
| `PY-M13` | A pre-fork server that loads its code and data, then forks workers | `gc.disable()` early in the parent, `gc.freeze()` right before `fork()`, `gc.enable()` early in each child | large data | The `gc` docs give these three steps to keep memory pages shared after `fork()` ✅[^gc]; documentation only, not run in the lab |

## Lookup notes
### `PY-M1` Stream instead of materializing
**Prefer:** `total = sum(price(x) for x in rows)` · `with open(path, encoding="utf-8") as f:` then `for line in f:`
**Avoid:** `total = sum([price(x) for x in rows])` · `lines = f.readlines()` for a large file
**Why:** the brackets build every item before `sum` sees the first one: the peak was 40.45 MB for a million squares on the default build and 61.02 MB on the free-threaded build, against effectively nothing for the generator ✅[^lab]. Generators are one-pass (`python/best-practices/functions-and-api-design.md`).

### `PY-M2` `__slots__` for many small objects
**Prefer:** `class Point: __slots__ = ("x", "y")`, or the dataclass form:
```python
@dataclass(slots=True)
class Point:
    x: int
    y: int
```
**Avoid:** a plain class when 100,000+ instances live at once
**Why:** a slotted instance has no `__dict__`, unless `'__dict__'` is listed in `__slots__` or a parent class without `__slots__` provides one; a subclass gets a `__dict__` back unless it defines `__slots__` too ✅[^datamodel]. The slotted instance took 48 bytes against 88 for a plain class or dataclass (48.1 against 88.1 on the free-threaded build) ✅[^lab].
**Exceptions:** slotted instances cannot take new attributes, and `__weakref__` must be listed in `__slots__` if weak references are needed ✅[^datamodel]. For a few hundred objects the saving is irrelevant.

### `PY-M3` Compact numeric storage
**Prefer:** `array.array("q", values)` · `bytearray(size)` · `bytes(values)` for values 0–255
**Avoid:** `list(range(10_000, 1_010_000))` kept in memory
**Why:** a list holds a pointer per item plus a separate integer object; an array stores the raw values ✅[^array]. A million integers: 40.4 MB as a list, 8.2 MB as `array('q')` ✅[^lab]. The values were all above 1,024 on purpose: CPython 3.15 shares one object per small integer, and in the lab `int("1024")` returned the shared object while `int("1025")` built a new one, on both builds ✅[^lab]; shared values would hide the cost.

### `PY-M4` `memoryview` for slices of large buffers
**Prefer:** `view = memoryview(packet); header, body = view[:16], view[16:]`
**Avoid:** `packet[16:]` repeatedly on a large `bytes`
**Why:** a memoryview reads the underlying buffer without copying it ✅[^stdtypes]; the `bytes` slice copied 40.0 MB, the view cost 0.4 kB ✅[^lab]. The other side: a view keeps the whole buffer alive. After `del blob` the 10-byte view still held all 50,000,000 bytes, so copy small results out with `bytes(view)` before keeping them ✅[^lab]. `str` and `bytes` slices are copies, so slicing a large string does not pin it.

### `PY-M5` No unbounded `lru_cache` on instance methods
**Prefer:** `@functools.cached_property` above `def total(self):` · a dictionary attribute on the instance for methods with arguments
**Avoid:** `@functools.cache` or `@functools.lru_cache(maxsize=None)` above `def total(self):`
**Why:** the method's cache lives on the class and holds `self` as part of every key; the FAQ says it keeps instances alive until they age out or the cache is cleared, while `cached_property` stores the value on the instance and holds no reference to it ✅[^faq-programming]. In the lab, with `maxsize=None`, the instance stayed alive after `del`, and `cache_info()` still showed it in the cache ✅[^lab].
**Exceptions:** a bounded `@lru_cache(maxsize=N)` on a method with arguments is the FAQ's own example; it keeps at most N entries, and the instances in them, alive until they age out ✅[^faq-programming]. Use it when that retention is acceptable.

### `PY-M6` Bound caches of open-ended input
**Prefer:** `@lru_cache(maxsize=4096)` · `cache = weakref.WeakValueDictionary()` for "reuse the object while someone still uses it"
**Avoid:** `@lru_cache(maxsize=None)` or `@cache` on functions called with unbounded input (user ids, file paths, request texts)
**Why:** an unbounded cache grows without limit ✅[^functools]; a weak-value mapping drops an entry as soon as nothing else uses the object ✅[^weakref]. `functools.cache` is `lru_cache(maxsize=None)` ✅[^functools]: right for small fixed domains, wrong for open-ended ones.

### `PY-M7` Weak back-references
**Prefer:** `self.parent = weakref.ref(parent)` and `self.parent()` to read it
**Avoid:** `self.parent = parent` in long-lived trees or observer lists
**Why:** parent and child pointing at each other form a cycle that reference counting cannot free; it waits for the cyclic collector. With the collector paused, the strong version stayed alive after `del` until `gc.collect()` found 4 objects; the weak version was freed at once ✅[^lab]. Mechanism: `python/runtime/memory-management-and-garbage-collection.md`.

### `PY-M8` Find growth with `tracemalloc`
**Prefer:** `tracemalloc.start()`; `s1 = tracemalloc.take_snapshot()`; run the suspect code; `s2.compare_to(s1, "lineno")[:10]`
**Avoid:** reading the process size from the operating system and guessing
**Why:** comparing snapshots attributes the growth to source lines ✅[^tracemalloc]: the lab's top entry was `probe_memory.py:99`, the leaking `handle()` line, with +3.08 MB in 20,001 blocks ✅[^lab]. Tool options: `python/tooling/testing-debugging-and-profiling.md`.

### `PY-M9` `getsizeof` is shallow
**Prefer:** `tracemalloc` for "how much does this structure cost"; `sys.getsizeof` only for one object's own size
**Avoid:** `sys.getsizeof(cache)` as the size of a cache
**Why:** only the memory directly attributed to the object is counted ✅[^sys]: 8,856 bytes for a list of 1,000 strings that, with its strings, takes 64,856 ✅[^lab].

### `PY-M10` Intern repeated strings
**Prefer:** `tokens = [sys.intern(t) for t in line.split()]` when a few distinct values repeat millions of times
**Avoid:** keeping millions of equal but separate string objects
**Why:** `split()` creates a new string object for every token, even for equal words; interning keeps one object per distinct string ✅[^sys]. One million tokens of four words: 54.2 MB as split, 8.4 MB interned, which is just the list's own pointers ✅[^lab].
**Exceptions:** strings that are mostly distinct gain nothing. On the default build interned strings are not immortal: they are freed once nothing refers to them ✅[^sys]. On the free-threaded build every string interned with `sys.intern()` is immortal and never freed ✅[^free-threading], so intern only a small, bounded vocabulary there.

### `PY-M11` Instance dictionaries: what costs and what does not
**Prefer:** setting attributes wherever it is clearest
**Avoid:** `vars(obj)` or `obj.__dict__` inside loops over large populations of live objects
**Why:** instances of one class share their attribute keys (PEP 412) ✅[^pep412]. In 3.15 the lab measured 96 bytes per instance with three attributes set in `__init__`, added after creation, or added in varying order, so reordering assignments gains nothing; reading `vars(o)` raised each instance to 160 bytes ✅[^lab]. Serialize with `dataclasses.asdict()` or explicit fields instead of `__dict__` when many objects stay alive.

### `PY-M12` The free-threaded build uses more memory
**Prefer:** measuring memory again before moving a service to `python3.15t`
**Avoid:** reusing the default build's memory limits unchanged
**Why:** the free-threaded build typically uses more memory, by design ✅[^free-threading]. In the lab its `int`, `float`, `str` and plain `object()` instances reported 16 bytes more each (`sys.getsizeof(10**6)`: 44 against 28; `object()`: 32 against 16), a million-integer list took 56.4 MB instead of 40.4 MB, and a list comprehension of a million squares peaked at 61.02 MB instead of 40.45 MB ✅[^lab]. Empty tuples, lists and dicts reported the same `getsizeof` on both builds (48, 56 and 64 bytes), and the per-instance sizes of `PY-M2` differed by at most 0.1 byte (88.0 against 88.1 for a plain class) ✅[^lab]. The same probe on Linux x86-64, in a container with both builds of 3.15.2, printed the same numbers as on macOS arm64 ✅[^lab-ft-linux]. So did the python.org builds natively on Windows 11 x64, in two runs each ✅[^lab-win-native].

### `PY-M13` `gc.freeze()` before forking
**Prefer:** `gc.disable()` at the start of the parent; load code and data; `gc.freeze()` right before forking; `gc.enable()` first thing in each child
**Avoid:** forking a large parent and letting each child's collector touch the inherited objects
**Why:** the collector writes to every object it examines, which makes the operating system copy the shared memory page into each child; `gc.freeze()` moves the existing objects out of the collector's view to keep the pages shared. The docs pair it with `gc.disable()` early in the parent, so that collections do not leave freed holes in pages before the fork, and `gc.enable()` early in each child ✅[^gc]. This applies wherever a process will `fork()` without `exec()` ✅[^gc]: pre-fork servers that call `os.fork()` themselves, or `multiprocessing` with the `fork` start method; `forkserver` is the POSIX default since 3.14 and `spawn` the macOS default (`python/concurrency/threads-processes-and-the-gil.md`). Documentation only: not measured in this lab.

## Takeaways
- Pass generator expressions to `sum()`, `any()` and friends, and iterate files instead of reading them whole. [rule-candidate]
- Use `@dataclass(slots=True)` for classes with very many instances.
- Never put `cache` or an unbounded `lru_cache` on an instance method; a bounded one keeps up to `maxsize` instances alive. [rule-candidate]
- Bound every cache whose keys come from open-ended input, with `maxsize` or a weak-value mapping; `@cache` fits only small, fixed domains. [rule-candidate]
- Measure memory with `tracemalloc` snapshots; never read `sys.getsizeof` of a container as its total size.
- Re-measure memory before adopting the free-threaded build.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: CPython 3.15.2, `python3.15 -I` and `python3.15t -I`, macOS 26.1 arm64 (Apple M2), 2026-12-01; script `probe_memory.py` and both outputs in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.7. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Lab on Linux x86-64: CPython 3.15.2, the default build of the `python:3.15.2-slim` image (linux/amd64) and a free-threaded `python3.15t` built from source in the same image, `-I`, Docker Desktop on Windows 11 x64 (Intel Core i7-10750H), 2026-12-02, two runs; `probe_memory.py` printed every line of the macOS outputs apart from the version line (`python/best-practices/python-best-practices-lab-deep-dive.md` §2.2, §4.7). Rank 1 (primary measurement). Backs: Lookup notes `PY-M12`. [^lab-ft-linux]
- Lab on Windows 11 x64, native: CPython 3.15.2 from python.org, the default build (`python` NuGet package) and the free-threaded build (`python-freethreaded` NuGet package, `python3.15t.exe`), `-I`, Intel Core i7-10750H, Smart App Control off, 2026-12-02, two runs; `probe_memory.py` printed every line of the macOS outputs apart from the version line and the script path in `PY-M8` (`python/best-practices/python-best-practices-lab-deep-dive.md` §4.7, §4.12). Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Lookup notes `PY-M12`. [^lab-win-native]
- [3. Data model](https://docs.python.org/3/reference/datamodel.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M2` (`__slots__`). [^datamodel]
- [array — Efficient arrays of numeric values](https://docs.python.org/3/library/array.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M3`. [^array]
- [Built-in Types](https://docs.python.org/3/library/stdtypes.html#memory-views) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M4`. [^stdtypes]
- [Programming FAQ](https://docs.python.org/3/faq/programming.html#how-do-i-cache-method-calls) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M5`. [^faq-programming]
- [functools — Higher-order functions and operations on callable objects](https://docs.python.org/3/library/functools.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M6`. [^functools]
- [weakref — Weak references](https://docs.python.org/3/library/weakref.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M6`. [^weakref]
- [tracemalloc — Trace memory allocations](https://docs.python.org/3/library/tracemalloc.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M8`. [^tracemalloc]
- [sys — System-specific parameters and functions](https://docs.python.org/3/library/sys.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M9` (`getsizeof`), `PY-M10` (`intern`); Lookup notes `PY-M10`. [^sys]
- [PEP 412 – Key-Sharing Dictionary](https://peps.python.org/pep-0412/) — Mark Shannon, 2012. Rank 1. Backs: Catalog `PY-M11`. [^pep412]
- [Python support for free threading](https://docs.python.org/3/howto/free-threading-python.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M12`; Lookup notes `PY-M10` (immortal interned strings). [^free-threading]
- [gc — Garbage Collector interface](https://docs.python.org/3/library/gc.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-M13` (`freeze`); Lookup notes `PY-M13`. [^gc]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the script and both outputs behind every row (§4.7).
- `python/runtime/memory-management-and-garbage-collection.md` — reference counting, cycles, weak references and `tracemalloc` explained.
- `python/best-practices/performance.md` — the CPU side of the same choices.
- `python/tooling/testing-debugging-and-profiling.md` — `tracemalloc` and the other measuring tools.
