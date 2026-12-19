# The 422 body; route order (/users/{id} before /users/me); which HTTPException class a handler catches.
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from starlette.exceptions import HTTPException as StarletteHTTPException

app = FastAPI()
@app.get("/items")
def items(limit: int, q: str | None = None): return {"limit": limit}
@app.get("/users/{user_id}")
def user(user_id: int): return {"user_id": user_id}
@app.get("/users/me")
def me(): return {"me": True}

app2 = FastAPI()
@app2.exception_handler(HTTPException)
async def fastapi_only(request, exc): return JSONResponse({"handled_by": "fastapi.HTTPException handler"}, exc.status_code)
@app2.get("/raise")
def r(): raise HTTPException(418)

app3 = FastAPI()
@app3.exception_handler(StarletteHTTPException)
async def starlette_h(request, exc): return JSONResponse({"handled_by": "starlette HTTPException handler"}, exc.status_code)
@app3.get("/raise")
def r3(): raise HTTPException(418)

with TestClient(app) as c:
    print("missing+bad query:", c.get("/items?limit=abc").status_code, c.get("/items?limit=abc").json())
    print("missing query:", c.get("/items").json())
    print("/users/me ->", c.get("/users/me").status_code, c.get("/users/me").json()["detail"][0]["type"])
with TestClient(app2) as c:
    print("app2 /raise ->", c.get("/raise").json(), "| unknown route ->", c.get("/nope").json())
with TestClient(app3) as c:
    print("app3 /raise ->", c.get("/raise").json(), "| unknown route ->", c.get("/nope").json())
