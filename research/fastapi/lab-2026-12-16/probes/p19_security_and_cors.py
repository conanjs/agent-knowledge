# Security utilities and CORSMiddleware on FastAPI 0.168.1 / Starlette 1.10.0 / PyJWT 2.15.1.
from datetime import datetime, timedelta, timezone
from typing import Annotated
import jwt
from fastapi import Depends, FastAPI, HTTPException, Security, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import (HTTPBasic, HTTPBasicCredentials, HTTPBearer, HTTPAuthorizationCredentials,
                              OAuth2PasswordBearer, OAuth2PasswordRequestForm, SecurityScopes)
from fastapi.testclient import TestClient

SECRET, ALG = "lab-secret-key-for-tests-only-32b", "HS256"
app = FastAPI()
bearer = HTTPBearer()
basic_opt = HTTPBasic(auto_error=False)
class HTTPBearer403(HTTPBearer):
    def make_not_authenticated_error(self):
        return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authenticated")
bearer403 = HTTPBearer403()
oauth2 = OAuth2PasswordBearer(tokenUrl="token", scopes={"me": "read me", "items": "read items"})

@app.get("/bearer")
def b(c: Annotated[HTTPAuthorizationCredentials, Depends(bearer)]): return {"token": c.credentials}
@app.get("/bearer403")
def b4(c: Annotated[HTTPAuthorizationCredentials, Depends(bearer403)]): return {}
@app.get("/basic-optional")
def bo(c: Annotated[HTTPBasicCredentials | None, Depends(basic_opt)]): return {"credentials": None if c is None else c.username}
@app.post("/token")
def token(form: Annotated[OAuth2PasswordRequestForm, Depends()]): return {"grant_type": form.grant_type}

def current_user(security_scopes: SecurityScopes, tok: Annotated[str, Depends(oauth2)]):
    auth = f'Bearer scope="{security_scopes.scope_str}"' if security_scopes.scopes else "Bearer"
    err = HTTPException(401, "Could not validate credentials", headers={"WWW-Authenticate": auth})
    try:
        payload = jwt.decode(tok, SECRET, algorithms=[ALG])
    except jwt.InvalidTokenError:
        raise err
    for s in security_scopes.scopes:
        if s not in payload.get("scopes", []):
            raise HTTPException(401, "Not enough permissions", headers={"WWW-Authenticate": auth})
    return payload["sub"]
def active_user(u: Annotated[str, Security(current_user, scopes=["me"])]): return u
@app.get("/users/me/items/")
def items(u: Annotated[str, Security(active_user, scopes=["items"])]): return {"user": u}

def mk(sub, scopes, minutes):
    return jwt.encode({"sub": sub, "scopes": scopes, "exp": datetime.now(timezone.utc) + timedelta(minutes=minutes)}, SECRET, algorithm=ALG)

with TestClient(app) as c:
    r = c.get("/bearer"); print("1 HTTPBearer, no header:", r.status_code, r.json(), "WWW-Authenticate:", r.headers.get("www-authenticate"))
    r = c.get("/bearer403"); print("7 HTTPBearer403, no header:", r.status_code, r.json())
    r = c.get("/basic-optional", headers={"Authorization": "Basic !!!"}); print("4 HTTPBasic(auto_error=False), 'Basic !!!':", r.status_code, r.json(), r.headers.get("www-authenticate"))
    r = c.post("/token", data={"username": "u", "password": "p", "grant_type": "foo"}); print("6 OAuth2PasswordRequestForm grant_type=foo:", r.status_code, r.text[:160])
    r = c.get("/users/me/items/", headers={"Authorization": f"Bearer {mk('alice', ['me', 'items'], -5)}"}); print("8 expired token:", r.status_code, r.json())
    r = c.get("/users/me/items/", headers={"Authorization": f"Bearer {mk('alice', ['me'], 15)}"}); print("9 token without 'items':", r.status_code, r.json(), "WWW-Authenticate:", r.headers.get("www-authenticate"))
    r = c.get("/users/me/items/", headers={"Authorization": f"Bearer {mk('alice', ['me', 'items'], 15)}"}); print("  token with both scopes:", r.status_code, r.json())

def cors_app(**kw):
    a = FastAPI()
    @a.get("/ok")
    def ok(): return {"ok": True}
    @a.get("/boom")
    def boom(): raise RuntimeError("boom")
    a.add_middleware(CORSMiddleware, **kw)
    return a
O = {"Origin": "https://web.example"}
PRE = {**O, "Access-Control-Request-Method": "POST"}
def show(label, r):
    h = {k: v for k, v in r.headers.items() if k.startswith("access-control") or k == "vary"}
    print(label, r.status_code, h, (r.text[:40] if r.status_code >= 400 else ""))

with TestClient(cors_app(allow_origins=["*"]), raise_server_exceptions=False) as c:
    show("2 allow_origins=['*'], GET /ok:", c.get("/ok", headers=O))
    show("2 allow_origins=['*'], GET /boom (500):", c.get("/boom", headers=O))
    show("5 allow_origins=['*'], default allow_methods, preflight POST:", c.options("/ok", headers=PRE))
a2 = cors_app(allow_origins=["*"])
@a2.exception_handler(Exception)
async def h(request, exc): return JSONResponse({"detail": "handled"}, 500)
with TestClient(a2, raise_server_exceptions=False) as c:
    show("2 with an Exception handler, GET /boom:", c.get("/boom", headers=O))
inner = cors_app(allow_origins=[])  # no CORS inside
wrapped = CORSMiddleware(app=inner, allow_origins=["*"])
with TestClient(wrapped, raise_server_exceptions=False) as c:
    show("2 app wrapped as CORSMiddleware(app=app), GET /boom:", c.get("/boom", headers=O))
with TestClient(cors_app(allow_origins=["*"], allow_credentials=True, allow_methods=["*"]), raise_server_exceptions=False) as c:
    show("3 ['*'] + allow_credentials=True, preflight:", c.options("/ok", headers=PRE))
    show("3 ['*'] + allow_credentials=True, GET /ok:", c.get("/ok", headers=O))
    show("3 ['*'] + allow_credentials=True, GET /ok with a cookie:", c.get("/ok", headers={**O, "Cookie": "sid=1"}))
