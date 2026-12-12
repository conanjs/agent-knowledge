---
schema: topic-index/v1
kind: topic
topic: react-hook-form
last-updated: 2026-12-05
---

# react-hook-form

How the react-hook-form library for React decides when a field validates and what happens to its errors, with behaviour run in a browser lab (react-hook-form 7.56.0, React 18.3.1, Chromium 156). Not covered: browser event order on its own (see `javascript/browser/`), schema libraries such as yup or zod, and React state in general.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [validation-modes.md](validation-modes.md) | concept | `mode` vs `reValidateMode`, the one handler for change and blur, `skipValidation`, why a skipped event leaves a stale error; a mode × event table and a measured checkbox run | verified |
| [validate-a-checkbox-on-change.md](validate-a-checkbox-on-change.md) | how-to | Keep a `useController` checkbox's error current in an `onBlur` form: `field.onChange` then `trigger(name)`, with a lab check | verified |

## References
- [React Hook Form documentation](https://react-hook-form.com/docs) — react-hook-form maintainers, living. Backs: topic scope.

## Related
- `javascript/browser/label-activation-and-event-order.md` — the browser side of the stale-error bug.
- `javascript/browser/forms-focus-and-selection.md` — native form events.
