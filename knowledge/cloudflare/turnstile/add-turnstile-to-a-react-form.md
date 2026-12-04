---
schema: knowledge-doc/v1
type: how-to
topic: cloudflare/turnstile
status: verified
applies-to: ["React 18", "@marsidev/react-turnstile 1.4.0 (docs read 2026-12-04)", "Cloudflare Turnstile docs read 2026-12-04"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [cloudflare, turnstile, react, form, captcha, useRef, useImperativeHandle]
ranked-sources: true
---

# Add a Turnstile widget to a React form

## Summary
**TL;DR:** Keep the token in a ref (handlers from an older render would read a stale state value ✅[^react-snap]) plus a boolean state for rendering, enable Submit only while a token exists, hand the token to exactly one request, and reset the widget after every response, because a token is good for one validation and 300 seconds ✅[^sv]. Clear the token on `onExpire` and `onError`; the wrapper retries failures and refreshes expired tokens by default ✅[^rt-props] ✅[^lab-rt].
**Use this when:** you add Turnstile to a React form that posts to an API which verifies the token.
**Not this doc:** server-side verification → `verify-turnstile-behind-an-api-gateway.md`; option defaults and codes → `turnstile-reference.md`.

## Goal & prerequisites
**End state:** the widget renders under the form when a feature flag is on; Submit is disabled until the widget has produced a token (and while it is verifying, failed or expired); each submit sends a token once, in a header, and the widget fetches a new token after every response.

**Needs:** React 18; `@marsidev/react-turnstile` (steps measured against 1.4.0 ✅[^lab-rt]); the widget's sitekey in a build-time public env variable; a flag client such as LaunchDarkly's React SDK if the widget must be switchable.

## Steps
1. **Read the flag in its own hook and pass the boolean in**, so the captcha hook works for any flag:
   ```ts
   export const useFormsTurnstileFlag = (): boolean => !!useFlags()[FLAGS.FORMS_TURNSTILE_CAPTCHA];

   const isCaptchaEnabled = useFormsTurnstileFlag();
   const captcha = useTurnstileCaptcha({ isEnabled: isCaptchaEnabled });
   ```
2. **Wrap the widget; clear the token on expiry and on error.**
   ```tsx
   export const TurnstileCaptcha = forwardRef<{ reset: () => void }, { onTokenChange: (t: string | null) => void }>(
     function TurnstileCaptcha({ onTokenChange }, ref) {
       const widgetRef = useRef<TurnstileInstance>(null);
       useImperativeHandle(ref, () => ({ reset: () => widgetRef.current?.reset() }), []);
       const clearToken = useCallback(() => onTokenChange(null), [onTokenChange]);
       return <Turnstile ref={widgetRef} siteKey={SITE_KEY}
                         onSuccess={onTokenChange} onExpire={clearToken} onError={clearToken} />;
     });
   ```
   `onSuccess` receives the token ✅[^rt-props]; `reset()` is the wrapper's ref method for a widget that has "timed out, expired or needs to be reloaded" ✅[^rt-ref]; `useImperativeHandle` lets the wrapper expose only `reset` to its parent ✅[^react-imp]. With the default `options`, the widget retries a failed challenge and refreshes an expired token itself (`retry: "auto"`, `refreshExpired: "auto"`) ✅[^rt-props] ✅[^lab-rt], so the code only has to forget the old token.
3. **Hold the token in a ref, mirror "has a token" in state.**
   ```ts
   export function useTurnstileCaptcha({ isEnabled }: { isEnabled: boolean }) {
     const handleRef = useRef<{ reset: () => void }>(null);
     const tokenRef = useRef<string | null>(null);
     const [hasToken, setHasToken] = useState(false);

     const onTokenChange = useCallback((token: string | null) => {
       tokenRef.current = token;
       setHasToken(!!token);
     }, []);
     const reset = useCallback(() => { onTokenChange(null); handleRef.current?.reset(); }, [onTokenChange]);
     const takeToken = useCallback(() => { const t = tokenRef.current; onTokenChange(null); return t; }, [onTokenChange]);

     return { isEnabled, hasToken, takeToken, reset, captchaProps: { ref: handleRef, onTokenChange } };
   }
   ```
   A handler created in an earlier render sees that render's state value ✅[^react-snap], while `ref.current` changes immediately and does not re-render ✅[^react-ref]. Reading the token from the ref means a handler created before the token arrived (for example a confirm dialog's button) still gets it, and `takeToken()` clearing it means a second click cannot send the same token twice.
