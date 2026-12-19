---
schema: knowledge-doc/v1
type: concept
topic: fastapi/openapi-and-integrations
status: verified
applies-to: ["FastAPI 0.168.1 (docs pages fetched 2026-12-16; source at tag 0.168.1)", "OpenAPI 3.1.0"]
last-verified: 2026-12-17
last-updated: 2026-12-17
tags: [fastapi, openapi, operation-id, generate-unique-id-function, sdk-generation, client-generation, hey-api, openapi-generator, callbacks, webhooks, separate-input-output-schemas]
derived-from: [fastapi/openapi-and-integrations/openapi-and-integrations-deep-dive.md]
ranked-sources: true
---

# FastAPI operation IDs, generated clients, callbacks and webhooks

## Summary
**TL;DR:** Every path operation gets an operation ID (identifier), built by default from the function name, the path and the HTTP (Hypertext Transfer Protocol) method so that it is unique; client generators turn it into method names, which is why they come out as `createItemItemsPost` ✅[^clients]. `generate_unique_id_function` replaces that rule, for example with "first tag plus function name" ✅[^clients]. Callbacks and webhooks are path operations that exist only in the documentation: they describe requests your API (application programming interface) sends to someone else, and FastAPI never runs or sends them ✅[^app-src][^callbacks].
**Use this when:** you generate a TypeScript or other client from `/openapi.json` and want clean method names; see a "Duplicate Operation ID" warning; document a request your API will send back to a URL (web address) the caller gave you, or an event your API sends to subscribers; or decide whether to keep separate input and output schemas for existing SDKs (software development kits).
**Not this doc:** metadata, docs URLs, `get_openapi()` and self-hosted docs → `fastapi/openapi-and-integrations/customizing-openapi-and-docs.md`; custom route classes and other integrations → `fastapi/openapi-and-integrations/integrations.md`.

## Problem
A client generated from FastAPI's schema works but reads badly: `ItemsService.createItemItemsPost({name: "Plumbus", price: 5})`, because the generator uses the operation ID, and the default one repeats the path and the method ✅[^clients]. Shortening the IDs breaks uniqueness, which OpenAPI requires across all path operations, unless something else keeps them unique ✅[^clients]. And a request that your API sends out, such as a "payment successful" notice to the caller's server, is not one of your own path operations, yet the external developer needs to know what endpoint, body and response to build for it ✅[^callbacks].

## Mental model
**Analogy:** the OpenAPI schema is a printed menu. The operation ID is the dish's catalog number: unique, and what the delivery app's software (the client generator) keys its buttons on. A callback is a page in the menu describing a dish the *customer* must cook when the kitchen calls back: it is printed, but the kitchen never cooks it. A webhook is the same kind of page, not tied to any one dish ✅[^app-src].

**Artifact:** the two pieces of code that change what clients and the docs see.
```python
from fastapi import APIRouter, FastAPI
from fastapi.routing import APIRoute
from pydantic import BaseModel, HttpUrl

def custom_generate_unique_id(route: APIRoute):          # catalog number = first tag + function name
    return f"{route.tags[0]}-{route.name}"

app = FastAPI(generate_unique_id_function=custom_generate_unique_id)

class InvoiceEvent(BaseModel):
    description: str
    paid: bool

class InvoiceEventReceived(BaseModel):
    ok: bool

invoices_callback_router = APIRouter()

@invoices_callback_router.post(
    "{$callback_url}/invoices/{$request.body.id}", response_model=InvoiceEventReceived
)
def invoice_notification(body: InvoiceEvent):           # documentation only: never called
    pass
```
The first function is the docs' client-naming fix and the callback router is from the docs' invoice example ✅[^clients][^callbacks].

