# Plan: TensorFlow core (tensors, variables, eager, `tf.function`, `GradientTape`)

Run: `research/tensorflow/core-2026-12-16` · written 2026-12-16 · status: waiting for V's approval.

## Question

How do tensors, variables, eager execution, `tf.function` (tracing, AutoGraph, retracing) and `tf.GradientTape` (automatic differentiation) work in TensorFlow 2.22.0 (released 2026-11-30, with Keras 3.16.0), and what rules must code inside a `tf.function` follow? Include the common failures (retracing storms, Python side effects inside `tf.function`, variable creation inside `tf.function`, shape and dtype mismatches) and refute the six misconceptions listed under `pitfall`.

## Sub-questions per profile

| Profile | Sub-question (what the worker must find) |
|---|---|
| `taxonomy` | The exact names the official TensorFlow guides and API reference use for: `tf.Tensor` (immutability, `shape`, `dtype`, rank, ragged and sparse tensors, broadcasting), `tf.Variable` (mutable state, `assign`, `trainable`), eager execution, graph and `tf.Graph`, `tf.function` and `ConcreteFunction`, `PolymorphicFunction` (the name the API uses for the object `tf.function` returns), tracing, trace type / input signature, retracing, AutoGraph, `tf.GradientTape`, watched variables, persistent tape, `stop_gradient`, unconnected gradients. For each: one sentence of what it is and what it is not (for example a `ConcreteFunction` is one traced graph, not the decorated Python function). |
| `ground-truth` | The mechanism step by step, from official pages at 2.22: how eager ops run; what tracing does and when it happens; how the trace type of each argument (tensor shape and dtype, Python value, object id) picks or creates a `ConcreteFunction`; `input_signature` and `reduce_retracing`; what AutoGraph converts (`if`/`while`/`for` on tensors) and what it leaves as Python; how Python side effects (`print`, list appends, counters, global state) behave versus `tf.print`; the rule that `tf.Variable`s may be created only on the first call; how `GradientTape` records operations, what it watches by default (trainable variables) and with `watch`, `persistent=True` and its release, `None` gradients, integer and non-differentiable dtypes; dtype and shape rules (no implicit dtype casting, broadcasting). Every rule with its modal verb (MUST, SHOULD, may) and every default and limit exactly as the page states it. |
| `practitioner` | Worked examples with real inputs and outputs from the official guides, tutorials or TensorFlow blog: a custom training loop with `GradientTape` and `tf.function`; counting traces (Python `print` versus `tf.print`, `experimental_get_tracing_count` or equivalent); fixing a retracing storm with tensors or `input_signature`; Jacobians, higher-order gradients, `stop_gradient`, gradients of non-scalar targets; creating variables outside the function or on the first call only. |
| `pitfall` | What practitioners believe that is wrong, what it breaks, and what to do instead, from GitHub issues, TensorFlow Forum threads and Stack Overflow questions: the warning "5 out of the last 5 calls … triggered tf.function retracing"; the error "tf.function only supports singleton tf.Variables created on the first call"; side effects that run once or not at all; Python numbers as arguments; `None` gradients and reused non-persistent tapes ("A non-persistent GradientTape can only be used to compute one set of gradients"); dtype mismatch errors (`float32` versus `float64`/`int32`). Target the six misconceptions: "`tf.function` just makes Python faster"; "`print` runs on every call"; "a Python list or counter updates on every call"; "creating a `tf.Variable` inside a `tf.function` is fine"; "passing Python numbers is the same as passing tensors"; "the tape records everything and can be reused freely". Each one needs a Rank 1–3 source that refutes it, and the harm as the source states it. |

## Out of scope, and what the knowledge base already covers

Out of scope (other runs of `research/tensorflow/research-plan.md` cover them): Keras (layers, `fit`, `train_step`), `tf.data`, GPUs, mixed precision, XLA (`jit_compile`) and distribution strategies, checkpoints, SavedModel and deployment (exporting a `tf.function` signature included), installation and versions. TensorFlow 1.x APIs only where a 2.x page names them as legacy. No machine-learning theory.

Docs the deep dive links to instead of repeating (checked on 2026-12-16; `knowledge/tensorflow/` has only its `index.md` so far):

- `knowledge/machine-learning/deep-learning/neural-networks-and-backpropagation.md` — backpropagation, reverse-mode versus forward-mode automatic differentiation (theory, PyTorch autograd).
- `knowledge/machine-learning/foundations/gradient-descent.md` — what the gradients are used for.
- `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md` — the training loop in general.
- `knowledge/python/fundamentals/functions-scopes-and-closures.md` — closures and captured variables (what a `tf.function` captures).
- `knowledge/python/iteration-and-functional/decorators-and-functools.md` — `@tf.function` as a decorator.
- `knowledge/python/fundamentals/objects-names-and-types.md` — identity, mutability and hashing (why a Python object argument keys a trace).
- `knowledge/floating-point/binary-formats.md` and `knowledge/floating-point/rounding-and-error.md` — float16/32/64 behind `tf.float32` and the default dtypes.

## Settings

| Setting | Value |
|---|---|
| Doc | `RUN/doc.md`, `schema: deep-dive/v1`, `topic: tensorflow` (later promoted to `knowledge/tensorflow/core/core-deep-dive.md` by V) |
| `applies-to` | TensorFlow 2.22.0 (as the saved pages state their version; a guide that names an older version is recorded as such) |
| `MODE` | `full-verified` |
| `CAP` | 4 sources per profile |
| Probes | None expected: the harness runtimes are `node24`, `python3`, `c`, `tsc`, none with TensorFlow. Behaviour claims rest on the saved pages; the CPU-only lab of the topic plan (phase 3) is outside this run |

Seeds (candidates; workers confirm each URL and its rank; extra candidates marked *added* are the orchestrator's, from the topic plan):

| Profile | Seeds |
|---|---|
| `taxonomy` | https://www.tensorflow.org/guide/tensor , https://www.tensorflow.org/guide/intro_to_graphs |
| `ground-truth` | https://www.tensorflow.org/guide/function , https://www.tensorflow.org/guide/autodiff , https://www.tensorflow.org/guide/variable , https://www.tensorflow.org/api_docs/python/tf/function ; *added:* https://www.tensorflow.org/api_docs/python/tf/GradientTape , AutoGraph limitations at https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/autograph/g3doc/reference/limitations.md (worker picks 4) |
| `practitioner` | https://www.tensorflow.org/guide/advanced_autodiff , https://www.tensorflow.org/guide/basic_training_loops |
| `pitfall` | none: the worker searches GitHub issues, the TensorFlow Forum and Stack Overflow for the retracing warning, side effects, and "tf.function only supports singleton tf.Variables created on the first call" |

## Token estimate

| Part | Arithmetic | Tokens |
|---|---|---|
| Workers | 4 × ~135k (cap 4) | ~540k |
| Orchestrator (reading passages, writing, checks) | estimate | ~200k |
| Judge, round 1 | ≤ 80 claims × ~2,600 | ≤ ~210k |
| Judge, up to 2 patch rounds | 2 × ≤ ~210k | ≤ ~420k (only if round 1 fails) |
| **Total** | | **~0.95M with one judge round; ~1.37M worst case** |

## Risks

- Eight other sessions fetch at the same time: a page that keeps failing (HTTP 429) is dropped, not retried hard.
- tensorflow.org guides are living pages that may not name 2.22 or may show older output; the doc's `applies-to` and claims record the version each page states.
- No rank rule may cover tensorflow.org or github.com/tensorflow: those sources are tier B and the judge ranks them; the report lists its ranks.
