---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/core
status: verified
applies-to: ["TensorFlow 2.22.0 (source files at tag v2.22.0; tensorflow.org guides last updated 2026-11-05, which do not name the version behind their printed outputs)", "Lab run of 2026-12-16: TensorFlow 2.22.0, CPython 3.12.7, Windows 11 x86_64, CPU only"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, gradient-tape, autodiff, gradients, persistent-tape, stop-gradient, none-gradients]
derived-from: [tensorflow/core/core-deep-dive.md]
ranked-sources: true
---

# `tf.GradientTape`: recording and differentiating

## Summary
**TL;DR:** `tf.GradientTape` records the TensorFlow operations run inside its `with` block and then computes gradients from that record by reverse-mode differentiation ✅[^autodiff]. It watches trainable `tf.Variable`s automatically, but not plain tensors, which need `tape.watch` ✅[^autodiff]; and a default tape gives one set of gradients only ✅[^backprop-py]. Most `None` gradients come from a path the tape could not see: an unwatched tensor, an integer, a NumPy step, or a variable replaced by a tensor ✅[^autodiff].
**Use this when:** you write a custom training step, `tape.gradient` returns `None`, a second `gradient` call raises `RuntimeError`, or you need gradients of several targets, second derivatives or Jacobians.
**Not this doc:** the theory of backpropagation → `machine-learning/deep-learning/neural-networks-and-backpropagation.md`; variables and dtypes → [tensors-and-variables.md](tensors-and-variables.md); the error catalog → [tf-function-rules-and-errors.md](tf-function-rules-and-errors.md); Keras `fit` and optimizers → `tensorflow/keras/`.

## Problem
A gradient that silently comes back `None` stops a parameter from training without any error. The tape decides at record time what it can differentiate, so code that looks mathematically connected (a variable plus a number, a NumPy step, `x = x + 1`) can be disconnected for the tape. A tape used twice, or a tape that keeps everything, fails or wastes memory.

## Mental model
**Analogy:** a flight recorder that switches itself on when a trainable variable is touched. It logs each TensorFlow operation in order; afterwards you play the log backwards to find how much each watched input moved the result. Anything that happened off the record (a NumPy calculation, a plain constant nobody asked it to watch) is missing from the log, so its gradient is `None`. A default recorder erases its log after one playback; a persistent one keeps it until it is thrown away.

**Artifact:**
```python
import tensorflow as tf

x = tf.Variable(3.0)                 # trainable by default: watched automatically
c = tf.constant(3.0)                 # a tensor: watched only on request

with tf.GradientTape(persistent=True) as tape:
    tape.watch(c)
    y = x * x                        # recorded: x is a trainable variable
    z = c * c                        # recorded: c is watched

print(tape.gradient(y, x))           # dy/dx = 2x = 6.0
print(tape.gradient(z, c))           # dz/dc = 2c = 6.0; a second call needs persistent=True
del tape                             # releases the recorded operations
```

## How it works
**4 actors:**
- **Your code** — its job: run the forward computation, via TensorFlow operations inside `with tf.GradientTape() as tape:`.
- **The tape** — its job: record operations on watched values, via the tape's context while it is active.
- **Variables and tensors** — their job: be the sources a gradient is taken with respect to, via being watched (automatically or with `tape.watch`).
- **`tape.gradient(target, sources)`** — its job: compute the gradient, via reverse-mode differentiation over the record.

```
with tf.GradientTape() as tape:          tape.gradient(loss, [w, b])
  read trainable w  ── tape starts ──▶     walks the record backwards
  y = x @ w + b      recorded              from loss to each source
  loss = mean(y**2)  recorded              ─▶ [dl/dw, dl/db] (same structure as sources)
(context exits)                          default tape: record released here
```

