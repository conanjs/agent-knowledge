"""Build the wave-B folders from the run folder.
quiet/: the timed scripts with one Windows change (os.getloadavg exists only on Unix; print nan instead).
smoke/: the same, with tiny counts, to test the runner end to end.
Usage: python -I make_quiet.py <run dir> <quiet dir> <smoke dir>"""
import difflib, re, shutil, sys
from pathlib import Path

run, quiet, smoke = (Path(a) for a in sys.argv[1:4])
TIMED = ['bench_perf.py', 'bench_builtins.py', 'bench_passwords.py', 'bench_manager.py', 'probe_classes.py',
         'probe_testing.py', 'sync_threads.py', 'probe_rwlock_starve.py', 'rw_writer_pref.py', 'as6_nowake.py',
         'sync_pipeline.py', 'rr1_one_thread.py', 'summarize_perf.py', 'summarize_timed.py']
LOAD = ('os.getloadavg()', '(os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3)')
# Tiny counts for the smoke test only: one round, one repeat, small `number` values.
SMOKE = {
    'bench_perf.py': [(r'^ROUNDS = 5$', 'ROUNDS = 1'), (r'repeat=3', 'repeat=1')],
    'bench_builtins.py': [(r'^ROUNDS = 5$', 'ROUNDS = 1'), (r'repeat=3', 'repeat=1')],
    'bench_passwords.py': [(r'for _ in range\(7\):', 'for _ in range(1):')],
    'bench_manager.py': [(r'for _ in range\(5\):', 'for _ in range(1):'), (r'repeat=3', 'repeat=1')],
    'probe_classes.py': [(r'for _ in range\(7\):', 'for _ in range(1):'), (r'number=200_000, repeat=3', 'number=2_000, repeat=1')],
    'probe_testing.py': [(r'number=100_000, repeat=3\)\) / 100_000', 'number=1_000, repeat=1)) / 1_000')],
}
for d in (quiet, smoke):
    d.mkdir(parents=True, exist_ok=True)
for name in TIMED:
    src = (run / name).read_text(encoding='utf-8')
    q = src.replace(*LOAD)
    (quiet / name).write_text(q, encoding='utf-8', newline='\n')
    if q != src:
        sys.stdout.writelines(difflib.unified_diff(src.splitlines(True), q.splitlines(True), name, name + ' (Windows copy)', n=0))
    s = q
    for pat, rep in SMOKE.get(name, []):
        s, k = re.subn(pat, rep, s, flags=re.M)
        assert k >= 1, (name, pat)
    (smoke / name).write_text(s, encoding='utf-8', newline='\n')
