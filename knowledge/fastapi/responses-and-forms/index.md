---
schema: topic-index/v1
kind: subtopic
topic: fastapi/responses-and-forms
last-updated: 2026-12-17
---

# FastAPI responses, forms and files

FastAPI 0.168.1's response surface and the request inputs that `request-flow/` does not cover: status codes and path operation configuration, headers and cookies on the way in and out (single parameters and Pydantic models), forms and file uploads, how a return value becomes a response (`jsonable_encoder`, returned `Response` objects, response classes), additional responses with `responses=`, static files, Jinja2 templates and JSON Lines streaming. Not covered here: response models and validation (`request-flow/`), streaming and server-sent events (`async-and-lifecycle/websockets-and-streaming.md`), extra data types and request examples.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [status-codes-headers-and-cookies.md](status-codes-headers-and-cookies.md) | reference | `status_code` and `fastapi.status`, decorator settings, setting headers and cookies, reading headers, header and cookie models with `extra="forbid"` | verified |
| [forms-and-files.md](forms-and-files.md) | how-to | `python-multipart`, form models, `bytes` versus `UploadFile`, several and optional files, rejecting extra fields, troubleshooting forms with JSON | verified |
| [custom-responses-and-static-content.md](custom-responses-and-static-content.md) | concept | How a return value becomes a response, returned `Response` and `response_class`, response classes, `responses=`, `jsonable_encoder`, `StaticFiles`, templates, JSON Lines | verified |
| [responses-and-forms-deep-dive.md](responses-and-forms-deep-dive.md) | deep-dive | The full investigation: response and request side, worked examples, pitfalls and misconceptions | verified |

## References
- [FastAPI tutorial: response status code](https://fastapi.tiangolo.com/tutorial/response-status-code/) — FastAPI, living. Backs: subtopic scope.

## Related
- `fastapi/index.md` — the FastAPI topic.