1. **Your code → tape, recording:** TensorFlow "records" relevant operations executed inside the tape's context onto a "tape", then uses that tape to compute gradients by reverse mode differentiation ✅[^autodiff]. Because operations are recorded as they execute, Python control flow such as `if` and `while` is handled naturally; the control statements themselves are not differentiable ✅[^autodiff].
2. **Tape, what it watches:**
   - By default it records all operations after a trainable `tf.Variable` is accessed ✅[^autodiff]; the `trainable` argument of a variable defaults to `True` unless `synchronization` is `ON_READ` ✅[^variables-py].
   - A `tf.Tensor` is not watched by default; `GradientTape.watch(x)` records gradients for it ✅[^autodiff]. Example: `tf.constant(3.0)` watched, then squared, gives `6.0` ✅[^autodiff].
   - `watch_accessed_variables=False` turns off the automatic watching, so only what `watch` names is connected ✅[^autodiff]; `tape.watched_variables()` lists what is watched ✅[^autodiff].
   - Gradients can also be taken with respect to intermediate values computed inside the tape's context ✅[^autodiff].
3. **`tape.gradient`, combining targets:** a gradient is fundamentally an operation on a scalar. Several targets give the gradient of their sum, and a non-scalar target is summed too: with `x = tf.Variable(2.0)`, the dict `{'y0': x**2, 'y1': 1/x}` gives `3.75`, and `x * [3., 4.]` gives `7.0` ✅[^autodiff]. Sources may be any nested combination of lists or dictionaries, and the result comes back in the same structure ✅[^autodiff].
4. **`tape.gradient`, releasing:** the resources a tape holds are released as soon as `gradient` is called; `persistent=True` allows several `gradient` calls, and the resources are released when the tape object is garbage collected ✅[^autodiff]. At v2.22.0 the constructor defaults are `persistent=False` and `watch_accessed_variables=True`, and a non-persistent tape allows at most one call to `gradient()` ✅[^backprop-py].
5. **`tape.gradient`, unconnected sources:** when a target is not connected to a source, `gradient` returns `None`; `unconnected_gradients=tf.UnconnectedGradients.ZERO` returns zeros instead, printed as `tf.Tensor([0. 0.], shape=(2,), dtype=float32)` in the guide ✅[^autodiff]. Only tensors with real or complex dtypes are differentiable ✅[^backprop-py].
6. **Blocking a path:** `tf.stop_gradient` stops gradients along one path without access to the tape, which the guide calls much more precise than the tape-wide controls: for `z = x**2 + tf.stop_gradient(y**2)` at `x = 2.0`, `y = 3.0`, it prints `dz/dx` as `4.0` and `dz/dy` as `None` ✅[^advanced-autodiff].
7. **Higher orders:** a gradient computed inside a tape's context is itself recorded, so nested tapes give second derivatives: for `y = x * x * x` at `x = 1.0`, `dy_dx: 3.0` and `d2y_dx2: 6.0` ✅[^advanced-autodiff]. This does not produce a Hessian matrix, because `gradient` only computes the gradient of a scalar; `tape.jacobian(y, x)` accepts a tensor or a container of tensors as sources but needs a single target tensor ✅[^advanced-autodiff].
8. **Using the result:** the basic training-loop guide takes the gradients of a loss for `w` and `b` inside a tape and updates them with `assign_sub(learning_rate * grad)`; with learning rate `0.1` it prints `W = 5.00, b = 0.00, loss=10.68497` before training and `W = 3.06, b = 1.83, loss=0.99408` after epoch 9, for data drawn from `TRUE_W = 3.0` ✅[^basic-loops].

## Worked example
One run of the lab script (probe p07), TensorFlow 2.22.0 on CPU, all values as printed ✅[^lab]:

| Step | Code inside or around the tape | Printed |
|---|---|---|
| 1 | `x = tf.Variable(3.0)`; `y = x * x`; `tape.gradient(y, x)` | `dy/dx at 3.0 = 6.0` |
| 2 | the same tape, `gradient` called again | `RuntimeError: A non-persistent GradientTape can only be used to compute one set of gradients (or jacobians)` |
| 3 | `persistent=True`; `y = x * x`, `z = y * y`; two `gradient` calls | `dy/dx = 6.0 dz/dx = 108.0` |
| 4 | `c = tf.constant(3.0)`; `y = c * c`, no `watch` | `None` |
| 5 | the same with `tape.watch(c)` | `6.0` |
| 6 | `xi = tf.Variable(3)` (an `int32` variable); `y = xi * xi` | `None` |
| 7 | `y = x.numpy() ** 2`, then `tape.gradient(tf.constant(y), x)` | `None` |
| 8 | `x.assign_add(1.0)` inside the tape, then `y = x * x` | `dy/dx = 8.0` |
| 9 | `x = x + 1.0` inside the tape, then `y = x * x`; gradient with respect to the new `x` | `type = EagerTensor`, gradient not `None`: `True` |

