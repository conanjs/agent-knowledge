---
schema: knowledge-doc/v1
type: how-to
topic: fastapi/responses-and-forms
status: verified
applies-to: ["FastAPI 0.168.1 (docs pages fetched 2026-12-16)", "form models: FastAPI ≥ 0.113.0; forbidding extra form fields: FastAPI ≥ 0.114.0"]
last-verified: 2026-12-17
last-updated: 2026-12-17
tags: [fastapi, forms, form-model, file-upload, uploadfile, bytes, python-multipart, multipart-form-data, spooled-temporary-file, extra-forbid, how-to]
derived-from: [fastapi/responses-and-forms/responses-and-forms-deep-dive.md]
ranked-sources: true
---

# Receive form fields and uploaded files in FastAPI

## Summary
**TL;DR:** Install `python-multipart`, declare form fields with `Form()` (one by one or as a Pydantic form model) and files with `File()` as `bytes` or with `UploadFile` ✅[^fa-forms][^fa-files]. `bytes` holds the whole file in memory; `UploadFile` keeps it in memory only up to a size limit, then on disk ✅[^fa-files]. One path operation can take many form fields and files, but no JSON (JavaScript Object Notation) body fields, because the request body is `multipart/form-data` ✅[^fa-files].
**Use this when:** you build a login form, an upload endpoint or a form with files; pick between `bytes` and `UploadFile`; group form fields in a model; reject unknown form fields; or a client gets an error when it sends JSON together with a file.
**Not this doc:** headers and cookies, including their models → `fastapi/responses-and-forms/status-codes-headers-and-cookies.md`; the parameter markers in general and how `python-multipart` fits the request flow → `fastapi/request-flow/parameters-and-openapi.md`; the OAuth2 (Open Authorization 2.0) login form → `fastapi/security/jwt-bearer-auth.md`.

## Goal & prerequisites
**End state:** a path operation that receives form fields and one or more uploaded files, documented in `/docs` ✅[^fa-forms].

**You need:**
- FastAPI, with form models available since 0.113.0 and forbidding extra form fields since 0.114.0 ✅[^fa-forms].
- `python-multipart`, which both forms and uploads require, because uploaded files are sent as "form data" ✅[^fa-forms][^fa-files].

**What "form data" is.** HTML (HyperText Markup Language) forms normally send their data with a special encoding that is different from JSON ✅[^fa-files]. Without files, form data is normally encoded with the media type `application/x-www-form-urlencoded`; with files it is `multipart/form-data` ✅[^fa-files]. Analogy: `multipart/form-data` is a parcel with labelled compartments, one per field or file, while JSON is a single letter; the parcel cannot also be the letter. Example: an HTML `<form>` with `enctype="multipart/form-data"` and an `<input name="files" type="file" multiple>` sends every chosen file under the one field `files` ✅[^fa-files].

**What a spooled file is.** `UploadFile` wraps a Python `SpooledTemporaryFile`: a file stored in memory up to a maximum size, and on disk after that ✅[^fa-files]. Analogy: a desk tray that overflows into a filing cabinet. Example: a large video upload moves to disk once it passes the limit, so it does not use up all the memory ✅[^fa-files].

## Steps
1. **Install the form parser** ✅[^fa-files]:
   ```sh
   uv add python-multipart
   ```
2. **Declare form fields as a model.** Declare a Pydantic model and the parameter as `Form()`; FastAPI fills each field from the form data ✅[^fa-forms]:
   ```python
   from typing import Annotated
   from fastapi import FastAPI, Form
   from pydantic import BaseModel

   app = FastAPI()

   class FormData(BaseModel):
       username: str
       password: str
       remember_me: bool = False      # an HTML checkbox: boolean with default False

   @app.post("/login/")
   async def login(data: Annotated[FormData, Form()]):
       return data
   ```
   For HTML checkboxes, declare boolean fields with a default of `False` ✅[^fa-forms].
