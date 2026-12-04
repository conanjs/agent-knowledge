"""Count ✅ markers the way validate-knowledge.mjs KD-9 does: outside fenced blocks, excluding the
Verification status and References sections. Usage: python count_claims.py <doc.md>..."""
import re, sys

def section(text, name):
    m = re.search(rf"^## {re.escape(name)}\s*$(.*?)(?=^## |\Z)", text, re.M | re.S)
    return m.group(1) if m else ""

for path in sys.argv[1:]:
    text = open(path, encoding="utf-8").read()
    body = text.split("\n---\n", 1)[1] if text.startswith("---") else text
    no_fence = re.sub(r"^```.*?^```", "", body, flags=re.M | re.S)
    claim = no_fence.replace(section(text, "Verification status"), "").replace(section(text, "References"), "")
    vs = re.search(r"Verified: (\d+)", section(text, "Verification status"))
    print(f"{path}: body ✅ {claim.count('✅')} | status line says {vs.group(1) if vs else None}")
