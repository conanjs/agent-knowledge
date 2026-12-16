# Testing items: AsyncClient + ASGITransport and lifespan; a mounted sub-app and the parent's
# dependency_overrides; the httpx deprecation warning under -W error.
import asyncio, subprocess, sys, httpx
from contextlib import asynccontextmanager
from typing import Annotated
from fastapi import Depends, FastAPI, Request

events = []
@asynccontextmanager
async def lifespan(app):
    events.append("startup"); yield {"ready": True}; events.append("shutdown")

def real(): return "real"
app = FastAPI(lifespan=lifespan)
@app.get("/")
def root(request: Request, v: Annotated[str, Depends(real)]):
    return {"ready": getattr(request.state, "ready", None), "dep": v}
sub = FastAPI()
@sub.get("/x")
def subx(v: Annotated[str, Depends(real)]): return {"dep": v}
app.mount("/sub", sub)

async def main():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        print("AsyncClient+ASGITransport:", (await c.get("/")).json(), "lifespan events:", events)
asyncio.run(main())

from fastapi.testclient import TestClient
app.dependency_overrides[real] = lambda: "override"
with TestClient(app) as c:
    print("parent route with override:", c.get("/").json())
    print("mounted sub-app route with parent's override:", c.get("/sub/x").json())

r = subprocess.run([sys.executable, "-W", "error", "-c", "import fastapi.testclient"], capture_output=True, text=True)
print("import fastapi.testclient under -W error: exit", r.returncode, "|", (r.stderr.strip().splitlines() or [""])[-1][:200])
