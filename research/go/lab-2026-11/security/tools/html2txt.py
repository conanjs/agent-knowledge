#!/usr/bin/env python3
"""Convert saved HTML pages to plain text (stdlib only) for reading the release notes."""
import html
import re
import sys
from html.parser import HTMLParser

BLOCK = {"p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6", "pre", "tr", "br", "dt", "dd", "section", "table", "ul", "ol", "blockquote"}
SKIP = {"script", "style", "svg"}


class P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in SKIP:
            self.skip += 1
            return
        if tag in BLOCK:
            self.out.append("\n")
        if tag in ("h1", "h2", "h3", "h4"):
            self.out.append("#" * int(tag[1]) + " ")
            ids = [v for k, v in attrs if k == "id"]
            if ids:
                self.out.append("{#" + ids[0] + "} ")
        if tag == "code":
            self.out.append("`")
        if tag == "li":
            self.out.append("- ")

    def handle_startendtag(self, tag, attrs):
        if tag in SKIP:
            return
        if tag in BLOCK:
            self.out.append("\n")

    def handle_endtag(self, tag):
        if tag in SKIP:
            self.skip = max(0, self.skip - 1)
            return
        if tag == "code":
            self.out.append("`")
        if tag in BLOCK:
            self.out.append("\n")

    def handle_data(self, data):
        if self.skip:
            return
        self.out.append(data)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    with open(src, encoding="utf-8", errors="replace") as f:
        p = P()
        p.feed(f.read())
    text = "".join(p.out)
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    with open(dst, "w", encoding="utf-8") as f:
        f.write(html.unescape(text))


if __name__ == "__main__":
    main()
