"""Is the Windows console-script launcher that pip writes reproducible?

usage: python -I launcher_check.py <work folder> <wheel>

Creates <work>/launcher-venv, then installs the wheel four times with
--force-reinstall: twice without SOURCE_DATE_EPOCH and twice with it, 3 seconds
apart (a zip stores times in 2-second steps). After each install it prints the
launcher's size and SHA-256, the #! line written between the launcher and the
zip (with the work folder replaced by <W>), and the date of __main__.py in the
appended zip. Windows only: elsewhere pip writes a plain script.
"""

import hashlib
import io
import os
import re
import subprocess
import sys
import time
import zipfile

work, wheel = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
venv = os.path.join(work, "launcher-venv")
subprocess.run([sys.executable, "-m", "venv", "--clear", venv], check=True)
py = os.path.join(venv, "Scripts", "python.exe")
exe = os.path.join(venv, "Scripts", "lab-greet.exe")
pip_version = subprocess.run([py, "-m", "pip", "--version"], capture_output=True, text=True).stdout.split()[1]
print(f"pip in the venv: {pip_version}")


def install(epoch):
    env = {k: v for k, v in os.environ.items() if k != "SOURCE_DATE_EPOCH" and not k.startswith("PIP_")}
    env["PIP_DISABLE_PIP_VERSION_CHECK"] = "1"
    if epoch:
        env["SOURCE_DATE_EPOCH"] = epoch
    subprocess.run([py, "-m", "pip", "install", "-q", "--no-deps", "--force-reinstall", wheel],
                   check=True, env=env)
    data = open(exe, "rb").read()
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        info = z.getinfo("__main__.py")
    zip_start = data.rfind(b"PK\x03\x04")
    shebang_at = data.rfind(b"#!", 0, zip_start)
    shebang = data[shebang_at:zip_start].decode("utf-8", "replace")
    for prefix in {work, os.path.realpath(work)}:
        shebang = re.sub(re.escape(prefix), "<W>", shebang, flags=re.IGNORECASE)
    print(f"  size={len(data)}  sha256={hashlib.sha256(data).hexdigest()[:16]}  "
          f"shebang={shebang!r}  __main__.py date_time={info.date_time}")
    return hashlib.sha256(data).hexdigest()


for epoch in (None, "1580601600"):
    print(f"SOURCE_DATE_EPOCH={epoch or '(unset)'}")
    first = install(epoch)
    time.sleep(3)
    second = install(epoch)
    print(f"  the two launchers are identical: {first == second}")
