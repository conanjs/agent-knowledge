# Output filtering: response_model, return annotation, and returning a Response directly.
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel

class UserOut(BaseModel):
    name: str
    nickname: str | None = None

app = FastAPI()
row = {"name": "an", "password_hash": "x9", "is_admin": True}

@app.get("/response-model", response_model=UserOut)
def a(): return row
@app.get("/annotation")
def b() -> UserOut: return row
@app.get("/direct-response")
def c() -> UserOut: return JSONResponse(row)
@app.get("/exclude-unset", response_model=UserOut, response_model_exclude_unset=True)
def d(): return {"name": "an"}
@app.get("/bad-output", response_model=UserOut)
def e(): return {"nickname": "no name"}

with TestClient(app, raise_server_exceptions=False) as cl:
    for p in ["/response-model", "/annotation", "/direct-response", "/exclude-unset", "/bad-output"]:
        r = cl.get(p); print(p, r.status_code, r.text[:120])
