"""XML probes for python/best-practices/security.md (PY-S), run in the python:3.15.2-slim container:
docker run --rm --network none -v "$PWD:/work" -w /work python:3.15.2-slim python probe_xml.py"""
import sys, time, pyexpat
import xml.etree.ElementTree as ET
print(sys.version.split()[0], "|", pyexpat.EXPAT_VERSION)

def head(tag): print(f"\n== {tag}", flush=True)

head("PY-S9 billion laughs: nested entities")
ents = ['<!ENTITY lol0 "lol">'] + [f'<!ENTITY lol{i} "' + f"&lol{i-1};" * 10 + '">' for i in range(1, 10)]
bomb = "<?xml version='1.0'?><!DOCTYPE lolz [" + "".join(ents) + "]><lolz>&lol9;</lolz>"
print("document size:", len(bomb), "bytes; full expansion would be", 3 * 10**9, "bytes")
t0 = time.perf_counter()
try:
    ET.fromstring(bomb)
    print("parsed (no protection)")
except ET.ParseError as e:
    print(f"ParseError after {time.perf_counter() - t0:.3f} s: {e}")

head("PY-S9 external entity: Expat does not fetch it")
ext = "<!DOCTYPE r [<!ENTITY ext SYSTEM 'file:///etc/hostname'>]><r>&ext;</r>"
try:
    root = ET.fromstring(ext)
    print("parsed, text:", repr(root.text))
except ET.ParseError as e:
    print("ParseError:", e)

head("PY-S9 the amplification limit applies above an activation threshold (8 MiB by default)")
small = "<!DOCTYPE r [<!ENTITY a '" + "x" * 50 + "'>]><r>" + "&a;" * 2000 + "</r>"
p = pyexpat.ParserCreate()
p.SetBillionLaughsAttackProtectionMaximumAmplification(2.0)
p.Parse(small, True); print("factor 2.0, default threshold: parsed", len(small), "bytes (expansion stays below the threshold)")
p = pyexpat.ParserCreate()
p.SetBillionLaughsAttackProtectionActivationThreshold(10_000)
p.SetBillionLaughsAttackProtectionMaximumAmplification(2.0)
try:
    p.Parse(small, True); print("parsed")
except pyexpat.ExpatError as e:
    print("factor 2.0, threshold 10000 bytes: ExpatError:", e)
