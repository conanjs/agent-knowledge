---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/core
status: verified
applies-to: ["TensorFlow 2.22.0 (tf.function API page and source files at tag v2.22.0; tensorflow.org guides last updated 2026-11-05, which do not name the version behind their printed outputs)", "Lab run of 2026-12-16: TensorFlow 2.22.0, CPython 3.12.7, Windows 11 x86_64, CPU only"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, tf-function, tracing, retracing, concrete-function, trace-type, autograph, input-signature, reduce-retracing]
derived-from: [tensorflow/core/core-deep-dive.md]
ranked-sources: true
---

# `tf.function` tracing, retracing and AutoGraph

## Summary
**TL;DR:** `tf.function` turns a Python function into TensorFlow graphs: the first call with a new kind of input *traces* the function (runs the Python once and records the TensorFlow operations), and later calls with the same kind of input re-run the recorded graph without the Python code ✅[^function]. A tensor's kind is its dtype and shape, but a Python number's kind is its value ✅[^function], so in the lab three calls with `1`, `2`, `3` traced three times while three `int32` scalar tensors traced once ✅[^lab]. AutoGraph rewrites `if`, `for` and `while` over tensors into graph operations ✅[^function].
**Use this when:** you decorate code with `@tf.function`, a `print` or counter behaves oddly inside one, the "triggered tf.function retracing" warning appears, or you choose between `input_signature` and `reduce_retracing`.
**Not this doc:** the rules and every error message in one place → [tf-function-rules-and-errors.md](tf-function-rules-and-errors.md); tensors and dtypes → [tensors-and-variables.md](tensors-and-variables.md); gradients → [gradient-tape.md](gradient-tape.md); `jit_compile` and XLA (Accelerated Linear Algebra) → `tensorflow/devices-and-performance/`.

## Problem
Eager execution, on by default in TensorFlow 2, is intuitive and flexible but can cost performance and deployability; `tf.function` builds Python-independent dataflow graphs instead, and it is required to use SavedModel ✅[^function]. The price is a two-stage life that surprises Python programmers: a `print` that runs only sometimes, a Python counter that stops counting, and a function that gets slower because it re-traces on every call. Tracing is expensive, and a `tf.function` that retraces a new graph for every call runs more slowly than the same code without `tf.function` ✅[^function].

## Mental model
**Analogy:** tracing is filming a cooking show. While the camera rolls (tracing), the chef talks, checks the recipe book and decides which steps to film; only the filmed steps, the TensorFlow operations, end up on the tape. Every rerun (a later call) plays the tape, and the chef's remarks (Python `print`, list appends, counter updates) are not on it. Bring a new kind of ingredient (a new dtype, shape or Python value) and a new episode is filmed: a retrace.

**Artifact:**
```python
import tensorflow as tf

@tf.function
def f(x):
    print("  python print, x =", x)   # a remark: runs only while filming
    return x * 2                      # a filmed step: recorded into the graph

for v in (1, 2, 3):
    f(v)                  # three Python values: three episodes (traces)
for v in (1, 2, 3):
    f(tf.constant(v))     # one int32 scalar kind: one more trace, then reruns
print(f.experimental_get_tracing_count())   # the lab printed 4 at this point
```

## How it works
**5 actors:**
- **Your Python code** — its job: call the decorated function, via ordinary call syntax.
- **`PolymorphicFunction`** — its job: route each call to a graph, via a cache of `ConcreteFunction`s.
- **`TraceType` and `FunctionType`** — their job: describe the kind of each argument and of the whole call, via fixed rules per argument type.
- **AutoGraph** — its job: rewrite Python control flow into graph operations, via a source transformation applied before tracing.
- **`ConcreteFunction` and `AtomicFunction`** — their job: hold one traced `tf.Graph` and run it, via the TensorFlow runtime.

**Diagram:**
```
[Python]                         [PolymorphicFunction]                       [TensorFlow runtime]
f(tf.constant(3))
  │
  └──────────────▶ TraceType per argument ─▶ FunctionType of the call
                     │
                     ├─ cache hit (same or more general FunctionType)
                     │     └────────────────────────────────────────────▶ run the saved graph
                     │
                     └─ cache miss: TRACE
                           AutoGraph rewrites if/for/while
                           new tf.Graph; Python body runs once,
                           TensorFlow ops are recorded, not run
                           store a new ConcreteFunction
                           └─────────────────────────────────────────────▶ run the new graph
                                                                           (Python is not involved)
```

