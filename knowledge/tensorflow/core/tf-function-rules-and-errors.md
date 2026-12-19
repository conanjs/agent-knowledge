---
schema: knowledge-doc/v1
type: reference
topic: tensorflow/core
status: verified
applies-to: ["TensorFlow 2.22.0 (tf.function API page and source files at tag v2.22.0; tensorflow.org guides last updated 2026-11-05, which do not name the version behind their printed outputs)", "Lab run of 2026-12-16: TensorFlow 2.22.0, CPython 3.12.7, Windows 11 x86_64, CPU only"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, tf-function, rules, errors, warnings, retracing, autograph, variables, dtype, shape]
derived-from: [tensorflow/core/core-deep-dive.md]
ranked-sources: true
---

# `tf.function` rules, errors and warnings

## Summary
**TL;DR:** Code inside a `tf.function` runs as a graph, so only TensorFlow operations are guaranteed to run on every call ✅[^api-function]: Python side effects, Python numbers as arguments and variables created after the first call are the usual sources of wrong results, retracing and `ValueError`s ✅[^function]. This page lists the rules with the source's own modal verb, the `tf.function` arguments at v2.22.0, and the common errors and warnings with their exact text, cause and fix.
**Use this when:** you review a `tf.function` body, an error or warning message names `tf.function`, a variable, a dtype or a shape, or you need the exact default of a `tf.function` argument.
**Not this doc:** why these rules exist (tracing, dispatch, AutoGraph) → [tf-function-tracing-and-autograph.md](tf-function-tracing-and-autograph.md); tensors, dtypes and broadcasting → [tensors-and-variables.md](tensors-and-variables.md); `None` gradients → [gradient-tape.md](gradient-tape.md).

## Scope
The `tf.function` decorator and the code it wraps in TensorFlow 2.22.0: its arguments, the rules from the official guides, the API page and the AutoGraph limitations page at tag v2.22.0, and the errors and warnings a TensorFlow 2.22.0 program raises for variable creation, retracing, dtypes, shapes and gradient tapes. Error texts marked as lab output are copied from one run on CPU (CPython 3.12.7, Windows 11); texts from the source are the v2.22.0 strings. Not covered: `jit_compile` and XLA (Accelerated Linear Algebra) behaviour (see `tensorflow/devices-and-performance/`), Keras `fit` (see `tensorflow/keras/`).

## Catalog

### `tf.function` arguments at v2.22.0
All rows ✅[^api-function]; the function returns a `tf.types.experimental.PolymorphicFunction`.

| Argument | Default | Effect |
|---|---|---|
| `func` | `None` | With `None`, `tf.function` returns a decorator |
| `input_signature` | `None` | A possibly nested sequence of `tf.TensorSpec`. With `None`, a separate function is instantiated for each inferred input signature; when set, every input must be a `Tensor` and the function cannot accept `**kwargs` |
| `autograph` | `True` | Whether AutoGraph is applied before tracing; data-dependent Python control flow requires `True` |
| `jit_compile` | `None` | `None` compiles with XLA on TPU only; `True` compiles the whole function with XLA or raises `errors.InvalidArgumentError`; `False` never uses XLA |
| `reduce_retracing` | `False` | `True` attempts to reduce retracing, for example with more generic shapes |
| `experimental_implements`, `experimental_autograph_options`, `experimental_attributes` | `None` | Name of a known function this implements; AutoGraph feature options; extra attributes for the generated function definitions |
| `experimental_relax_shapes` | `None` | Deprecated: use `reduce_retracing` |
| `experimental_compile` | `None` | Deprecated alias of `jit_compile` |
| `experimental_follow_type_hints` | `None` | Deprecated: use `input_signature` or `reduce_retracing` |

