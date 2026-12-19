# Exceptions and yield dependencies: an HTTPException from the handler seen by the dependency;
# a dependency that catches an exception without re-raising.
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

seen = []
async def watching():
    try:
        yield
    except HTTPException as e:
        seen.append(f"dep saw HTTPException {e.status_code}"); raise

async def swallowing():
    try:
        yield
    except ValueError:
        seen.append("dep swallowed ValueError")   # no raise

app = FastAPI()
@app.get("/http")
async def http(_: Annotated[None, Depends(watching)]):
    raise HTTPException(404, "nope")

@app.get("/swallow")
async def swallow(_: Annotated[None, Depends(swallowing)]):
    raise ValueError("boom")

with TestClient(app, raise_server_exceptions=False) as c:
    r = c.get("/http"); print("/http ->", r.status_code, r.json(), seen)
    try:
        r = c.get("/swallow"); print("/swallow ->", r.status_code, r.text[:80], seen)
    except Exception as e:
        print("/swallow raised:", type(e).__name__, str(e)[:150], seen)

with TestClient(app) as c:   # raise_server_exceptions=True: show what the test client re-raises
    try:
        c.get("/swallow")
    except Exception as e:
        print("/swallow re-raised in the test client:", type(e).__name__, "-", str(e)[:200])
