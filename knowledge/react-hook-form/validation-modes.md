---
schema: knowledge-doc/v1
type: concept
topic: react-hook-form
status: verified
applies-to: ["react-hook-form 7.56.0 (source tag v7.56.0 and the installed dist)", "React 18.3.1", "Chromium 156.0.8078.4 for every lab result"]
last-verified: 2026-12-05
last-updated: 2026-12-05
tags: [react-hook-form, validation, mode, reValidateMode, onBlur, onChange, onTouched, useController, formState-errors, checkbox]
ranked-sources: true
---

# react-hook-form validation modes and stale errors

## Summary
**TL;DR:** `mode` picks which event validates a field before the first submit, and `reValidateMode` picks it after (default `'onChange'`). Change and blur events go through one handler. When the active mode says "skip this event", the handler returns **before validating and leaves the current error in place**. So with `mode: 'onBlur'`, an error shown after a blur stays visible while the user fixes the value, until the next blur or a submit.
**Use this when:** an error message does not clear after the user corrects a field, you are choosing a `mode`, or a checkbox or radio shows an error while ticked.
**Not this doc:** why a blur can arrive before a checkbox's change → `../javascript/browser/label-activation-and-event-order.md`. The fix for a checkbox → `validate-a-checkbox-on-change.md`.

## Problem
A form uses `useForm({ mode: 'onBlur' })`. The user leaves a required consent checkbox empty, clicks elsewhere, and sees "Please accept". They tick the box and the error is still there. Nothing is wrong with the rule: the tick was a change event, and in `onBlur` mode a change event before the first submit is not validated. The old error is never cleared because no validation ran.

## Mental model
**Analogy:** a ticket inspector posted at the carriage door. In `onBlur` mode the inspector checks you only as you step out (blur). If they wrote you a fine on your way out, buying a ticket inside the carriage (change) does not cancel it; the fine is re-checked only the next time you pass the door. `onChange` mode puts the inspector inside the carriage, and `all` puts one in both places.

**Artifact (`skipValidation`, react-hook-form 7.56.0 ✅[^rhf-skip]):**
```ts
if (mode.isOnAll) return false;                                         // never skip
else if (!isSubmitted && mode.isOnTouch) return !(isTouched || isBlurEvent);
else if (isSubmitted ? reValidateMode.isOnBlur : mode.isOnBlur) return !isBlurEvent;  // skip changes
else if (isSubmitted ? reValidateMode.isOnChange : mode.isOnChange) return isBlurEvent; // skip blurs
return true;                                                            // onSubmit before submit: skip all
```