### Rules for code inside a `tf.function`
| # | Rule | The source's wording | Source |
|---|---|---|---|
| R1 | Only TensorFlow operations re-run on each call | "only TensorFlow operations are guaranteed to run and create fresh results"; Python operations "run only once, at trace time"; if TensorFlow operations depend on their results, those results "will be frozen into the graph" | ✅[^api-function] |
| R2 | Do not build logic on Python side effects | "Don't rely on Python side effects like object mutation or list appends"; "avoid relying on Python side effects in your logic and only use them to debug your traces" | ✅[^function] |
| R3 | For work on every call, use TensorFlow APIs | `tf.data`, `tf.print`, `tf.summary`, `tf.Variable.assign` and `tf.TensorArray` "are the best way" to run with each call | ✅[^function] |
| R4 | Pass numbers as tensors | "pass numeric arguments as Tensors whenever possible"; Python numerical arguments "should only be used when they take few distinct values" | ✅[^api-function] |
| R5 | Create variables once | `tf.function` "only allows creating new tf.Variable objects when it is called for the first time"; "it is recommended to create tf.Variables outside of tf.function" | ✅[^api-function] |
| R6 | Use arguments, not outer names | "you should follow a functional programming style that uses arguments instead of closing over outer names" | ✅[^function] |
| R7 | Pass immutable Python objects | "it's best to use immutable ones"; "avoid depending on mutable object attributes" or implement the tracing protocol | ✅[^function] |
| R8 | Debug eagerly first | "Debug in eager mode, then decorate with @tf.function." | ✅[^function] |
| R9 | Loop over data as a dataset | to wrap a training loop, "the safest way" is to wrap the data as a `tf.data.Dataset` | ✅[^function] |
| R10 | Accumulate loop results in a `tf.TensorArray` | "Use tf.TensorArray to accumulate results from a dynamically unrolled loop." | ✅[^function] |
| R11 | Define before TensorFlow control flow | a variable created inside control flow and used after it "must be defined before the control flow statement" | ✅[^autograph-limits] |
| R12 | Keep dtypes consistent | "The dtypes across all code paths must be consistent in conditionals and loops." | ✅[^autograph-limits] |
| R13 | Keep shapes consistent in loops | shapes "must be consistent in loops only"; for tensors that change shape across iterations, "use `shape_invariants`" | ✅[^autograph-limits] |
| R14 | Prefer TensorFlow collections in TensorFlow control flow | "Use TensorFlow collection classes instead of Python collections"; Python collections "are okay to use when they represent a fixed structure" | ✅[^autograph-limits] |
| R15 | Do not count on runtime errors in graphs | "Do not rely on an error being raised while executing a graph." | ✅[^graphs] |

### Errors and warnings
| Message (exact text) | Raised when | Fix |
|---|---|---|
| `ValueError: tf.function only supports singleton tf.Variables created on the first call. Make sure the tf.Variable is only created once or created outside tf.function. This also applies when creating tf.Variables in a layer or model call(), including tf.Variables passed to ops such as tf.nn.embedding_lookup. See https://www.tensorflow.org/guide/function#creating_tfvariables for more information.` (v2.22.0 text ✅[^polyfn-py]; the lab printed it after `ValueError: in user code: ...` ✅[^lab]) | The body creates a `tf.Variable` on every call ✅[^function][^lab]; also when one `tf.function` is used with more than one Keras optimizer, or with different Keras model instances without a defined input shape ✅[^function] | Create variables outside the function ✅[^api-function], or once behind an `if self.v is None:` check (in the lab such a module returned `2.0` and `3.0` for inputs `2.0` and `3.0` ✅[^lab]); one `tf.Module` or one `tf.function` per optimizer; `model.build(input_shape)` before training ✅[^function] |
| `ValueError: Creating variables on a non-first call to a function decorated with tf.function.` | No variable was created on the first call, but a later call creates one ✅[^polyfn-py] | As above |
| `WARNING:tensorflow:5 out of the last 5 calls to <function g at 0x…> triggered tf.function retracing. Tracing is expensive and the excessive number of tracings could be due to (1) creating @tf.function repeatedly in a loop, (2) passing tensors with different shapes, (3) passing Python objects instead of tensors. …` (lab text, cut here ✅[^lab]; the v2.22.0 format string ✅[^polyfn-py]) | At least 5 of the recent calls traced, within a history of 10 calls; at most 2 warnings per detector ✅[^polyfn-py] | The message's own advice: define the `tf.function` outside the loop; `reduce_retracing=True` for varying shapes; tensors instead of Python objects ✅[^polyfn-py] |
| ``TypeError: Binding inputs to tf.function failed due to `Can not cast TensorSpec(shape=(1,), dtype=tf.float32, name=None) to TensorSpec(shape=(None,), dtype=tf.int32, name=None)`. …`` (lab ✅[^lab]) | A call cannot be dispatched to the function's fixed `input_signature` ✅[^function] | Cast the input, or widen the `tf.TensorSpec` |
| `InvalidArgumentError: cannot compute AddV2 as input #1(zero-based) was expected to be a int32 tensor but is a float tensor [Op:AddV2] name:` (lab ✅[^lab]) | Two dtypes meet; TensorFlow does not cast between types automatically ✅[^autodiff] | `tf.cast` one side ✅[^tensor] |
| `InvalidArgumentError: … Incompatible shapes: [2,3] vs. [2,4] [Op:AddV2] name:` (lab ✅[^lab]) | Shapes that broadcasting cannot stretch; the guide's cases are a scalar and axes of length 1 ✅[^tensor] | Reshape so the axes match or are 1 |
| `InvalidArgumentError: … Matrix size-incompatible: In[0]: [2,3], In[1]: [2,3] [Op:MatMul] name:` (lab ✅[^lab]) | `tf.matmul` operands whose inner dimensions differ | Transpose one operand |
| `ValueError: Cannot assign value to variable ' Variable:0': Shape mismatch.The variable shape (2,), and the assigned value shape (3,) are incompatible.` (lab ✅[^lab]) | A variable's type and shape are fixed after construction ✅[^variables-py] | Assign a value of the same shape, or build the variable with a less defined `shape` ✅[^variables-py] |
| `AttributeError: 'tensorflow.python.framework.ops.EagerTensor' object has no attribute '__setitem__'` (lab ✅[^lab]) | Item assignment on a tensor; tensors are immutable ✅[^tensor] | Compute a new tensor, or hold the value in a `tf.Variable` |
| `ValueError: Can't convert non-rectangular Python sequence to Tensor.` ✅[^tensor] | Rows of different lengths ✅[^tensor] | `tf.ragged.constant` ✅[^tensor] |
| `RuntimeError: A non-persistent GradientTape can only be used to compute one set of gradients (or jacobians)` (v2.22.0 ✅[^backprop-py]; lab ✅[^lab]) | A second `gradient` call on a default tape ✅[^backprop-py] | `tf.GradientTape(persistent=True)` ✅[^autodiff] |
| `WARNING:tensorflow:The dtype of the watched tensor must be floating (e.g. tf.float32), got tf.int32` ✅[^autodiff] | `tape.watch` on an integer tensor; the gradient is `None` ✅[^autodiff] | Create the value as a float |
| `LookupError: gradient registry has no entry for: AdjustContrastv2` ✅[^autodiff] | A gradient through a float op with no registered gradient ✅[^autodiff] | Register a gradient with `tf.RegisterGradient`, or rewrite with other ops ✅[^autodiff] |

