# Under Uvicorn 0.57.0: a client that disconnects in the middle of a StreamingResponse; does the
# generator's finally run? Also the response headers of StreamingResponse and EventSourceResponse.
import subprocess, sys, time, httpx
code = '''
import asyncio
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.sse import EventSourceResponse
app = FastAPI()
async def gen():
    i = 0
    try:
        while True:
            yield f"chunk {i}\\n"; i += 1; await asyncio.sleep(0.1)
    finally:
        print(f"generator finally ran after {i} chunks", flush=True)
@app.get("/stream")
async def stream(): return StreamingResponse(gen(), media_type="text/plain")
@app.get("/sse", response_class=EventSourceResponse)
async def sse():
    yield {"n": 1}
'''
open("/tmp/stream_app.py", "w").write(code)
p = subprocess.Popen([sys.executable, "-m", "uvicorn", "stream_app:app", "--app-dir", "/tmp", "--port", "8012"],
                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
for _ in range(100):
    try: httpx.get("http://127.0.0.1:8012/sse"); break
    except httpx.ConnectError: time.sleep(0.2)
with httpx.stream("GET", "http://127.0.0.1:8012/stream") as r:
    print("StreamingResponse headers:", dict(r.headers))
    got = 0
    for line in r.iter_lines():
        got += 1
        if got == 3: break
print("client closed after", got, "lines")
r = httpx.get("http://127.0.0.1:8012/sse")
print("EventSourceResponse headers:", dict(r.headers), "body:", repr(r.text))
time.sleep(1.0); p.terminate()
out = p.communicate(timeout=10)[0]
for l in out.splitlines():
    if "finally" in l or "Error" in l or "Traceback" in l: print("server:", l[:200])
