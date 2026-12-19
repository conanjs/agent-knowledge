# Request-flow details: ResponseValidationError, union response_model, JSON without Content-Type,
# malformed JSON, OpenAPI default description and 422 entry, OpenAPI after a runtime route, a path
# parameter with a default; Form without python-multipart (run in a subprocess with it hidden).
import json, subprocess, sys
from typing import Union
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

class Plane(BaseModel): kind: str = "plane"; wings: int
class Car(BaseModel): kind: str = "car"; wheels: int
class In(BaseModel): name: str

app = FastAPI()
@app.get("/bad", response_model=Plane)
def bad(): return {"kind": "plane"}
@app.get("/union-pipe", response_model=Plane | Car)
def up(): return {"wheels": 4}
@app.get("/union-typing", response_model=Union[Plane, Car])
def ut(): return {"wheels": 4}
@app.post("/items")
def create(item: In): return item
@app.get("/p/{pid}")
def p(pid: int = 5): return {"pid": pid}

with TestClient(app, raise_server_exceptions=False) as c:
    r = c.get("/bad"); print("ResponseValidationError:", r.status_code, repr(r.text))
    print("response_model=Plane | Car:", c.get("/union-pipe").json(), "| Union[...]:", c.get("/union-typing").json())
    r = c.post("/items", content=b'{"name": "a"}'); print("JSON body, no Content-Type:", r.status_code, r.text[:200])
    r = c.post("/items", content=b'{"name": "a"}', headers={"Content-Type": "text/plain"}); print("JSON body, Content-Type text/plain:", r.status_code, r.text[:200])
    r = c.post("/items", content=b'{"name": ', headers={"Content-Type": "application/json"}); print("malformed JSON:", r.status_code, r.text[:200])
    r = c.post("/items", json={}); print("422 item keys:", sorted(r.json()["detail"][0].keys()), r.json()["detail"][0])
    spec = c.get("/openapi.json").json()
    op = spec["paths"]["/items"]["post"]["responses"]
    print("OpenAPI default 200 description:", repr(op["200"]["description"]), "| 422 entry:", json.dumps(op.get("422"))[:120])
    print("path param with a default, OpenAPI required:", spec["paths"]["/p/{pid}"]["get"]["parameters"][0]["required"], "| GET /p/ ->", c.get("/p/").status_code)
    @app.get("/late")
    def late(): return {}
    print("/late in /openapi.json after adding it at runtime:", "/late" in c.get("/openapi.json").json()["paths"], "| GET /late ->", c.get("/late").status_code)

code = '''
import sys
class Block:
    def find_spec(self, name, path, target=None):
        if name in ("multipart", "python_multipart"): raise ModuleNotFoundError(f"No module named {name!r}", name=name)
sys.meta_path.insert(0, Block())
from typing import Annotated
from fastapi import FastAPI, Form
app = FastAPI()
@app.post("/login")
def login(username: Annotated[str, Form()]): return {}
print("defined a Form route without python-multipart")
'''
r = subprocess.run([sys.executable, "-W", "ignore", "-c", code], capture_output=True, text=True)
print("Form without python-multipart: exit", r.returncode, "| stdout:", r.stdout.strip()[:200])
print("  stderr, non-traceback lines:", [l for l in r.stderr.splitlines() if not l.startswith((" ", "Traceback"))][:4])
