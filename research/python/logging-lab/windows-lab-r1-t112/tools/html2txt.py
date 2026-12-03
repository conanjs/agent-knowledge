"""Convert a saved docs.python.org page to plain text (main body only)."""
import sys
from html.parser import HTMLParser

BLOCK = {"p", "div", "pre", "li", "h1", "h2", "h3", "h4", "h5", "dt", "dd", "tr", "br", "section", "table", "blockquote"}


class P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.skip = 0
        self.inbody = False
        self.pre = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "div" and a.get("role") == "main":
            self.inbody = True
        if tag in ("script", "style"):
            self.skip += 1
        if tag == "pre":
            self.pre += 1
            self.out.append("\n```\n")
        elif tag in BLOCK:
            self.out.append("\n")
        if tag in ("h1", "h2", "h3", "h4"):
            self.out.append("#" * int(tag[1]) + " ")
        if tag == "li":
            self.out.append("- ")
        if tag == "code" and not self.pre:
            self.out.append("`")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip -= 1
        if tag == "pre":
            self.pre -= 1
            self.out.append("\n```\n")
        if tag == "code" and not self.pre:
            self.out.append("`")

    def handle_data(self, data):
        if self.skip:
            return
        if self.pre:
            self.out.append(data)
        else:
            self.out.append(" ".join(data.split()) if data.strip() else (" " if data else ""))


src, dst = sys.argv[1], sys.argv[2]
p = P()
p.feed(open(src, encoding="utf-8").read())
text = "".join(p.out)
import re
text = re.sub(r"\n\s*\n+", "\n\n", text)
open(dst, "w", encoding="utf-8").write(text)
print(dst, len(text.splitlines()))