3. **Optional: reject unknown form fields.** Add `model_config = {"extra": "forbid"}` to the model ✅[^fa-forms]. A form model's `extra` setting applies to all form fields of the request, including fields and files declared in other parameters or dependencies: with `"forbid"` any field outside that model is rejected, and with `"allow"` such fields become model extras ✅[^fa-forms].
4. **Receive a file.** Pick one type per parameter ✅[^fa-files]:
   ```python
   from fastapi import File, UploadFile

   @app.post("/files/")
   async def create_file(file: Annotated[bytes, File()]):          # whole file in memory
       return {"file_size": len(file)}

   @app.post("/uploadfile/")
   async def create_upload_file(file: UploadFile):                 # spooled; no File() needed
       return {"filename": file.filename}
   ```
   A `bytes` parameter must be declared with `File()`, or it is read as a query or JSON body parameter ✅[^fa-files]. `UploadFile` needs no `File()`, gives metadata and an async file-like interface, and exposes the real `SpooledTemporaryFile` to pass to other libraries ✅[^fa-files]. `File(description=...)` adds metadata to either type ✅[^fa-files].
5. **Read an `UploadFile`.** Its attributes are `filename` (for example `myimage.jpg`), `content_type` (for example `image/jpeg`) and `file` ✅[^fa-files]. Its async methods `write(data)`, `read(size)`, `seek(offset)` and `close()` call the internal `SpooledTemporaryFile`, which FastAPI runs in a threadpool and awaits ✅[^fa-files]:
   - in an `async def` path operation: `contents = await myfile.read()`;
   - in a plain `def` path operation: `contents = myfile.file.read()`;
   - to read it again: `await myfile.seek(0)` first ✅[^fa-files].
6. **Optional: several files, or none.** `Annotated[list[bytes], File()]` or `list[UploadFile]` receives several files sent under the same form field ✅[^fa-files]. `UploadFile | None = None`, or `Annotated[bytes | None, File()] = None`, makes the file optional ✅[^fa-files].
7. **Combine a form model with files.** `async def create_profile(profile: Annotated[Profile, Form()], avatar: UploadFile)` receives the `name` field and the `avatar` file sent as `multipart/form-data` ✅[^fa-forms]. Several form models and single `Form` parameters can be combined; each model validates the form fields independently ✅[^fa-forms]. Do not add a JSON `Body` parameter to the same path operation ✅[^fa-files].

## Verify
Run the app on port 8000. The commands below were written for this doc from the official example code and were not run; each verified mark in the Expected column backs only the expected behaviour, as the cited page states it.