## How it works
1. **Default operation IDs.** FastAPI generates each path operation's `operation_id` automatically ✅[^app-src], from the function name, the path and the HTTP method, so that IDs are unique ✅[^clients]. A custom `operation_id` you set yourself must be unique for the whole API ✅[^app-src].
2. **Replacing the rule.** `generate_unique_id_function` on `FastAPI` takes an `APIRoute` and returns a string ✅[^clients]; its default is FastAPI's `generate_unique_id` ✅[^app-src]. The result is used for the operation ID and for the names of any custom models FastAPI needs for requests or responses ✅[^clients]. Uniqueness is then your job, for example by giving every path operation a tag ✅[^clients].
3. **How generators use it.** The docs name OpenAPI Generator for many languages, Hey API for TypeScript, and OpenAPI.Tools for more ✅[^clients]. FastAPI generates OpenAPI 3.1 schemas, so the generator must support that version ✅[^clients]. `npx @hey-api/openapi-ts -i http://localhost:8000/openapi.json -o src/client` writes a TypeScript SDK to `./src/client` ✅[^clients]. Tags usually split the client into classes such as `ItemsService` and `UsersService`, and with the tag-plus-name rule the method names lose the URL path and the HTTP method ✅[^clients].
4. **Trimming IDs for the client only.** The method name still repeats the tag (`ItemsService` plus `items-…`) ✅[^clients]. The docs keep the prefix in the API's schema, which keeps IDs unique, and strip it in a downloaded `openapi.json` with a short script before generating, turning `items-get_items` into `get_items`; the generator then reads `./openapi.json` ✅[^clients].
5. **Callbacks.** You declare the external endpoint as a path operation on a separate `APIRouter`, with the body it receives and the response it returns; it needs no code because your app never calls it ✅[^callbacks]. Its path may hold an OpenAPI 3 expression with parts of the original request, such as `{$callback_url}` from the query and `{$request.body.id}` from the body ✅[^callbacks]. You pass the router's `.routes`, not the router, to `callbacks=` on your real path operation ✅[^callbacks]. `callbacks=` on `FastAPI()` applies to all path operations ✅[^app-src]. The actual callback is an HTTP request you send yourself, for example with HTTPX or Requests ✅[^callbacks].
6. **Webhooks.** `app.webhooks` is an `APIRouter` whose path operations are used only to document webhooks; unlike callbacks they do not depend on a specific path operation ✅[^app-src]. Webhooks need OpenAPI 3.1.0 and FastAPI 0.99.0 or later ✅[^app-src], and the built-in `openapi()` passes `self.webhooks.routes` to `get_openapi()` ✅[^app-src].
7. **Separate input and output schemas.** With Pydantic v2, a model whose field has a default gets `Item-Input` (field optional) and `Item-Output` (field required, because a response always carries it) ✅[^separate]. The docs say this makes documentation and generated clients and SDKs more precise ✅[^separate]; `separate_input_output_schemas=False` turns it off (`fastapi/openapi-and-integrations/customizing-openapi-and-docs.md`, step 6).

## Worked example
The docs' invoice API, with the callback router from the Mental model attached to the real path operation ✅[^callbacks]:

```python
class Invoice(BaseModel):
    id: str
    title: str | None = None
    customer: str
    total: float

@app.post("/invoices/", callbacks=invoices_callback_router.routes)
def create_invoice(invoice: Invoice, callback_url: HttpUrl | None = None):
    return {"msg": "Invoice received"}
```

