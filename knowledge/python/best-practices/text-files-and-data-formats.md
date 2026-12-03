---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 (python3.15), macOS 26.1 arm64 (APFS), lab of 2026-12-01", "python:3.15.2-slim container re-run of 2026-12-02 for PY-T5 and PY-T11", "CPython 3.15.2 (python.org builds) natively on Windows 11 x64, 2026-12-02, for PY-T5 on Windows", "Python 3.15 documentation and PEP 686 as served on 2026-12-01 and 2026-12-02"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [python, best-practices, text, encoding, utf-8, pep-686, encodingwarning, unicode, csv, streaming, atomic-write, os-replace, tomllib, json, decimal, datetime, struct, casefold, normalization, resourcewarning, shutil]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: text, files and data formats

## Summary
**TL;DR:** Thirteen practices for reading and writing text and data correctly: name the encoding, decode at the edge and keep `str` inside, open CSV (comma-separated values) files with `newline=''`, stream large files, replace files atomically, read TOML (Tom's Obvious, Minimal Language) in binary mode, choose JSON (JavaScript Object Notation) options on purpose, build `Decimal` from strings, keep datetimes aware, give `struct` an explicit byte order, compare user text after `casefold()` and normalization, close every file with `with`, and copy with `shutil`. In the lab a reader caught 325 half-written files in 370 reads while a writer overwrote the file in place, and none in 81 reads when the writer used `os.replace` ✅[^lab].
**Use this when:** code reads or writes files, CSV, JSON, TOML or binary records, handles money or timestamps, or compares text typed by people.
**Not this doc:** how `open()`, `with`, `pathlib` and file modes work → `python/errors-and-resources/context-managers-and-file-io.md`; Unicode, `str` and `bytes` in depth → `python/data-structures/strings-bytes-and-formatting.md`; time zones and clocks → `python/standard-library/dates-and-times.md`; floating point → `floating-point/`; the `json` and `csv` gotchas of the standard-library tour → `python/standard-library/standard-library-tour.md`; untrusted files and archives → `python/best-practices/security.md`.

## Scope
Practices `PY-T1` to `PY-T13`, run in CPython 3.15.2 on 2026-12-01 on APFS (Apple File System, the macOS file system); the script and its full output are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.9 ✅[^lab]. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Encoding | The rule that turns text into bytes and back, such as UTF-8 (Unicode Transformation Format, 8-bit) | The alphabet a telegram is spelled in |
| Mojibake | Garbled text from decoding bytes with the wrong encoding (`cafÃ©` for `café`) | Reading a French letter as if it were Dutch |
| Atomic replace | Swapping a file for a fully written new version in one step, so readers see the old or the new, never half | Hanging the new timetable over the old one in one move, instead of rewriting it line by line on the wall |
| Aware datetime | A `datetime` that carries a time zone, so it names one moment | "14:00 in Berlin" rather than "14:00" |
| Casefolding | Lowercasing made for comparison, which also maps `ß` to `ss` | Filing names without regard to capitals or the `ß`/`ss` spelling, so `Straße` and `STRASSE` land in the same drawer |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-T1` | `open(path)` with no `encoding` in code that also runs on Python 3.14 or older, or reads files produced elsewhere | Pass `encoding="utf-8"` (or the file's real encoding); run tests with `-X warn_default_encoding` | min version 3.15 | UTF-8 mode is the default from 3.15 ✅[^pep686]; the option emits `EncodingWarning` for implicit encodings ✅[^io]; in 3.15 `open()` used UTF-8, and the option still warned ✅[^lab] |
| `PY-T2` | `bytes` passed deep into the program; text decoded in several places with guessed codecs | Decode once where data enters, work in `str`, encode once where it leaves | always | The Unicode HOWTO's rule ✅[^unicode-howto]; UTF-8 bytes decoded as Latin-1 gave `cafÃ©` with no error ✅[^lab] |
| `PY-T3` | `open("data.csv")` passed to `csv.reader` or `csv.writer` | `open(path, newline="", encoding="utf-8")` | always | Without `newline=''`, newlines inside quoted fields are misread ✅[^csv]; a field's `\r\n` came back as `\n` ✅[^lab] |
| `PY-T4` | `f.read()`, `f.readlines()` or `read().splitlines()` on large files | `for line in f:` or fixed-size `f.read(n)` chunks | large data | Peak 71.3 MB for `read().splitlines()` on a 23.5 MB file, 0.1 MB when iterating ✅[^lab] |
| `PY-T5` | `open(path, "w").write(data)` on a file that other processes read | Write a temporary file in the same folder, `flush()` and `os.fsync()`, then `os.replace(tmp, path)`, so readers see the old file or the new one, never a mix | always | `os.replace` is atomic on POSIX (Portable Operating System Interface) systems ✅[^os]; 325 torn reads in 370 while overwriting in place, 0 in 81 with `os.replace` ✅[^lab] |
| `PY-T6` | `tomllib.load(open(path))` | `with open(path, "rb") as f: tomllib.load(f)` | always | `tomllib` reads a binary file object ✅[^tomllib]; text mode raised `TypeError: File must be opened in binary mode` ✅[^lab] |
| `PY-T7` | `json.dumps(data)` for files people read; NaN (not-a-number) values sent to other systems | `ensure_ascii=False` (with a UTF-8 file) for readable output; `allow_nan=False` for strict JSON; `sort_keys=True, indent=2` for stable diffs | always | Both options per the docs ✅[^json]; default output escaped `ë` as `\u00eb` and wrote `NaN`, which strict JSON forbids; `allow_nan=False` raised `ValueError` ✅[^lab] |
| `PY-T8` | `Decimal(0.1)`; money held in floats; `round(x, 2)` on prices | `Decimal("0.10")` from strings; `quantize()` with an explicit rounding mode | always | A float converts to `Decimal` exactly, error included ✅[^decimal]; `Decimal(0.1)` showed 55 digits; `round(2.675, 2)` gave 2.67, `Decimal("2.675").quantize(…)` 2.68 ✅[^lab] |
| `PY-T9` | `datetime.utcnow()`, `datetime.now()` stored as timestamps | `datetime.now(UTC)` and aware values everywhere; convert to local time only for display | always | `utcnow()` is deprecated since 3.12 ✅[^datetime]; it warned in the lab, and comparing naive with aware raised `TypeError` ✅[^lab] |
| `PY-T10` | `struct.pack("ih", …)` for files or network messages | An explicit byte order: `"<ih"` (little-endian) or `">ih"` / `"!ih"` (network order) | always | Native mode uses the C compiler's sizes and alignment ✅[^struct]; `calcsize('@bi')` was 8, `calcsize('<bi')` 5 ✅[^lab] |
| `PY-T11` | `a.lower() == b.lower()` on names, e-mail domains or search terms typed by people | `unicodedata.normalize("NFD", unicodedata.normalize("NFD", s).casefold())` on both sides, the Unicode HOWTO's recipe; never on the part of an e-mail address before `@` | always | `casefold` is more aggressive than `lower` (`ß` matches `ss`) ✅[^stdtypes], and can return a non-normalized string, so the HOWTO normalizes again ✅[^unicode-howto]; `lower()` failed and `casefold()` matched `Straße`/`STRASSE`; the NFC (composed) and NFD (decomposed) forms of `é` were unequal until normalized ✅[^lab]; the local part of a mailbox must be treated as case-sensitive ✅[^rfc5321] |
| `PY-T12` | `data = open(path).read()` with no `with` | `with open(path, encoding="utf-8") as f:` or `Path.read_text(encoding=...)`; run tests with `-X dev` | always | Development mode shows `ResourceWarning` ✅[^devmode]; the unclosed file warned only under `-X dev` ✅[^lab] |
| `PY-T13` | Copying files by reading them into memory and writing them back | `shutil.copyfile`, `copy2` or `copyfileobj` | large data | Since 3.8 `copyfile`, `copy` and `copy2` may use efficient, platform-specific copy operations, and `copyfileobj` reads in chunks ✅[^shutil]; documentation only, not timed in the lab |

## Lookup notes
### `PY-T1` Name the encoding
**Prefer:** `open(path, encoding="utf-8")` · `Path(path).read_text(encoding="utf-8")` · `-X warn_default_encoding` in the test command
**Avoid:** `open(path)` in libraries that support Python before 3.15
**Why:** PEP 686 makes UTF-8 mode the default from 3.15 ✅[^pep686], so on 3.15 `open()` picked `utf-8` in the lab; older versions use the locale's encoding, which is not UTF-8 on every system. `-X warn_default_encoding` (or `PYTHONWARNDEFAULTENCODING`) emits `EncodingWarning` for each call that relies on the default ✅[^io], and still did on 3.15 ✅[^lab], which makes it a cheap way to find every such call before supporting older versions.

### `PY-T2` Decode at the edge
**Prefer:** `text = raw.decode("utf-8")` once in the input layer; functions that take and return `str`
**Avoid:** functions that accept both `str` and `bytes`; `errors="ignore"`
**Why:** the Unicode HOWTO recommends decoding input as soon as possible and encoding output only at the end ✅[^unicode-howto]. A wrong codec fails silently: `b'caf\xc3\xa9'.decode("latin-1")` returned `cafÃ©` ✅[^lab]. Encodings and error handlers: `python/data-structures/strings-bytes-and-formatting.md`.

### `PY-T3` CSV needs `newline=''`
**Prefer:** `with open(path, newline="", encoding="utf-8") as f: rows = list(csv.reader(f))`
**Avoid:** `open(path)` handed to `csv`
**Why:** the `csv` module handles line endings itself; when the file object translates them first, newlines inside quoted fields are not interpreted correctly ✅[^csv]. The lab's field `"line one\r\nline two"` came back as `"line one\nline two"` without the flag ✅[^lab].

### `PY-T4` Stream large files
**Prefer:** `for line in f:` · `while chunk := f.read(1 << 20):`
**Avoid:** `f.read().splitlines()` · `f.readlines()` on files whose size you do not control
**Why:** reading whole files holds the file and its split copy in memory: a 23.5 MB log peaked at 71.3 MB, against 0.1 MB when iterating ✅[^lab]. General streaming advice: `python/best-practices/memory.md`.

### `PY-T5` Replace files atomically
**Prefer:**
```python
fd, tmp = tempfile.mkstemp(dir=target.parent)
with os.fdopen(fd, "w", encoding="utf-8") as f: f.write(data); f.flush(); os.fsync(f.fileno())
os.replace(tmp, target)
```
**Avoid:** `open(target, "w").write(data)` for a file other processes read
**Why:** opening with `"w"` empties the file first, so a reader can see an empty or half-written file; `os.replace` renames the finished file over the old one, which is atomic on POSIX systems ✅[^os]. A reader thread saw 325 torn files in 370 reads during in-place overwrites, and 0 in 81 with `os.replace` ✅[^lab]. The temporary file must be in the same folder (the same file system): across file systems `os.replace` may fail ✅[^os], and in the container it raised `OSError: [Errno 18] Invalid cross-device link` and left the target unchanged ✅[^rerun]. `fsync` makes the new content durable before the switch.
**Exceptions:** `mkstemp` creates the file readable and writable only by its creator ✅[^tempfile], so the replaced file loses the old one's permission bits unless you copy them first with `shutil.copymode(target, tmp)` ✅[^shutil]. The lab checked what concurrent readers see, not what survives a power cut. **On Windows** `os.replace` fails with `PermissionError [WinError 5]` while any other handle has the target open, because it calls `MoveFileExW` with `MOVEFILE_REPLACE_EXISTING` ✅[^posixmodule]. Natively on Windows 11, with a reader thread re-reading the file, 19 of 19 replacements failed in one run and 1 of 50 in another, and once the reader itself got `PermissionError [Errno 13]` opening the file; no read was torn ✅[^lab-win-native]. There, retry the replace for a short time, and let readers retry an open that fails.

### `PY-T6` TOML in binary mode
**Prefer:** `with open("app.toml", "rb") as f: cfg = tomllib.load(f)` · `tomllib.loads(text)` for a string
**Avoid:** `tomllib.load(open("app.toml"))`
**Why:** `tomllib` expects a binary file object and decodes it as UTF-8 itself ✅[^tomllib]; text mode raised `TypeError: File must be opened in binary mode` ✅[^lab]. The standard library reads TOML but does not write it.

### `PY-T7` Choose JSON options on purpose
**Prefer:** `json.dump(data, f, ensure_ascii=False, indent=2, sort_keys=True)` with `f` opened as UTF-8; `allow_nan=False` for data sent to other systems
**Avoid:** relying on the defaults for both human-readable files and strict interchange
**Why:** by default non-ASCII characters are escaped (`"Zo\u00eb"`) and `NaN` is written although the JSON specification has no such value ✅[^json]; `allow_nan=False` makes such values a `ValueError` instead ✅[^lab]. `sort_keys` and `indent` keep files stable under version control. Type conversions (tuples become lists, integer keys become strings): `python/standard-library/standard-library-tour.md`.

### `PY-T8` `Decimal` from strings
**Prefer:** `Decimal("19.99")` · `amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)` when a rule demands it
**Avoid:** `Decimal(19.99)`; `round(price, 2)` on floats
**Why:** a float converts to `Decimal` exactly, carrying its binary error along ✅[^decimal]: `Decimal(0.1)` printed 55 significant digits ✅[^lab]. `round(2.675, 2)` gave 2.67 because the float is slightly below 2.675, while `Decimal("2.675")` quantized to 2.68 ✅[^lab]. `quantize` defaults to round-half-even (`2.665` became 2.66), so state the mode your rules require ✅[^lab]. Since 3.12 `sum()` of floats is compensated (ten `0.1` floats summed to 1.0 where a running total gave 0.9999999999999999), but that does not make floats exact ✅[^lab]. Background: `floating-point/`.

### `PY-T9` Aware datetimes
**Prefer:** `from datetime import datetime, UTC` and `datetime.now(UTC)`
**Avoid:** `datetime.utcnow()` (naive, deprecated) · `datetime.now()` for stored timestamps
**Why:** `utcnow()` returns a naive value that other code reads as local time, and is deprecated since 3.12 ✅[^datetime]; the lab got a `DeprecationWarning`, and comparing a naive with an aware value raised `TypeError` ✅[^lab]. Time zones and daylight-saving arithmetic: `python/standard-library/dates-and-times.md`.

### `PY-T10` Explicit byte order in `struct`
**Prefer:** `struct.pack("<bi", flag, count)` for a file format · `struct.pack("!I", length)` for a network header
**Avoid:** `struct.pack("bi", …)` (native) for data that leaves the process
**Why:** native mode uses the C compiler's sizes and alignment and the machine's byte order ✅[^struct]: `"@bi"` packed into 8 bytes with padding, `"<bi"` into 5, and `">I"` and `"<I"` put the same 1 at opposite ends ✅[^lab]. The same file read on another architecture could be misread.

### `PY-T11` Compare people's text after normalization
**Prefer:** `def key(s): return unicodedata.normalize("NFD", unicodedata.normalize("NFD", s).casefold())` and compare `key(a) == key(b)`
**Avoid:** `a.lower() == b.lower()`; raw `==` on text typed on different devices
**Why:** `casefold()` removes more case distinctions than `lower()`, for example `ß` against `ss` ✅[^stdtypes]; `"Straße"` and `"STRASSE"` matched only after `casefold()` ✅[^lab]. An `é` typed as one code point (NFC) and as `e` plus a combining accent (NFD) looked identical but compared unequal until normalized ✅[^lab]. Decompose before folding and normalize again after it, as the HOWTO does, because `casefold()` can return a non-normalized string ✅[^unicode-howto]. The order matters: `"\u03b1\u0342\u0345"` (`ᾷ`) and `"\u0391\u0342\u0345"` gave different keys with `normalize("NFC", s).casefold()`, still different with a second NFC after `casefold()`, and equal keys with the recipe above ✅[^rerun]. Details: `python/data-structures/strings-bytes-and-formatting.md`.
**Exceptions:** an e-mail address is not one piece of text: its domain is case-insensitive, but RFC 5321 says the local part before `@` must be treated as case-sensitive (some hosts deliver `smith` and `Smith` to different people) ✅[^rfc5321]. Casefold the domain only, unless your own system defines its user names as case-insensitive.

### `PY-T12` Close files with `with`
**Prefer:** `with open(path, encoding="utf-8") as f: data = f.read()` · `Path(path).read_text(encoding="utf-8")`
**Avoid:** `data = open(path).read()`
**Why:** without `with`, the file is closed whenever the object is collected, which CPython happens to do quickly but the language does not promise. Development mode reports such leaks as `ResourceWarning` ✅[^devmode]: the lab's unclosed file warned only under `-X dev` ✅[^lab]. The `with` protocol: `python/errors-and-resources/context-managers-and-file-io.md`.

### `PY-T13` Copy with `shutil`
**Prefer:** `shutil.copy2(src, dst)` (with metadata) · `shutil.copyfileobj(fsrc, fdst)` between open files
**Avoid:** `dst.write_bytes(src.read_bytes())` for large files
**Why:** since 3.8 `copyfile`, `copy` and `copy2` may use efficient, platform-specific system calls, and `copyfileobj` copies in chunks instead of holding the whole file ✅[^shutil]. Not timed in this lab.

## Takeaways
- Pass `encoding="utf-8"` to every text-mode `open()` in code that supports Python before 3.15 (binary mode takes no encoding); find the gaps with `-X warn_default_encoding`. [rule-candidate]
- Open CSV files with `newline=''`. [rule-candidate]
- Replace shared files with a temporary file, `fsync` and `os.replace`, never by overwriting in place. [rule-candidate]
- Build `Decimal` values from strings and state the rounding mode.
- Store aware UTC datetimes; never call `utcnow()`.
- Give `struct` formats an explicit byte order.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: CPython 3.15.2 (`python3.15 -I`; child interpreters with `-X warn_default_encoding`, `-X utf8=0` and `-X dev`), macOS 26.1 arm64 (Apple M2, APFS), 2026-12-01; script `probe_text.py` and its output in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.9. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Re-run: `python:3.15.2-slim` (CPython 3.15.2), `--network none`, 2026-12-02: `probe_text.py` from the deep dive §4.9 gave the same output except the torn-read counts (20,046 torn in 20,071 reads in place, 0 in 140 with `os.replace`); `os.replace()` from a file on the container's `/dev/shm` (tmpfs) to a file on its root file system raised `OSError: [Errno 18] Invalid cross-device link` and the target kept its old content; for `"\u03b1\u0342\u0345"` and `"\u0391\u0342\u0345"`, `normalize("NFC", s).casefold()` gave `[3b1, 342, 3b9]` and `[3b1, 3b9, 342]`, `normalize("NFC", normalize("NFC", s).casefold())` gave `[1fb6, 3b9]` and `[3b1, 1fd6]`, while `normalize("NFD", normalize("NFD", s).casefold())` gave equal keys. Rank 1 (primary measurement). Backs: Lookup notes `PY-T5`, `PY-T11`. [^rerun]
- Lab on Windows 11 x64, native: CPython 3.15.2 from python.org (`python` and `python-freethreaded` NuGet packages), `-I`, Smart App Control off, 2026-12-02, two runs of the Windows copy of `probe_text.py` and of `replace_open_win.py` (`python/best-practices/python-best-practices-lab-deep-dive.md` §2.2, §4.12): `os.replace` failed while a handle on the target was open and worked once it was closed, on both builds; the other lines of `probe_text.py` differed from macOS only in `PY-T1` (`cp1252` with `-X utf8=0`) and `PY-T4` (24.0 MB, because text mode writes `\r\n`). Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Lookup notes `PY-T5`. [^lab-win-native]
- [CPython source: Modules/posixmodule.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Modules/posixmodule.c) — CPython core developers, 2026. Rank 1. Backs: Lookup notes `PY-T5` (`internal_rename` calls `MoveFileExW` on Windows, with `MOVEFILE_REPLACE_EXISTING` for `os.replace`; read on 2026-12-02). [^posixmodule]
- [PEP 686 – Make UTF-8 mode default](https://peps.python.org/pep-0686/) — Inada Naoki, 2022. Rank 1. Backs: Catalog `PY-T1`. [^pep686]
- [io — Core tools for working with streams](https://docs.python.org/3/library/io.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T1` (`EncodingWarning`). [^io]
- [Unicode HOWTO](https://docs.python.org/3/howto/unicode.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T2`, `PY-T11` (normalize again after `casefold()`); Lookup notes `PY-T11`. [^unicode-howto]
- [csv — CSV file reading and writing](https://docs.python.org/3/library/csv.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T3`. [^csv]
- [os — Miscellaneous operating system interfaces](https://docs.python.org/3/library/os.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T5` (`os.replace`); Lookup notes `PY-T5` (may fail across file systems). [^os]
- [tomllib — Parse TOML files](https://docs.python.org/3/library/tomllib.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T6`. [^tomllib]
- [json — JSON encoder and decoder](https://docs.python.org/3/library/json.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T7`. [^json]
- [decimal — Decimal fixed-point and floating-point arithmetic](https://docs.python.org/3/library/decimal.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T8`. [^decimal]
- [datetime — Basic date and time types](https://docs.python.org/3/library/datetime.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T9`. [^datetime]
- [struct — Interpret bytes as packed binary data](https://docs.python.org/3/library/struct.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T10`. [^struct]
- [Built-in Types](https://docs.python.org/3/library/stdtypes.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T11` (`str.casefold`). [^stdtypes]
- [Python Development Mode](https://docs.python.org/3/library/devmode.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T12`. [^devmode]
- [tempfile — Generate temporary files and directories](https://docs.python.org/3/library/tempfile.html) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-T5` (`mkstemp` permissions). [^tempfile]
- [RFC 5321: Simple Mail Transfer Protocol](https://www.rfc-editor.org/rfc/rfc5321) — IETF, 2008. Rank 1. Backs: Catalog `PY-T11` (§2.4, case-sensitive local parts); Lookup notes `PY-T11`. [^rfc5321]
- [shutil — High-level file operations](https://docs.python.org/3/library/shutil.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-T13`. [^shutil]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the script and output behind every row (§4.9).
- `python/errors-and-resources/context-managers-and-file-io.md` — `open()`, modes, newlines and `with`.
- `python/data-structures/strings-bytes-and-formatting.md` — text, bytes, encodings and normalization.
- `python/best-practices/security.md` — the same files and formats when the input is hostile.
