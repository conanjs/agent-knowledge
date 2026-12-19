# Server-side behaviour under Uvicorn 0.57.0 and `fastapi run` (fastapi[standard] installed at run time):
# proxy headers, graceful shutdown of an in-flight request, @app.on_event, root_path, ORJSONResponse,
# a killed worker under --workers.
import os, signal, subprocess, sys, time, warnings
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--disable-pip-version-check", "fastapi[standard]==0.168.1"], check=True, capture_output=True)
import importlib.metadata as md
print("installed:", {p: md.version(p) for p in ["fastapi", "fastapi-cli", "uvicorn", "uvloop", "httptools"]})
import httpx

APP = '''
import asyncio, os
from fastapi import FastAPI, Request
app = FastAPI()
@app.get("/info")
def info(request: Request):
    return {"scheme": request.url.scheme, "host": request.url.hostname, "port": request.url.port,
            "client": [request.client.host, request.client.port], "root_path": request.scope.get("root_path"),
            "url_for": str(request.url_for("info")), "pid": os.getpid()}
@app.get("/slow")
async def slow():
    await asyncio.sleep(3); return {"done": True}
'''
open("/tmp/srv.py", "w").write(APP)

def start(args, env=None):
    p = subprocess.Popen(args, cwd="/tmp", stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env={**os.environ, **(env or {})})
    for _ in range(150):
        try: httpx.get("http://127.0.0.1:8020/info", timeout=1); return p
        except httpx.HTTPError: time.sleep(0.2)
    raise SystemExit("server did not start: " + p.stdout.read()[:500])
def stop(p):
    p.send_signal(signal.SIGTERM)
    try: return p.communicate(timeout=20)[0]
    except subprocess.TimeoutExpired: p.kill(); return p.communicate()[0]

H = {"X-Forwarded-Proto": "https", "X-Forwarded-For": "1.2.3.4:5678", "X-Forwarded-Host": "api.example", "X-Forwarded-Port": "8443"}
U = [sys.executable, "-m", "uvicorn", "srv:app", "--port", "8020"]
for label, args, env in [
    ("uvicorn defaults (client is 127.0.0.1)", U, None),
    ("uvicorn --forwarded-allow-ips 10.9.9.9", U + ["--forwarded-allow-ips", "10.9.9.9"], None),
    ("uvicorn, FORWARDED_ALLOW_IPS=10.9.9.9 env", U, {"FORWARDED_ALLOW_IPS": "10.9.9.9"}),
    ("uvicorn --no-proxy-headers", U + ["--no-proxy-headers"], None),
    ("fastapi run (defaults)", ["fastapi", "run", "srv.py", "--port", "8020"], None),
    ("uvicorn --root-path /api", U + ["--root-path", "/api"], None),
]:
    p = start(args, env)
    print(label, "->", httpx.get("http://127.0.0.1:8020/info", headers=H).json())
    stop(p)

# graceful shutdown with an in-flight request, no --timeout-graceful-shutdown
import threading
p = start(U); res = {}
def call():
    t = time.time()
    try: r = httpx.get("http://127.0.0.1:8020/slow", timeout=10); res["r"] = (r.status_code, r.json())
    except Exception as e: res["r"] = type(e).__name__
    res["t"] = round(time.time() - t, 1)
th = threading.Thread(target=call); th.start(); time.sleep(0.5)
t0 = time.time(); out = stop(p); th.join()
print("SIGTERM during a 3 s request: client got", res["r"], "after", res["t"], "s; server exited after", round(time.time() - t0, 1), "s")
print("  server log:", [l for l in out.splitlines() if "shutdown" in l.lower() or "waiting" in l.lower()][:4])

# @app.on_event, FastAPI(root_path=...), ORJSONResponse / UJSONResponse
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    ev = []
    a = FastAPI()
    try:
        @a.on_event("startup")
        def s(): ev.append("startup ran")
        with TestClient(a): pass
        print("@app.on_event('startup'):", ev or "did not run", "| warnings:", [str(x.message)[:120] for x in w if "on_event" in str(x.message) or "lifespan" in str(x.message).lower()])
    except Exception as e:
        print("@app.on_event:", type(e).__name__, str(e)[:160])
    w.clear()
    try:
        from fastapi.responses import ORJSONResponse, UJSONResponse
        print("ORJSONResponse/UJSONResponse import ok | warnings:", [str(x.message)[:140] for x in w])
    except Exception as e:
        print("ORJSONResponse import:", type(e).__name__, str(e)[:160])
    w.clear()
    b = FastAPI(root_path="/api")
    @b.get("/info")
    def bi(): return {}
    print("FastAPI(root_path='/api') warnings:", [str(x.message)[:140] for x in w])
open("/tmp/srv2.py", "w").write(APP.replace("app = FastAPI()", 'app = FastAPI(root_path="/api")'))
p = subprocess.Popen([sys.executable, "-m", "uvicorn", "srv2:app", "--port", "8020", "--root-path", "/api"], cwd="/tmp", stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
for _ in range(150):
    try: r = httpx.get("http://127.0.0.1:8020/info", timeout=1); break
    except httpx.HTTPError: time.sleep(0.2)
print("FastAPI(root_path='/api') + --root-path /api ->", r.json()["root_path"], r.json()["url_for"])
stop(p)

# --workers 2: kill -9 one worker
p = start(U + ["--workers", "2"])
pids = {httpx.get("http://127.0.0.1:8020/info").json()["pid"] for _ in range(20)}
victim = sorted(pids)[0]; os.kill(victim, signal.SIGKILL); time.sleep(3)
after = {httpx.get("http://127.0.0.1:8020/info").json()["pid"] for _ in range(20)}
out = stop(p)
print("--workers 2: pids seen", sorted(pids), "| killed", victim, "| pids after", sorted(after))
print("  server log:", [l for l in out.splitlines() if "died" in l.lower() or "spawn" in l.lower() or "child process" in l.lower()][:4])
