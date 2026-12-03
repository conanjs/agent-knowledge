"""Runs every step of the packaging lab and prints one transcript.

Usage (the runners pass these; see README.md):
  python -E -s lab_steps.py --work DIR --index-a URL --index-b URL --out FILE

--index-a and --index-b are the base URLs of two pypiserver containers, for
example http://127.0.0.1:18111 (A, the "private" index the lab publishes to)
and http://127.0.0.1:18112 (B, the "other" index). Uploads go to <base>/,
installs read <base>/simple/. Every command is echoed with its output and exit
code. Paths are shortened to <W> (the work folder) and <LAB> (this folder),
and durations printed by the tools are replaced by <t>, so that runs and
platforms can be compared line by line. Nothing here is timed.
"""

import argparse
import hashlib
import html.parser
import http.client
import os
import pathlib
import re
import shutil
import subprocess
import sys
import time
import urllib.parse

LAB = pathlib.Path(__file__).resolve().parent
WIN = os.name == "nt"
PY = pathlib.Path(sys.executable)
VERSIONS = {"pip": "26.3", "uv": "0.13.12"}


def venv_py(v):
    return v / ("Scripts/python.exe" if WIN else "bin/python")


def venv_bin(v, name):
    return v / ("Scripts" if WIN else "bin") / (name + (".exe" if WIN else ""))