| Step | Value |
|---|---|
| The caller sends | `POST https://yourapi.com/invoices/?callback_url=https://www.external.org/events` with the body `{"id": "2expen51ve", "customer": "Mr. Richie Rich", "total": "9999"}` ✅[^callbacks] |
| The path expression resolves | `{$callback_url}` → `https://www.external.org/events`; `{$request.body.id}` → `2expen51ve` ✅[^callbacks] |
| Your API later sends | A callback request to `https://www.external.org/events/invoices/2expen51ve` with a body like `{"description": "Payment celebration", "paid": true}` ✅[^callbacks] |
| It expects back | A JSON (JavaScript Object Notation) body like `{"ok": true}` ✅[^callbacks] |
| `/docs` shows | A "Callbacks" section on `POST /invoices/` describing the external endpoint ✅[^callbacks] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `callbacks=invoices_callback_router` (the router itself) | Not the documented usage: pass `invoices_callback_router.routes` ✅[^callbacks] | FastAPI builds the callback documentation from those routes ✅[^callbacks] |
| A callback route's body contains real code | It never runs ✅[^callbacks] | Callback path operations are only for OpenAPI documentation ✅[^app-src] |
| `add_api_route(..., methods=["POST", "DELETE"])` | Reported on FastAPI 0.75.0: both methods got the `_post` suffix and FastAPI warned "Duplicate Operation ID" ✅[^issue13175] | The reporter traced it to `generate_unique_id()` using `list(route.methods)[0].lower()` ✅[^issue13175]; a member quotes the maintainer's comment closing PR #4851 that several methods for one function is not actually supported and that the dedicated methods such as `app.post()` are the official way ✅[^issue13175] |
| `generate_unique_id_function` replaced by the docs' tag-based rule | FastAPI no longer guarantees unique IDs; you must ensure it some other way ✅[^clients] | The docs' rule reads `route.tags[0]`, and the page suggests making sure every path operation has a tag ✅[^clients]. What it does with an untagged path operation was not checked |
| Turning off separate schemas with existing SDKs | One schema `Item`, with the defaulted field not required ✅[^separate] | Output data then looks optional to clients, although responses always carry the field ✅[^separate] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Default operation IDs | Unique without effort ✅[^clients] | Long client method names such as `createItemItemsPost` ✅[^clients] |
| `generate_unique_id_function` (tag plus name) | Method names without path or method ✅[^clients] | You must keep IDs unique, for example a tag on every path operation ✅[^clients]; the tag is repeated in the method name ✅[^clients] |
| Also strip the tag in a downloaded `openapi.json` | Clean names such as `get_items` in the client ✅[^clients] | An extra build step; the generator reads the file instead of the live URL ✅[^clients] |
| Separate input and output schemas (default) | More precise docs and clients ✅[^separate] | Two schemas, `Item-Input` and `Item-Output`, for a model with a default value ✅[^separate]; existing autogenerated clients may need updating ✅[^separate] |
| `separate_input_output_schemas=False` | Existing autogenerated clients or SDKs need no update yet, probably the main reason to use it ✅[^separate] | One less precise schema per model ✅[^separate] |
| Callback documented only | External developers see the endpoint to build in `/docs` ✅[^callbacks] | Sending the request is your own code ✅[^callbacks] |

## Takeaways
- Set `generate_unique_id_function` before generating clients, and give every path operation a tag so IDs stay unique. [rule-candidate]
- Use the dedicated decorators (`app.post()`, `app.delete()`) instead of one function with several methods.
- Document outgoing requests as callbacks (tied to one operation) or webhooks (`app.webhooks`, not tied); send them yourself.
- Pass `router.routes`, not the router, to `callbacks=`.
- Keep separate input and output schemas unless existing SDKs cannot change yet.

## Verification status
- Verified: 62 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-17

## References
- [fastapi/applications.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/applications.py) — FastAPI source, 2026. Rank 1. Backs: automatic operation IDs, `generate_unique_id_function` default, custom `operation_id` uniqueness, callbacks documentation-only and app-wide, `app.webhooks`, webhooks version and `openapi()` passing them. [^app-src]
- [Generating SDKs](https://fastapi.tiangolo.com/advanced/generate-clients/) — FastAPI, living. Rank 1. Backs: generators, OpenAPI 3.1, operation IDs and method names, `generate_unique_id_function`, tags and services, preprocessing `openapi.json`. [^clients]
- [OpenAPI Callbacks](https://fastapi.tiangolo.com/advanced/openapi-callbacks/) — FastAPI, living. Rank 1. Backs: the callback router, path expression, `.routes`, the invoice run, sending the callback yourself. [^callbacks]
- [Separate OpenAPI Schemas for Input and Output or Not](https://fastapi.tiangolo.com/how-to/separate-openapi-schemas/) — FastAPI, living. Rank 1. Backs: `Item-Input` and `Item-Output`, precision for clients, turning it off for existing SDKs. [^separate]
- [Duplicated OperationID when adding route with multiple methods (#13175)](https://github.com/fastapi/fastapi/issues/13175) — fastapi/fastapi issue, 2025–2026. Rank 6. Backs: duplicate operation IDs for multi-method routes, the maintainer's position. [^issue13175]
- `fastapi/openapi-and-integrations/openapi-and-integrations-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/openapi-and-integrations/openapi-and-integrations-deep-dive.md` — the full investigation, with sources and pitfalls.
- `fastapi/openapi-and-integrations/customizing-openapi-and-docs.md` — metadata, docs URLs, `get_openapi()`, separate schemas and self-hosted docs.
- `fastapi/openapi-and-integrations/integrations.md` — custom route classes, WSGI (Web Server Gateway Interface) apps, GraphQL and OpenTelemetry.
- `fastapi/request-flow/parameters-and-openapi.md` — how parameters reach the schema.
