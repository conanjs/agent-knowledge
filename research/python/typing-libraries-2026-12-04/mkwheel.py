"""Build a pure-Python wheel from a folder with the standard library only.
Usage: python mkwheel.py <src-root> <dist-name> <version> <out-dir>
Every file under <src-root> is packed at the same relative path."""
import base64, hashlib, os, sys, zipfile

src, name, version, outdir = sys.argv[1:5]
norm = name.replace("-", "_")
dist_info = f"{norm}-{version}.dist-info"
files = {}
for root, _, names in os.walk(src):
    for n in names:
        full = os.path.join(root, n)
        files[os.path.relpath(full, src).replace(os.sep, "/")] = open(full, "rb").read()
files[f"{dist_info}/METADATA"] = f"Metadata-Version: 2.1\nName: {name}\nVersion: {version}\n".encode()
files[f"{dist_info}/WHEEL"] = b"Wheel-Version: 1.0\nGenerator: mkwheel.py\nRoot-Is-Purelib: true\nTag: py3-none-any\n"
record = []
for path, data in files.items():
    digest = base64.urlsafe_b64encode(hashlib.sha256(data).digest()).rstrip(b"=").decode()
    record.append(f"{path},sha256={digest},{len(data)}")
record.append(f"{dist_info}/RECORD,,")
files[f"{dist_info}/RECORD"] = ("\n".join(record) + "\n").encode()
whl = os.path.join(outdir, f"{norm}-{version}-py3-none-any.whl")
with zipfile.ZipFile(whl, "w") as z:
    for path in sorted(files):
        z.writestr(path, files[path])
print("built", os.path.basename(whl), "files:", sorted(p for p in files if not p.startswith(dist_info)))
