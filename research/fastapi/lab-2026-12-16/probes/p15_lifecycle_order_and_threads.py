# Order of function-scope and request-scope yield cleanup, background tasks and an @app.middleware("http")
# response path; threads of a sync yield dependency and a sync class dependency; a def WebSocket endpoint;
# an exception in the first of two background tasks; BaseHTTPMiddleware reading the body in dispatch.
import threading
from typing import Annotated
from fastapi import BackgroundTasks, Depends, FastAPI, Request, WebSocket
from fastapi.testclient import TestClient

log = []
def t(): return "loop" if threading.current_thread() is threading.main_thread() or "portal" in threading.current_thread().name else "worker"

app = FastAPI()
@app.middleware("http")
async def mw(request: Request, call_next):
    resp = await call_next(request); log.append("middleware: after call_next"); return resp

async def fdep():
    yield; log.append("function-scope yield: cleanup")
async def rdep():
    yield; log.append("request-scope yield: cleanup")
def sync_ydep():
    log.append(f"sync yield dep setup on {t()}"); yield; log.append(f"sync yield dep cleanup on {t()}")
class SyncClassDep:
    def __init__(self): log.append(f"sync class dependency __init__ on {t()}")

@app.get("/order")
async def order(_f: Annotated[None, Depends(fdep, scope="function")], _r: Annotated[None, Depends(rdep, scope="request")],
                _s: Annotated[None, Depends(sync_ydep)], _c: Annotated[SyncClassDep, Depends()], bt: BackgroundTasks):
    bt.add_task(lambda: log.append("background task"))
    log.append("handler returns"); return {}

@app.get("/bg-error")
async def bg_error(bt: BackgroundTasks):
    def first(): log.append("task 1 raises"); raise RuntimeError("task 1")
    bt.add_task(first); bt.add_task(lambda: log.append("task 2 ran"))
    return {"ok": True}

@app.websocket("/ws-def")
def ws_def(websocket: WebSocket):
    pass

app2 = FastAPI()
@app2.middleware("http")
async def read_body(request: Request, call_next):
    body = await request.body(); log.append(f"middleware read {len(body)} bytes"); return await call_next(request)
@app2.post("/echo")
async def echo(request: Request): return {"endpoint_read": (await request.body()).decode()}

with TestClient(app) as c:
    log.clear(); c.get("/order"); print("order:", log)
    log.clear()
    try:
        r = c.get("/bg-error"); print("bg-error client got:", r.status_code, r.json(), log)
    except Exception as e:
        print("bg-error: test client re-raised", type(e).__name__, e, "| log:", log)
    try:
        with c.websocket_connect("/ws-def") as ws: ws.send_text("x")
        print("def websocket: connected")
    except Exception as e:
        print("def websocket:", type(e).__name__, str(e)[:160])
with TestClient(app, raise_server_exceptions=False) as c:
    log.clear(); r = c.get("/bg-error"); print("bg-error, raise_server_exceptions=False: client got", r.status_code, r.json(), log)
with TestClient(app2) as c:
    log.clear(); r = c.post("/echo", content=b"hello"); print("BaseHTTPMiddleware body:", r.status_code, r.json(), log)
