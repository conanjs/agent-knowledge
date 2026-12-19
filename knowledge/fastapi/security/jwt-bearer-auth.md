---
schema: knowledge-doc/v1
type: how-to
topic: fastapi/security
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "PyJWT 2.15.1 (lab)", "pwdlib 0.4.2 with Argon2 (lab)", "Pydantic 2.14.4 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, security, oauth2, password-flow, jwt, pyjwt, pwdlib, argon2, bearer, scopes, security-scopes, how-to]
derived-from: [fastapi/security/security-deep-dive.md]
ranked-sources: true
---

# Add OAuth2 password login with JWT bearer tokens to FastAPI

## Summary
**TL;DR:** FastAPI's official recipe: a `POST /token` endpoint reads `OAuth2PasswordRequestForm`, verifies the password with pwdlib and Argon2, and returns a JSON Web Token (JWT) signed with PyJWT that carries `sub` and `exp`; every protected route depends on a function that decodes that token and loads the user ✅[^jwt-tut]. OAuth2 scopes are added with `Security(..., scopes=[...])` and checked in that same function through `SecurityScopes` ✅[^scopes].
**Use this when:** you add username and password login with bearer tokens to your own FastAPI app, add scopes to it, or update code copied from an older tutorial that used python-jose or passlib.
**Not this doc:** what each `fastapi.security` class reads and raises → `fastapi/security/security-utilities.md`; where a browser keeps the token, revocation and refresh rotation → `security/jwt-storage-and-revocation-deep-dive.md`; third-party login (authorization code flow) is not covered.

## Goal & prerequisites
**End state:** `POST /token` exchanges a username and password, sent as form data, for `{"access_token": "<jwt>", "token_type": "bearer"}`; a request with `Authorization: Bearer <jwt>` reaches the protected routes, and an expired or forged token gets 401 ✅[^jwt-tut][^lab].

**You need:**
- FastAPI; the steps below ran in the lab on FastAPI 0.168.1 with PyJWT 2.15.1 and pwdlib 0.4.2, and the lab image also installed `python-multipart` 0.0.34 ✅[^lab].
- HTTPS in production: OAuth2 does not specify how to encrypt the communication and expects the application to be served over HTTPS ✅[^sec-tut].
- A JWT is signed, not encrypted: anyone holding it can read its contents, but when a token you issued comes back, you can verify that you issued it ✅[^jwt-tut]. Put nothing secret in the claims.

## Steps
1. **Install the libraries** the docs use ✅[^jwt-tut]:
   ```sh
   uv add pyjwt
   uv add "pwdlib[argon2]"
   ```
   For RSA or ECDSA (Elliptic Curve Digital Signature Algorithm) signatures, install `pyjwt[crypto]` instead ✅[^jwt-tut].
2. **Create a signing key.** Run `openssl rand -hex 32` and use the output as `SECRET_KEY`, never the value printed in the docs; the docs sign with `ALGORITHM = "HS256"` and set `ACCESS_TOKEN_EXPIRE_MINUTES = 30` ✅[^jwt-tut]. Load the key from configuration (`operations/config-at-startup.md`), not from source code.
3. **Hash and verify passwords.** `PasswordHash.recommended()` gives the recommended settings, and Argon2 is the recommended algorithm ✅[^jwt-tut]. For an unknown username, still run a verification against a dummy hash, so the response time does not reveal which usernames exist ✅[^jwt-tut]:
   ```python
   from pwdlib import PasswordHash

   password_hash = PasswordHash.recommended()
   DUMMY_HASH = password_hash.hash("dummypassword")

   def authenticate_user(db, username: str, password: str):
       user = db.get(username)
       if user is None:
           password_hash.verify(password, DUMMY_HASH)   # same cost as a real check
           return None
       return user if password_hash.verify(password, user.hashed_password) else None
   ```
4. **Issue the token.** Copy the claims, add `exp` (the docs default to 15 minutes when no lifetime is passed) and sign with `jwt.encode(...)`; the login endpoint puts the username in `sub` and answers a failed login with 401 `"Incorrect username or password"` and `WWW-Authenticate: Bearer` ✅[^jwt-tut]:
   ```python
   from datetime import UTC, datetime, timedelta
   import jwt
   from fastapi.security import OAuth2PasswordRequestForm

   def create_access_token(data: dict, expires_delta: timedelta) -> str:
       claims = {**data, "exp": datetime.now(UTC) + expires_delta}
       return jwt.encode(claims, SECRET_KEY, algorithm=ALGORITHM)

   @app.post("/token")
   async def login(form: Annotated[OAuth2PasswordRequestForm, Depends()]) -> Token:
       user = authenticate_user(users_db, form.username, form.password)
       if user is None:
           raise HTTPException(401, "Incorrect username or password",
                               headers={"WWW-Authenticate": "Bearer"})
       token = create_access_token({"sub": user.username},
                                   timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
       return Token(access_token=token, token_type="bearer")
   ```
   `sub` should be a string that identifies the subject uniquely across the whole application; when users and other entities can share an ID, you can prefix it, for example `username:johndoe` ✅[^jwt-tut].