| Check | Expected |
|---|---|
| Open `http://localhost:8000/docs` | The form fields of `/login/` are shown ✅[^fa-forms] |
| `curl -F "file=@myimage.jpg" localhost:8000/uploadfile/` | `filename` is the original file name, `myimage.jpg` ✅[^fa-files] |
| `curl -F "file=@myimage.jpg" localhost:8000/files/` | `{"file_size": <bytes in the file>}`, from `len(file)` ✅[^fa-files] |
| With `extra: forbid`: `curl --data-urlencode "username=Rick" --data-urlencode "password=Portal Gun" --data-urlencode "extra=Mr. Poopybutthole" localhost:8000/login/` | An error response with `"type": "extra_forbidden"`, `"loc": ["body", "extra"]`, `"msg": "Extra inputs are not permitted"` ✅[^fa-forms] |
| The docs' HTML page: a `GET /` route returning a form with `enctype="multipart/form-data"` that posts several files to `/uploadfiles/` (`files: list[UploadFile]`, returning their names) | `{"filenames": [...]}` with one name per chosen file ✅[^fa-files] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| An app with `Form` or `File` parameters fails on a fresh install (the exact error and when it is raised: `fastapi/request-flow/parameters-and-openapi.md`) | `python-multipart` is missing; forms and uploads need it ✅[^fa-forms][^fa-files] | Step 1 |
| A file parameter is treated as a query or JSON body parameter | It is typed `bytes` without `File()` ✅[^fa-files] | Use `Annotated[bytes, File()]` or `UploadFile` |
| A client cannot send JSON together with a file | A path operation with `File` and `Form` parameters cannot also take `Body` fields expected as JSON, because the body is `multipart/form-data`; the docs call this part of HTTP (Hypertext Transfer Protocol) itself, not a limitation of FastAPI ✅[^fa-files]. One user reported on FastAPI 0.78.0 that sending a payload with `UploadFile` parameters gave a 422 error `Expected UploadFile, received: <class 'str'>` ✅[^gh-8435]; the answer marked as accepted, by user andersonrocha0, quotes that docs passage and suggests sending the payload as a string query parameter and parsing it in the function ✅[^gh-8435] | Send the data as form fields, for example a form model next to the file (Step 7) ✅[^fa-forms] |
| A field declared as its own `Form` parameter, or a file, is rejected as `extra_forbidden` | A form model with `extra="forbid"` rejects every form field outside that model, including fields and files declared in other parameters or dependencies ✅[^fa-forms] | Move the field into the model, or drop `"forbid"` |
| You need the contents of an `UploadFile` a second time | `await myfile.read()` already ran once; `seek(offset)` moves to a byte position, and `await myfile.seek(0)` goes back to the start ✅[^fa-files] | Call `await myfile.seek(0)`, then read again ✅[^fa-files] |
| Memory grows with large uploads | A `bytes` parameter stores the whole contents in memory; it works well for small files ✅[^fa-files] | Use `UploadFile`, which spills to disk past its size limit ✅[^fa-files] |
| An optional form model is `None` although the user saw its checkboxes | An optional model holding only unchecked checkboxes is omitted ✅[^fa-forms] | Send a value such as `enabled=false` explicitly ✅[^fa-forms] |
| An optional form model fails although only one field was filled | When any field of an optional model is sent, FastAPI validates the model, so its required fields must all be present (both fields, in the docs' two-field example); an empty submitted value also counts as sent ✅[^fa-forms] | Send all fields of the group, or none |

## Takeaways
- Use `UploadFile`, not `bytes`, for anything that can be large. [rule-candidate]
- Never mix JSON `Body` parameters with `File` or `Form` parameters in one path operation; send structured data as form fields. [rule-candidate]
- `extra="forbid"` on a form model rejects every form field and file declared outside it; put them all in the model when you forbid extras.
- Call `await file.seek(0)` before reading an `UploadFile` a second time.

## Verification status
- Verified: 47 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-17

## References
- [Request Files](https://fastapi.tiangolo.com/tutorial/request-files/) — FastAPI, living. Rank 1. Backs: `python-multipart` for files, form data encodings, `File`, `bytes` versus `UploadFile`, `UploadFile` attributes and methods, threadpool, `seek(0)`, several and optional files, the HTML form, no JSON body with files. [^fa-files]
- [Form Models](https://fastapi.tiangolo.com/tutorial/request-form-models/) — FastAPI, living. Rank 1. Backs: `python-multipart` for forms, form models since 0.113.0, checkboxes, `extra="forbid"` since 0.114.0 and its reach, the `extra` error, combining models and files, optional models. [^fa-forms]
- [Fastapi UploadFile with a payload (Discussion #8435)](https://github.com/fastapi/fastapi/discussions/8435) — fastapi/fastapi discussions, 2022. Rank 6. Backs: the 0.78.0 report and the accepted answer. [^gh-8435]
- `fastapi/responses-and-forms/responses-and-forms-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/responses-and-forms/responses-and-forms-deep-dive.md` — the full investigation, with sources and pitfalls.
- `fastapi/responses-and-forms/status-codes-headers-and-cookies.md` — header and cookie models and their own `extra` setting.
- `fastapi/request-flow/parameters-and-openapi.md` — parameter markers, media types and the `python-multipart` requirement.
- `fastapi/security/jwt-bearer-auth.md` — `OAuth2PasswordRequestForm`, a form used for login.
