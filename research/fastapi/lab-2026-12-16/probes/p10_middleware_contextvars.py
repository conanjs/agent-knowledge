# contextvars across @app.middleware("http") (BaseHTTPMiddleware) and a pure ASGI middleware:
# a value set by the endpoint, read in the middleware after the endpoint returned.
import contextvars
from fastapi import FastAPI
from fastapi.testclient import TestClient

var = contextvars.ContextVar("var", default="unset")
app = FastAPI()

@app.middleware("http")
async def base_mw(request, call_next):
    var.set("set-by-middleware")
    resp = await call_next(request)
    resp.headers["x-after-base"] = var.get()
    return resp

@app.get("/")
async def h():
    seen = var.get(); var.set("set-by-endpoint"); return {"endpoint_saw": seen}

class PureASGI:
    def __init__(self, app): self.app = app
    async def __call__(self, scope, receive, send):
        await self.app(scope, receive, send)
        print("pure ASGI after app, scope", scope["type"], "var =", var.get())

app2 = FastAPI()
@app2.get("/")
async def h2():
    var.set("set-by-endpoint"); return {}
app2.add_middleware(PureASGI)

with TestClient(app) as c:
    r = c.get("/"); print("BaseHTTPMiddleware:", r.json(), "header x-after-base =", r.headers["x-after-base"])
with TestClient(app2) as c:
    c.get("/")
