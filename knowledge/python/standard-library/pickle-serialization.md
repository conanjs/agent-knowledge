---
schema: knowledge-doc/v1
type: concept
topic: python/standard-library
status: verified
applies-to: ["CPython 3.12 and 3.13 (run: 3.12.7, 3.13.0, Ubuntu 3.12.3)", "CPython 3.14 and 3.15 (from the docs, not run)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [python/standard-library/network-clients-and-pickle-deep-dive.md]
tags: [python, pickle, serialization, pickle-protocol, reduce, getstate, setstate, copyreg, out-of-band-buffers, deserialization, security]
ranked-sources: true
---

# Pickle: protocols, __reduce__ and safe use

## Summary
**TL;DR:** `pickle` turns Python objects into a stream of instructions that rebuild them; functions and classes are stored by name, shared and cyclic references survive, and a class controls its stored form with `__getstate__`/`__setstate__` or `__reduce__` ✅[^pickle] ✅[^lab]. The default protocol is 4 up to 3.13 and 5 from 3.14 ✅[^pickle] ✅[^wn314] ✅[^lab]. Loading a pickle can run any callable the stream names, so never unpickle untrusted data ✅[^pickle] ✅[^lab].
**Use this when:** you cache or send Python objects, see `cannot pickle` or `Can't get local object`, need to customise how a class pickles, or read a pickle that came from somewhere else.
**Not this doc:** probe-by-probe output and the interpreter differences → `python/standard-library/network-clients-and-pickle-deep-dive.md`; `json` and other formats → `python/standard-library/standard-library-tour.md`.

## Problem
- Pickles that load in one place fail in another because the class or function they name moved or is a lambda ✅[^pickle] ✅[^lab].
- Objects that hold sockets or open files cannot be pickled: `TypeError: cannot pickle 'socket' object` ✅[^lab].
- A pickle received from a network peer or an upload ran code during `pickle.loads()` in the lab ✅[^lab].
- From 3.14 `pickle.dumps()` writes protocol 5 by default, which Pythons before 3.8 cannot read ✅[^pickle] ✅[^wn314].

## Mental model
**Analogy:** a pickle is a recipe card, not a photograph. It says "import `__main__.Temp`, call it with `(21.5,)`", and the reader follows the card. A card from a stranger can say "import `os.system` and call it".

**Artifact** (P04 and P05 ✅[^lab]):
```python
class Temp:
    def __init__(self, celsius):
        self.celsius = celsius
    def __reduce__(self):
        return (Temp, (self.celsius,))      # "call Temp(21.5)" on load

class Payload:
    def __reduce__(self):
        return (print, ("printed by pickle.loads",))

pickle.loads(pickle.dumps(Temp(21.5))).celsius   # 21.5
pickle.loads(pickle.dumps(Payload()))            # prints the line: code ran on load
```

## How it works
1. **Protocols.** 0 is the original text protocol, 3 added `bytes` (3.0), 4 large objects and more kinds of objects (3.4), 5 out-of-band data (3.8) ✅[^pickle]. `DEFAULT_PROTOCOL` was 4 and `HIGHEST_PROTOCOL` 5 on all three interpreters run, and a protocol 2+ pickle starts with `\x80` and the protocol number ✅[^lab]. 3.14 makes 5 the default ✅[^wn314] (not run on 3.14).
2. **By name.** Functions and classes are pickled by fully qualified name, so the defining module must be importable when loading, and lambdas fail ✅[^pickle]. The lab's `top_level` function pickled to just `'__main__'` and `'top_level'` plus `STACK_GLOBAL`; a lambda raised `AttributeError: Can't get local object ...` (3.12.7, 3.13.0) or `Can't pickle local object ...` (Ubuntu 3.12.3) ✅[^lab]. A nested class `Outer.Inner` and a bound method pickled ✅[^lab].
3. **References.** The memo keeps shared and recursive objects as references ✅[^pickle]: a list holding the same list twice came back as one object, and a self-containing list kept its cycle ✅[^lab].
4. **State.** By default an instance stores its `__dict__`; `object.__getstate__()` exists since 3.11 ✅[^pickle] and returned `{'x': 1, 'y': 2}` for a dataclass ✅[^lab]. Override `__getstate__()` to leave out what cannot be pickled and `__setstate__()` to rebuild it: the lab's `Conn` dropped its socket and opened a new one on load ✅[^pickle] ✅[^lab].
5. **`__reduce__`.** Returns a callable and its argument tuple, plus up to four optional items (state, list items, dict items, a state setter) ✅[^pickle]. For a class you cannot edit, `copyreg.pickle(cls, reducer)` registers one ✅[^lab].
6. **Safety.** The docs state that `pickle` is not secure and that malicious data can execute arbitrary code during unpickling ✅[^pickle]. Overriding `Unpickler.find_class()` to allow only named globals blocked `builtins.print` (`UnpicklingError: global 'builtins.print' is forbidden`) and still loaded plain data ✅[^pickle] ✅[^lab].
7. **Out-of-band buffers.** With protocol 5 and `buffer_callback`, large buffers stay outside the pickle; pass them back with `loads(..., buffers=...)` ✅[^pickle]. A 1,000,000-byte buffer left a 4-byte pickle; loading it without `buffers` raised `UnpicklingError` ✅[^lab].
8. **Newer versions.** 3.14 adds exception notes that locate the failing part of an object ✅[^wn314]; 3.15 adds "support for pickling private methods and nested classes" ✅[^wn315] (both not run on 3.14/3.15). Since `Outer.Inner` already pickled on 3.12 and 3.13 ✅[^lab], the 3.15 entry is about private, name-mangled (`__name`) methods and classes (Edge cases). (Corrected on 2026-12-04: this step said "3.15 can pickle private methods and nested classes", which contradicted step 2.)

## Worked example
Sending a job object between processes that share the code, on 3.13.0 (steps from P09, P04 and P05 ✅[^lab]):

1. `pickle.dumps(job)` fails with `TypeError: cannot pickle 'socket' object` because `job` holds a socket (P09).
2. Add `__getstate__()` that copies `__dict__` without `handle`, and `__setstate__()` that restores the dict and opens a new handle: the round trip gives back `dsn == 'db://x'` and a fresh `socket`.
3. The receiving side only accepts pickles from the trusted sender; anything from outside goes through a `find_class()` allow-list, which rejected the `print` payload.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Lambda or a function defined inside a function | `AttributeError` (`Can't get local object` on 3.12.7 and 3.13.0, `Can't pickle local object` on Ubuntu 3.12.3) | Pickled by name, and the name is local ✅[^pickle] ✅[^lab] |
| Open file, socket, generator | `TypeError: cannot pickle ...` | No pickled form ✅[^lab] |
| Class renamed or moved after pickling | Loading looks up the stored module and name | Pickled by name ✅[^pickle] |
| Pickle read by Python before 3.8 | Protocol 5 (3.14 default) is incompatible | ✅[^pickle] |
| `pickle.loads()` on a protocol 5 pickle with out-of-band data and no `buffers` | `UnpicklingError` | ✅[^lab] |
| Private (`__name`) method or nested class | Supported from 3.15 (not run on 3.15); an ordinary nested class such as `Outer.Inner` already pickled on 3.12 and 3.13 | The change comes from gh-77188, "Objects referencing private-mangled names do not roundtrip properly under pickling" ✅[^wn315] ✅[^lab] ✅[^gh77188] |
| Error deep inside an object | 3.12/3.13 name only the lambda (`Box.__init__.<locals>.<lambda>`); 3.14 adds notes (not run on 3.14) | ✅[^lab] ✅[^wn314] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `pickle` | Almost any Python object, references and cycles kept ✅[^pickle] ✅[^lab] | Python-only, not human-readable, unsafe to load from untrusted sources ✅[^pickle] |
| `json` | Readable, interoperable; loading untrusted JSON does not by itself run code ✅[^pickle] | Only basic types |
| `marshal` | Used for `.pyc` files | Not portable across versions, no user-defined classes; the docs prefer `pickle` ✅[^pickle] |

## Takeaways
- Never `pickle.loads()` data from users, networks or files you did not write; use JSON or a `find_class()` allow-list. [rule-candidate]
- Pass an explicit `protocol=` when other Python versions must read the pickle. [rule-candidate]
- Keep pickled classes and functions at module level and do not rename them while old pickles exist.
- Drop unpicklable resources in `__getstate__()` and rebuild them in `__setstate__()`.

## Verification status
- Verified: 53 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/net-pickle-2026-12-04/` — `probe_pickle.py` P00 to P09, two runs on 2026-12-04 on CPython 3.12.7 and 3.13.0 (Windows 11 x64) and Ubuntu 24.04's 3.12.3 (WSL), `-I`; raw outputs in `out/`. Rank 1 (primary measurement). Backs: Summary, Problem, Mental model, How it works, Worked example, Edge cases, Trade-offs. [^lab]
- [`pickle` — Python object serialization](https://docs.python.org/3/library/pickle.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: protocols, defaults, pickling by name, memo, `__reduce__`, state methods, security warning, `find_class`, out-of-band buffers, comparison with `json` and `marshal`. [^pickle]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: default protocol 5; exception notes. [^wn314]
- [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026, retrieved 2026-12-04. Rank 1. Backs: private methods and nested classes. [^wn315]
- [Objects referencing private-mangled names do not roundtrip properly under pickling (gh-77188)](https://github.com/python/cpython/issues/77188) — CPython issue tracker, 2018, read 2026-12-04. Rank 6. Backs: Edge cases, what the 3.15 pickle entry is about. [^gh77188]
- `python/standard-library/network-clients-and-pickle-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a source of facts).

## Related
- `python/standard-library/network-clients-and-pickle-deep-dive.md` — every probe with its raw output.
- `python/standard-library/sockets-and-network-clients.md` — the connections pickles often travel over.
- `python/standard-library/standard-library-tour.md` — `json` and the other data formats.