How each row follows from the mechanism:
1. Row 1 is `2x` at `x = 3`; row 3's `dz/dx` is `4x³ = 108` at `x = 3`, the same value the guide prints for `x = 3.0` ✅[^autodiff].
2. Row 2: the default tape released its record after the first call ✅[^autodiff], and the message is the v2.22.0 one ✅[^backprop-py].
3. Rows 4 and 5: a tensor is recorded only when watched ✅[^autodiff].
4. Row 6: integers are not differentiable ✅[^autodiff]. The guide's case, a watched `tf.constant(10)`, logs `The dtype of the watched tensor must be floating (e.g. tf.float32), got tf.int32` ✅[^autodiff]; for the unwatched integer variable in the lab, standard error held no such warning ✅[^lab].
5. Row 7: the tape cannot record the gradient path when the calculation exits TensorFlow ✅[^autodiff].
6. Row 8 is an observation: the value `8.0` equals `2x` at `x = 4`, after the update. The guide explains the mechanism behind it: reading a stateful object, the tape can only observe the current state, not the history that led to it, and its own example of `assign_add` inside a tape starts recording from the updated variable ✅[^autodiff]. The update itself is not differentiated.
7. Row 9 is an observation: `x + 1.0` turned the name `x` into an `EagerTensor`, and the gradient with respect to that tensor existed. The guide supports it in two parts: the tape records all operations after a trainable variable is accessed, and gradients can be requested with respect to intermediate values computed inside the tape ✅[^autodiff]. The trap appears one step later, when the next tape no longer sees a variable (Edge cases).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A variable with `trainable=False`, a variable plus a number, a constant | The guide's gradients for all three print `None` ✅[^autodiff] | None of them is a trainable variable, and the tensors were not watched ✅[^autodiff] |
| `x = x + 1` between epochs instead of `x.assign_add(1)` | The guide's next epoch prints `EagerTensor : None` ✅[^autodiff] | The name now holds a `tf.Tensor` instead of the `tf.Variable`, and the tape watches a variable automatically but not a tensor ✅[^autodiff] |
| A step computed with NumPy | `None` ✅[^autodiff][^lab] | The calculation exits TensorFlow ✅[^autodiff] |
| An integer or string on the path | No gradient; in practice you often get a type error instead, since TensorFlow does not cast between types automatically ✅[^autodiff] | Only real and complex dtypes are differentiable ✅[^backprop-py] |
| A stateful object on the path (a variable's `assign`, `tf.data.Dataset` iterators, queues) | Gradients stop there: the guide's `x1.assign_add(x0)` gives `None` for `x0` ✅[^autodiff] | The tape observes only the current state ✅[^autodiff] |
| A float op with no registered gradient | An error instead of `None`: `LookupError: gradient registry has no entry for: AdjustContrastv2` ✅[^autodiff] | Implement and register the gradient with `tf.RegisterGradient`, or rewrite with other ops ✅[^autodiff] |
| `watch_accessed_variables=False` and `tape.watch(layer.variables)` before a Keras layer is built | The first iteration gets a list of `None`s ✅[^backprop-py] | The unbuilt layer's variable list is empty, so nothing is watched ✅[^backprop-py] |
| `gradient` called inside the tape's own `with` block | At v2.22.0 the docstring lists `RuntimeError: If called inside the context of the tape`, while the code stops recording on a non-persistent tape and only logs a warning on a persistent one: significantly less efficient, because the gradient ops are recorded on the tape, increasing CPU and memory use ✅[^backprop-py] | Call `gradient` outside the block unless you want higher-order derivatives ✅[^backprop-py] |
| Which variables are watched, in the guide's wording | One passage says the tape automatically watches a `tf.Variable` but not a `tf.Tensor`, without the trainable condition ✅[^autodiff] | The trainable condition governs: the same guide's section on what the tape watches and the v2.22.0 `tf.Variable` docstring both state it ✅[^autodiff][^variables-py] |
| `tape.batch_jacobian` on a model with batch normalization | Runs and returns the expected shape, with contents of unclear meaning ✅[^advanced-autodiff] | It checks only that the first dimensions match, not that batch items are independent ✅[^advanced-autodiff] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Default tape (`persistent=False`) | Releases its resources at the first `gradient` call ✅[^autodiff]; ops such as ReLU drop their intermediate results ✅[^autodiff] | One set of gradients only ✅[^backprop-py] |
| `persistent=True` | Several `gradient` or `jacobian` calls ✅[^autodiff] | Nothing is discarded, so peak memory is higher ✅[^autodiff]; release it with `del tape` |
| `watch_accessed_variables=False` plus `tape.watch` | Exactly the sources you name ✅[^autodiff] | Easy to watch nothing before a layer is built ✅[^backprop-py] |
| `tf.stop_gradient` on one path | Precise, needs no access to the tape ✅[^advanced-autodiff] | Must be placed on every path to block |
| `unconnected_gradients=ZERO` | Zeros instead of `None` for unconnected sources ✅[^autodiff] | Hides a disconnected path that `None` would have shown |

## Takeaways
- Hold trainable state in `tf.Variable`s and update it with `assign_*`; rebinding the name disconnects later tapes. [rule-candidate]
- Keep the whole forward pass in TensorFlow ops inside the tape; a NumPy step gives `None`. [rule-candidate]
- Create floating-point variables and constants for anything you differentiate.
- Treat a `None` gradient as a bug to explain, not a value to replace with zeros.
- Use `persistent=True` only when you need several gradients, and `del` the tape afterwards.

## Verification status
- Verified: 63 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-core.txt` and `err-core.txt` — lab run of 2026-12-16 (script `probe_core.py`): TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run; probe p07 prints the nine `GradientTape` results in the Worked example; standard error holds only retracing warnings from other probes. [^lab]
- `tensorflow/core/core-deep-dive.md` — the deep dive this doc was distilled from; not cited for facts.
- [Introduction to gradients and automatic differentiation](https://www.tensorflow.org/guide/autodiff?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: recording and watching, intermediate values, persistent tapes, non-scalar targets, control flow, `None` gradient causes, `LookupError`, zeros for unconnected gradients, memory. [^autodiff]
- [Advanced automatic differentiation](https://www.tensorflow.org/guide/advanced_autodiff?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: `tf.stop_gradient`, higher-order gradients, Jacobians, `batch_jacobian` caution. [^advanced-autodiff]
- [Basic training loops](https://www.tensorflow.org/guide/basic_training_loops?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: using gradients with `assign_sub`, the printed `W`, `b` and loss values. [^basic-loops]
- [tensorflow/python/ops/variables.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/ops/variables.py) — TensorFlow team, v2.22.0. Rank 1. Backs: `trainable` and its default. [^variables-py]
- [tensorflow/python/eager/backprop.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/eager/backprop.py) — TensorFlow team, v2.22.0. Rank 1. Backs: constructor defaults, the `RuntimeError` text, differentiable dtypes, the unbuilt-layer note, `gradient` inside the context. [^backprop-py]

## Related
- [tensors-and-variables.md](tensors-and-variables.md) — variables versus tensors, dtypes.
- [tf-function-tracing-and-autograph.md](tf-function-tracing-and-autograph.md) — running a training step as a graph.
- `machine-learning/deep-learning/neural-networks-and-backpropagation.md` — reverse-mode versus forward-mode differentiation.
- `machine-learning/foundations/gradient-descent.md` — what the gradients are used for.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the training loop in general.
- `tensorflow/keras/` — `train_step`, optimizers and `fit`.
