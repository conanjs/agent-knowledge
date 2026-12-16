# The per-request dependency cache, use_cache=False, and a new request.
from typing import Annotated
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

calls = {"cached": 0, "uncached": 0}
def cached(): calls["cached"] += 1; return calls["cached"]
def uncached(): calls["uncached"] += 1; return calls["uncached"]
def sub1(v: Annotated[int, Depends(cached)], u: Annotated[int, Depends(uncached, use_cache=False)]): return (v, u)
def sub2(v: Annotated[int, Depends(cached)], u: Annotated[int, Depends(uncached, use_cache=False)]): return (v, u)

app = FastAPI()
@app.get("/")
def h(a: Annotated[tuple, Depends(sub1)], b: Annotated[tuple, Depends(sub2)], c: Annotated[int, Depends(cached)]):
    return {"sub1": a, "sub2": b, "direct": c}

with TestClient(app) as c:
    print("request 1:", c.get("/").json(), calls)
    print("request 2:", c.get("/").json(), calls)
