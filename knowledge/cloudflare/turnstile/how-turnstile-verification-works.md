---
schema: knowledge-doc/v1
type: concept
topic: cloudflare/turnstile
status: verified
applies-to: ["Cloudflare Turnstile docs read 2026-12-04 (server-side validation page dated 2026-12-01)", "siteverify probed with Cloudflare test secrets on 2026-12-04", "@grpc/proto-loader 0.7.10 with @grpc/grpc-js 1.14.5 (Node.js 24.22.1)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [cloudflare, turnstile, captcha, siteverify, token, bot-protection]
ranked-sources: true
---

# How Turnstile verification works: browser token, server siteverify

## Summary
**TL;DR:** The Turnstile widget runs a check in the browser and, when it passes, hands the page a token; the green "Success!" only means a token was issued ✅[^rt-val]. The token proves nothing until your server sends it, with the widget's secret, to Cloudflare's siteverify API, because anyone can post any string to your endpoint ✅[^sv]. A token lives 300 seconds and is meant for one validation ✅[^sv], so every submit attempt needs a fresh one.
**Use this when:** you add Turnstile to a form or an API, decide which service verifies the token, or debug "the widget says Success but the server says no".
**Not this doc:** every error code, option and test key → `turnstile-reference.md`; the server-side steps behind a gateway → `verify-turnstile-behind-an-api-gateway.md`; the browser form → `add-turnstile-to-a-react-form.md`; testing failure paths → `test-turnstile-failure-paths.md`.

## Problem
Turnstile is Cloudflare's alternative to CAPTCHAs ✅[^overview] (CAPTCHA = Completely Automated Public Turing test to tell Computers and Humans Apart). It is easy to wire up only half of it: render the widget, see "Success!", and send the request. That protects nothing, because the server never checked the token, and a bot can skip the page and call the endpoint directly with any string ✅[^sv]. The opposite mistakes are just as common: reusing one token for a retry (it fails after the first validation ✅[^sv]), holding a token longer than 300 seconds ✅[^sv], or verifying with the secret of a different widget than the one the page rendered.

## Mental model
**Analogy:** a cinema ticket. The ticket machine in the lobby (the widget) prints a ticket when you look like a paying customer; the printed ticket is not yet entry. The usher at the door (your server) tears it against the cinema's own register (siteverify, with the secret): a ticket from another cinema, an old ticket or one already torn is refused. The machine never learns whether the usher let you in.

**Artifact:** the two halves, with Cloudflare's published test keys (any page or server may use them ✅[^testing]):

```html
<!-- Browser: sitekey is public, it is in the page -->
<div class="cf-turnstile" data-sitekey="1x00000000000000000000AA"></div>
<!-- on success the widget yields a token, e.g. XXXX.DUMMY.TOKEN.XXXX for test sitekeys -->
```

```sh
# Server: secret is private, it never reaches the browser
curl -s -X POST https://challenges.cloudflare.com/turnstile/v0/siteverify \
  -H 'Content-Type: application/json' \
  -d '{"secret":"1x0000000000000000000000000000000AA","response":"XXXX.DUMMY.TOKEN.XXXX","remoteip":"203.0.113.10"}'
# {"challenge_ts":"2026-12-04T15:56:22.014Z","error-codes":[],"hostname":"example.com","metadata":{"result_with_testing_key":true},"success":true}
```

## How it works
**4 actors:**
- **Widget (browser)** — its job: run the challenge and produce a token, via Cloudflare's script loaded into the page.
- **Your client code (browser)** — its job: keep the token and attach it to the protected request, via a form field or a header.
- **Your server** — its job: decide whether to trust the request, via a call to siteverify with the widget's secret.
- **siteverify (Cloudflare)** — its job: say whether this token is genuine, fresh and unspent for this secret, via a JSON (JavaScript Object Notation) answer.

```
[Browser — widget]        [Browser — your code]        [Your server]               [Cloudflare siteverify]
 challenge runs
   │ success
   ├─ token ─────────────▶ store token
   │  ("Success!" shown)   (expires after 300 s)
   │                          │ submit
   │                          │ ══════ network ══════▶ read token + client IP
   │                          │                           │ POST secret, response,
   │                          │                           │ remoteip ═══ network ═══▶ check genuine,
   │                          │                           │                          unexpired, unspent,
   │                          │                           │ ◀══════════ JSON ═══════ success / error-codes
   │                          │ ◀═════ 200 or 4xx ═══════ act or refuse
   │ reset ◀───────────────── any response: fetch a new token for the next attempt
```

1. **Widget (browser, local):** Cloudflare's script renders the widget and runs the challenge in the page; on success it calls the page's `callback` with the token ✅[^render]. What the visitor sees depends on the widget's mode: *Managed* asks for a checkbox click only when it decides a further check is needed, *Non-interactive* shows a spinner and never asks for a click, *Invisible* shows nothing ✅[^widget]. Each widget has its own mode, listed with its hostnames and appearance settings among the widget's configurations ✅[^widget].
2. **Widget (browser, local):** the widget works only on the hostnames listed for it (and their subdomains) ✅[^hosts]; on any other hostname it fails with client error `110200` "Domain not authorized" and never yields a token ✅[^codes]. Other client failures (`300*`, `600*` "generic challenge failure", timeouts) are retried by the widget itself unless `retry` is set to `never` ✅[^config] ✅[^codes].
3. **Your client code (browser, local):** it stores the token. The token is valid for 300 seconds from generation ✅[^sv]; when it expires the widget fetches a new one by default (`refresh-expired: auto`) ✅[^config].
4. **Your client code → your server (network):** the submit carries the token in a form field or header. The widget's "Success!" has no part in what happens next: the browser is not a party to the next call.
5. **Your server → siteverify (network):** the server posts `secret` and `response` (both required), and optionally `remoteip` and an `idempotency_key` for safe retries, with `POST` to `https://challenges.cloudflare.com/turnstile/v0/siteverify`, as JSON or form-encoded ✅[^sv] ✅[^lab-sv].
6. **siteverify (Cloudflare):** it answers `success` plus `challenge_ts`, `hostname`, `error-codes`, `action` and `cdata` ✅[^sv]. A token is meant for one validation: Cloudflare's stated target is to reject at least 99% of repeat validations that arrive five seconds or more after the first success, so near-simultaneous repeats may still pass ✅[^sv].
7. **Your server (local):** on `success: true` it may also compare `hostname` and `action` with what it expects, as Cloudflare recommends ✅[^sv]; then it performs the action. On `success: false` it refuses. The docs ask for timeouts and "fallback behavior" when siteverify itself fails, but do not say whether that fallback should allow or refuse ✅[^sv] (see Trade-offs).
8. **Your client code (browser, local):** whatever the answer, the token has been used, so the page resets the widget to get a new token before the next attempt ✅[^sv].

**When a gateway stands in front:** if the server that owns the action sits behind another service, the token and the client IP (Internet Protocol address) must be forwarded explicitly. With gRPC (gRPC Remote Procedure Calls) and `@grpc/proto-loader`, a field the sender's `.proto` file does not declare is silently dropped during serialization: a request with `turnstileToken` serialized by an older `.proto` arrived with `turnstileToken=undefined` ✅[^lab-proto]. Both sides need the field in their `.proto`.

## Worked example
One run with Cloudflare's test keys, measured on 2026-12-04 ✅[^lab-sv]:

| Step | Input | Result |
|---|---|---|
| Browser renders sitekey `1x00000000000000000000AA` | test sitekey "always passes" ✅[^testing] | token `XXXX.DUMMY.TOKEN.XXXX` ✅[^testing] |
| Server validates with secret `1x0000000000000000000000000000000AA` | JSON body, `remoteip: 203.0.113.10` | `success: true`, `hostname: "example.com"`, `error-codes: []` |
| Same validation, form-encoded body | `--data-urlencode` | the same success: both formats work |
| Server validates with the "already spent" test secret `3x0000000000000000000000000000000AA` | same token | `success: false`, `error-codes: ["timeout-or-duplicate"]` — what a reused or expired token gets |
| Server validates with the "always fails" test secret `2x0000000000000000000000000000000AA` | same token | `success: false`, `error-codes: ["invalid-input-response"]` |
| Server sends an empty secret | same token | `missing-input-secret` |

The page showed "Success!" in every row; only the server's answer differed.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Token used twice (a retry after an error, a double click) | The second validation fails with `timeout-or-duplicate`, except for repeats inside about five seconds ✅[^sv] | One token, one validation; redemption state is eventually consistent ✅[^sv] |
| Token older than 300 s | `timeout-or-duplicate` ✅[^sv] | The validity period is 300 s from generation ✅[^sv] |
| Page hostname not listed for the widget | No token at all; client error `110200` ✅[^codes] | Hostname management limits where a widget runs ✅[^hosts] |
| Dummy token from a test sitekey, production secret | Rejected ✅[^testing] | Test tokens validate only with test secrets ✅[^testing] |
| Token from widget A, secret of widget B (two production widgets) | `invalid-input-secret`, although secret B is valid: secret B with a junk token got `invalid-input-response` ✅[^obs] | The secret belongs to one widget ✅[^sv]; a made-up secret also gets `invalid-input-secret` ✅[^lab-sv] |
| Server configured with the always-pass test secret `1x…AA` | A string other than the dummy token also passed: `not-a-real-token` got `success: true` ✅[^lab-sv] | A test secret left in a deployed environment disables the protection |
| Empty secret (missing configuration) | `missing-input-secret` ✅[^lab-sv] | Cloudflare's table lists it as "secret not provided" ✅[^sv] |
| siteverify unreachable or `internal-error` | Your policy decides ✅[^sv] | Cloudflare says to retry `internal-error` and to have fallback behaviour, without naming it ✅[^sv] |
| Token forwarded through a gateway whose `.proto` lacks the field | The service sees no token ✅[^lab-proto] | proto-loader serializes only declared fields ✅[^lab-proto] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Fail open when siteverify is unreachable or says `internal-error` | Users are not blocked by a Cloudflare outage | During the outage the endpoint is unprotected |
| Fail closed in the same case | No unverified request gets through | A Cloudflare outage blocks every submit |
| Verify in the service that owns the action | The check sits next to the action it guards, as the React wrapper's docs advise ✅[^rt-val] | Every hop in front must forward the token and client IP |
| Verify in a shared gateway | One place for every route | The gateway must hold the right secret for each widget a route uses |
| Managed mode | Most visitors never click; a checkbox appears only on risk ✅[^widget] | A modal dialog over the widget can hide a checkbox the visitor must click |
| Non-interactive mode | No click ever ✅[^widget] | A visitor the check rejects cannot prove themselves with a click |

## Takeaways
- Treat the widget's "Success!" as "a token exists", never as "verified"; verify every token on the server with siteverify. [rule-candidate]
- Fetch a new token for every attempt, including retries after an error; never reuse one. [rule-candidate]
- Keep the site key and the secret from the same widget, and never deploy the always-pass test secret. [rule-candidate]
- Decide fail-open or fail-closed for siteverify outages explicitly and log it; the docs leave it to you.
- When a gateway forwards to the service that verifies, add the token and client IP to both `.proto` files.

## Verification status
- Verified: 49 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Validate the token](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) — Cloudflare, 2026. Rank 1. Backs: Summary, Problem, How it works 3, 5–8, Edge cases, Trade-offs (fallback policy). [^sv]
- [Turnstile overview](https://developers.cloudflare.com/turnstile/) — Cloudflare, living. Rank 1. Backs: Problem (what Turnstile is). [^overview]
- [Client-side rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/) — Cloudflare, living. Rank 1. Backs: How it works 1. [^render]
- [Turnstile widgets](https://developers.cloudflare.com/turnstile/concepts/widget/) — Cloudflare, 2026. Rank 1. Backs: How it works 1, Trade-offs (modes). [^widget]
- [Hostname management](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/) — Cloudflare, 2026. Rank 1. Backs: How it works 2, Edge cases. [^hosts]
- [Error codes](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/) — Cloudflare, living. Rank 1. Backs: How it works 2, Edge cases. [^codes]
- [Widget configurations](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/) — Cloudflare, living. Rank 1. Backs: How it works 2–3. [^config]
- [Testing](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) — Cloudflare, 2026. Rank 1. Backs: Mental model artifact, Worked example, Edge cases. [^testing]
- [Validating a token](https://docs.page/marsidev/react-turnstile/validating-a-token) — react-turnstile maintainers, living. Rank 1. Backs: Summary (the widget only produces a token), Trade-offs (verify where the action runs). [^rt-val]
- `research/cloudflare/turnstile-2026-12-04/` ([README](../../../research/cloudflare/turnstile-2026-12-04/README.md)) — lab of 2026-12-04: `out-siteverify.txt`, eight siteverify calls with Cloudflare's test secrets (curl 8.7.1). [^lab-sv]
- `research/cloudflare/turnstile-2026-12-04/README.md`, section "Observations outside the scripts", O1 — a deployed service's log lines for tokens of one widget validated with another widget's secret, 2026-12-04. [^obs]
- `research/cloudflare/turnstile-2026-12-04/out-proto.txt` — the same lab: a request serialized with a `.proto` lacking two fields, decoded with one that has them (`@grpc/proto-loader` 0.7.10, `@grpc/grpc-js` 1.14.5, Node.js 24.22.1). [^lab-proto]

## Related
- `turnstile-reference.md` — siteverify fields, server and client error codes, render options, test keys.
- `verify-turnstile-behind-an-api-gateway.md` — the server half, step by step.
- `add-turnstile-to-a-react-form.md` — the browser half in React.
- `test-turnstile-failure-paths.md` — how to make the widget or the server fail on purpose.