## Lookup notes
- **Misconception: "`tf.function` just makes Python faster."** Wrong. Only TensorFlow operations are guaranteed to run and create fresh results on each call; Python operations run once at trace time, and results of Python operations that TensorFlow operations depend on are frozen into the graph ✅[^api-function]. Even for TensorFlow code the gain varies: graphs with many small ops can be faster, while graphs with a few expensive ops such as convolutions may not see much speedup ✅[^function]. A function that retraces on every call runs more slowly than without `tf.function` ✅[^function].
- **Misconception: "`print` runs on every call."** Wrong. Python `print` runs only while tracing, `tf.print` on every call: for `f(1)`, `f(1)`, `f(2)` the guide prints `Traced with 1`, `Executed with 1`, `Executed with 1`, `Traced with 2`, `Executed with 2` ✅[^function]. Side effects such as printing can execute twice or not at all ✅[^function].
- **Misconception: "a Python list or counter updates on every call."** Wrong. Changing Python globals and free variables only happens during tracing: the guide calls `side_effect(1)` three times and asserts that `external_list` holds one element ✅[^function]; in the lab, a global counter read `1` and a `tf.Variable` `5` after 5 calls ✅[^lab]. In the guide's `Model`, a Python counter meant to guard `self.v.assign_add(1)` is captured at the first trace, so the `assign_add` is recorded unconditionally and `v` prints 1, 2, 3; the guide says users migrating graph-mode code usually notice only after suspicious numerical results or significantly lower performance ✅[^function].
- **Misconception: "creating a `tf.Variable` inside a `tf.function` is fine."** Wrong: the guide's body `v = tf.Variable(1.0)` creates a new variable on every call and raises `ValueError` ✅[^function], as the lab's `make_var` did ✅[^lab].
- **Misconception: "a Python number and a tensor are the same argument."** Wrong. `tf.function` treats pure Python values as compile-time constants and builds a separate graph for each set of Python arguments ✅[^api-function]; in the lab, 8 calls with the Python integers 0 to 7 traced 8 times ✅[^lab]. Retracing can be considerably slower than executing an already traced graph ✅[^api-function].
- **Misconception: "the tape records everything and can be reused."** Wrong on both counts: by default it records operations only after a trainable `tf.Variable` is accessed ✅[^autodiff], and a default tape raises `RuntimeError` on a second `gradient` call ✅[^backprop-py]. Details in [gradient-tape.md](gradient-tape.md).
- **Old advice names `experimental_relax_shapes`.** The retracing warning in TensorFlow 2.3, quoted in a 2020 issue, recommended `experimental_relax_shapes=True` ✅[^issue-42441]; the v2.22.0 text recommends `reduce_retracing=True` ✅[^polyfn-py], and `experimental_relax_shapes` is deprecated ✅[^api-function]. A community report of the warning firing for many new Keras models is in [tf-function-tracing-and-autograph.md](tf-function-tracing-and-autograph.md) (Edge cases).
- ⚖️ open conflict — **shapes in conditionals.** The AutoGraph limitations page at v2.22.0 (Rank 1) says that a tensor set conditionally by `tf.cond` or an AutoGraph `if` "must have the same shape and dtype in both branches" ✅[^autograph-limits], and a few lines later (Rank 1, same page) that "Shapes are allowed to be inconsistent in conditionals. The result will be a partially dynamic shape." ✅[^autograph-limits] No other saved source settles it; both passages require consistent dtypes (R12).