**Steps:**
1. **`tf.function` (at decoration):** wraps the Python function and returns a `tf.types.experimental.PolymorphicFunction`, a Python callable that builds TensorFlow graphs from the Python function ✅[^graphs]. Analogy: a receptionist who keeps one recording per kind of guest. A `tf.function` manages a cache of `ConcreteFunction`s, one per traced `tf.Graph`, and picks the right one for the inputs ✅[^function].
2. **`PolymorphicFunction` (each call), describing the call:**
   - Evaluates each argument's `tf.types.experimental.TraceType` and builds from them a `tf.types.experimental.FunctionType` describing the signature of the `ConcreteFunction` it needs ✅[^function]. Concrete example: `tf.constant(3)` is described by dtype `int32` and shape `()`, the Python value `3` by `LiteralTraceType<3>` ✅[^function].
   - The per-argument rules are in the table below.
3. **`PolymorphicFunction`, looking up the cache:** if the `FunctionType` matches an existing `ConcreteFunction`, the call is dispatched to it; if not, a new `ConcreteFunction` is traced. Matching is by subtyping, and the most specific match wins: a call with `TensorShape([1, 2])` can use a function traced for `TensorShape([None, None])`, but one traced for `TensorShape([1, None])` is preferred ✅[^function].
4. **AutoGraph (on a cache miss, before tracing):** AutoGraph is on by default in `tf.function` and transforms a subset of Python eager code, including `if`, `for` and `while`, into graph-compatible TensorFlow ops ✅[^function]. The conversion depends on the condition's type, as the second table shows.
5. **Tracing (on a cache miss):** `tf.function` creates a new `tf.Graph`; Python code runs normally, but TensorFlow operations are deferred: captured by the graph and not run ✅[^function]. A graph holds `tf.Operation` objects (units of computation) and `tf.Tensor` objects (the data flowing between them), so it can be saved, run and restored without the original Python code ✅[^graphs]. If the function creates variables on its first call, `tf.function` traces a second time to keep the variable initializers out of the function body ✅[^polyfn-py].
6. **Runtime (every call):** the graph runs; this stage is much faster than tracing, and when a call traces, running follows immediately, so one call both creates and runs the graph ✅[^function]. A `tf.Graph` is not directly callable: an `AtomicFunction` performs the computation the graph describes ✅[^function]. Graph execution is non-strict: it runs only the operations needed for observable effects, which are the return value, input/output operations such as `tf.print`, debugging operations such as the `tf.debugging` asserts, and mutations of `tf.Variable` ✅[^graphs].
7. **`PolymorphicFunction` (after each eager call), counting retraces:** at v2.22.0 a detector keeps the last 10 calls (`FREQUENT_TRACING_WARNING_MAX_CALL_HISTORY = 10`), warns when 5 of them traced (`FREQUENT_TRACING_WARNING_THRESHOLD = 5`), and warns at most 2 times (`FREQUENT_TRACING_WARNING_MAX_WARNING_PER_DETECTOR = 2`); calls through `get_concrete_function` or a directly loaded concrete function are not counted as tracing calls ✅[^polyfn-py].

**What each argument contributes to the call's kind** ✅[^function]:

| You pass | Compared by | Same graph for … |
|---|---|---|
| A `tf.Tensor` | dtype and shape; a ranked shape is a subtype of an unranked one, a fixed dimension of an unknown one | two `int32` scalars with different values |
| A `tf.Variable` | as a tensor, plus the variable's unique resource identifier | the same variable object only |
| A Python `int`, `float`, `str`, `bool` | the value itself (`3` is `LiteralTraceType<3>`, not `int`) | equal values only |
| A `list` or `tuple` | the element types, in order | `[1, 2]` again, but not `[2, 1]` |
| A `dict` | keys mapped to value types | `{1: 2, 3: 4}` and `{3: 4, 1: 2}` |
| An object with `__tf_tracing_type__` | whatever that method returns | whatever the type's rules say |
| Any other Python object | first `id()`/`is`, then `==`; only a weak reference is kept | the same object, even after it changed |

