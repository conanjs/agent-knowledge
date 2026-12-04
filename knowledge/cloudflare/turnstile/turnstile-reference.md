---
schema: knowledge-doc/v1
type: reference
topic: cloudflare/turnstile
status: verified
applies-to: ["Cloudflare Turnstile docs read 2026-12-04 (server-side validation 2026-12-01, testing 2026-11-05)", "siteverify probed with Cloudflare test secrets on 2026-12-04", "@marsidev/react-turnstile docs read 2026-12-04; installed build 1.4.0 inspected"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [cloudflare, turnstile, siteverify, error-codes, render-options, test-keys, react-turnstile]
ranked-sources: true
---

# Turnstile reference: siteverify, error codes, render options, test keys

## Summary
**TL;DR:** Lookup tables for Cloudflare Turnstile: the siteverify request and response, the server-side error codes, the client-side (widget) error codes with whether the widget retries them, the render options that control retry and expiry, the test sitekeys and secrets, and the `@marsidev/react-turnstile` props and defaults ✅[^sv] ✅[^codes] ✅[^config] ✅[^testing] ✅[^rt-props].
**Use this when:** you need an exact parameter, field, error code, default or test key while implementing or debugging Turnstile.
**Not this doc:** how the pieces fit together → `how-turnstile-verification-works.md`.

## Scope
Cloudflare's Turnstile documentation as read on 2026-12-04, siteverify behaviour probed the same day with Cloudflare's published test secrets, and the React wrapper `@marsidev/react-turnstile` (docs read 2026-12-04; defaults checked in the compiled 1.4.0 build). The China-domain endpoint and Enterprise-only fields are listed but were not exercised.

## Catalog

### siteverify request
`POST` to `https://challenges.cloudflare.com/turnstile/v0/siteverify`, body `application/json` or `application/x-www-form-urlencoded`, response always JSON ✅[^sv] ✅[^lab-sv]. Widgets on the China domain use `https://challenges.cloudflare-cn.com/turnstile/v0/siteverify` ✅[^sv].

| Parameter | Required | Meaning |
|---|---|---|
| `secret` | yes | The widget's secret key ✅[^sv] |
| `response` | yes | The token from the widget; at most 2048 characters ✅[^sv] |
| `remoteip` | no | The visitor's IP address ✅[^sv] |
| `idempotency_key` | no | A UUID (universally unique identifier) you generate so that a retried validation is safe ✅[^sv] |

### siteverify response
| Field | Meaning |
|---|---|
| `success` | Whether the token is valid ✅[^sv] |
| `challenge_ts` | ISO 8601 time the challenge was solved ✅[^sv] |
| `hostname` | Hostname the widget ran on; `example.com` with a test secret ✅[^sv] ✅[^testing] ✅[^lab-sv] |
| `error-codes` | Array of server error codes, empty on success ✅[^sv] ✅[^lab-sv] |
| `action`, `cdata` | Values the page passed at render time; absent with a test secret ✅[^sv] ✅[^testing] |
| `metadata.ephemeral_id` | Device identifier, Enterprise only ✅[^sv] |
| `metadata.result_with_testing_key` | `true` when a test secret answered; not in the docs' table ✅[^lab-sv] |
| `messages` | `[]` on failed validations; not in the docs' table ✅[^lab-sv] |

### Server-side error codes
| Code | Meaning | What to do |
|---|---|---|
| `missing-input-secret` | No secret sent ✅[^sv] ✅[^lab-sv] | Fix the server configuration |
| `invalid-input-secret` | Secret invalid or expired ✅[^sv]; also a valid secret of another widget than the token's ✅[^obs] | Use the secret of the widget the page renders |
| `missing-input-response` | No token sent ✅[^sv] ✅[^lab-sv] | Refuse; the client sent nothing |
| `invalid-input-response` | Token invalid, malformed or expired ✅[^sv] | Refuse; the visitor gets a new token |
| `bad-request` | Malformed request ✅[^sv] | Fix the request |
| `timeout-or-duplicate` | Token expired or already validated ✅[^sv] ✅[^lab-sv] | Refuse; generate a new token ✅[^sv] |
| `internal-error` | Cloudflare-side error ✅[^sv] | Retry the request ✅[^sv] |

### Client-side (widget) error codes
Passed to `error-callback`; "the first three digits indicate the error family" ✅[^cerr]. A `*` stands for digits that vary ✅[^codes].

| Code | Meaning | Widget retries |
|---|---|---|
| `110100`, `400020` | Invalid sitekey ✅[^codes] | No |
| `110110` | Sitekey not found ✅[^codes] | No |
| `110200` | Domain not authorized (hostname not listed for the widget) ✅[^codes] | No |
| `110600` | Challenge timed out (visitor's clock may be wrong) ✅[^codes] | Yes |
| `110620` | Interaction timed out ✅[^codes] | Yes |
| `200100` | Clock or cache problem ✅[^codes] | No |
| `200500` | Iframe load error (`challenges.cloudflare.com` may be blocked) ✅[^codes] | Yes |
| `300*`, `600*` | Generic challenge failure, "Bot behavior detected." ✅[^codes] | Yes |
| `400021` | Sitekey region does not match the script's domain ✅[^codes] | No |
| `400070` | Sitekey disabled ✅[^codes] | No |

### Render options for retry and expiry
| Option (`data-*` attribute) | Values | Default | Effect |
|---|---|---|---|
| `retry` | `auto`, `never` | `auto` | Retry automatically on failure; `never` leaves the widget in its failure state until you act ✅[^config] ✅[^cerr] |
| `retry-interval` | integer ms, below 900000 | 8000 | Wait between retries ✅[^config] |
| `refresh-expired` | `auto`, `manual`, `never` | `auto` | Refresh the token when it expires ✅[^config] |
| `refresh-timeout` | `auto`, `manual`, `never` | `auto` | Managed mode only, on an interactive timeout: `auto` refreshes, `manual` asks the visitor to refresh, `never` shows a timeout ✅[^config] |
| `feedback-enabled` | boolean | `true` | Lets Cloudflare ask the visitor for feedback when the widget fails ✅[^config] |

### Callbacks
| Callback | Called when | Notes |
|---|---|---|
| `callback` | The challenge succeeded; receives the token ✅[^config] | |
| `error-callback` | An error occurred, e.g. network error or failed challenge ✅[^render]; receives the code ✅[^cerr] | May fire several times for one problem ✅[^cerr]. A non-falsy return value means "handled", and Turnstile then logs nothing; a falsy return makes it log a warning with the code; with no callback it throws ✅[^cerr] |
| `expired-callback` | The token expired; does not reset the widget ✅[^config] | |

### Test keys
Test keys work on any domain, including `localhost` ✅[^testing]; a test sitekey yields the token `XXXX.DUMMY.TOKEN.XXXX` ✅[^testing].

| Sitekey | Behaviour | Widget ✅[^testing] |
|---|---|---|
| `1x00000000000000000000AA` | Always passes | Visible |
| `2x00000000000000000000AB` | Always fails | Visible |
| `1x00000000000000000000BB` | Always passes | Invisible |
| `2x00000000000000000000BB` | Always fails | Invisible |
| `3x00000000000000000000FF` | Forces an interactive challenge | Visible |

| Secret | Result with the dummy token |
|---|---|
| `1x0000000000000000000000000000000AA` | `success: true` ✅[^testing] ✅[^lab-sv] |
| `2x0000000000000000000000000000000AA` | `success: false`, `invalid-input-response` ✅[^testing] ✅[^lab-sv] |
| `3x0000000000000000000000000000000AA` | `success: false`, `timeout-or-duplicate` ✅[^testing] ✅[^lab-sv] |

### `@marsidev/react-turnstile` props and ref
| Item | Value |
|---|---|
| Callback props | `onWidgetLoad`, `onSuccess` (gets the token), `onExpire`, `onError` (normally gets the Cloudflare code), `onBeforeInteractive`, `onAfterInteractive`, `onUnsupported`, `onTimeout`, `onLoadScript` ✅[^rt-props] |
| `options` defaults | `retry: "auto"`, `retryInterval: 8000`, `refreshExpired: "auto"`, `refreshTimeout: "auto"`, `execution: "render"`, `appearance: "always"`, `size: "normal"`, `theme: "auto"`, `language: "auto"` ✅[^rt-props]; in the 1.4.0 build `retry`, `retry-interval`, `refresh-expired` and `refresh-timeout` fall back to `auto`, 8000, `auto`, `auto` ✅[^lab-rt] |
| Ref methods | `reset()`, `remove()`, `render()`, `execute()`, `getResponse()`, `getResponsePromise()` (30 s timeout), `isExpired()` ✅[^rt-ref] |

## Lookup notes
- The docs do not say which text the widget shows for which client code (for example "Verification failed"); read the code from `error-callback` or from the console warning instead ✅[^cerr].
- The always-pass test secret `1x…AA` also returned `success: true` for the string `not-a-real-token`, which is not the dummy token ✅[^lab-sv]; the testing page says test secrets are for the dummy token, so do not rely on a test secret to reject anything ✅[^testing].
- `refresh-timeout` is about an unanswered interactive challenge, not about token expiry; `refresh-expired` handles expiry ✅[^config].
- In the React wrapper, `onError` gets a validation message instead of a code when render parameters are invalid, for example an empty sitekey; the wrapper's docs say not to parse those messages ✅[^rt-props].

## Takeaways
- Map `timeout-or-duplicate` and `invalid-input-response` to "get a new token", and `internal-error` to your outage policy.
- Read client error codes from `error-callback`, not from the widget's text.

## Verification status
- Verified: 79 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Validate the token](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) — Cloudflare, 2026. Rank 1. Backs: siteverify request, response, server error codes. [^sv]
- [Client-side errors](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/) — Cloudflare, living. Rank 1. Backs: client error families, error-callback behaviour, Lookup notes. [^cerr]
- [Error codes](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/) — Cloudflare, living. Rank 1. Backs: client-side error code table. [^codes]
- [Widget configurations](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/) — Cloudflare, living. Rank 1. Backs: render options, callbacks. [^config]
- [Client-side rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/) — Cloudflare, living. Rank 1. Backs: error-callback trigger. [^render]
- [Testing](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) — Cloudflare, 2026. Rank 1. Backs: test keys, test-secret response shape. [^testing]
- [Props](https://docs.page/marsidev/react-turnstile/props) — react-turnstile maintainers, living. Rank 1. Backs: React wrapper props and option defaults. [^rt-props]
- [Use ref methods](https://docs.page/marsidev/react-turnstile/use-ref-methods) — react-turnstile maintainers, living. Rank 1. Backs: ref methods. [^rt-ref]
- `research/cloudflare/turnstile-2026-12-04/out-siteverify.txt` ([README](../../../research/cloudflare/turnstile-2026-12-04/README.md)) — eight siteverify calls with Cloudflare's test secrets on 2026-12-04. [^lab-sv]
- `research/cloudflare/turnstile-2026-12-04/README.md`, section "Observations outside the scripts", O1 — another widget's secret answered `invalid-input-secret`. [^obs]
- `research/cloudflare/turnstile-2026-12-04/out-react-turnstile-defaults.txt` — option fallbacks in the compiled `@marsidev/react-turnstile` 1.4.0 `dist/index.js`. [^lab-rt]

## Related
- `how-turnstile-verification-works.md` — the flow these tables belong to.
- `test-turnstile-failure-paths.md` — using the test keys and error codes to test failures.