4. **Disable Submit while there is no token**, after the form's own disable reasons:
   ```tsx
   const disabledReasonKey = !validRows.length ? 'tooltip-required-fields' : isUploading ? 'tooltip-uploading' : undefined;
   const isCaptchaPending = captcha.isEnabled && !captcha.hasToken;
   <Button disabled={!!disabledReasonKey || isCaptchaPending} onClick={onSubmit} />
   ```
   The widget shows its own verifying or failed state, so the captcha case needs no tooltip text.
5. **Send the token once and reset in `finally`.**
   ```ts
   async function submit(values: FormValues) {
     const token = captcha.isEnabled ? captcha.takeToken() : null;
     if (captcha.isEnabled && !token) return;
     try {
       await post('/submit', values, token ? { headers: { 'x-turnstile-token': token } } : {});
     } finally {
       if (captcha.isEnabled) captcha.reset();
     }
   }
   ```
   Every outcome, including a server refusal, used the token up, and a reused token fails with `timeout-or-duplicate` ✅[^sv]. Call `submit` from the form library's validated-submit callback, so the form's own validation runs before a token is taken.
6. **Show the server's refusal.** A 400 with the captcha error code means the server rejected the token; show an error and let the user submit again once the reset widget has a new token.
7. **Gate any second confirm step the same way**, for example a dialog's "proceed" button that re-submits: disable it while `!captcha.hasToken`, since the first submit used the token.

## Verify
| Check | How | Expected |
|---|---|---|
| Flag off | Render the form with `isEnabled: false` | No widget; Submit depends only on the form; no header sent |
| Verifying or failed | Component test with `hasToken: false` and valid rows | Submit disabled |
| Solved | `hasToken: true` and valid rows | Submit enabled |
| No valid rows | `hasToken: true`, no rows | Submit disabled with the form's own tooltip |
| One token per request | Hook test: `takeToken()` twice after one `onTokenChange('T')` | `'T'`, then `null` |
| Reset after a response | Hook test: submit resolves, then rejects | `reset` called once per attempt |
| Removing the captcha condition from `disabled` | Mutation: delete `|| isCaptchaPending` | The "no token → disabled" test fails |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Server answers `timeout-or-duplicate` though the widget showed "Success!" | The token was reused, or held past 300 s ✅[^sv] | Take the token once per request and reset after every response (step 5) |
| Submit stays disabled for good | The widget hit an error it does not retry, such as `110200` (hostname not listed) or an invalid sitekey ✅[^codes] | Fix the sitekey or the widget's hostnames; read the code from `onError` ✅[^rt-props] |
| A confirm dialog submits with no token | Its handler read a state snapshot from before the token ✅[^react-snap] | Read the token from the ref (step 3) |
| `onError` receives a sentence instead of a code | Invalid render parameters, for example an empty sitekey ✅[^rt-props] | Set the sitekey env variable for that build |

## Takeaways
- Keep a single-use token in a ref and hand it out with a take-and-clear function. [rule-candidate]
- Reset the widget in `finally` after every submit attempt. [rule-candidate]
- Disable the protected action while the widget has no token, after the form's own checks.

## Verification status
- Verified: 18 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Validate the token](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) — Cloudflare, 2026. Rank 1. Backs: Summary, Step 5, Troubleshooting. [^sv]
- [Error codes](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/) — Cloudflare, living. Rank 1. Backs: Troubleshooting. [^codes]
- [Props](https://docs.page/marsidev/react-turnstile/props) — react-turnstile maintainers, living. Rank 1. Backs: Summary, Step 2, Troubleshooting. [^rt-props]
- [Use ref methods](https://docs.page/marsidev/react-turnstile/use-ref-methods) — react-turnstile maintainers, living. Rank 1. Backs: Step 2. [^rt-ref]
- [State as a Snapshot](https://react.dev/learn/state-as-a-snapshot) — React, living. Rank 1. Backs: Summary, Step 3, Troubleshooting. [^react-snap]
- [Referencing Values with Refs](https://react.dev/learn/referencing-values-with-refs) — React, living. Rank 1. Backs: Step 3. [^react-ref]
- [useImperativeHandle](https://react.dev/reference/react/useImperativeHandle) — React, living. Rank 1. Backs: Step 2. [^react-imp]
- `research/cloudflare/turnstile-2026-12-04/out-react-turnstile-defaults.txt` ([README](../../../research/cloudflare/turnstile-2026-12-04/README.md)) — option fallbacks in the compiled `@marsidev/react-turnstile` 1.4.0. [^lab-rt]

## Related
- `how-turnstile-verification-works.md` — why one token per attempt.
- `test-turnstile-failure-paths.md` — making the widget fail to check the disabled Submit.
- `verify-turnstile-behind-an-api-gateway.md` — the server that reads the header.
