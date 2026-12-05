---
schema: knowledge-doc/v1
type: how-to
topic: react-hook-form
status: verified
applies-to: ["react-hook-form 7.56.0", "React 18.3.1", "Chromium 156.0.8078.4 for the lab check"]
last-verified: 2026-12-05
last-updated: 2026-12-05
tags: [react-hook-form, checkbox, useController, trigger, setValue, shouldValidate, onBlur, stale-error]
ranked-sources: true
---

# Validate a react-hook-form checkbox on change

## Summary
**TL;DR:** In a form with `mode: 'onBlur'`, a checkbox bound with `useController` keeps a stale error after the user ticks it. Validate that one field on every change: call `field.onChange(checked)`, then `trigger(name)`. `field.onBlur` can stay; with validation on every change, a blur re-checks a value that is already current.
**Use this when:** a checkbox or radio in an `onBlur` (or `onSubmit`) form shows its error while ticked, or you want one field to validate live while the rest of the form keeps its mode.
**Not this doc:** why the error goes stale → `validation-modes.md`; why the blur arrives first on a label click → `../javascript/browser/label-activation-and-event-order.md`.

## Goal & prerequisites
**End state:** the checkbox's error always matches the box. Ticking clears the error at once and unticking shows it at once. The other fields keep the form's `mode`.

**Needs:**
- react-hook-form 7.x; measured on 7.56.0.
- A checkbox bound with `useController` (or `Controller`) whose rule or schema rejects `false`.
- Access to `trigger` from `useForm()` or `useFormContext()`.

## Steps
1. **Get `trigger`** next to `control`. `trigger(name)` runs validation for that field without a submit ✅[^rhf-trigger]. For example:
   ```tsx
   const { control, trigger } = useFormContext<FormValues>();
   ```
2. **Validate on change:** keep spreading `field` (its `onBlur` included), store the value, then validate that field:
   ```tsx
   const {
     field: { value, ...field },
     fieldState: { error },
   } = useController({ control, name: 'isConsentAgreed' });

   <input
     type="checkbox"
     {...field}
     checked={value}
     onChange={(e) => {
       field.onChange(e.target.checked);
       void trigger('isConsentAgreed');
     }}
   />
   ```
   Alternative with the same effect: `setValue('isConsentAgreed', e.target.checked, { shouldValidate: true })`. `shouldValidate` re-validates only that field ✅[^rhf-setvalue].
3. **Keep `field.onBlur`.** A label click still blurs the box before the change, but the blur validates the stored value, which `trigger` already validated on the last change, so the error does not change while the button is held ✅[^lab-rhf]. Dropping `onBlur` only saves that extra validation run and loses the touched state.
4. **Show the error** from `fieldState.error?.message` as before; nothing changes there.

## Verify
1. **Reproduce in the lab.** From `research/javascript/label-event-order-2026-12-05/`, with the packages listed in its README installed in a folder outside the repo, run:
   ```sh
   NODE_PATH=<that folder>/node_modules node run-rhf-checkbox.mjs
   ```
   Expected under `mode=onBlur wiring=trigger-keep-blur` (this doc's steps) ✅[^lab-rhf]:
   ```
   click label (tick)               checked=true  error=""
   click label (untick)             checked=false error="Please accept"
   click outside                    checked=false error="Please accept"
   click label (tick)               checked=true  error=""
   ```
   `wiring=trigger-on-change` (the same with `onBlur` dropped) gives the same four lines, and Sequence C shows no change of error while the button is held on the label, in either wiring. The same steps under `mode=onBlur wiring=spread` show the bug: the fourth line reads `checked=true  error="Please accept"`.
2. **In the app:**
   - Leave the box empty and click elsewhere; the error shows.
   - Click the label text; the box ticks and the error disappears in the same click.
   - Click the label again; the box unticks and the error shows at once.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Error still shows under a ticked box | `onBlur` mode skips change events, and the old error is kept ✅[^lab-rhf] | Step 2 (`trigger` after `field.onChange`) |
| Field never counts as touched | `onBlur` was dropped from the props, and "touched" is set by blur ✅[^rhf-useform] | Spread `field` with its `onBlur` (Step 2) |

## Rollback
Replace the `onChange` with `(e) => field.onChange(e.target.checked)`. The checkbox goes back to the form's `mode`.

## Takeaways
- In an `onBlur` form, give every checkbox and radio its own `trigger` on change. [rule-candidate]
- Keep `field.onBlur` on the checkbox: next to `trigger` it changes nothing visible and keeps the touched state.

## Verification status
- Verified: 6 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-05

## References
- [trigger](https://react-hook-form.com/docs/useform/trigger) — react-hook-form maintainers, living. Rank 1. Backs: Step 1. [^rhf-trigger]
- [setValue](https://react-hook-form.com/docs/useform/setvalue) — react-hook-form maintainers, living. Rank 1. Backs: Step 2 (alternative). [^rhf-setvalue]
- [useForm](https://react-hook-form.com/docs/useform) — react-hook-form maintainers, living. Rank 1. Backs: Troubleshooting (touched needs `onBlur`). [^rhf-useform]
- `research/javascript/label-event-order-2026-12-05/out-rhf-checkbox.txt` ([README](../../research/javascript/label-event-order-2026-12-05/README.md)) — the `spread`, `trigger-on-change` and `trigger-keep-blur` wirings, react-hook-form 7.56.0 in Chromium 156. [^lab-rhf]

## Related
- `react-hook-form/validation-modes.md` — how `mode` and `reValidateMode` decide when a field validates.
- `javascript/browser/label-activation-and-event-order.md` — the browser event order behind the stale value.
