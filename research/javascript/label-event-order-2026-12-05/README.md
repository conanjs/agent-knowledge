# Label activation and react-hook-form validation labs, 2026-12-05

Probes behind the `[^lab-*]` footnotes in `knowledge/javascript/browser/label-activation-and-event-order.md` and `knowledge/react-hook-form/`.

**Setup:** macOS 26.1, Node.js 24.22.1, Playwright 1.64.0 driving its bundled Chromium 156.0.8078.4 (headless). Every click is a real mouse event sent through `page.mouse` (`isTrusted: true`), never `element.click()`. To reproduce, install the same versions in an empty folder outside this repo (`npm install playwright@1.64.0 esbuild react@18.3.1 react-dom@18.3.1 react-hook-form@7.56.0`, then `npx playwright install chromium`) and run each script with `NODE_PATH` set to that folder's `node_modules`. Only Chromium was run; Firefox and WebKit were not measured.

**Downloads:** the npm packages named above.

| File | What it is |
|---|---|
| `label-event-order.html` | A text field, a checkbox with `<label for>` (explicit), a checkbox wrapped by its `<label>` (implicit); a capture-phase logger records `keydown`, `keyup`, `pointerdown`, `mousedown`, `focus`, `blur`, `pointerup`, `mouseup`, `click`, `input`, `change` with the target, `checked`, `isTrusted` and `document.activeElement` |
| `run-label-event-order.mjs` | Eight scenarios on that page (S1–S8 below) |
| `out-label-event-order.txt` | Its output |
| `rhf-checkbox.jsx` | A React 18 form with one checkbox bound by `useController` and a `validate` rule (`v === true \|\| 'Please accept'`), wired three ways: `spread` (`{...field}` minus `value`, so `onBlur` is attached, plus `onChange={(e) => field.onChange(e.target.checked)}`), `trigger-on-change` (no `onBlur`; `onChange` calls `field.onChange` then `trigger('agree')`) and `trigger-keep-blur` (the spread with its `onBlur`, plus that same `onChange`) |
| `run-rhf-checkbox.mjs` | Bundles `rhf-checkbox.jsx` with esbuild in memory and runs click sequences A and B for each `mode`, and C (button held on the label) for the two `trigger` wirings |
| `out-rhf-checkbox.txt` | Its output |
| `rhf-source.sh` | Prints the installed react-hook-form version, its default options, `skipValidation`, and the skip branch of the shared change/blur handler from `dist/index.esm.mjs` |
| `out-rhf-source.txt` | Its output for 7.56.0 |

## Results: label activation (Chromium 156)

| Scenario | Event order observed | End state |
|---|---|---|
| S1 explicit label, checkbox not focused, click the label | `pointerdown`, `mousedown`, `pointerup`, `mouseup`, `click` on the label → `focus` on the checkbox → `click` on the checkbox (`checked` already `true`) → `input` → `change` | checked, checkbox focused |
| S2 explicit label, checkbox focused and checked, click the label | `pointerdown`, `mousedown` on the label → **`blur` on the checkbox (`checked` still `true`)** → `pointerup`, `mouseup`, `click` on the label → `focus` → `click` (`checked` now `false`) → `input` → `change` | unchecked, checkbox focused again |
| S3 as S2, log read while the button is still held | Before `mouseup`: only `pointerdown`, `mousedown`, `blur`. The rest arrives after `mouseup` | as S2 |
| S4 implicit label, checkbox focused, click the label's text | Same chain as S2 (`blur` before `click`) | unchecked |
| S5 `preventDefault()` on the label's `click` | Label events only: no `focus`, no checkbox `click`, `input` or `change` | unchanged, focus on `body` |
| S6 `preventDefault()` on the label's `mousedown`, checkbox focused | **No `blur`, no `focus`**; label `click` → checkbox `click` → `input` → `change` | unchecked, focus never left the checkbox |
| S7 checkbox focused, click a text field (ordinary focus move) | `mousedown` on the field → `blur` on the checkbox → `focus` on the field → `mouseup` → `click` | focus moved at `mousedown`, before `click` |
| S8 checkbox focused, Space key | `keydown`, `keyup` → `click` (`checked` already flipped) → `input` → `change`; no `blur` or `focus` | unchecked, still focused |

## Results: react-hook-form 7.56.0 checkbox

Sequence A: click label (tick) → click label (untick) → click outside → click label (tick) → click outside.

| `mode` | Wiring | Error after each step |
|---|---|---|
| `onSubmit` | spread | none, none, none, none, none |
| `onBlur` | spread | none, none, **"Please accept"**, **"Please accept" while ticked**, none |
| `onChange` | spread | none, "Please accept", "Please accept", none, none |
| `onTouched` | spread | none, "Please accept", "Please accept", none, none |
| `all` | spread | none, "Please accept", "Please accept", none, none |
| `onBlur` | trigger-on-change | none, "Please accept", "Please accept", none, none |
| `onBlur` | trigger-keep-blur | none, "Please accept", "Please accept", none, none |

Sequence B: click Submit with the box empty → click label (tick). In every mode with the spread wiring the error appeared on submit and was gone right after the tick (default `reValidateMode: 'onChange'` applies once the form was submitted).

Sequence C (`mode: 'onBlur'`, box focused, mouse button held on the label, state read before release): with both `trigger` wirings and either starting state, the error while the button was held equalled the error before the press, and changed only on release with the new value. Keeping `onBlur` next to `trigger` made no visible difference.

## Source excerpt (react-hook-form 7.56.0, `out-rhf-source.txt`)

`skipValidation` returns `!isBlurEvent` when the mode before submit (or `reValidateMode` after submit) is `onBlur`: a change event is skipped. On a skipped event the handler returns before it validates, so an error already in `formState.errors` stays.
