"""Why PY-Q13's doctest printed nothing on Windows: the probe starts its child interpreters with env={}.
Runs the same doctest with an empty environment and with SYSTEMROOT only. Run: python -I empty_env_win.py"""
import os, subprocess, sys, tempfile, textwrap
from pathlib import Path

print(sys.version.split()[0], "|", sys.platform)
work = Path(tempfile.mkdtemp(prefix="envlab-"))
(work / "money.py").write_text(textwrap.dedent('''\
    def cents(amount):
        """Convert an amount in euros to cents.

        >>> cents(1.15)
        115
        """
        return int(amount * 100)
    '''), encoding="utf-8")
for label, env in (("env={}", {}), ("env={'SYSTEMROOT': ...}", {"SYSTEMROOT": os.environ["SYSTEMROOT"]})):
    r = subprocess.run([sys.executable, "-I", "-m", "doctest", "money.py"], cwd=work, capture_output=True, text=True, env=env)
    lines = [l for l in (r.stdout + r.stderr).splitlines() if l.strip()]
    print(f"{label:26s} exit {r.returncode} | first lines: {lines[:3]} | last: {lines[-1:] }")
for label, env in (("env={}", {}), ("env={'SYSTEMROOT': ...}", {"SYSTEMROOT": os.environ["SYSTEMROOT"]})):
    r = subprocess.run([sys.executable, "-I", "-c", "import random; print('random ok', random.random() < 1)"], capture_output=True, text=True, env=env)
    print(f"{label:26s} import random: exit {r.returncode} | {(r.stdout + r.stderr).strip().splitlines()[-1:]}")
