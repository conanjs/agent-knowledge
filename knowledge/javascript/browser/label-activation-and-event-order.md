---
schema: knowledge-doc/v1
type: concept
topic: javascript/browser
status: verified
applies-to: ["HTML living standard (label element, read 2026-12-05)", "Pointer Events editor's draft, MouseEvent algorithms (read 2026-12-05)", "Chromium 156.0.8078.4 for every lab result", "React 18.3.1 for the React note"]
last-verified: 2026-12-05
last-updated: 2026-12-05
tags: [javascript, browser, label, htmlFor, checkbox, activation-behavior, focus, blur, mousedown, click, change, event-order, react]
ranked-sources: true
---

# Label activation and the order of focus, click and change

## Summary
**TL;DR:** Clicking a `<label>` makes the browser fire a second `click` at the labeled control, which toggles a checkbox and fires `input` and `change`. That forwarded click comes only after the label's own `click`, which needs `mouseup`. Focus moves at `mousedown`, so a focused control gets `blur` **before** its value changes, and a blur handler reads the old value. In Chromium 156 the full chain for a focused checkbox is `mousedown(label) → blur(input) → mouseup → click(label) → focus(input) → click(input, already toggled) → input → change`.
**Use this when:** a validation or save handler on a checkbox or radio runs with a stale value, an error stays visible after the box is ticked, or you need to know whether `onBlur` or `onChange` runs first when the user clicks a label.
**Not this doc:** the general mouse event chain → `ui-events-mouse-pointer-keyboard.md`. What `focus`, `blur`, `input` and `change` mean → `forms-focus-and-selection.md`. How react-hook-form decides when to validate → `../../react-hook-form/validation-modes.md`.

## Problem
A checkbox has a blur handler that validates it and a change handler that stores the value. The user clicks the label text. They expect "the label is clicked, the box changes, then anything else happens". What runs first is the blur handler, while the box still holds its old value. The change arrives a moment later. A form that validates only on blur then shows the result for the old value: the box is ticked and the "please accept" error is still on screen.

## Mental model
**Analogy:** a doorbell. When your finger touches the button (`mousedown`), whoever was busy inside has already looked up from their work (`blur`). The bell rings only when you lift your finger (`click`, on `mouseup`). Then the butler at the door (the label) walks to the room it serves and flips the switch there (the forwarded `click` on the checkbox), and the room reports the new state (`input`, `change`).

**Artifact (one real click on the label of a focused, checked checkbox, lab ✅[^lab-label]):**
```
pointerdown  target=explicit-label  checked=true   active=explicit
mousedown    target=explicit-label  checked=true   active=explicit
blur         target=explicit        checked=true   active=body       ← old value
pointerup    target=explicit-label  checked=true   active=body
mouseup      target=explicit-label  checked=true   active=body
click        target=explicit-label  checked=true   active=body       ← the label's own click
focus        target=explicit        checked=true   active=explicit
click        target=explicit        checked=false  active=explicit   ← forwarded, already toggled
input        target=explicit        checked=false  active=explicit
change       target=explicit        checked=false  active=explicit
```
The markup was `<input id="explicit" type="checkbox"> <label id="explicit-label" for="explicit">…</label>`.

## How it works
**3 actors:**
- **Browser input handling**: turns one physical press into `mousedown`, `mouseup` and `click`, and moves focus, through the mouse event algorithms.
- **The label**: forwards activation to its labeled control, through its activation behavior.
- **The checkbox**: toggles and reports the change, through its own `click` activation and the `input` and `change` events.

```
 physical press            physical release
      │                          │
[browser] mousedown(label)       [browser] mouseup(label)
      │                          │
      ├─ default action:         [browser] click(label)
      │  move focus                    │
      │  → blur(input)                 └─ [label] activation behavior:
      │    (old value)                       focus(input), then click(input)
      │                                          │
      │                                    [checkbox] toggle checked
      │                                          → click handlers see the new value
      │                                          → input → change
```

1. **Browser, on press:** the press dispatches `pointerdown`, then `mousedown`, both at the label ✅[^lab-label].
   - The mouse-down algorithm dispatches `mousedown` and then, if no listener cancelled it, runs the focusing steps when the target is click-focusable ✅[^pe-mouse].
   - A label is not click-focusable, and Chromium moved focus away from the focused checkbox to `body` at this point, firing `blur` with `checked` still at its old value ✅[^lab-label].
   - Clicking a text field shows the same timing: `blur` on the old element and `focus` on the field both arrive before `mouseup` ✅[^lab-label].
2. **Browser, on release:** `pointerup`, `mouseup` and then `click` arrive at the label. With the button still held, the log held only `pointerdown`, `mousedown` and `blur` ✅[^lab-label].
3. **Label, activation:** the HTML standard says the label's activation behavior should match the platform. On platforms where clicking a label activates the control, the user agent may fire a `click` at that control as if the user had clicked it ✅[^html-label]. The labeled control is the element named by `for`, or else the first labelable descendant ✅[^html-label]. Chromium focused the checkbox and then fired a trusted `click` at it ✅[^lab-label].
4. **Checkbox, toggle:** the checkbox's `checked` was already flipped when listeners saw that forwarded `click`, and `input` then `change` followed ✅[^lab-label].
5. **What a framework sees:** React 18 uses the `click` event, not `change`, to detect changes on checkbox and radio inputs ✅[^react-click]. So a React `onChange` on a checkbox runs at step 4, after the blur of step 1.

