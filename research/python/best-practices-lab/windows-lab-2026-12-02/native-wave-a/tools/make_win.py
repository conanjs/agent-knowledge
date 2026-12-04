"""Make the Windows copies of the probes that assume a POSIX layout, and print the diff of each.
Usage: python -I make_win.py <probes dir> <run dir>"""
import difflib, shutil, sys
from pathlib import Path

src, run = Path(sys.argv[1]), Path(sys.argv[2])
CHANGES = {
    'probe_projects.py': [('tempfile.mkdtemp(prefix="projlab-", dir="/tmp/pylab")', 'tempfile.mkdtemp(prefix="projlab-")')],
    'probe_testing.py': [('tempfile.mkdtemp(prefix="testlab-", dir="/tmp/pylab")', 'tempfile.mkdtemp(prefix="testlab-")')],
    'probe_text.py': [('tempfile.mkdtemp(prefix="textlab-", dir="/tmp/pylab")', 'tempfile.mkdtemp(prefix="textlab-")'),
                      # On Windows os.replace fails while the reader holds the target open: count the failures instead
                      # of ending the main thread (which left the reader thread running and the process hung).
                      ('    end = time.perf_counter() + 1.5; k = 0\n',
                       '    end = time.perf_counter() + 1.5; k = 0; failed = []\n'),
                      ('        writer("AB"[k % 2]); k += 1\n',
                       '        try: writer("AB"[k % 2])\n'
                       '        except PermissionError as e: failed.append(f"{type(e).__name__} [WinError {e.winerror}]")\n'
                       '        k += 1\n'),
                      ('    print(f"{writer.__name__:12s} writes={k:4d} reads={reads:5d} torn reads={torn}")\n',
                       '    print(f"{writer.__name__:12s} writes={k:4d} reads={reads:5d} torn reads={torn}")\n'
                       '    print(f"{writer.__name__:12s} writes that raised: {len(failed)} {sorted(set(failed))}")\n')],
    'probe_projects_container.py': [('py = f"{env}/bin/python"', 'py = f"{env}/Scripts/python.exe"')],
}
for p in sorted(src.glob('*.py')):
    shutil.copyfile(p, run / p.name)
for name, reps in CHANGES.items():
    old = (src / name).read_text(encoding='utf-8')
    new = old
    for a, b in reps:
        assert new.count(a) == 1, (name, a)
        new = new.replace(a, b)
    (run / name).write_text(new, encoding='utf-8', newline='\n')
    sys.stdout.writelines(difflib.unified_diff(old.splitlines(True), new.splitlines(True), name, name + ' (Windows copy)', n=0))
