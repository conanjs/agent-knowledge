# Lifespan runs with `with TestClient(app)` and not without; lifespan state reaches request.state.
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

events = []
@asynccontextmanager
async def lifespan(app):
    events.append("startup"); yield {"pool": "pool-1"}; events.append("shutdown")

app = FastAPI(lifespan=lifespan)
@app.get("/")
def h(request: Request): return {"pool": getattr(request.state, "pool", None)}

c = TestClient(app)
try:
    print("without with:", c.get("/").json(), events)
except Exception as e:
    print("without with: raised", type(e).__name__, str(e)[:100], events)
with TestClient(app) as c:
    print("with with:", c.get("/").json(), events)
print("after exit:", events)