5. **Validate the token in a dependency.** `OAuth2PasswordBearer(tokenUrl="token")` hands over the string after `Bearer`, unchecked ✅[^oauth2-py]. Decode it with an explicit algorithm list; a missing `sub`, an `InvalidTokenError` or an unknown user all raise 401 `"Could not validate credentials"` with `WWW-Authenticate: Bearer`, and the docs add a second dependency that answers 400 `"Inactive user"` for a disabled account ✅[^jwt-tut]:
   ```python
   from jwt.exceptions import InvalidTokenError
   from fastapi.security import OAuth2PasswordBearer

   oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

   async def get_current_user(token: Annotated[str, Depends(oauth2_scheme)]):
       bad = HTTPException(401, "Could not validate credentials",
                           headers={"WWW-Authenticate": "Bearer"})
       try:
           username = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM]).get("sub")
       except InvalidTokenError:
           raise bad
       user = users_db.get(username) if username else None
       if user is None:
           raise bad
       return user
   ```
6. **Protect routes** by depending on the function, never on `oauth2_scheme` alone: `current_user: Annotated[User, Depends(get_current_user)]`.
7. **Optional: add scopes.** Declare them on the scheme, write the granted ones into the token, require them with `Security`, and check them where the token is decoded ✅[^scopes]:
   - `OAuth2PasswordBearer(tokenUrl="token", scopes={"me": "Read information about the current user.", "items": "Read items."})`; the `/docs` authorize dialog then lets the user pick scopes ✅[^scopes].
   - At login, add `"scope": " ".join(form.scopes)` next to `sub`. The docs copy the requested scopes only for simplicity: grant only scopes the user may actually have ✅[^scopes].
   - Require them: `Security(get_current_user, scopes=["me"])` in the active-user dependency, `Security(get_current_active_user, scopes=["items"])` on `/users/me/items/` ✅[^scopes]. A token with `me` but not `items` then reaches `/users/me/` but not `/users/me/items/`, and `/status/`, which requires no scope, stays reachable with no scope at all ✅[^scopes].
   - In `get_current_user`, add a `security_scopes: SecurityScopes` parameter, set the challenge to `Bearer scope="<security_scopes.scope_str>"` when scopes are required (plain `Bearer` otherwise), split the token's `scope` claim on spaces, and raise 401 `"Not enough permissions"` for any required scope it lacks ✅[^scopes].

## Verify
Run the app on port 8000 and send these requests. The tutorial's user is `johndoe` with password `secret` ✅[^jwt-tut].

| Request | Expected |
|---|---|
| `curl -s -X POST localhost:8000/token -d "username=johndoe&password=secret"` | 200, `{"access_token": "<jwt>", "token_type": "bearer"}` ✅[^jwt-tut] |
| `curl -s localhost:8000/users/me/ -H "Authorization: Bearer <jwt>"` | 200, `{"username": "johndoe", "email": "johndoe@example.com", "full_name": "John Doe", "disabled": false}` ✅[^jwt-tut] |
| The same without the `Authorization` header (`curl -i`) | 401 `{"detail": "Not authenticated"}`, `WWW-Authenticate: Bearer` ✅[^oauth2-py] |
| A token whose `exp` is 5 minutes in the past | In the lab: 401 `{"detail": "Could not validate credentials"}` ✅[^lab] |
| A token with scope `me` only, on `/users/me/items/` (requires `items` over `me`) | In the lab: 401 `{"detail": "Not enough permissions"}`, `WWW-Authenticate: Bearer scope="items me"` ✅[^lab] |
| A token with both scopes, same route | In the lab: 200 ✅[^lab] |
| `POST /token` with `grant_type=foo` | In the lab: 422, error type `string_pattern_mismatch`, message `String should match pattern '^password$'` ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| 422 `string_pattern_mismatch` on `/token` | `grant_type` was sent with a value other than `password` ✅[^lab][^oauth2-py] | Send `grant_type=password` or leave it out; it is optional in `OAuth2PasswordRequestForm` ✅[^oauth2-py] |
| The client posts the credentials as JSON | The password flow takes form data, not JSON ✅[^sec-ref] | Send `application/x-www-form-urlencoded` fields `username` and `password` |
| A token that worked earlier now gets 401 "Could not validate credentials" | Its `exp` has passed; PyJWT's decode rejected it in the lab ✅[^lab] | Log in again, or add refresh tokens (`security/jwt-storage-and-revocation-deep-dive.md`) |
| 401 "Not enough permissions" | The token's `scope` claim lacks a scope the route's dependency tree requires ✅[^scopes] | Request the scope at login; the challenge lists the required scopes ✅[^scopes] |
| The scope list in the challenge is in a different order than the docs show | The docs list `["me", "items"]` ✅[^scopes]; the lab sent `scope="items me"` ✅[^lab] | Compare scopes as a set (`fastapi/dependencies/dependency-injection.md`) |
| Any string after `Bearer` is accepted | The route depends on `oauth2_scheme` directly, which does not validate ✅[^oauth2-py] | Depend on `get_current_user` |
| A failed login returns 400 in the scopes example but 401 in the JWT tutorial | The scopes page raises 400 `"Incorrect username or password"` ✅[^scopes]; the JWT tutorial raises 401 with `WWW-Authenticate: Bearer` ✅[^jwt-tut] | Pick one and keep it; the JWT tutorial's 401 carries the challenge |
| A client expects 403 when the token is missing | FastAPI ≥ 0.122.0 sends 401 ✅[^howto-403] | Update the client, or override `make_not_authenticated_error` (`fastapi/security/security-utilities.md`) |
| Copied code imports `jose` or `passlib` | The docs used python-jose from 0.59.0 until 0.111.1 went back to PyJWT, and passlib until 0.118.0 moved to pwdlib with Argon2 ✅[^release]. The accepted answer in a GitHub discussion (2024-04-23) gave python-jose's last release in 2021 and its security issues as the reasons to move ✅[^d9587] | Switch to PyJWT and `pwdlib[argon2]` (Step 1) |
| Old hashes from another system do not verify | pwdlib supports Argon2 and bcrypt but no legacy algorithms; the docs recommend passlib for outdated hashes ✅[^jwt-tut] | Verify old hashes with passlib and re-hash with Argon2 at the next login |

