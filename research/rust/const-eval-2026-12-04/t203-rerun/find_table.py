"""Search files for the CRC-32 (IEEE) table that make_table() builds.

Usage: python -I find_table.py FILE...
For each file prints how many times the whole 1,024-byte table (256 little-endian u32 entries)
occurs, and how many times its entries 1-3 (12 bytes, after the zero entry 0) occur, with offsets.
"""
import sys


def make_table():
    table = []
    for i in range(256):
        c = i
        for _ in range(8):
            c = (0xEDB88320 ^ (c >> 1)) if c & 1 else (c >> 1)
        table.append(c)
    return table


def offsets(data, pat):
    out, i = [], data.find(pat)
    while i != -1:
        out.append(i)
        i = data.find(pat, i + 1)
    return out


table = make_table()
whole = b"".join(v.to_bytes(4, "little") for v in table)
prefix = whole[4:16]
print(f"pattern: entries 1-3 = {prefix.hex(' ')}; TABLE[1] = {table[1]:#010x}, TABLE[255] = {table[255]:#010x}")
for path in sys.argv[1:]:
    with open(path, "rb") as f:
        data = f.read()
    w, p = offsets(data, whole), offsets(data, prefix)
    print(f"{path}: {len(data)} bytes; whole table: {len(w)} {[hex(o) for o in w]}; entries 1-3: {len(p)} {[hex(o) for o in p]}")