## Takeaways
- Review every `tf.function` body for Python side effects, Python-number arguments and variable creation before anything else. [rule-candidate]
- Create `tf.Variable`s, optimizers and built models outside the `tf.function` that uses them. [rule-candidate]
- Treat the retracing warning as a defect: find which of its three causes applies.
- When an answer online names `experimental_relax_shapes` or `experimental_compile`, translate it to `reduce_retracing` or `jit_compile`.

## Verification status
- Verified: 75 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-core.txt` and `err-core.txt` — lab run of 2026-12-16 (script `probe_core.py`): TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run; probes p02 to p07 print the counter values, the variable-creation error and workaround, the retracing warning (standard error), the `input_signature` error, the dtype, shape, assign and item-assignment errors and the tape `RuntimeError` quoted in the Catalog. [^lab]
- `tensorflow/core/core-deep-dive.md` — the deep dive this doc was distilled from; not cited for facts.
- [Better performance with tf.function](https://www.tensorflow.org/guide/function) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: rules R2, R3, R6 to R10, variable-creation causes and fixes, dispatch errors, misconceptions. [^function]
- [Introduction to graphs and tf.function](https://www.tensorflow.org/guide/intro_to_graphs?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: R15. [^graphs]
- [Introduction to gradients and automatic differentiation](https://www.tensorflow.org/guide/autodiff?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: no automatic casting, persistent tapes, the integer-dtype warning, `LookupError`, what the tape records. [^autodiff]
- [Introduction to Tensors](https://www.tensorflow.org/guide/tensor) — TensorFlow team, 2026. Rank 1. Backs: `tf.cast`, broadcasting cases, immutability, the non-rectangular error. [^tensor]
- [tf.function API reference](https://www.tensorflow.org/api_docs/python/tf/function?hl=en) — TensorFlow team, v2.22.0. Rank 1. Backs: the arguments table, R1, R4, R5, compile-time constants, retracing cost. [^api-function]
- [AutoGraph reference: limitations](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/autograph/g3doc/reference/limitations.md) — TensorFlow team, v2.22.0. Rank 1. Backs: R11 to R14, the shapes-in-conditionals conflict. [^autograph-limits]
- [tensorflow/python/ops/variables.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/ops/variables.py) — TensorFlow team, v2.22.0. Rank 1. Backs: fixed variable shape, the `shape` argument. [^variables-py]
- [tensorflow/python/eager/polymorphic_function/polymorphic_function.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/eager/polymorphic_function/polymorphic_function.py) — TensorFlow team, v2.22.0. Rank 1. Backs: the two variable-creation error texts, the retracing warning text and thresholds. [^polyfn-py]
- [tensorflow/python/eager/backprop.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/eager/backprop.py) — TensorFlow team, v2.22.0. Rank 1. Backs: the `RuntimeError` text and cause. [^backprop-py]
- [Erroneously triggering tf.function retracing warnings when rapidly creating new TF models (issue #42441)](https://github.com/tensorflow/tensorflow/issues/42441) — GitHub users and a TensorFlow team member, 2020. Rank 6. Backs: Lookup notes, the TensorFlow 2.3 warning text. [^issue-42441]

## Related
- [tf-function-tracing-and-autograph.md](tf-function-tracing-and-autograph.md) — the mechanism behind these rules, with the lab's trace counts.
- [tensors-and-variables.md](tensors-and-variables.md) — dtypes, shapes and variables.
- [gradient-tape.md](gradient-tape.md) — `None` gradients and tape errors.
- `tensorflow/devices-and-performance/` — `jit_compile`, XLA and device placement.
- `tensorflow/keras/` — optimizers and models inside a `tf.function`.