class Transcript:
    def __init__(self, work, index_a, index_b):
        self.work = work
        subs = [(str(work), "<W>"), (str(LAB), "<LAB>")]
        if WIN:
            for var in ("LOCALAPPDATA", "USERPROFILE"):
                subs.append((os.environ[var], f"%{var}%"))
        expanded = []
        for old, new in subs:
            expanded += [(old.replace("\\", "\\\\"), new), (old, new), (old.replace("\\", "/"), new)]
        expanded += [(index_a, "<A>"), (index_b, "<B>")]
        self.subs = expanded
        self.env = {k: v for k, v in os.environ.items()
                    if not k.startswith(("PYTHON", "PIP_", "UV_", "TWINE_", "VIRTUAL_ENV"))}
        self.env.update({
            "PIP_DISABLE_PIP_VERSION_CHECK": "1",
            "PIP_PROGRESS_BAR": "off",
            "PIP_NO_INPUT": "1",
            "PIP_CACHE_DIR": str(work / "cache" / "pip"),
            "UV_CACHE_DIR": str(work / "cache" / "uv"),
            "UV_PYTHON_DOWNLOADS": "never",
            "UV_NO_PROGRESS": "1",
            "NO_COLOR": "1",
            "COLUMNS": "200",
            # twine looks up passwords with keyring; the null backend keeps the
            # user's credential store out of the lab.
            "PYTHON_KEYRING_BACKEND": "keyring.backends.null.Keyring",
        })

    def norm(self, text):
        for old, new in self.subs:
            # Replace a path only where it ends, so that /lab never matches
            # inside src/lab_greet.
            text = re.sub(re.escape(old) + r"(?![\w.-])", lambda m: new, text)
        text = re.sub(r"\x1b\[[0-9;]*m", "", text)
        return re.sub(r"\bin \d+(?:\.\d+)?(?:ms|s|µs)\b", "in <t>", text)

    def step(self, title):
        print(f"\n######## {title}", flush=True)

    def run(self, label, args, cwd=None, keep=None):
        print(f"\n## {label}")
        print("$ " + " ".join(self.norm(str(a)) for a in args), flush=True)
        if not pathlib.Path(args[0]).exists():
            print(f"(no such file: {self.norm(str(args[0]))})\n[not run]", flush=True)
            return None
        p = subprocess.run([str(a) for a in args], cwd=cwd or self.work, env=self.env,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        out = self.norm(p.stdout.decode("utf-8", errors="replace").replace("\r\n", "\n"))
        lines = out.rstrip("\n").splitlines()
        if keep:
            lines = [l for l in lines if re.search(keep, l)]
        if lines:
            print("\n".join(lines))
        print(f"[exit {p.returncode}]", flush=True)
        return p

    def say(self, text):
        print(self.norm(text), flush=True)


class Anchors(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.hrefs.append(dict(attrs).get("href", ""))


def http_get(url):
    """GET without following redirects; returns (status, location, body)."""
    u = urllib.parse.urlsplit(url)
    conn = http.client.HTTPConnection(u.hostname, u.port, timeout=30)
    conn.request("GET", u.path)
    r = conn.getresponse()
    body = r.read().decode("utf-8", errors="replace")
    return r.status, r.getheader("Location"), body


def wait_for(url, tries=60):
    for _ in range(tries):
        try:
            if http_get(url)[0] == 200:
                return
        except OSError:
            pass
        time.sleep(0.5)
    raise SystemExit(f"index not ready: {url}")


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def edit_copy(src, dst, replace=None, crlf=False):
    shutil.copytree(src, dst)
    for f in dst.rglob("*"):
        if f.is_file():
            data = f.read_bytes()
            if replace and f.name == "pyproject.toml":
                for old, new in replace:
                    data = data.replace(old, new)
            if crlf:
                data = data.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
            f.write_bytes(data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True)
    ap.add_argument("--index-a", required=True)
    ap.add_argument("--index-b", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    sys.stdout = open(a.out, "w", encoding="utf-8", newline="\n")
    sys.stderr = sys.stdout
    for base in (a.index_a, a.index_b):
        wait_for(base + "/health")
    work = pathlib.Path(a.work).resolve()
    if work.exists():
        shutil.rmtree(work)
    work.mkdir(parents=True)
    t = Transcript(work, a.index_a, a.index_b)
    simple_a, simple_b = a.index_a + "/simple/", a.index_b + "/simple/"
    upload_a, upload_b = a.index_a + "/", a.index_b + "/"
    # pip ignores plain-HTTP indexes unless the host is localhost, 127.0.0.0/8
    # or ::1, or is named with --trusted-host. S09 shows the first attempt.
    trust = []
    for host in sorted({urllib.parse.urlsplit(u).hostname for u in (a.index_a, a.index_b)}):
        trust += ["--trusted-host", host]

    for name in ("demo", "scripts", "groups-bad"):
        shutil.copytree(LAB / name, work / name)
    crlf_script = work / "scripts" / "greet_report_crlf.py"
    crlf_script.write_bytes((work / "scripts" / "greet_report.py").read_bytes().replace(b"\n", b"\r\n"))

    t.step("S01 interpreter and source files")
    t.say(f"python: {sys.version}")
    t.say(f"platform: {sys.platform}, os.name: {os.name}, path separator: {os.sep!r}")
    t.say(f"base interpreter: {PY}")
    t.run("pip bundled with the base interpreter", [PY, "-m", "pip", "--version"])
    t.say("permission bits of the demo files as copied from <LAB> (os.stat):")
    for f in sorted(p for p in (work / "demo").rglob("*") if p.is_file()):
        t.say(f"  {f.relative_to(work).as_posix()}  {oct(f.stat().st_mode & 0o777)}")

    t.step("S02 tools venv; recent pip; dependency group 'release' plus uv")
    tools = work / "tools"
    tpy = venv_py(tools)
    t.run("create the tools venv", [PY, "-m", "venv", tools])
    t.run("pip in a new venv (from ensurepip)", [tpy, "-m", "pip", "--version"])
    t.run("upgrade pip", [tpy, "-m", "pip", "install", f"pip=={VERSIONS['pip']}"],
          keep=r"Successfully|ERROR|error")
    t.run("what the 'dev' group would install (it includes 'test' and 'release')",
          [tpy, "-m", "pip", "install", "--dry-run", "--group", "demo/pyproject.toml:dev"],
          keep=r"Would install|ERROR|error")
    t.run("install the 'release' group and uv",
          [tpy, "-m", "pip", "install", "--group", "demo/pyproject.toml:release", f"uv=={VERSIONS['uv']}"],
          keep=r"Collecting (build|twine|uv)|Successfully|ERROR|error")
    t.run("tool versions", [tpy, "-m", "pip", "list"],
          keep=r"^(pip|build|twine|uv|packaging|pyproject_hooks|readme_renderer|keyring|requests|id) ")
    t.run("does the tools venv hold the demo project itself?", [tpy, "-m", "pip", "show", "lab-greet"])

    t.step("S03 dependency-group edge cases (pip --dry-run)")
    pipdry = [tpy, "-m", "pip", "install", "--dry-run", "--ignore-installed"]
    t.run("a group name that does not exist", pipdry + ["--group", "demo/pyproject.toml:docs"])
    t.run("group names are normalized before lookup", pipdry + ["--group", "demo/pyproject.toml:RELEASE"],
          keep=r"Would install|ERROR|error")
    t.run("an include cycle", pipdry + ["--group", "groups-bad/cycle/pyproject.toml:lint"])
    t.run("an item that is neither a string nor an include",
          pipdry + ["--group", "groups-bad/cycle/pyproject.toml:odd"])
    t.run("a valid group in the same file", pipdry + ["--group", "groups-bad/cycle/pyproject.toml:fine"],
          keep=r"Would install|ERROR|error")
    t.run("two names that normalize to the same group",
          pipdry + ["--group", "groups-bad/dupes/pyproject.toml:test-tools"])
    t.run("absolute path to pyproject.toml (on Windows it contains a drive colon)",
          pipdry + ["--group", f"{work / 'demo' / 'pyproject.toml'}:test"], keep=r"Would install|ERROR|error")

    t.step("S04 build the sdist and the wheel")
    t.run("python -m build", [tpy, "-m", "build", "demo", "--outdir", "dist"])
    dist = sorted((work / "dist").iterdir())

    t.step("S05 inspect the sdist and the wheel")
    t.run("inspect_dist.py", [PY, "-I", LAB / "tools" / "inspect_dist.py", "dist"])

    t.step("S06 twine check")
    t.run("twine check --strict", [tpy, "-m", "twine", "check", "--strict", *dist])
    edit_copy(work / "demo", work / "demo-noreadme", replace=[(b'readme = "README.md"\n', b"")])
    t.run("build a variant without 'readme'", [tpy, "-m", "build", "demo-noreadme", "--wheel", "--outdir", "dist-noreadme"],
          keep=r"Successfully|ERROR|rror")
    noreadme = sorted((work / "dist-noreadme").iterdir())
    t.run("twine check (no --strict) on that variant", [tpy, "-m", "twine", "check", *noreadme])
    t.run("twine check --strict on that variant", [tpy, "-m", "twine", "check", "--strict", *noreadme])

    t.step("S07 upload to the local index A with twine")
    twine_up = [tpy, "-m", "twine", "upload", "--non-interactive", "--disable-progress-bar"]
    t.run("upload without credentials", twine_up + ["--repository-url", upload_a, *dist])
    t.run("upload with placeholder credentials (A runs with authentication off)",
          twine_up + ["--repository-url", upload_a, "-u", "lab", "-p", "lab", *dist])
    t.run("upload the same files again", twine_up + ["--repository-url", upload_a, "-u", "lab", "-p", "lab", *dist])
    t.run("again with --verbose, for the server's reason",
          twine_up + ["--repository-url", upload_a, "-u", "lab", "-p", "lab", "--verbose", dist[0]],
          keep=r"(?i)bad request|exist|conflict|error|response|<title>|<h1>|<p>")
    t.run("again with --skip-existing",
          twine_up + ["--repository-url", upload_a, "-u", "lab", "-p", "lab", "--skip-existing", *dist])

    t.step("S08 what the index serves")
    status, _, body = http_get(simple_a + "lab-greet/")
    parser = Anchors()
    parser.feed(body)
    t.say(f"GET <A>/simple/lab-greet/ -> {status}")
    local = {p.name: sha256(p) for p in dist}
    for href in parser.hrefs:
        name, _, frag = href.rpartition("/")[2].partition("#")
        t.say(f"  link {href}")
        t.say(f"    fragment matches the local file's sha256: {frag == 'sha256=' + local.get(name, '')}")
    for label, url in (("A (started with --disable-fallback)", simple_a), ("B (default fallback)", simple_b)):
        status, location, _ = http_get(url + "no-such-project-r1203/")
        t.say(f"GET {label} /simple/no-such-project-r1203/ -> {status} Location: {location}")

    t.step("S09 install from index A into a fresh venv, run the command, uninstall")
    app = work / "app"
    apy = venv_py(app)
    t.run("create the app venv", [PY, "-m", "venv", app])
    testpypi_style = ["install", "--index-url", simple_a, "--no-deps", "--only-binary=:all:", "lab-greet"]
    t.run("install the way the TestPyPI guide does, from A, plain HTTP", [apy, "-m", "pip", *testpypi_style])
    t.run("the same with --trusted-host for the index hosts", [apy, "-m", "pip", *testpypi_style, *trust])
    t.run("run the console script", [venv_bin(app, "lab-greet"), "world"])
    t.run("inspect_install.py", [apy, "-I", LAB / "tools" / "inspect_install.py"])
    t.run("uninstall", [apy, "-m", "pip", "uninstall", "-y", "lab-greet"])
    left = sorted(p.name for p in venv_bin(app, "lab-greet").parent.glob("lab-greet*"))
    t.say(f"lab-greet wrappers left in the scripts folder: {left}")

    t.step("S10 the same name on two indexes (A has 0.1.0, B gets 9.0.0)")
    edit_copy(work / "demo", work / "demo-other", replace=[(b'version = "0.1.0"', b'version = "9.0.0"')])
    t.run("build 9.0.0", [tpy, "-m", "build", "demo-other", "--wheel", "--outdir", "dist-other"],
          keep=r"Successfully|ERROR|rror")
    other = sorted((work / "dist-other").iterdir())
    t.run("upload 9.0.0 to B", twine_up + ["--repository-url", upload_b, "-u", "lab", "-p", "lab", *other])
    uv = venv_bin(tools, "uv")
    cases = [
        ("pip --index-url A --extra-index-url B", "c-pip", "pip",
         ["install", "--index-url", simple_a, "--extra-index-url", simple_b, *trust, "lab-greet"]),
        ("uv pip install --index-url A --extra-index-url B (default strategy first-index)", "c-uv-pipstyle", "uv",
         ["--index-url", simple_a, "--extra-index-url", simple_b, "lab-greet"]),
        ("uv pip install --index A --default-index B (default strategy first-index)", "c-uv-index", "uv",
         ["--index", simple_a, "--default-index", simple_b, "lab-greet"]),
        ("uv pip install --index A --default-index B --index-strategy unsafe-best-match", "c-uv-best", "uv",
         ["--index", simple_a, "--default-index", simple_b, "--index-strategy", "unsafe-best-match", "lab-greet"]),
    ]
    for label, name, tool, args in cases:
        v = work / name
        t.run(f"create venv {name}", [PY, "-m", "venv", *(["--without-pip"] if tool == "uv" else []), v],
              keep=r"rror")
        if tool == "pip":
            t.run(label, [venv_py(v), "-m", "pip", *args])
        else:
            t.run(label, [uv, "pip", "install", "--no-config", "--python", venv_py(v), *args])
        t.run("which version runs", [venv_bin(v, "lab-greet"), "check"], keep=r"hello")

    t.step("S11 a test run: the 'test' group, then the built wheel")
    tv = work / "testenv"
    tvpy = venv_py(tv)
    t.run("create the test venv", [PY, "-m", "venv", tv])
    t.run("install only the 'test' group", [tvpy, "-m", "pip", "install", "--group", "demo/pyproject.toml:test"],
          keep=r"Successfully|ERROR|error")
    t.run("the group did not install the project", [tvpy, "-m", "pip", "show", "lab-greet"])
    wheel = next(p for p in dist if p.suffix == ".whl")
    t.run("install the wheel from dist/", [tvpy, "-m", "pip", "install", wheel], keep=r"Successfully|ERROR|error")
    t.run("pytest", [tvpy, "-m", "pytest", "demo/tests", "-q", "-p", "no:cacheprovider"])

    t.step("S12 inline script metadata (PEP 723)")
    uvrun = [uv, "run", "--no-config", "--python", PY, "--default-index", simple_a]
    t.run("plain python ignores the block (it is a comment)", [PY, "-I", "scripts/greet_report.py"])
    t.run("the specification's reference parser", [PY, "-I", LAB / "tools" / "read_script_metadata.py", "scripts/greet_report.py"])
    t.run("uv run (first run)", uvrun + ["scripts/greet_report.py"])
    t.run("uv run (second run)", uvrun + ["scripts/greet_report.py"])
    t.run("uv run, requires-python >=3.16, --python given", uvrun + ["scripts/needs_future.py"])
    t.run("uv run, requires-python >=3.16, no --python (downloads off)",
          [uv, "run", "--no-config", "--default-index", simple_a, "scripts/needs_future.py"])
    t.run("uv run, two script blocks", uvrun + ["scripts/two_blocks.py"])
    t.run("reference parser, two script blocks", [PY, "-I", LAB / "tools" / "read_script_metadata.py", "scripts/two_blocks.py"])
    t.run("reference parser, CRLF copy", [PY, "-I", LAB / "tools" / "read_script_metadata.py", "scripts/greet_report_crlf.py"])
    t.run("uv run, CRLF copy", uvrun + ["scripts/greet_report_crlf.py"])
    sp = work / "scriptenv"
    sppy = venv_py(sp)
    t.run("create a venv for pip --requirements-from-script", [PY, "-m", "venv", sp])
    pipscript = [sppy, "-m", "pip", "install", "--index-url", simple_a, *trust, "--requirements-from-script"]
    t.run("pip install --requirements-from-script", pipscript + ["scripts/greet_report.py"],
          keep=r"Collecting|Successfully|ERROR|error")
    t.run("run the script with that venv's python", [sppy, "-I", "scripts/greet_report.py"])
    t.run("pip, requires-python >=3.16", pipscript + ["scripts/needs_future.py"])
    t.run("pip, two script blocks", pipscript + ["scripts/two_blocks.py"])
    t.run("pip, CRLF copy (--dry-run)", pipscript + ["scripts/greet_report_crlf.py", "--dry-run"])

    t.step("S13 the same project with CRLF line endings")
    edit_copy(work / "demo", work / "demo-crlf", crlf=True)
    t.run("build from CRLF sources", [tpy, "-m", "build", "demo-crlf", "--outdir", "dist-crlf"],
          keep=r"Successfully|ERROR|rror")
    t.run("inspect_dist.py --short", [PY, "-I", LAB / "tools" / "inspect_dist.py", "dist-crlf", "--short"])

    t.step("S14 the same project with every file set to mode 0644")
    shutil.copytree(work / "demo", work / "demo-0644")
    for f in (work / "demo-0644").rglob("*"):
        if f.is_file():
            f.chmod(0o644)
    t.say("permission bits after chmod 0644: "
          + str(sorted({oct(f.stat().st_mode & 0o777) for f in (work / "demo-0644").rglob("*") if f.is_file()})))
    t.run("build", [tpy, "-m", "build", "demo-0644", "--outdir", "dist-0644"], keep=r"Successfully|ERROR|rror")
    t.run("inspect_dist.py --short", [PY, "-I", LAB / "tools" / "inspect_dist.py", "dist-0644", "--short"],
          keep=r"^===|  lab_greet|^\s+lab_greet")

    t.step("S15 summary: SHA-256 of every built file")
    for folder in ("dist", "dist-0644", "dist-crlf", "dist-other", "dist-noreadme"):
        for p in sorted((work / folder).iterdir()):
            t.say(f"{folder}/{p.name}  {p.stat().st_size}  {sha256(p)}")


if __name__ == "__main__":
    main()
