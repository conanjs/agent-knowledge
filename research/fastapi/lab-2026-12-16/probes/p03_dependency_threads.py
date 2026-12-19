# Which thread runs a `def` dependency, an `async def` dependency, a `def` handler and an `async def` handler.
import threading
from typing import Annotated
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

app = FastAPI()
def sync_dep(): return threading.current_thread().name
async def async_dep(): return threading.current_thread().name

@app.get("/a")
async def a(s: Annotated[str, Depends(sync_dep)], x: Annotated[str, Depends(async_dep)]):
    return {"sync_dep": s, "async_dep": x, "async_handler": threading.current_thread().name}

@app.get("/s")
def s(s: Annotated[str, Depends(sync_dep)]):
    return {"sync_dep": s, "sync_handler": threading.current_thread().name}

with TestClient(app) as c:
    print(c.get("/a").json()); print(c.get("/s").json())
