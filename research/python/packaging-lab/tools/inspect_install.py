"""Show how an installer laid out lab-greet in the environment running this script.

Usage: <venv python> -I inspect_install.py
Prints the installed RECORD, the INSTALLER file and the console-script wrapper:
on Windows an .exe launcher with a zip appended (its __main__.py is printed),
elsewhere a text script with a shebang line.
"""

import importlib.metadata
import io
import pathlib
import sys
import sysconfig
import zipfile

dist = importlib.metadata.distribution("lab-greet")
print("distribution:", dist.metadata["Name"], dist.version)
print("INSTALLER:", (dist.read_text("INSTALLER") or "").strip())
record = dist.read_text("RECORD")
print(f"--- installed RECORD (LF={record.count(chr(10))}) ---")
print(record.rstrip("\n"))

scripts = pathlib.Path(sysconfig.get_path("scripts"))
print("scripts folder relative to sys.prefix:", scripts.relative_to(sys.prefix).as_posix())
for path in sorted(scripts.glob("lab-greet*")):
    data = path.read_bytes()
    print(f"--- wrapper {path.name}: {len(data)} bytes, starts with {data[:2]!r} ---")
    if data[:2] == b"MZ":
        z = zipfile.ZipFile(io.BytesIO(data))
        print("appended zip members:", z.namelist())
        print(z.read("__main__.py").decode().rstrip("\n"))
    else:
        print(data.decode().rstrip("\n"))
