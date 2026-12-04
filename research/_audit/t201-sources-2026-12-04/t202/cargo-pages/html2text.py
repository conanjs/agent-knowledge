# Converts a fetched Cargo Book page to text: keeps <main>, drops scripts and styles, strips tags,
# unescapes entities and removes blank lines. Usage: python -I html2text.py page.html  (writes page.txt)
import re, sys, html
t = open(sys.argv[1], encoding='utf-8').read()
m = re.search(r'<main>(.*)</main>', t, re.S); t = m.group(1) if m else t
t = re.sub(r'<(script|style)[^>]*>.*?</\1>', '', t, flags=re.S)
t = re.sub(r'<br\s*/?>|</p>|</li>|</h\d>|</tr>|</pre>|</dt>|</dd>', '\n', t)
t = html.unescape(re.sub(r'<[^>]+>', '', t))
t = re.sub(r'\n\s*\n+', '\n', t)
open(sys.argv[1][:-5] + '.txt', 'w', encoding='utf-8', newline='\n').write(t)
