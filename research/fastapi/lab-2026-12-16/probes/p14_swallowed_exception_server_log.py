# Under a real Uvicorn server: what the client gets and what the server logs when a `yield`
# dependency swallows the handler's exception.
import subprocess, sys, time, httpx
code = '''
from typing import Annotated
from fastapi import Depends, FastAPI
async def swallowing():
    try:
        yield
    except ValueError:
        pass
app = FastAPI()
@app.get("/swallow")
async def h(_: Annotated[None, Depends(swallowing)]):
    raise ValueError("boom")
'''
open("/tmp/swallow_app.py", "w").write(code)
p = subprocess.Popen([sys.executable, "-m", "uvicorn", "swallow_app:app", "--app-dir", "/tmp", "--port", "8011"],
                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
for _ in range(100):   # wait up to 20 s for the server to listen
    try:
        r = httpx.get("http://127.0.0.1:8011/swallow"); break
    except httpx.ConnectError:
        time.sleep(0.2)
print("client got:", r.status_code, r.text)
time.sleep(0.5); p.terminate()
out = p.communicate(timeout=10)[0]
lines = [l for l in out.splitlines() if l.strip()]
print("server log lines:", len(lines))
for l in lines:
    if "Error" in l or "ERROR" in l or "Exception" in l or "GET /swallow" in l:
        print("  ", l[:220])
