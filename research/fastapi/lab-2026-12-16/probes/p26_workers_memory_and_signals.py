# T-217: per-worker memory with --workers, and SIGTTIN / SIGTTOU on Uvicorn's supervisor.
import os, signal, subprocess, sys, time, httpx
APP_SMALL = "from fastapi import FastAPI\nimport os\napp = FastAPI()\n@app.get('/pid')\ndef pid(): return {'pid': os.getpid()}\n"
APP_BIG = APP_SMALL + "BIG = bytearray(200 * 1024 * 1024)\nfor i in range(0, len(BIG), 4096): BIG[i] = 1\n"
open("/tmp/small.py", "w").write(APP_SMALL); open("/tmp/big.py", "w").write(APP_BIG)

def rss_kb(pid):
    for line in open(f"/proc/{pid}/status"):
        if line.startswith("VmRSS"): return int(line.split()[1])
def children(ppid):
    out = []
    for d in os.listdir("/proc"):
        if d.isdigit():
            try:
                f = open(f"/proc/{d}/stat").read().rsplit(")", 1)[1].split()
                if int(f[1]) == ppid: out.append(int(d))
            except OSError: pass
    return out
def cmd(pid): return open(f"/proc/{pid}/cmdline", "rb").read().replace(b"\0", b" ").decode()[:90]
def workers(master):  # worker processes are spawned with multiprocessing's spawn_main; the resource tracker is not a worker
    return sorted(p for p in children(master) if "spawn_main" in cmd(p))
def start(mod, n):
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", f"{mod}:app", "--port", "8030", "--workers", str(n)], cwd="/tmp", stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for _ in range(300):
        try: httpx.get("http://127.0.0.1:8030/pid", timeout=1); break
        except httpx.HTTPError: time.sleep(0.2)
    time.sleep(2)
    return p
def stop(p):
    p.send_signal(signal.SIGTERM); return p.communicate(timeout=30)[0]

for mod in ["small", "big"]:
    p = start(mod, 2)
    ws = workers(p.pid)
    print(f"{mod}: children of the supervisor:", [(c, cmd(c)) for c in children(p.pid)])
    print(f"{mod}: supervisor rss {rss_kb(p.pid)} kB; workers {[(w, rss_kb(w)) for w in ws]}")
    stop(p)

p = start("small", 2)
print("start: workers", len(workers(p.pid)))
p.send_signal(signal.SIGTTIN); time.sleep(4)
print("after SIGTTIN: workers", len(workers(p.pid)))
p.send_signal(signal.SIGTTOU); time.sleep(4)
print("after SIGTTOU: workers", len(workers(p.pid)))
seen = {httpx.get("http://127.0.0.1:8030/pid").json()["pid"] for _ in range(30)}
print("distinct pids answering after SIGTTOU:", len(seen))
out = stop(p)
print("log lines:", [l for l in out.splitlines() if any(k in l for k in ("SIGTTIN", "SIGTTOU", "Started server process", "Terminating", "Spawning", "Shutting down"))][:12])
