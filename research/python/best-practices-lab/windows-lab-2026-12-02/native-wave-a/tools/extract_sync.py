"""Extract the synchronization probes from the two concurrency docs, and check the earlier copies against them.
Usage: python -I extract_sync.py <sync deep dive> <primitives doc> <earlier pylab-ft folder> <out dir>"""
import sys
from pathlib import Path

sync_doc, prim_doc, earlier, out = sys.argv[1], sys.argv[2], Path(sys.argv[3]), Path(sys.argv[4])


def block(doc, start):
    lines = open(doc, encoding='utf-8').read().splitlines()
    i = start - 1
    assert lines[i] == '```python', (doc, start, lines[i])
    j = i + 1
    while not lines[j].startswith('```'):
        j += 1
    return '\n'.join(lines[i + 1:j]) + '\n'


SYNC = {116: 'sync_threads.py', 533: 'sync_processes.py', 635: 'bench_manager.py', 701: 'sync_asyncio.py',
        940: 'probe_longer.py', 972: 'probe_nocall.py', 1003: 'probe_switch.py', 1044: 'probe_repeat.py',
        1093: 'probe_ctx_threads.py', 1114: 'probe_ctx_pool.py', 1164: 'probe_as6.py', 1191: 'probe_mp_bsem.py',
        1275: 'as6_nowake.py', 1297: 'bsem1.py', 1366: 'rr1_one_thread.py'}
for start, name in SYNC.items():
    (out / name).write_text(block(sync_doc, start), encoding='utf-8', newline='\n')
prim_lines = open(prim_doc, encoding='utf-8').read().splitlines()
k = next(i for i, l in enumerate(prim_lines) if l.startswith('`python3.15 -I sync_pipeline.py`'))
while prim_lines[k] != '```python':   # the script is printed just above its command line
    k -= 1
(out / 'sync_pipeline.py').write_text(block(prim_doc, k + 1), encoding='utf-8', newline='\n')

# The two assembled probes (RR6, RR6b) come from the earlier run; check that each doc fragment is inside them.
sync_text = open(sync_doc, encoding='utf-8').read()
for name in ('probe_rwlock_starve.py', 'rw_writer_pref.py'):
    src = (earlier / name).read_text(encoding='utf-8')
    (out / name).write_text(src, encoding='utf-8', newline='\n')
for name in sorted(p.name for p in out.glob('*.py')):
    e = earlier / name
    if e.exists():
        same = e.read_text(encoding='utf-8').replace('\r\n', '\n') == (out / name).read_text(encoding='utf-8')
        print(f'{name}: earlier copy {"identical" if same else "DIFFERS"}')
    else:
        print(f'{name}: no earlier copy')
for frag_start in (1136, 1237):  # RR6 driver, RR6b class
    lines = sync_text.splitlines()
    i = frag_start - 1
    j = i
    while not lines[j].startswith('```'):
        j += 1
    frag = '\n'.join(lines[i:j])
    target = 'probe_rwlock_starve.py' if frag_start == 1136 else 'rw_writer_pref.py'
    print(f'doc fragment at line {frag_start} inside {target}:', frag in (out / target).read_text(encoding='utf-8'))
