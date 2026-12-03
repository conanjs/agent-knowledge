"""Print, for each changed line in the best-practices docs, only the added text
fragments (word-level diff), with the new-file line number."""
import re, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8")

REPO = r"D:\Company\ak-wt\e7w-docs"
paths = sys.argv[1:] or ["knowledge/javascript/best-practices"]
out = subprocess.run(["git", "-C", REPO, "diff", "-U0", "--word-diff=porcelain",
                      "61e6832..a3a2d81", "--", *paths],
                     capture_output=True, text=True, encoding="utf-8").stdout
cur_file = None
newline = None
buf = []
def flush():
    global buf
    if buf:
        txt = " ... ".join(b for b in buf if b.strip())
        if txt.strip():
            print(f"{cur_file}:{newline}: {txt}")
    buf = []
for ln in out.splitlines():
    if ln.startswith("+++ b/"):
        flush(); cur_file = ln[6:].split("/")[-1]; continue
    if ln.startswith("--- ") or ln.startswith("diff ") or ln.startswith("index "):
        continue
    m = re.match(r"@@ -\S+ \+(\d+)", ln)
    if m:
        flush(); newline = int(m.group(1)); continue
    if ln == "~":
        flush(); newline = (newline or 0) + 1; continue
    if ln.startswith("+"):
        buf.append(ln[1:])
flush()