Global and free variables are not part of the call's kind, so changing them alone does not create a new trace ✅[^function].

**What AutoGraph does with control flow** ✅[^function]:

| Statement | Becomes a graph op when | Otherwise | Effect in the graph |
|---|---|---|---|
| `if <cond>` | `<cond>` is a `Tensor`: `tf.cond` | a Python conditional during tracing | `tf.cond` adds both branches and picks one at execution time; a Python `if` adds exactly one branch |
| `for x in y` | `y` is a `Tensor`: `tf.while_loop`; a `tf.data.Dataset`: dataset ops | a Python loop | a Python loop adds ops for every iteration; a TensorFlow loop traces its body once and picks the number of iterations at execution time |
| `while <cond>` | `<cond>` is a `Tensor`: `tf.while_loop` | a Python loop | as for `for` |

**Controlling retracing** ✅[^function]: a fixed `input_signature` constrains the function to one `FunctionType`, and calls that cannot be dispatched to it throw an error; `reduce_retracing=True` makes `tf.function` identify supertypes of the input types it observes and trace more generalized graphs, less efficient than setting `input_signature` directly but useful when many types must be supported; separate `tf.function` objects are guaranteed not to share traces, so creating a new one forces a retrace.

## Worked example
One run of the lab script, TensorFlow 2.22.0, eager execution on (`tensorflow 2.22.0 eager: True`) ✅[^lab].

**1. Trace counts (probe p01).** The artifact's `f` also appends to a Python list `calls` while tracing.

| Calls so far | Printed by Python `print` | `experimental_get_tracing_count()` | `len(calls)` |
|---|---|---|---|
| `f(1)`, `f(2)`, `f(3)` | `x = 1`, `x = 2`, `x = 3` | 3 | 3 |
| then `f(tf.constant(1))`, `(2)`, `(3)` | once: `x = Tensor("x:0", shape=(), dtype=int32)` | 4 | 4 |
| then `f(tf.constant(1.5))` | `x = Tensor("x:0", shape=(), dtype=float32)` | 5 | — |
| then `f(tf.constant([1, 2]))` | `x = Tensor("x:0", shape=(2,), dtype=int32)` | 6 | — |

All values in the table are the lab's ✅[^lab]. Each Python value is its own kind, while the three `int32` scalar tensors share one; a new dtype (`float32`) and a new shape (`(2,)`) each add a trace, as the dispatch rules say ✅[^function]. `experimental_get_tracing_count` returns the number of times the function has been traced ✅[^polyfn-py]. The 8 calls with 6 traces also logged `5 out of the last 7 calls to <function f at 0x0000020FB98C9D00> triggered tf.function retracing.` and then `6 out of the last 8 calls …` ✅[^lab].

**2. Python state versus TensorFlow state (probe p02).** A `tf.function` whose body runs `count_py += 1` on a Python global and `count_tf.assign_add(1)` on a `tf.Variable`, called 5 times, printed `python counter = 1 tf.Variable = 5` ✅[^lab]. Changing a Python global is a side effect that happens only during tracing, while `tf.Variable.assign` is one of the APIs that run with every call ✅[^function].

**3. The retracing warning (probe p04).** `g(i)` returning `x + 1`, called with the Python integers 0 to 7, printed `traces = 8 | warnings logged = 2` ✅[^lab]. The first warning, logged at the fifth call, read ✅[^lab]:

```
WARNING:tensorflow:5 out of the last 5 calls to <function g at 0x0000020FDC79B060> triggered tf.function retracing. Tracing is expensive and the excessive number of tracings could be due to (1) creating @tf.function repeatedly in a loop, (2) passing tensors with different shapes, (3) passing Python objects instead of tensors. For (1), please define your @tf.function outside of the loop. For (2), @tf.function has reduce_retracing=True option that can avoid unnecessary retracing. For (3), please refer to https://www.tensorflow.org/guide/function#controlling_retracing and https://www.tensorflow.org/api_docs/python/tf/function for  more details.
```

