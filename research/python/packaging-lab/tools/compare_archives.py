"""Compare two builds of the same distribution file, one made on Windows and one on Linux.

usage: python -I compare_archives.py <label>=<file> <label>=<file> ...

For each wheel (zip): every member's name, header fields, CRC-32 and the
decompressed bytes, then which zlib level of *this* interpreter, if any,
reproduces the member's stored deflate stream.
For each sdist (.tar.gz): the gzip header, the SHA-256 of the decompressed tar,
and which zlib level of this interpreter reproduces the deflate stream.
Prints this interpreter's zlib versions first, so a run on each platform
shows which zlib produced which bytes.
"""

import gzip
import hashlib
import struct
import sys
import zipfile
import zlib


def deflate(data, level):
    c = zlib.compressobj(level, zlib.DEFLATED, -15)
    return c.compress(data) + c.flush()


def matching_levels(data, stream):
    return [lvl for lvl in range(0, 10) if deflate(data, lvl) == stream] or ["none"]


def zip_members(path):
    out = {}
    raw = open(path, "rb").read()
    with zipfile.ZipFile(path) as z:
        for info in z.infolist():
            off = info.header_offset
            sig, = struct.unpack("<I", raw[off:off + 4])
            assert sig == 0x04034B50, "bad local header"
            name_len, extra_len = struct.unpack("<HH", raw[off + 26:off + 30])
            start = off + 30 + name_len + extra_len
            stream = raw[start:start + info.compress_size]
            data = z.read(info.filename)
            out[info.filename] = {
                "header": (info.date_time, oct(info.external_attr >> 16), info.create_system,
                           info.create_version, info.extract_version, info.flag_bits,
                           info.compress_type, info.CRC, info.file_size, info.extra),
                "compress_size": info.compress_size,
                "data_sha256": hashlib.sha256(data).hexdigest()[:16],
                "stream_sha256": hashlib.sha256(stream).hexdigest()[:16],
                "levels": matching_levels(data, stream),
            }
    return out


def gz_parts(path):
    raw = open(path, "rb").read()
    header = raw[:10]
    flags = header[3]
    assert flags == 0, f"gzip FLG={flags}: optional header fields not handled"
    stream = raw[10:-8]
    tar = gzip.decompress(raw)
    return {
        "gzip header (hex)": header.hex(" "),
        "tar size": len(tar),
        "tar sha256": hashlib.sha256(tar).hexdigest()[:16],
        "deflate stream size": len(stream),
        "deflate stream sha256": hashlib.sha256(stream).hexdigest()[:16],
        "zlib levels that reproduce the stream": matching_levels(tar, stream),
    }


def main(args):
    print(f"interpreter: {sys.version.split()[0]} on {sys.platform}")
    print(f"zlib.ZLIB_VERSION: {zlib.ZLIB_VERSION}")
    print(f"zlib.ZLIB_RUNTIME_VERSION: {zlib.ZLIB_RUNTIME_VERSION}")
    pairs = [a.split("=", 1) for a in args]
    for label, path in pairs:
        data = open(path, "rb").read()
        print(f"\n=== {label}: {path.replace(chr(92), '/').rsplit('/', 1)[-1]}  "
              f"size={len(data)}  sha256={hashlib.sha256(data).hexdigest()}")
        if path.endswith(".whl"):
            for name, m in zip_members(path).items():
                print(f"  {name}")
                print(f"    header fields: {m['header']}")
                print(f"    data sha256[:16]={m['data_sha256']}  compress_size={m['compress_size']}  "
                      f"stream sha256[:16]={m['stream_sha256']}  "
                      f"zlib levels here that reproduce it: {m['levels']}")
        else:
            for k, v in gz_parts(path).items():
                print(f"  {k}: {v}")


if __name__ == "__main__":
    main(sys.argv[1:])
