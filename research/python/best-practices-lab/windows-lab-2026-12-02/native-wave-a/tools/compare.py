"""Diff each native Windows output against the output the deep dive prints for the same probe (macOS default build
unless noted). Usage: python -I compare.py <deep dive> <out dir>"""
import difflib, sys
from pathlib import Path

doc, out = sys.argv[1], Path(sys.argv[2])
L = open(doc, encoding='utf-8').read().splitlines()


def text_block(code_start, nth=0):
    """The nth ```text block after the python block that starts at line code_start."""
    i = code_start - 1
    j = i + 1
    while not L[j].startswith('```'):
        j += 1
    k, seen = j + 1, -1
    while True:
        if L[k] == '```text':
            seen += 1
            e = k + 1
            while not L[e].startswith('```'):
                e += 1
            if seen == nth:
                return L[k + 1:e]
            k = e
        k += 1


PAIRS = [('default__probe_idioms.txt', 248, 0), ('default__probe_oo_OO.txt', 492, 0),
         ('default__probe_functions.txt', 520, 0), ('default__probe_classes.txt', 709, 0),
         ('default__probe_frozen.txt', 993, 0), ('default__probe_radd.txt', 1038, 0),
         ('default__probe_errors.txt', 1281, 0), ('default__probe_typing.txt', 1533, 0),
         ('default__probe_specialize.txt', 2084, 0), ('ft__probe_specialize.txt', 2084, 1),
         ('default__probe_builtins.txt', 2131, 0), ('default__probe_memory.txt', 2320, 0),
         ('ft__probe_memory.txt', 2320, 1), ('default__probe_xml.txt', 2831, 0),
         ('default__probe_text.txt', 3282, 0), ('default__probe_projects.txt', 3469, 0),
         ('default__probe_projects_container.txt', 3604, 0), ('default__probe_testing.txt', 3648, 0)]
if 'synchronization' in doc:
    PAIRS = [('default__sync_threads.txt', 116, 0), ('ft__sync_threads.txt', 116, 1),
             ('default__sync_processes.txt', 533, 0), ('default__sync_asyncio.txt', 701, 0),
             ('default__probe_longer.txt', 940, 0), ('ft__probe_longer.txt', 940, 0),
             ('default__probe_nocall.txt', 972, 0), ('ft__probe_nocall.txt', 972, 1),
             ('default__probe_switch.txt', 1003, 0), ('ft__probe_switch.txt', 1003, 1),
             ('default__probe_repeat.txt', 1044, 0), ('ft__probe_repeat.txt', 1044, 1),
             ('default__probe_ctx_threads.txt', 1093, 0), ('ft__probe_ctx_threads.txt', 1093, 0),
             ('default__probe_ctx_pool.txt', 1114, 0), ('ft__probe_ctx_pool.txt', 1114, 0),
             ('default__probe_rwlock_starve.txt', 1135, 0), ('ft__probe_rwlock_starve.txt', 1135, 1),
             ('default__rw_writer_pref.txt', 1236, 0), ('ft__rw_writer_pref.txt', 1236, 1),
             ('default__probe_as6.txt', 1164, 0), ('default__probe_mp_bsem.txt', 1191, 0),
             ('ft__probe_mp_bsem.txt', 1191, 1), ('default__as6_nowake.txt', 1275, 0), ('ft__as6_nowake.txt', 1275, 0),
             ('default__bsem1.txt', 1297, 0), ('ft__bsem1.txt', 1297, 1)]
for name, start, nth in PAIRS:
    p = out / name
    if not p.exists():
        print(f'#### {name}: missing'); continue
    win = p.read_text(encoding='utf-8', errors='replace').splitlines()
    exit_line = win[-1] if win and win[-1].startswith('exit=') else '(no exit line)'
    win = win[:-1] if win and win[-1].startswith('exit=') else win
    mac = text_block(start, nth)
    diff = [l for l in difflib.unified_diff(mac, win, 'doc', 'windows', n=0, lineterm='') if not l.startswith('@@')]
    print(f'#### {name}: {exit_line}, {len(mac)} doc lines, {len(win)} Windows lines, {len(diff) - 2 if diff else 0} changed lines')
    print('\n'.join(diff[2:]))
