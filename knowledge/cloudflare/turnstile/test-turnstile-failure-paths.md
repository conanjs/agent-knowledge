---
schema: knowledge-doc/v1
type: how-to
topic: cloudflare/turnstile
status: draft
applies-to: ["Cloudflare Turnstile test keys (testing page dated 2026-11-05, read 2026-12-04)", "Chrome DevTools Local Overrides, Search and Request conditions (docs read 2026-12-04)", "Next.js NEXT_PUBLIC_ variables (docs dated 2026-12-01)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [cloudflare, turnstile, testing, devtools, local-overrides, request-blocking, test-keys]
ranked-sources: true
---

# Test Turnstile failure paths: widget failures and server rejections

## Summary
**TL;DR:** Make the widget fail on purpose with Cloudflare's "always fails" test sitekey `2x00000000000000000000AB` ✅[^testing]: locally through the env file, and on an already deployed page by overriding the bundled sitekey with Chrome DevTools Local Overrides ✅[^overrides]. Make the server refuse with the test secrets `2x…AA` (`invalid-input-response`) and `3x…AA` (`timeout-or-duplicate`) ✅[^lab-sv]. Read the widget's error code from `onError` or the console warning ✅[^cerr].
**Use this when:** you must show that a protected action stays blocked when the captcha fails in the browser, or that a server refusal is handled, without changing deployed code.
**Not this doc:** what each code means → `turnstile-reference.md`; the client and server code under test → `add-turnstile-to-a-react-form.md`, `verify-turnstile-behind-an-api-gateway.md`.

## Goal & prerequisites
**End state:** you have seen, for the same form, (a) the widget in a failed state with the protected action disabled even though the form is otherwise valid, (b) the action enabled again once the widget succeeds, and (c) the server's refusal path.

**Needs:** Chrome with DevTools; the page under test; for server cases, a non-production environment where you can set the service's Turnstile secret. Test keys work on any domain, including `localhost` ✅[^testing].

## Steps
1. **Local run, widget fails:** set the build's public sitekey to `2x00000000000000000000AB` ("always fails", visible) ✅[^testing], start the app, fill the form validly. Use `3x00000000000000000000FF` to force an interactive challenge, and `1x00000000000000000000AA` for the passing control ✅[^testing].
2. **Deployed page, widget fails, no redeploy — find the sitekey in the bundle.** A Next.js `NEXT_PUBLIC_` variable is inlined into the JavaScript sent to the browser at build time ✅[^next-env], so the sitekey is a literal in one chunk. Open DevTools and press Command+Option+F (Control+Shift+F on Windows/Linux) to search all loaded resources ✅[^search] for the sitekey value.
3. **Override that chunk.** In the Network panel, right-click the chunk's request and choose **Override content**; the first time, select a folder for override files and click **Allow** ✅[^overrides]. Replace the sitekey with `2x00000000000000000000AB` in the opened file and save.
4. **Reload with DevTools open.** On reload DevTools serves the local modified file instead of the network one ✅[^overrides]. Fill the form validly: the widget fails and the protected action must stay disabled.
5. **Control.** Change the override to `1x00000000000000000000AA`: the widget shows "Success!" and the action must enable. A submit then sends the dummy token, which a production secret rejects ✅[^testing], so this also exercises the server-refusal path.
6. **Alternative: block the challenge's own requests.** Open **More tools > Request conditions** and add a pattern; `*` wildcards are supported ✅[^blocking]. A pattern such as `*challenges.cloudflare.com/cdn-cgi/challenge-platform/*` matches the challenge requests seen in the Network panel while leaving `api.js` loadable, so the widget loads and then fails ⚠️ unverified (observed request paths; the resulting error code was not recorded). Blocked requests show `(blocked:devtools)` in red ✅[^blocking].
7. **Read the code.** With a falsy return from `error-callback`, Turnstile logs a console warning with the code ✅[^cerr]; the React wrapper passes the code to `onError` ✅[^rt-props].
8. **Server refusals.** In a test environment, set the service's secret to `2x0000000000000000000000000000000AA` (every token → `invalid-input-response`) or `3x0000000000000000000000000000000AA` (every token → `timeout-or-duplicate`) ✅[^testing] ✅[^lab-sv], submit, and check the client's error handling.

## Verify
| Setup | Expected on a valid form |
|---|---|
| Sitekey `2x00000000000000000000AB` (env or override) | Widget in its failed state, retrying on its own and failing again ✅[^manual]; protected action disabled |
| Sitekey `1x00000000000000000000AA` | Widget "Success!"; action enabled |
| Request-conditions pattern on the challenge requests | Widget fails, action disabled; blocked rows show `(blocked:devtools)` ✅[^blocking] |
| Service secret `2x…AA` | Server refusal (HTTP 400 with the captcha error code); siteverify said `invalid-input-response` ✅[^lab-sv] |
| Service secret `3x…AA` | Server refusal; siteverify said `timeout-or-duplicate` ✅[^lab-sv] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| The override has no effect | It was saved on a source-mapped file, which cannot be overridden ✅[^overrides] | Override the bundled chunk, not its source-map view |
| The widget still fails after closing DevTools and reloading | A normal reload kept serving the overridden chunk; only a hard reload bypassing the cache (Ctrl+F5, Cmd+Shift+R) restored the real one ✅[^manual]; why is not known ⚠️ unverified | Hard-reload after turning overrides off |
| Request blocking stopped working | Closing DevTools disables request blocking ✅[^blocking] | Reopen DevTools; the patterns are kept |
| The sitekey is not in any chunk | It is fetched at runtime, not inlined | Override the API response that carries it instead (**Override content** is offered on a request in the Network panel ✅[^overrides]) |
| A junk token passes | The service runs the always-pass secret `1x…AA`, which accepted `not-a-real-token` ✅[^lab-sv] | Use `2x…AA` or `3x…AA` for refusal tests; never deploy `1x…AA` |
| The widget fails only in automated browsers | Challenges can flag automation as bot behaviour (`300*`/`600*`) ✅[^codes] | Test failure paths with the test keys above, not by driving the real widget with automation |

## Rollback
In **Sources > Overrides**, untick **Enable Local Overrides** or delete the override, remove the request-condition patterns, restore the real sitekey and secret in env files, and do a hard reload that bypasses the cache (Ctrl+F5 or Cmd+Shift+R): a normal reload after closing DevTools still served the overridden chunk ✅[^manual].

## Takeaways
- Prove "blocked when the captcha fails" with the always-fail test sitekey, not by trying to make the real widget fail. [rule-candidate]
- Test server refusals with the `2x…AA` and `3x…AA` test secrets in a non-production environment.

## Verification status
- Verified: 29 claims (✅) · Unverified: 2 claims (⚠️) · Last verified: 2026-12-04

## References
- [Testing](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) — Cloudflare, 2026. Rank 1. Backs: Summary, Steps 1, 5, 8, Prerequisites. [^testing]
- [Client-side errors](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/) — Cloudflare, living. Rank 1. Backs: Summary, Step 7. [^cerr]
- [Error codes](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/) — Cloudflare, living. Rank 1. Backs: Troubleshooting (automation). [^codes]
- [Props](https://docs.page/marsidev/react-turnstile/props) — react-turnstile maintainers, living. Rank 1. Backs: Step 7. [^rt-props]
- [Override web content and HTTP response headers locally](https://developer.chrome.com/docs/devtools/overrides) — Chrome DevTools, living. Rank 1. Backs: Summary, Steps 3–4, Troubleshooting. [^overrides]
- [Block network requests](https://developer.chrome.com/docs/devtools/network-request-blocking) — Chrome DevTools, living. Rank 1. Backs: Step 6, Verify, Troubleshooting. [^blocking]
- [Search](https://developer.chrome.com/docs/devtools/search) — Chrome DevTools, living. Rank 1. Backs: Step 2. [^search]
- [How to use environment variables in Next.js](https://nextjs.org/docs/app/guides/environment-variables) — Vercel, 2026. Rank 1. Backs: Step 2. [^next-env]
- `research/cloudflare/turnstile-2026-12-04/README.md`, section "Observations outside the scripts", O2 — manual run in Chrome 158 on macOS, 2026-12-04: the always-fail sitekey through Local Overrides, then DevTools closed and the page reloaded. [^manual]
- `research/cloudflare/turnstile-2026-12-04/out-siteverify.txt` ([README](../../../research/cloudflare/turnstile-2026-12-04/README.md)) — siteverify with Cloudflare's test secrets on 2026-12-04. [^lab-sv]

## Related
- `turnstile-reference.md` — test keys and error codes in full.
- `add-turnstile-to-a-react-form.md` — the disabled-Submit logic being tested.
- `verify-turnstile-behind-an-api-gateway.md` — the server refusals being tested.
