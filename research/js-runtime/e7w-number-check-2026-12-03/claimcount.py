"""Compare the 'Verified: N claims' line with the number of check-mark markers,
in the docs before (61e6832) and after (a3a2d81) the two commits."""
import os, re, sys
sys.stdout.reconfigure(encoding="utf-8")
base = os.path.dirname(os.path.abspath(__file__))
for fn in sorted(os.listdir(os.path.join(base, "new"))):
    row = [fn]
    for v in ("old", "new"):
        t = open(os.path.join(base, v, fn), encoding="utf-8").read()
        m = re.search(r"Verified: (\d+) claims", t)
        stated = int(m.group(1)) if m else None
        # count markers outside the stats line itself
        lines = [ln for ln in t.splitlines() if "Verified:" not in ln or "claims" not in ln]
        marks = sum(ln.count("✅") for ln in lines)
        refmarks = sum(len(re.findall("✅\\[\\^", ln)) for ln in lines)
        row += [v, stated, marks, refmarks]
    d_stated = row[6] - row[2]
    d_marks = row[7] - row[3]
    d_ref = row[8] - row[4]
    print(f"{fn}: old stated {row[2]} marks {row[3]} (with footnote {row[4]}); new stated {row[6]} marks {row[7]} (with footnote {row[8]}); delta stated {d_stated}, delta marks {d_marks}, delta footnoted marks {d_ref}")
