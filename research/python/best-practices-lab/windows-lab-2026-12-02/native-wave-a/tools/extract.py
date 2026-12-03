"""Extract the fenced code block that starts on or after a given line of a Markdown file.
Usage: python extract.py <doc.md> <line> <out.py>"""
import sys

doc, line, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
lines = open(doc, encoding="utf-8").read().splitlines()
i = line - 1
while not lines[i].startswith("```"):
    i += 1
j = i + 1
while not lines[j].startswith("```"):
    j += 1
with open(out, "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(lines[i + 1:j]) + "\n")
print(f"{out}: lines {i + 2}-{j} ({j - i - 1} lines), fence {lines[i]!r}")