The second read `6 out of the last 6 calls …`, and calls 7 and 8 logged nothing ✅[^lab]: the threshold of 5 and the cap of 2 warnings per detector in the v2.22.0 source ✅[^polyfn-py]. This run is cause (3), Python objects instead of tensors.

**4. `input_signature` and `reduce_retracing` (probe p05).** Three functions returning `tf.reduce_sum(x)`, each called with `int32` vectors of length 1, 2 and 3 ✅[^lab]:

| Decorator | Traces |
|---|---|
| `@tf.function(input_signature=[tf.TensorSpec(shape=[None], dtype=tf.int32)])` | 1 |
| `@tf.function` | 3 |
| `@tf.function(reduce_retracing=True)` | 2 |

Calling the first one with `tf.constant([1.0])` raised ✅[^lab]:

```
TypeError: Binding inputs to tf.function failed due to `Can not cast TensorSpec(shape=(1,), dtype=tf.float32, name=None) to TensorSpec(shape=(None,), dtype=tf.int32, name=None)`. Received args: (<tf.Tensor: shape=(1,), dtype=float32, numpy=array([1.], dtype=float32)>,) and kwargs: {} for signature: (x: TensorSpec(shape=(None,), dtype=tf.int32, name=None)).
```

With `reduce_retracing=True` the second call traced a generalized graph that the third reused; the guide's own run shows the same pattern, a trace for shape `(3,)` and then one for `(None,)` ✅[^function].

**5. AutoGraph (probe p08).** A `collatz(n)` with a Python `while n != 1:` loop and an `if n % 2 == 0:` inside, called with `tf.constant(6)` and `tf.constant(27)`, returned `8` and `111` steps with `traces = 1`, and the traced graph contained a `While` op (`graph has While op: True`) ✅[^lab]. The loop condition was a tensor, so AutoGraph converted the loop to `tf.while_loop`, and the number of iterations was chosen at execution time ✅[^function]; both arguments were `int32` scalars, so one trace served both ✅[^function].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Passing a Python number that changes every call | A new graph per value; `train(num_steps=10)` and `train(num_steps=20)` trace twice, `tf.constant(10)` and `tf.constant(20)` once ✅[^function] | Pure Python values are treated as compile-time constants, one graph per set of Python arguments ✅[^api-function] |
| A custom Python object changed between calls | The old trace is reused: the guide's `evaluate(simple_model, x)` still prints `20.0` after `simple_model.bias += 5.0` ✅[^function] | Matching by identity still matches a changed object; with `tf.Variable` attributes updated by `assign_add` the result is `25.0` without a retrace ✅[^function] |
| A global or closure variable changed between calls | The function keeps the value it had when traced: `buggy_add()` still returns `2` after `foo = 100` ✅[^function] | Globals and closures are not part of the call's kind; pass them as arguments or use a `tf.Variable` ✅[^function] |
| Looping over Python data inside the function | The guide's `train` has 11 graph nodes for 3 Python pairs and 32 for 10, but 6 for either size as a `tf.data.Dataset` ✅[^function] | A Python loop adds ops for every iteration; a dataset loop is converted ✅[^function] |
| An operation that would fail but whose result is unused | No error in the graph, where eager execution would raise one ✅[^graphs] | Runtime error checking is not an observable effect, so a skipped operation cannot raise; compare with `tf.config.run_functions_eagerly(True)` ✅[^graphs] |
| Creating models and calling `model.predict` in a loop (TensorFlow 2.3, community report) | A user saw `5 out of the last 5 calls to <function Model.make_predict_function..predict_function …> triggered tf.function retracing` for every new model ✅[^issue-42441] | A TensorFlow team member answered that `predict` manages its own `tf.function`, so "I think" the user fell into cause (1), and suggested `model.predict_step()`, which the reporter said worked ✅[^issue-42441]. At v2.22.0 the detector key is the wrapped function's `__code__` object when it has one, "a best-effort to preserve global consistency" ✅[^polyfn-py] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Plain `@tf.function` | A graph specialized to each dtype and shape seen ✅[^function] | One trace per new kind of input; in the lab, 3 traces for 3 vector lengths ✅[^lab] |
| `input_signature=[tf.TensorSpec(...)]` | Exactly one `ConcreteFunction` ✅[^api-function]; 1 trace for 3 lengths in the lab ✅[^lab] | Every input must be a `Tensor`, no `**kwargs` ✅[^api-function]; other dtypes or ranks raise `TypeError` ✅[^lab] |
| `reduce_retracing=True` | Generalized graphs found automatically; useful when many types must be supported ✅[^function] | Less efficient than setting `input_signature` directly ✅[^function]; 2 traces for 3 lengths in the lab ✅[^lab] |
| `tf.function` versus eager at all | Faster especially for graphs with many small ops ✅[^function]; the Keras training-loop guide (last updated 2023-07-24) printed epoch times of `10.95s` eager and `1.85s` with `@tf.function` on `train_step` ✅[^keras-loop] | Graphs with a few expensive ops, such as convolutions, may not see much speedup ✅[^function]; Python side effects run only while tracing ✅[^function] |