## Worked example
A checkbox wired to a blur validator: `onBlur` checks `agree === true`, and `onChange` stores the new value without validating. It starts focused and unticked, with the error "Please accept" already showing from an earlier blur.

| Step | Event | `checked` read by the handler | Handler result |
|---|---|---|---|
| 1 | `mousedown` on the label | — | nothing |
| 2 | `blur` on the checkbox | `false` (old) | validator: still invalid, error stays |
| 3 | `mouseup`, `click` on the label | — | nothing |
| 4 | `focus`, then forwarded `click` on the checkbox | `true` | React `onChange` stores `true`, no validation |
| 5 | `input`, `change` | `true` | — |
| End | | box ticked | error still shown until the next blur |

The same steps with react-hook-form `mode: 'onBlur'` left "Please accept" under a ticked box until the next click elsewhere, measured in Chromium 156 ✅[^lab-rhf]. The fix is in `../../react-hook-form/validate-a-checkbox-on-change.md`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Checkbox not focused when the label is clicked | No `blur`; `focus` comes after the label's `click`, then the toggle | Nothing had focus to lose ✅[^lab-label] |
| Implicit label (`<label><input type=checkbox> text</label>`), click on the text | Same chain as `for=`: `blur` before the label's `click` | The wrapped input is the labeled control ✅[^html-label] ✅[^lab-label] |
| `preventDefault()` on the label's `click` | No `focus`, no forwarded `click`, no `input`/`change`; the box does not toggle | Cancelling the click cancels the label's activation ✅[^lab-label] |
| `preventDefault()` on the label's `mousedown` | No `blur` and no `focus`; the box still toggles and fires `change` | The focusing steps run only when `mousedown` was not cancelled ✅[^pe-mouse] ✅[^lab-label] |
| Click on the checkbox itself | Not covered by the label chain; the checkbox is the target, and whether it takes focus on click depends on the browser | Only Chromium was measured. MDN notes that Safari does not focus a clicked button, by design ✅[^mdn-button] |
| Keyboard (Space on the focused checkbox) | `keydown`, `keyup`, then `click` with the box already toggled, `input`, `change`; no `blur` | Focus is already on the control ✅[^lab-label] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Validate a checkbox on change | Result always matches the visible box | Error can appear as soon as the user unticks |
| Validate on blur | Fewer early errors for text fields | Stale result for checkboxes reached through a label (this doc) |
| Cancel `mousedown` on the label | Focus never leaves the control, so no stale blur | Changes focus behaviour for every user; text in the label can no longer be selected |

## Takeaways
- Do not validate a checkbox or radio on blur; validate when its value changes. [rule-candidate]
- In a blur handler, never assume the user's click has already changed the value: focus moves on `mousedown`, the change comes after `mouseup`.
- In React, a checkbox's `onChange` is driven by `click`, so it runs after any blur caused by the same press.

## Verification status
- Verified: 20 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-05

## References
- [HTML Standard: the label element](https://html.spec.whatwg.org/multipage/forms.html#the-label-element) — WHATWG, living. Rank 1. Backs: How it works 3, Edge cases (implicit label). [^html-label]
- [Pointer Events: MouseEvent algorithms (handle native mouse down)](https://w3c.github.io/pointerevents/) — W3C Pointer Events Working Group, editor's draft, living. Rank 1. Backs: How it works 1, Edge cases (cancelled `mousedown`). [^pe-mouse]
- [ChangeEventPlugin.js, `shouldUseClickEvent`](https://github.com/facebook/react/blob/v18.3.1/packages/react-dom/src/events/plugins/ChangeEventPlugin.js#L226-L236) — React team, 2024 (v18.3.1). Rank 1. Backs: How it works 5. [^react-click]
- [`<button>`: Clicking and focus](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button#clicking_and_focus) — MDN, living. Rank 3. Backs: Edge cases (click on the control). [^mdn-button]
- `research/javascript/label-event-order-2026-12-05/out-label-event-order.txt` ([README](../../../research/javascript/label-event-order-2026-12-05/README.md)) — scenarios S1–S8 in Chromium 156.0.8078.4 via Playwright 1.64.0, real mouse events. [^lab-label]
- `research/javascript/label-event-order-2026-12-05/out-rhf-checkbox.txt` ([README](../../../research/javascript/label-event-order-2026-12-05/README.md)) — react-hook-form 7.56.0 checkbox sequences in the same Chromium. [^lab-rhf]

## Related
- `javascript/browser/ui-events-mouse-pointer-keyboard.md` — the full mouse event chain and pointer events.
- `javascript/browser/forms-focus-and-selection.md` — focus, `input` and `change` semantics.
- `react-hook-form/validation-modes.md` — why a form in `onBlur` mode keeps the stale error.
- `react-hook-form/validate-a-checkbox-on-change.md` — the fix for a react-hook-form checkbox.
