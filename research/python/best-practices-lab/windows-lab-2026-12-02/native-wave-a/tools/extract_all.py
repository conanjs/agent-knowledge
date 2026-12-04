"""Extract the deep dive's probe scripts by the line where each fence starts.
Usage: python -I extract_all.py <doc.md> <out dir>"""
import sys
from pathlib import Path

MAP = {248: 'probe_idioms.py', 492: 'probe_oo.py', 520: 'probe_functions.py', 709: 'probe_classes.py',
       993: 'probe_frozen.py', 1038: 'probe_radd.py', 1076: 'summarize_timed.py', 1281: 'probe_errors.py',
       1533: 'probe_typing.py', 1657: 'bench_perf.py', 1879: 'summarize_perf.py', 2084: 'probe_specialize.py',
       2131: 'probe_builtins.py', 2160: 'bench_builtins.py', 2320: 'probe_memory.py', 2831: 'probe_xml.py',
       2890: 'bench_passwords.py', 3282: 'probe_text.py', 3469: 'probe_projects.py', 3604: 'probe_pip.py',
       3648: 'probe_testing.py'}
doc, out = sys.argv[1], Path(sys.argv[2])
lines = open(doc, encoding='utf-8').read().splitlines()
for start, name in MAP.items():
    i = start - 1
    assert lines[i] == '```python', (start, lines[i])
    j = i + 1
    while not lines[j].startswith('```'):
        j += 1
    (out / name).write_text('\n'.join(lines[i + 1:j]) + '\n', encoding='utf-8', newline='\n')
    print(f'{name}: doc lines {i + 2}-{j}, first: {lines[i + 1][:90]}')