## Takeaways
- Debug in eager mode first, then decorate with `@tf.function`. [rule-candidate]
- Pass numbers that change between calls as tensors; keep Python arguments for values with few distinct settings. [rule-candidate]
- When the input shape varies, set `input_signature` if one signature fits, else `reduce_retracing=True`.
- Use `print` inside a `tf.function` only to see when it traces; use `tf.print` for values.
- Read `experimental_get_tracing_count()` in a test to catch retracing early.

## Verification status
- Verified: 66 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-core.txt` and `err-core.txt` — lab run of 2026-12-16 (script `probe_core.py`): TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run; probes p00 to p02, p04, p05 and p08 print the trace counts, `print` output, counter values, retracing warnings (logged to standard error), the `input_signature` error and the AutoGraph `While` op in the Worked example. [^lab]
- `tensorflow/core/core-deep-dive.md` — the deep dive this doc was distilled from; not cited for facts.
- [Better performance with tf.function](https://www.tensorflow.org/guide/function) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: eager versus graphs, tracing stages, dispatch and `TraceType` rules, retracing controls, AutoGraph conversion, side effects, edge cases, speed trade-offs. [^function]
- [Introduction to graphs and tf.function](https://www.tensorflow.org/guide/intro_to_graphs?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: `PolymorphicFunction`, what a graph holds, non-strict execution, `run_functions_eagerly`. [^graphs]
- [tf.function API reference](https://www.tensorflow.org/api_docs/python/tf/function?hl=en) — TensorFlow team, v2.22.0. Rank 1. Backs: Python values as compile-time constants, `input_signature` rules. [^api-function]
- [Writing a training loop from scratch](https://www.tensorflow.org/guide/keras/writing_a_training_loop_from_scratch?hl=en) — TensorFlow team, 2023 (last updated 2023-07-24). Rank 1. Backs: eager versus `tf.function` epoch times. [^keras-loop]
- [tensorflow/python/eager/polymorphic_function/polymorphic_function.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/eager/polymorphic_function/polymorphic_function.py) — TensorFlow team, v2.22.0. Rank 1. Backs: second trace for variables, `experimental_get_tracing_count`, retracing-warning constants and key. [^polyfn-py]
- [Erroneously triggering tf.function retracing warnings when rapidly creating new TF models (issue #42441)](https://github.com/tensorflow/tensorflow/issues/42441) — GitHub users and a TensorFlow team member, 2020. Rank 6. Backs: Edge cases, the `predict` report. [^issue-42441]

## Related
- [tf-function-rules-and-errors.md](tf-function-rules-and-errors.md) — the rules a `tf.function` body must follow, and the errors when it does not.
- [tensors-and-variables.md](tensors-and-variables.md) — eager tensors versus graph tensors.
- [gradient-tape.md](gradient-tape.md) — differentiating through a traced function.
- `tensorflow/devices-and-performance/` — `jit_compile` and profiling.
- `tensorflow/data/` — `tf.data.Dataset` loops inside a `tf.function`.
- `python/fundamentals/functions-scopes-and-closures.md` — what a closure captures.
- `python/iteration-and-functional/decorators-and-functools.md` — `@tf.function` as a decorator.
