# T-218 follow-ups: (1) the OpenAPI schema after a route is added later, built-in openapi() vs the docs' custom_openapi;
# (2) the order of a repeated header in a list[str] Header parameter.
import sys, platform, fastapi, starlette
from fastapi import FastAPI, Header
from fastapi.openapi.utils import get_openapi
from fastapi.testclient import TestClient
print(platform.system(), platform.python_version(), "fastapi", fastapi.__version__, "starlette", starlette.__version__)

def paths(c): return sorted(c.get("/openapi.json").json()["paths"])

app = FastAPI()
@app.get("/a")
def a(): return {}
c = TestClient(app); print("built-in, before:", paths(c))
@app.get("/b")
def b(): return {}
print("built-in, after adding /b:", paths(c))

app2 = FastAPI()
@app2.get("/a")
def a2(): return {}
def custom_openapi():           # the docs' extending-OpenAPI recipe
    if app2.openapi_schema:
        return app2.openapi_schema
    app2.openapi_schema = get_openapi(title="Custom", version="1.0.0", routes=app2.routes)
    return app2.openapi_schema
app2.openapi = custom_openapi
c2 = TestClient(app2); print("custom_openapi, before:", paths(c2))
@app2.get("/b")
def b2(): return {}
print("custom_openapi, after adding /b:", paths(c2), "| GET /b ->", c2.get("/b").status_code)

app3 = FastAPI()
@app3.get("/items/")
def items(x_token: list[str] | None = Header(default=None)): return {"X-Token values": x_token}
c3 = TestClient(app3)
print("X-Token: foo then bar ->", c3.get("/items/", headers=[("X-Token", "foo"), ("X-Token", "bar")]).json())
print("X-Token: bar then foo ->", c3.get("/items/", headers=[("X-Token", "bar"), ("X-Token", "foo")]).json())