## How it works
**4 actors:**
- **The bound input**: reports user actions, through `field.onChange` and `field.onBlur` from `useController` (or `register`'s handlers).
- **The form control's event handler**: decides whether to validate, through one shared `onChange` function in `createFormControl`.
- **`skipValidation`**: answers "skip this event?", through the mode before submit or `reValidateMode` after it.
- **The validator**: produces the error, through the resolver (for example `yupResolver`) or the field's rules, and writes `formState.errors`.

```
field.onChange(value) ──► {type:'change'} ─┐
field.onBlur()        ──► {type:'blur'}  ──┤
                                           ▼
                         control onChange handler
                         isBlurEvent = type is 'blur' or 'focusout'
                                           │
                         skipValidation(isBlurEvent, isTouched, isSubmitted, …)
                              │ true                    │ false
                              ▼                         ▼
                     store value, re-render,     run resolver / rules
                     RETURN (errors untouched)   → set or clear formState.errors
```

1. **Bound input → handler:** `useController`'s `field.onChange` wraps the value in an object with `type: 'change'`. `field.onBlur` sends `type: 'blur'` with the value currently stored in the form, not a value read from the DOM ✅[^rhf-ctrl].
2. **Handler, first check:** it sets `isBlurEvent` from the event type. A field with no rule, no resolver, no current error and no `deps` is always skipped. Otherwise the decision goes to `skipValidation` ✅[^rhf-cfc] ✅[^lab-source].
3. **`skipValidation`:** before the first submit it reads `mode`, after it `reValidateMode` (see the artifact) ✅[^rhf-skip]. In table form:

   | Mode in force | Change event | Blur event |
   |---|---|---|
   | `onSubmit` (default `mode`), before submit | skipped | skipped |
   | `onBlur` | **skipped** | validated |
   | `onChange` (default `reValidateMode`) | validated | skipped |
   | `onTouched`, before submit | validated once the field is touched | validated |
   | `all` | validated | validated |

4. **Handler, on skip:** it stores the value, re-renders if touched or dirty state changed, and returns before calling the validator, so `formState.errors` keeps whatever it held ✅[^rhf-cfc] ✅[^lab-source].
5. **Handler, on validate:** with a resolver it runs the schema for that field and updates or clears the error; without one it runs the field's rules ✅[^rhf-cfc].
6. **After a submit:** `handleSubmit` marks the form submitted, and from then on `reValidateMode` decides. Its default is `'onChange'`, so errors clear as soon as the value is fixed ✅[^rhf-docs] ✅[^lab-source] ✅[^lab-rhf].

## Worked example
A consent checkbox with rule `v === true || 'Please accept'`, bound with `useController`, its `onBlur` passed through, `mode: 'onBlur'`. Real clicks in Chromium 156 ✅[^lab-rhf]:

| Step | Action | Event that reached the form | Validated? | Error shown |
|---|---|---|---|---|
| 1 | Click the label (tick) | change `true` | no | none |
| 2 | Click the label (untick) | blur `true` (at `mousedown`), then change `false` | blur only, with the old value `true` | none |
| 3 | Click outside | blur `false` | yes | "Please accept" |
| 4 | Click the label (tick) | change `true` | **no** | **"Please accept" under a ticked box** |
| 5 | Click outside | blur `true` | yes | none |

Step 2 explains why unticking showed no error: the blur that the label's `mousedown` caused validated the old value. Step 4 is the stale error. Submitting with the box empty and then ticking it cleared the error at once in every mode, because `reValidateMode` was then in force ✅[^lab-rhf].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `onTouched` with `Controller` or `useController` | Never validates on change if `onBlur` is not wired | "Touched" is set by the blur handler; the docs say to wire `onBlur` ✅[^rhf-docs] |
| Field with no rule, no resolver and no current error | Every event is skipped | First clause of the skip check ✅[^rhf-cfc] |
| `mode: 'onSubmit'` (the default) | No error appears before the first submit, whatever the user does | `skipValidation` returns `true` for both events ✅[^rhf-skip] ✅[^lab-rhf] |
| `onChange` or `all` | Error appears the moment a required checkbox is unticked | Change events validate ✅[^lab-rhf] |
| Changing `mode` after the form is created | Takes effect on later validations | Both options are reactive since 7.56.0 ✅[^rhf-docs] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `onSubmit` | No early errors | No feedback until submit |
| `onBlur` | Feedback when leaving a text field, not while typing | Stale errors on any field whose value changes without a later blur (checkboxes, radios, pickers) |
| `onChange` | Errors always match the value | Validation and re-render on every change; the docs warn about performance ✅[^rhf-docs] |
| `onTouched` | No error before the first blur, live after it | Needs `onBlur` wired on every controlled field |
| `onBlur` plus per-field `trigger` on change | Text fields keep blur feedback, checkboxes stay current | One more line per field (`validate-a-checkbox-on-change.md`) |

## Takeaways
- In `onBlur` mode, every field whose value can change without a later blur needs its own validation on change. [rule-candidate]
- A visible error is only as fresh as the last validated event; a skipped event never clears it.
- Default `reValidateMode: 'onChange'` means errors behave differently before and after the first submit: test both.

## Verification status
- Verified: 20 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-05

## References
- [useForm](https://react-hook-form.com/docs/useform) — react-hook-form maintainers, living. Rank 1. Backs: How it works 6, Edge cases, Trade-offs. [^rhf-docs]
- [skipValidation.ts at v7.56.0](https://github.com/react-hook-form/react-hook-form/blob/v7.56.0/src/logic/skipValidation.ts) — react-hook-form maintainers, 2025. Rank 1. Backs: Mental model, How it works 3, Edge cases. [^rhf-skip]
- [createFormControl.ts at v7.56.0, the shared change/blur handler](https://github.com/react-hook-form/react-hook-form/blob/v7.56.0/src/logic/createFormControl.ts#L745-L835) — react-hook-form maintainers, 2025. Rank 1. Backs: How it works 2, 4, 5, Edge cases. [^rhf-cfc]
- [useController.ts at v7.56.0](https://github.com/react-hook-form/react-hook-form/blob/v7.56.0/src/useController.ts#L114-L136) — react-hook-form maintainers, 2025. Rank 1. Backs: How it works 1. [^rhf-ctrl]
- `research/javascript/label-event-order-2026-12-05/out-rhf-source.txt` ([README](../../research/javascript/label-event-order-2026-12-05/README.md)) — default options, `skipValidation` and the skip branch printed from the installed 7.56.0 dist. [^lab-source]
- `research/javascript/label-event-order-2026-12-05/out-rhf-checkbox.txt` ([README](../../research/javascript/label-event-order-2026-12-05/README.md)) — checkbox click sequences for every mode, Chromium 156. [^lab-rhf]

## Related
- `javascript/browser/label-activation-and-event-order.md` — why the blur comes before the change when a label is clicked.
- `react-hook-form/validate-a-checkbox-on-change.md` — keeping a checkbox's error current in `onBlur` mode.
- `javascript/browser/forms-focus-and-selection.md` — the native `input`, `change` and `blur` events.