## Takeaways
- Generate `SECRET_KEY` with `openssl rand -hex 32` and load it from configuration; never ship the docs' example key. [rule-candidate]
- Always pass `algorithms=[...]` to `jwt.decode()` and turn every `InvalidTokenError` into a 401 with `WWW-Authenticate: Bearer`. [rule-candidate]
- Verify against a dummy hash when the username is unknown, so login time does not reveal valid usernames. [rule-candidate]
- Write into a token only the scopes the user may have, and check scopes in the one function that decodes the token.
- Use PyJWT and `pwdlib[argon2]`, not python-jose or passlib, for new code.

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Security - FastAPI (tutorial intro)](https://fastapi.tiangolo.com/tutorial/security/) — FastAPI, living. Rank 1. Backs: OAuth2 expects HTTPS. [^sec-tut]
- [Security Tools - FastAPI reference](https://fastapi.tiangolo.com/reference/security/) — FastAPI, living. Rank 1. Backs: the password flow takes form data. [^sec-ref]
- [fastapi/security/oauth2.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/oauth2.py) — FastAPI, 2026. Rank 1. Backs: `OAuth2PasswordBearer` returns the token unchecked and its 401 challenge; `grant_type` optional with pattern `^password$`. [^oauth2-py]
- [OAuth2 with Password (and hashing), Bearer with JWT tokens - FastAPI](https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/) — FastAPI, living. Rank 1. Backs: installs, `SECRET_KEY`, `HS256`, 30 and 15 minutes, pwdlib and Argon2, the dummy hash, `sub`, the errors, the `johndoe` example and its response. [^jwt-tut]
- [OAuth2 scopes - FastAPI](https://fastapi.tiangolo.com/advanced/security/oauth2-scopes/) — FastAPI, living. Rank 1. Backs: declaring, granting, requiring and checking scopes; the 400 on failed login in its example; the documented scope order. [^scopes]
- [Use Old 403 Authentication Error Status Codes - FastAPI](https://fastapi.tiangolo.com/how-to/authentication-error-status-code/) — FastAPI, living. Rank 1. Backs: 401 since 0.122.0. [^howto-403]
- [Release Notes - FastAPI](https://fastapi.tiangolo.com/release-notes/) — FastAPI, living. Rank 1. Backs: python-jose in 0.59.0, PyJWT in 0.111.1, pwdlib in 0.118.0. [^release]
- [Why `python-jose` is still recommended in the documentation when it is nearly abandoned (Discussion #9587)](https://github.com/fastapi/fastapi/discussions/9587) — fastapi/fastapi discussions, 2023. Rank 6. Backs: the reason given for leaving python-jose. [^d9587]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, PyJWT 2.15.1, pwdlib 0.4.2, in Docker on Windows 11; `python-multipart` 0.0.34 per its `Dockerfile`); probe `p19` (tutorial-style token check: expired token, missing scope, both scopes, `grant_type=foo`). [^lab]
- `fastapi/security/security-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/security/security-deep-dive.md` — the full investigation, with sources and pitfalls.
- `fastapi/security/security-utilities.md` — what `OAuth2PasswordBearer`, `OAuth2PasswordRequestForm` and the other classes do.
- `security/jwt-storage-and-revocation-deep-dive.md` — token storage, revocation, refresh rotation, cookies and CSRF.
- `fastapi/dependencies/dependency-injection.md` — how `Security` scopes are merged and cached.
- `python/best-practices/security.md` — password hashing and `secrets` in Python.
- `operations/config-at-startup.md` — loading `SECRET_KEY` at startup.
