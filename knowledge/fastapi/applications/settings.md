---
schema: knowledge-doc/v1
type: how-to
topic: fastapi/applications
status: verified
applies-to: ["FastAPI 0.168.1", "pydantic-settings 2.16.4", "Pydantic 2.14.4", "python-dotenv 1.2.4 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, pydantic-settings, basesettings, settingsconfigdict, dotenv, env-file, lru-cache, configuration, dependency-overrides]
derived-from: [fastapi/applications/applications-deep-dive.md]
ranked-sources: true
---

# Settings in a FastAPI app with pydantic-settings

## Summary
**TL;DR:** Declare the configuration as a pydantic-settings `BaseSettings` class, which fills every field not passed as an argument from the environment and validates it ✅[^ps], add `.env` loading through `SettingsConfigDict(env_file=".env")`, and serve one cached instance through an `@lru_cache` `get_settings()` dependency, which tests replace with `app.dependency_overrides` ✅[^fa-settings]. Environment variables beat the `.env` file, and names match ignoring case unless `case_sensitive=True`, which on Windows has no effect for environment variables ✅[^ps].
**Use this when:** you add configuration to a FastAPI app, a value from `.env` or the environment is not the one you expected, or a test needs different settings.
**Not this doc:** reading configuration once at startup in general → `operations/config-at-startup.md`; how dependency overrides work → `fastapi/applications/testing.md`.

## Goal & prerequisites
**End state:** a `Settings` class read from the environment and a `.env` file, created once per process, injected into path operations with `Depends(get_settings)`, and swapped for a test object in tests.

**Prerequisites:**
- **pydantic-settings.** FastAPI's page adds it with `uv add pydantic-settings`; it also comes with `uv add "fastapi[all]"` ✅[^fa-settings].
- **python-dotenv, for `.env` files.** FastAPI's settings page says to add it to the project with `uv add python-dotenv` ✅[^fa-settings], and pydantic-settings parses dotenv files with it ✅[^ps]. PyPI metadata lists `python-dotenv>=1.2.2` among the required dependencies of pydantic-settings 2.16.4 ✅[^pypi], so with that version it arrives on its own: in the lab, python-dotenv 1.2.4 was installed as a dependency of pydantic-settings ✅[^lab].

## Steps
1. **Install** pydantic-settings: `uv add pydantic-settings` ✅[^fa-settings].
2. **Declare the settings class** in `app/config.py`. A model inheriting from `BaseSettings` reads every field not passed as a keyword argument from the environment, and still uses the field's default when the variable is not set ✅[^ps]. The values are converted and validated to the declared types, so `items_per_user: int` gives an `int` ✅[^fa-settings].
   ```python
   from pydantic_settings import BaseSettings, SettingsConfigDict

   class Settings(BaseSettings):
       model_config = SettingsConfigDict(env_file=".env")
       app_name: str = "Awesome API"
       admin_email: str                  # required: no default
       items_per_user: int = 50
   ```
   By default a variable's name is the field's name; `env_prefix` (default `''`) adds a prefix, and also applies to dotenv files and secrets ✅[^ps].
3. **Add the `.env` file** next to where the app starts, for example `ADMIN_EMAIL="deadpool@example.com"` and `APP_NAME="ChimichangApp"` ✅[^fa-settings]. `env_file` in `model_config` loads it; a `_env_file` argument at instantiation overrides that value, and when several files are given they load in order, each overriding the previous one ✅[^ps]. A relative `env_file` is looked for only in the current working directory unless `env_file_depth` sets how many parent levels to check as well ✅[^ps].
4. **Know which source wins.** For one field set in several places, the priority, highest first, is: CLI arguments (only if `cli_parse_args` is enabled), arguments to the `Settings` initialiser, environment variables, the dotenv file, the secrets directory, the field's default ✅[^ps].
5. **Serve one cached instance.** Each `Settings()` call creates a new object and reads the `.env` file again, so a plain `get_settings()` dependency would do that on every request ✅[^fa-settings]. `@lru_cache` creates it only once, the first time the function is called, because the function runs once per distinct combination of arguments ✅[^fa-settings]:
   ```python
   from functools import lru_cache
   from typing import Annotated
   from fastapi import Depends, FastAPI
   from .config import Settings

   app = FastAPI()

   @lru_cache
   def get_settings():
       return Settings()

   @app.get("/info")
   async def info(settings: Annotated[Settings, Depends(get_settings)]):
       return {"app_name": settings.app_name, "admin_email": settings.admin_email}
   ```
6. **Override the settings in tests.** Point `app.dependency_overrides[get_settings]` at a function that returns `Settings(admin_email="testing_admin@example.com")` ✅[^fa-settings]. Initialiser arguments rank above environment variables and the dotenv file ✅[^ps], so the test value wins.

## Verify
- **The override reaches the route.** With the override from step 6, the test's `client.get("/info")` returns JSON whose `admin_email` is `"testing_admin@example.com"` ✅[^fa-settings].
- **The object is cached.** `@lru_cache` returns the value from the first call instead of running the function again ✅[^fa-settings], so `get_settings() is get_settings()` is `True`.
- **A typed field is converted.** With `ITEMS_PER_USER=7` in the environment, `get_settings().items_per_user` is the `int` 7, not the string `"7"` ✅[^fa-settings].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A value in `.env` is ignored | An environment variable with the same name wins: environment variables always take priority over dotenv values ✅[^ps] | Unset the variable, or change it instead of the file |
| `.env` is not read when the app starts from another folder | A relative `env_file` is looked for only in the current working directory ✅[^ps] | Use an absolute path, or set `env_file_depth` ✅[^ps] |
| `ValidationError` at startup naming a key from `.env` | With `extra=forbid`, the default, a dotenv entry for a field the model does not define raises `ValidationError` when the settings are built ✅[^ps] | Remove the key, or declare the field |
| A test picks up the developer's `.env` | `env_file` in `model_config` loads it | `Settings(_env_file=None)` loads no dotenv file, even one set in `model_config` ✅[^ps] |
| `APP_NAME` fills `app_name` although the case differs | Names are case-insensitive by default ✅[^ps][^fa-settings] | Set `case_sensitive=True` to require an exact match ✅[^ps] |
| `case_sensitive=True` but a variable in another case still matches, on Windows only | On Windows, environment variable names reach Python in upper case and the original case cannot be recovered, so the setting has no effect for environment variables; values from `.env` files keep their case, so it still applies to them ✅[^ps]. The lab saw it: with pydantic-settings 2.16.4 and `APP_NAME` set, `case_sensitive=True` still filled `app_name` on Windows 11 but kept the default on Linux (`p25`) ✅[^lab] | Rely on `.env` files for case-sensitive names on Windows, or name fields so case does not matter |
| Every request is slow, or a changed `.env` is picked up mid-run | `get_settings()` without `@lru_cache` builds a new `Settings` and rereads `.env` per request ✅[^fa-settings] | Add `@lru_cache` (step 5) |

## Takeaways
- Get settings only through an `@lru_cache` `get_settings()` dependency, never a module-level `Settings()` read in every module, so tests can override it. [rule-candidate]
- Remember the order: initialiser arguments, then environment variables, then `.env`, then defaults.
- Do not rely on `case_sensitive=True` for environment variables on Windows.
- In tests, pass the values you need to `Settings(...)` and use `_env_file=None` when the local `.env` must not leak in.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Settings and Environment Variables](https://fastapi.tiangolo.com/advanced/settings/) — FastAPI, living. Rank 1. Backs: installing pydantic-settings and python-dotenv, case-insensitive reading, type conversion, `.env` example, `@lru_cache` and why, the test override and its result. [^fa-settings]
- [Settings Management](https://docs.pydantic.dev/latest/concepts/pydantic_settings/) — Pydantic, living. Rank 1. Backs: `BaseSettings`, names and `env_prefix`, case sensitivity and the Windows note, dotenv loading, `_env_file`, `env_file_depth`, `extra=forbid`, field priority, python-dotenv as the parser. [^ps]
- [pydantic-settings 2.16.4 metadata (PyPI JSON API)](https://pypi.org/pypi/pydantic-settings/2.16.4/json) — PyPI, 2026. Rank 1. Backs: `requires_dist` lists `python-dotenv>=1.2.2` without an extra marker. [^pypi]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); the image's package table: python-dotenv 1.2.4 installed as a dependency of pydantic-settings 2.16.4. [^lab]
- `fastapi/applications/applications-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/applications/applications-deep-dive.md` — the full investigation.
- `fastapi/applications/testing.md` — `dependency_overrides`, setting and clearing them.
- `fastapi/dependencies/dependency-injection.md` — why a dependency override replaces `get_settings` everywhere.
- `operations/config-at-startup.md` — reading configuration once at startup, `frozen=True`.
