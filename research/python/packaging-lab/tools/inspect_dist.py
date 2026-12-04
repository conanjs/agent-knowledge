"""Print what is inside the wheels and sdists of a dist folder.

Usage: python -I inspect_dist.py <dist folder> [--short]
Standard library only. For each file: size and SHA-256; for a wheel, its
members, METADATA, WHEEL, entry_points.txt and RECORD; for an sdist, its
members with mode, owner and time, PKG-INFO, and whether pyproject.toml still
carries [dependency-groups]. Text members are checked for CRLF line endings.
"""

import hashlib
import pathlib
import sys
import tarfile
import time
import zipfile

TEXT_SUFFIXES = (".py", ".md", ".toml", ".txt", "METADATA", "WHEEL", "RECORD", "PKG-INFO", "LICENSE")


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def line_endings(data):
    crlf = data.count(b"\r\n")
    lf = data.count(b"\n") - crlf
    return f"LF={lf} CRLF={crlf}"


def show_text(title, data):
    print(f"--- {title} ({line_endings(data)}) ---")
    print(data.decode("utf-8").replace("\r\n", "\n").rstrip("\n"))


def wheel(path, short):
    with zipfile.ZipFile(path) as z:
        print("members (name, size, date_time, external_attr>>16 as octal):")
        for info in z.infolist():
            mode = oct(info.external_attr >> 16)
            eol = ""
            if info.filename.endswith(TEXT_SUFFIXES):
                eol = "  " + line_endings(z.read(info))
            print(f"  {info.filename}  {info.file_size}  {info.date_time}  {mode}{eol}")
        names = z.namelist()
        dist_info = next(n.split("/")[0] for n in names if n.endswith(".dist-info/METADATA"))
        for part in ("METADATA", "WHEEL", "entry_points.txt", "RECORD"):
            name = f"{dist_info}/{part}"
            if name in names and not (short and part == "METADATA"):
                show_text(name, z.read(name))
        meta = z.read(f"{dist_info}/METADATA").decode()
        lines = [l for l in meta.splitlines() if l.lower().startswith(("requires-dist", "provides-extra"))]
        print("dependency fields in METADATA:", lines or "none")
        print("text 'pytest' or 'twine' anywhere in METADATA:", "pytest" in meta or "twine" in meta)


def sdist(path, short):
    with tarfile.open(path) as t:
        members = t.getmembers()
        print("members (name, size, mode, uid/gid, uname/gname, mtime UTC):")
        for m in members:
            stamp = time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime(m.mtime))
            print(f"  {m.name}  {m.size}  {oct(m.mode)}  {m.uid}/{m.gid}  {m.uname!r}/{m.gname!r}  {stamp}")
        by_name = {m.name: m for m in members}
        root = members[0].name.split("/")[0]
        pkg_info = t.extractfile(by_name[f"{root}/PKG-INFO"]).read()
        if not short:
            show_text(f"{root}/PKG-INFO", pkg_info)
        pyproject = t.extractfile(by_name[f"{root}/pyproject.toml"]).read().decode()
        print("[dependency-groups] in the sdist's pyproject.toml:", "[dependency-groups]" in pyproject)
        print("'pytest' or 'twine' in PKG-INFO:", b"pytest" in pkg_info or b"twine" in pkg_info)


def main():
    folder = pathlib.Path(sys.argv[1])
    short = "--short" in sys.argv[2:]
    for path in sorted(folder.iterdir()):
        print(f"=== {path.name}  size={path.stat().st_size}  sha256={sha256(path)}")
        if path.suffix == ".whl":
            wheel(path, short)
        elif path.name.endswith(".tar.gz"):
            sdist(path, short)


if __name__ == "__main__":
    main()
