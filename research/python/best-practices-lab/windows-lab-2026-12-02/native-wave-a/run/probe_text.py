"""Text, files and data-format probes for python/best-practices/text-files-and-data-formats.md (PY-T).
Run: run.sh python3.15 probe_text.py"""
import csv, datetime, decimal, io, json, locale, os, struct, subprocess, sys, tempfile, textwrap, threading, time, tomllib, tracemalloc, unicodedata, warnings
from pathlib import Path

def head(tag): print(f"\n== {tag}", flush=True)
def run(code, *flags):
    r = subprocess.run([sys.executable, "-I", *flags, "-c", textwrap.dedent(code)], capture_output=True, text=True, cwd=work)
    return [l for l in (r.stdout + r.stderr).strip().splitlines() if l.strip()]
print(sys.version)
work = Path(tempfile.mkdtemp(prefix="textlab-"))

head("PY-T1 the default text encoding in 3.15, and EncodingWarning")
(work / "note.txt").write_text("café\n", encoding="utf-8")
print("open().encoding:", open(work / "note.txt").encoding, "| sys.flags.utf8_mode:", sys.flags.utf8_mode,
      "| locale.getpreferredencoding(False):", locale.getpreferredencoding(False))
print("-X warn_default_encoding:", run("open('note.txt').close()", "-X", "warn_default_encoding"))
print("-X utf8=0 -X warn_default_encoding:", run("print(open('note.txt').encoding)", "-X", "utf8=0", "-X", "warn_default_encoding"))

head("PY-T2 decoding with the wrong codec garbles text silently")
raw = "café".encode("utf-8")
print(raw, "->", raw.decode("latin-1"), "| strict utf-8:", raw.decode("utf-8"))

head("PY-T3 csv needs newline=''")
rows = [["id", "note"], ["1", "line one\r\nline two"]]
with open(work / "notes.csv", "w", newline="", encoding="utf-8") as f:
    csv.writer(f).writerows(rows)
for nl in ("", None):
    with open(work / "notes.csv", newline=nl, encoding="utf-8") as f:
        print(f"read with newline={nl!r}: {list(csv.reader(f))[1][1]!r}")

head("PY-T4 read() holds the whole file; iterating holds one line")
big = work / "big.log"
with open(big, "w", encoding="utf-8") as f:
    for i in range(500_000): f.write(f"2026-12-01T07:00:00 request {i:07d} status=200\n")
print("file size:", round(big.stat().st_size / 1e6, 1), "MB")
for label in ("f.read().splitlines()", "for line in f"):
    tracemalloc.start()
    with open(big, encoding="utf-8") as f:
        n = sum(1 for _ in f.read().splitlines()) if label.startswith("f.read") else sum(1 for _ in f)
    peak = tracemalloc.get_traced_memory()[1]; tracemalloc.stop()
    print(f"{label:24s} {n} lines, peak {peak / 1e6:6.1f} MB")

head("PY-T5 readers see half-written files unless the writer replaces atomically")
target = work / "state.json"
SIZE = 2_000_000
def write_direct(ch):
    with open(target, "w", encoding="ascii") as f:
        f.write(ch * SIZE)
def write_atomic(ch):
    fd, tmp = tempfile.mkstemp(dir=work, prefix=".state-")
    with os.fdopen(fd, "w", encoding="ascii") as f:
        f.write(ch * SIZE); f.flush(); os.fsync(f.fileno())
    os.replace(tmp, target)
for writer in (write_direct, write_atomic):
    write_atomic("A")
    stop = threading.Event(); torn = reads = 0
    def reader():
        global torn, reads
        while not stop.is_set():
            data = target.read_text(encoding="ascii"); reads += 1
            if len(data) != SIZE or len(set(data)) != 1: torn += 1
    t = threading.Thread(target=reader); t.start()
    end = time.perf_counter() + 1.5; k = 0; failed = []
    while time.perf_counter() < end:
        try: writer("AB"[k % 2])
        except PermissionError as e: failed.append(f"{type(e).__name__} [WinError {e.winerror}]")
        k += 1
    stop.set(); t.join()
    print(f"{writer.__name__:12s} writes={k:4d} reads={reads:5d} torn reads={torn}")
    print(f"{writer.__name__:12s} writes that raised: {len(failed)} {sorted(set(failed))}")

head("PY-T6 tomllib wants bytes")
(work / "app.toml").write_text('name = "shop"\nport = 8080\n', encoding="utf-8")
try:
    with open(work / "app.toml", encoding="utf-8") as f: tomllib.load(f)
except TypeError as e:
    print("TypeError:", e)
with open(work / "app.toml", "rb") as f: print(tomllib.load(f))

head("PY-T7 json output choices")
print(json.dumps({"name": "Zoë"}), json.dumps({"name": "Zoë"}, ensure_ascii=False))
print(json.dumps({"ratio": float("nan")}), end=" | ")
try:
    json.dumps({"ratio": float("nan")}, allow_nan=False)
except ValueError as e:
    print("allow_nan=False: ValueError:", e)
print(json.dumps({"b": 1, "a": [1, 2]}, sort_keys=True, indent=2).replace("\n", "\\n"))

head("PY-T8 Decimal from a string, not a float")
print(decimal.Decimal(0.1), "|", decimal.Decimal("0.1"))
print("0.1 + 0.2 == 0.3:", 0.1 + 0.2 == 0.3, "| Decimal:", decimal.Decimal("0.1") + decimal.Decimal("0.2") == decimal.Decimal("0.3"),
      "| sum([0.1] * 10) (Neumaier summation since 3.12):", sum([0.1] * 10), "| a running total:", __import__("functools").reduce(lambda x, y: x + y, [0.1] * 10))
price = decimal.Decimal("2.675")
print("round(2.675, 2):", round(2.675, 2), "| quantize HALF_EVEN:", price.quantize(decimal.Decimal("0.01")),
      "| HALF_UP:", price.quantize(decimal.Decimal("0.01"), rounding=decimal.ROUND_HALF_UP),
      "| Decimal('2.665') HALF_EVEN:", decimal.Decimal("2.665").quantize(decimal.Decimal("0.01")))

head("PY-T9 aware datetimes")
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always"); datetime.datetime.utcnow()
print([f"{x.category.__name__}: {str(x.message)[:70]}" for x in w])
now = datetime.datetime.now(datetime.UTC)
print("aware:", now.tzinfo, "| naive < aware:", end=" ")
try:
    datetime.datetime.now() < now
except TypeError as e:
    print("TypeError:", e)

head("PY-T10 struct: native alignment vs explicit byte order")
print("calcsize('@bi') =", struct.calcsize("@bi"), "| calcsize('<bi') =", struct.calcsize("<bi"),
      "| pack('>I', 1) =", struct.pack(">I", 1), "| pack('<I', 1) =", struct.pack("<I", 1))

head("PY-T11 compare user text after casefold and normalization")
a, b = "Straße", "STRASSE"
print("lower():", a.lower() == b.lower(), "| casefold():", a.casefold() == b.casefold())
nfc, nfd = "é", "e\u0301"
print("NFC vs NFD equal:", nfc == nfd, "| after normalize('NFC'):", unicodedata.normalize("NFC", nfc) == unicodedata.normalize("NFC", nfd), "| len:", len(nfc), len(nfd))

head("PY-T12 an unclosed file under -X dev")
print(run("data = open('note.txt').read()\nprint('read', len(data), 'chars')", "-X", "dev"))
print("without -X dev:", run("data = open('note.txt').read()\nprint('read', len(data), 'chars')"))
