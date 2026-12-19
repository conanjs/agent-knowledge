# Dependency items the docs leave open: run order across app/router/decorator/parameter dependencies,
# SecurityScopes order, Depends + Security on one dependency, overrides and sub-dependencies,
# callable-instance override keys, Security(scope=, max_concurrency=), yield exit vs http middleware.
import inspect
from typing import Annotated
from fastapi import APIRouter, Depends, FastAPI, Security
from fastapi.security import SecurityScopes
from fastapi.testclient import TestClient

log = []
def mk(name):
    def dep(): log.append(name)
    return dep

# (4) run order
app = FastAPI(dependencies=[Depends(mk("app"))])
router = APIRouter(dependencies=[Depends(mk("APIRouter(...)"))])
@router.get("/order", dependencies=[Depends(mk("decorator"))])
def order(_: Annotated[None, Depends(mk("parameter"))]): log.append("handler")
app.include_router(router, dependencies=[Depends(mk("include_router(...)"))])

# (1) SecurityScopes order, docs example shape
def get_current_user(security_scopes: SecurityScopes): return list(security_scopes.scopes)
def get_current_active_user(u: Annotated[list, Security(get_current_user, scopes=["me"])]): return u
@app.get("/scopes")
def read_own_items(u: Annotated[list, Security(get_current_active_user, scopes=["items"])]): return {"scopes": u}

# (8) one dependency through Depends and Security(scopes=...) in one request
calls = {"n": 0}
def counted(security_scopes: SecurityScopes): calls["n"] += 1; return list(security_scopes.scopes)
@app.get("/both")
def both(a: Annotated[list, Depends(counted)], b: Annotated[list, Security(counted, scopes=["x"])]):
    return {"via_depends": a, "via_security": b, "calls": calls["n"]}

# (5) override: do the original's sub-dependencies run?
def sub(): log.append("original's sub-dependency")
def original(_: Annotated[None, Depends(sub)]): return "original"
def replacement(): return "replacement"
@app.get("/override")
def ov(v: Annotated[str, Depends(original)]): return {"value": v}

# (6) callable instance as dependency and as override key
class Checker:
    def __init__(self, word): self.word = word
    def __call__(self): return self.word
checker = Checker("real")
@app.get("/instance")
def inst(v: Annotated[str, Depends(checker)]): return {"value": v}

# (3) yield exit vs @app.middleware("http")
app3 = FastAPI()
@app3.middleware("http")
async def mw(request, call_next):
    resp = await call_next(request); log.append("middleware after call_next"); return resp
for path, scope in [("/default", None), ("/function", "function")]:
    async def ydep():
        yield
        log.append("yield dep after yield")
    def mkroute(dep, scope):
        async def h(_: Annotated[None, Depends(dep, scope=scope)]): log.append("handler"); return {}
        return h
    app3.get(path)(mkroute(ydep, scope))

print("(7) Security signature:", inspect.signature(Security))
with TestClient(app) as c:
    log.clear(); c.get("/order"); print("(4) run order:", log)
    print("(1) SecurityScopes.scopes for read_own_items:", c.get("/scopes").json())
    print("(8) Depends + Security on one dependency:", c.get("/both").json())
    log.clear(); app.dependency_overrides[original] = replacement
    print("(5) override:", c.get("/override").json(), "log:", log)
    app.dependency_overrides.clear()
    app.dependency_overrides[checker] = lambda: "overridden"
    print("(6) instance key override:", c.get("/instance").json())
    app.dependency_overrides.clear()
with TestClient(app3) as c:
    for p in ["/default", "/function"]:
        log.clear(); c.get(p); print("(3)", p, log)
