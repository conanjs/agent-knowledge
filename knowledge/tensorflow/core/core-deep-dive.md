---
schema: deep-dive/v1
topic: tensorflow/core
status: verified
applies-to: ["TensorFlow 2.22.0 (API page and source files at tag v2.22.0; tensorflow.org guides last updated 2026-11-05, which do not name the version behind their printed outputs)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
synthesized-into:
  - { path: tensorflow/core/tensors-and-variables.md, on: 2026-12-16 }
  - { path: tensorflow/core/tf-function-tracing-and-autograph.md, on: 2026-12-16 }
  - { path: tensorflow/core/gradient-tape.md, on: 2026-12-16 }
  - { path: tensorflow/core/tf-function-rules-and-errors.md, on: 2026-12-16 }
tags: [tensorflow, tensor, variable, eager-execution, tf-function, tracing, retracing, autograph, gradient-tape, autodiff]
ranked-sources: true
---

# TensorFlow core: tensors, variables, eager execution, `tf.function` and `GradientTape`

## Summary
**TL;DR:** TensorFlow 2 runs operations eagerly, one at a time from Python; `tf.function` turns a Python function into graphs by *tracing* it once per input type, then re-runs the saved graph without the Python code. Most surprises come from that split: `print`, list appends and Python counters run only while tracing, a new Python number triggers a new trace, and a `tf.Variable` may be created only on the first call. `tf.GradientTape` records operations on trainable variables (and on tensors you `watch`), and a default tape gives one set of gradients only.
**Use this when:** you write or debug a `tf.function`, see the "triggered tf.function retracing" warning or the "singleton tf.Variables" error, get `None` gradients, or need the exact rules and defaults of tracing, AutoGraph and `GradientTape`.
**Depth:** the vocabulary (`tf.Tensor`, `tf.Variable`, `PolymorphicFunction`, `ConcreteFunction`, `AtomicFunction`, `TraceType`, `FunctionType`); the tracing and dispatch mechanism; AutoGraph's conversion of `if`/`for`/`while`; side effects in graphs; how the tape records and watches; worked runs with the outputs the official guides print; the `tf.function` and `GradientTape` defaults at v2.22.0; six misconceptions refuted with their harm. Keras, `tf.data`, GPUs, mixed precision, XLA (Accelerated Linear Algebra, the compiler behind `jit_compile`), distribution, SavedModel and installation are out of scope.

**Note on versions:** the `tf.function` API page and the source files cited here are pinned to TensorFlow v2.22.0. The guides on tensorflow.org are living pages (last updated 2026-11-05; the Keras training-loop guide 2023-07-24) and do not say which TensorFlow build printed their outputs.

## 1. Mental model

**The problem.** In TensorFlow 2, eager execution is turned on by default, which the guide says is intuitive and flexible but "can come at the expense of performance and deployability" ✅[^function]. Eager execution means TensorFlow operations are executed by Python, operation by operation, and return results back to Python ✅[^graphs].

**The thesis.** `tf.function` is a transformation tool that creates Python-independent dataflow graphs out of Python code, and it is required to use SavedModel ✅[^function]. A graph is a data structure of `tf.Operation` objects (units of computation) and `tf.Tensor` objects (units of data flowing between them), defined in a `tf.Graph` context, so it can be saved, run and restored without the original Python code ✅[^graphs]. The price is a two-stage life: Python runs once to *trace* the graph, and later calls run only the graph (§3.1).

**Analogy.** Tracing is like recording a cooking show. While the camera rolls (tracing), the chef talks, checks the recipe book and decides which steps to film; only the filmed steps (TensorFlow operations) end up on the tape. Every rerun (a later call) plays the tape, and the chef's remarks (Python `print`, list appends, counter updates) are not on it. Bring a new *kind* of ingredient (a new dtype, shape or Python value) and a new episode is filmed (a retrace).

**Scope.** The TensorFlow core APIs only. The guide's main recommendations are to debug in eager mode and then decorate with `@tf.function`, not to rely on Python side effects such as object mutation or list appends, and to remember that `tf.function` works best with TensorFlow ops because NumPy and Python calls are converted to constants ✅[^function].

## 2. Concept architecture

### Data: tensors and variables

- **`tf.Tensor`**: a multi-dimensional array with a uniform type, called a `dtype`; all tensors are immutable, so you can never update a tensor's contents, only create a new one ✅[^tensor]. Example: `tf.constant([1, 2, 3])` is an `int32` tensor of shape `(3,)`.
- **Shape, rank, axis, and non-rectangular data:** shape is the length of each axis; rank is the number of axes (a scalar has rank 0, a vector rank 1, a matrix rank 2); an axis or dimension is one particular dimension. The base `tf.Tensor` must be "rectangular", and ragged tensors (`tf.ragged.RaggedTensor`) and sparse tensors (`tf.sparse.SparseTensor`) handle other shapes ✅[^tensor].
- **Symbolic versus eager tensors:** in the v2.22.0 source, a `Symbol` is a symbolic "graph" tensor that represents the output of an op definition and carries no value, while a `Value` is a tensor that can be associated with a value (an "eager tensor") ✅[^core-py].
- **`tf.Variable`**: maintains shared, persistent state manipulated by a program; its initial value defines its type and shape, which are fixed after construction, its value changes through the assign methods, and it can be used as an input to operations like any tensor ✅[^variables-py].
- **`trainable`:** a constructor parameter that separates trainable model parameters from other variables; if `True`, gradient tapes automatically watch uses of the variable, and it defaults to `True` unless `synchronization` is set to `ON_READ`, where it defaults to `False` ✅[^variables-py].

### Functions: one decorator, three layers

| Name | What it is | What it is not |
|---|---|---|
| `tf.types.experimental.PolymorphicFunction` | What `tf.function` returns: a Python callable that builds TensorFlow graphs from the Python function and encapsulates several `tf.Graph`s behind one API ✅[^graphs] | Not one graph |
| `tf.types.experimental.ConcreteFunction` | One per traced `tf.Graph`; a `tf.function` manages a cache of them and picks the right one for the inputs ✅[^function] | Not the decorated Python function |
| `tf.types.experimental.AtomicFunction` | Encapsulates a single graph function definition and does not support gradients; the parent `ConcreteFunction` adds differentiability under `tf.GradientTape` ✅[^core-py] | Not differentiable on its own |
| `tf.types.experimental.FunctionType` | The type specification of a graph's inputs, also referred to as the signature ✅[^graphs] | Not the `input_signature` argument, which is a sequence of `tf.TensorSpec` you pass to `tf.function` (§5.1) |

`tf.Graph`s are not directly callable: an `AtomicFunction` performs the computation the traced graph describes ✅[^function].

### Gradients

- **`tf.GradientTape`**: the API for automatic differentiation; TensorFlow records relevant operations executed inside the tape's context onto a "tape", then uses it to compute gradients by reverse mode differentiation ✅[^autodiff]. The theory is in [neural networks and backpropagation](../../machine-learning/deep-learning/neural-networks-and-backpropagation.md).

## 3. How it works

### 3.1 Tracing: the two stages

1. **Trace.** `tf.function` creates a new `tf.Graph`; Python code runs normally, but TensorFlow operations are deferred: captured by the graph and not run.
2. **Run.** The graph holding everything deferred in stage 1 runs; this stage is much faster than tracing.

`tf.function` does not always run stage 1; when it does trace, stage 2 follows immediately, so one call both creates and runs the graph, and repeated calls with the same argument type skip tracing and reuse the earlier graph ✅[^function].

### 3.2 Dispatch: which graph a call uses

Each argument's `tf.types.experimental.TraceType` is evaluated to build a `FunctionType` for the call; if it matches the `FunctionType` of an existing `ConcreteFunction`, the call is dispatched to it, otherwise a new `ConcreteFunction` is traced. With several matches the most specific signature wins: matching is by subtyping, so a call with `TensorShape([1, 2])` can use a function traced for `TensorShape([None, None])`, but one traced for `TensorShape([1, None])` is preferred ✅[^function].

How each argument's `TraceType` is formed, per the guide ✅[^function]:

| Argument | Its `TraceType` |
|---|---|
| `tf.Tensor` | its `dtype` and shape; ranked shapes are subtypes of unranked shapes, fixed dimensions of unknown ones |
| `tf.Variable` | like a tensor, plus the variable's unique resource ID |
| Python primitive | the value itself: `3` gives `LiteralTraceType<3>`, not `int` |
| `list`, `tuple` | the element types in order, so `[1, 2]` and `[2, 1]` differ |
| `dict` | keys mapped to value types; `{1: 2, 3: 4}` and `{3: 4, 1: 2}` are equivalent |
| object with `__tf_tracing_type__` | whatever that method returns |
| any other Python object | a generic type matched first by `id()`/`is`, then by `==`, holding only a weakref |
| (global and free variables) | not part of the type, so changing them alone does not create a new trace |

**Controls** ✅[^function]: a fixed `input_signature` constrains the function to one `FunctionType`, and calls that cannot be dispatched to it throw an error; `reduce_retracing` makes `tf.function` identify supertypes of the input types it observes and trace more generalized graphs, less efficient than setting `input_signature` directly but useful when many types must be supported; and separate `tf.function` objects are guaranteed not to share traces, so creating a new one forces a retrace.

### 3.3 AutoGraph: Python control flow into graph ops

AutoGraph is a library, on by default in `tf.function`, that transforms a subset of Python eager code, including `if`, `for` and `while`, into graph-compatible TensorFlow ops. What it converts depends on the condition's type, as the table shows; a Python loop runs during tracing and adds ops to the graph for every iteration, while a TensorFlow loop traces its body once and picks the number of iterations at run time ✅[^function].

| Statement | Converted when | Otherwise |
|---|---|---|
| `if <cond>` | `<cond>` is a `Tensor` → `tf.cond`, which traces both branches and picks one at run time | runs as a Python conditional during tracing; exactly one branch enters the graph |
| `for x in y` | `y` is a `Tensor` → `tf.while_loop` (a `tf.data.Dataset` → dataset ops) | runs as a Python loop |
| `while <cond>` | `<cond>` is a `Tensor` → `tf.while_loop` | runs as a Python loop |


### 3.4 What runs on every call

Python side effects such as printing, appending to lists and mutating globals happen only the first time a `tf.function` is called with a set of inputs; afterwards the traced graph is re-executed without the Python code ✅[^function]. Graph execution is also non-strict: it runs only the operations needed to produce observable effects, which are the return value, input/output operations such as `tf.print`, debugging operations such as the `tf.debugging` asserts, and mutations of `tf.Variable` ✅[^graphs].

### 3.5 Variables on the first call

To exclude variable initializers from the function body, `tf.function` traces a second time if it sees variables on the first call; if variables were not created on the first call, a later call that creates them raises `ValueError("Creating variables on a non-first call to a function decorated with tf.function.")` ✅[^polyfn-py].

### 3.6 How the tape records and watches

1. By default the tape records all operations after a trainable `tf.Variable` is accessed. A `tf.Tensor` is not watched by default, and a variable with `trainable=False` is not watched either. `GradientTape.watch(x)` records gradients for a tensor, and `watch_accessed_variables=False` disables the default of watching all variables. Because the tape records operations as they execute, Python control flow such as `if` and `while` is handled naturally ✅[^autodiff].
2. A gradient is fundamentally an operation on a scalar: asking for the gradient of several targets gives the gradient of their sum, and a non-scalar target is summed too. The resources a tape holds are released as soon as `gradient` is called; `persistent=True` allows several `gradient` calls, with resources released when the tape is garbage collected ✅[^autodiff].

## 4. Worked examples

All outputs below are the ones the cited page prints.

### 4.1 Watching traces happen

The guide's `double(a)` prints `"Tracing with", a` in Python and returns `a + a`. Called with `tf.constant(1)`, `tf.constant(1.1)` and `tf.constant("a")`, it prints a `Tracing with` line for each new dtype (`int32`, `float32`, `string`) before the result; a fourth call with `tf.constant("b")` prints only `tf.Tensor(b'bb', shape=(), dtype=string)` because the string trace is reused ✅[^function].

At v2.22.0, the `experimental_get_tracing_count` docstring shows `double(tf.constant(1))` then `double(tf.constant(2))` giving a count of `1`, and a further call with `tf.constant("a")` giving `2` ✅[^polyfn-py].

### 4.2 `print` versus `tf.print`

```python
@tf.function
def f(x):
  print("Traced with", x)
  tf.print("Executed with", x)

f(1)
f(1)
f(2)
```

The guide's output is `Traced with 1`, `Executed with 1`, `Executed with 1`, `Traced with 2`, `Executed with 2`: Python `print` ran on the two traces, `tf.print` on all three calls ✅[^function].

### 4.3 A Python number versus a tensor

The guide's `train(num_steps)` prints a `Tracing with` line and `tf.print`s an `Executing with` line. `train(num_steps=10)` and `train(num_steps=20)` trace twice; `train(num_steps=tf.constant(10))` and `train(num_steps=tf.constant(20))` trace once (as an `int32` tensor of shape `()`) and print `Executing with` for both ✅[^function].

### 4.4 Stopping a retracing storm

With `input_signature=(tf.TensorSpec(shape=[None], dtype=tf.int32),)`, `next_collatz(tf.constant([1, 2]))` traces once with shape `(None,)` and prints `tf.Tensor([4 1], shape=(2,), dtype=int32)`, while a 2-D tensor or a `float32` tensor raises `TypeError: Binding inputs to tf.function failed …`. With `reduce_retracing=True` instead, calls with vectors of length 3, 5, 7 and 9 trace twice, first for shape `(3,)` and then for a generalized `(None,)`; the calls with lengths 7 and 9 do not trace ✅[^function].

### 4.5 Creating a variable once

```python
class Count(tf.Module):
  def __init__(self):
    self.count = None

  @tf.function
  def __call__(self):
    if self.count is None:
      self.count = tf.Variable(0)
    return self.count.assign_add(1)
```

This is the guide's workaround: start the attribute as `None` and create the variable only while it is still `None`. Two calls print `tf.Tensor(1, shape=(), dtype=int32)` then `tf.Tensor(2, shape=(), dtype=int32)` ✅[^function].

### 4.6 Gradients

- **Several and non-scalar targets:** with `x = tf.Variable(2.0)`, one persistent tape gives the gradient of `y0 = x**2` as `4.0` and of `y1 = 1 / x` as `-0.25`; on a new default tape, asking for the gradient of the dict `{'y0': y0, 'y1': y1}` gives `3.75`, the gradient of their sum; and on another, `y = x * [3., 4.]` gives `7.0` ✅[^autodiff].
- **`tf.stop_gradient`:** with `x = tf.Variable(2.0)` and `y = tf.Variable(3.0)`, `z = x**2 + tf.stop_gradient(y_sq)` (where `y_sq = y**2`) prints `dz/dx` as `4.0` and `dz/dy` as `None`; the guide calls `tf.stop_gradient` much more precise than the tape-wide controls because it stops gradients along one path without needing access to the tape ✅[^advanced-autodiff].
- **Second derivative and Jacobians:** nested tapes over `y = x * x * x` at `x = 1.0` print `dy_dx: 3.0` and `d2y_dx2: 6.0`, a pattern that does not produce a Hessian matrix because `GradientTape.gradient` only computes the gradient of a scalar. For `y` of shape `[7, 6]` and `x` of shape `[7, 5]`, `tape.jacobian(y, x)` has shape `[7, 6, 7, 5]`, while `tape.batch_jacobian(y, x)` has shape `[7, 6, 5]` ✅[^advanced-autodiff].

### 4.7 A training loop, eager then compiled

- **By hand:** the basic training-loop guide fits `W` and `b` to data drawn from `TRUE_W = 3.0` and `TRUE_B = 2.0` (201 examples). Each step computes the loss inside a `GradientTape`, takes the gradients for `model.w` and `model.b`, and updates them with `assign_sub(learning_rate * grad)`; with `learning_rate=0.1` it prints `W = 5.00, b = 0.00, loss=10.68497` at the start and `W = 3.06, b = 1.83, loss=0.99408` after epoch 9 ✅[^basic-loops].
- **With `@tf.function`:** the Keras training-loop guide (last updated 2023-07-24) opens a `GradientTape` per batch, runs the forward pass and loss inside it, takes gradients outside it and applies them with the optimizer. Its eager loop prints `Time taken: 10.95s` and `10.59s` for two epochs; with `@tf.function` on `train_step` it prints `1.85s` and `1.34s` ✅[^keras-loop].

## 5. Reference & invariants

### 5.1 `tf.function` at v2.22.0

The API page gives these defaults and rules ✅[^api-function]:

| Item | Value |
|---|---|
| Signature defaults | `input_signature=None`, `autograph=True`, `jit_compile=None`, `reduce_retracing=False`; returns `tf.types.experimental.PolymorphicFunction` |
| Deprecated arguments | `experimental_relax_shapes` (use `reduce_retracing`), `experimental_compile` (use `jit_compile`) and `experimental_follow_type_hints` (use `input_signature` or `reduce_retracing`) |
| `input_signature` | a possibly nested sequence of `tf.TensorSpec`; if `None`, a separate function is instantiated for each inferred input signature; if specified, every input to the function must be a `Tensor`, and it cannot accept `**kwargs` |
| `autograph` | data-dependent Python control flow statements require `autograph=True` |

In the v2.22.0 source, the frequent-tracing ("triggered tf.function retracing") warning uses a call history of 10 (`FREQUENT_TRACING_WARNING_MAX_CALL_HISTORY = 10`), a threshold of 5 (`FREQUENT_TRACING_WARNING_THRESHOLD = 5`) and at most 2 warnings per detector (`FREQUENT_TRACING_WARNING_MAX_WARNING_PER_DETECTOR = 2`); calls made through `get_concrete_function` or a directly loaded concrete function are not counted as tracing calls ✅[^polyfn-py].

### 5.2 Rules for code inside a `tf.function`

- Only TensorFlow operations are guaranteed to run and create fresh results whenever the function is called; Python operations run only once, at trace time, and results of Python operations that TensorFlow ops depend on are frozen into the graph ✅[^api-function].
- Avoid relying on Python side effects and avoid mutating Python objects such as integers or lists that live outside the function; use arguments and TF objects, and to run something on every call use `tf.data`, `tf.print`, `tf.summary`, `tf.Variable.assign` or `tf.TensorArray` ✅[^function].
- Pass numeric arguments as Tensors whenever possible; Python numerical arguments should only be used when they take few distinct values, such as hyperparameters like the number of layers ✅[^api-function].
- Create `tf.Variable`s only on the first call: the API page recommends creating them outside `tf.function` in general ✅[^api-function]. At v2.22.0 the error reads: `tf.function only supports singleton tf.Variables created on the first call. Make sure the tf.Variable is only created once or created outside tf.function. This also applies when creating tf.Variables in a layer or model call(), including tf.Variables passed to ops such as tf.nn.embedding_lookup.` ✅[^polyfn-py]
- Closures, globals and nonlocals keep the values they had when the function was traced, unlike regular Python functions; the guide says to use arguments instead of closing over outer names ✅[^function].
- AutoGraph-converted TensorFlow control flow: a variable created inside it and used after it must be defined before it; dtypes across all code paths must be consistent in conditionals and loops; shapes must be consistent in loops, with `shape_invariants` for tensors that change shape across iterations; and Python collections are okay only as fixed structures (lists that do not change length, dicts that do not add or remove keys), with TensorFlow collection classes used otherwise ✅[^autograph-limits].

### 5.3 Dtypes and broadcasting

- Without an explicit dtype, TensorFlow converts Python integers to `tf.int32` and Python floats to `tf.float32`, otherwise using the rules NumPy uses; `tf.cast` converts between types. Broadcasting stretches a scalar to the other argument's shape and stretches axes of length 1, possibly in both arguments at once, and usually never materializes the expanded tensors in memory, unlike `tf.broadcast_to` ✅[^tensor].
- TensorFlow does not cast between types automatically ✅[^autodiff].

### 5.4 `tf.GradientTape` at v2.22.0

The v2.22.0 source gives these defaults and errors ✅[^backprop-py]:

| Item | Value |
|---|---|
| Constructor defaults | `persistent=False`, `watch_accessed_variables=True`; with `persistent=False` at most one call can be made to `gradient()` |
| Second `gradient()` on a used non-persistent tape | `RuntimeError: A non-persistent GradientTape can only be used to compute one set of gradients (or jacobians)` |
| Differentiable dtypes | only tensors with real or complex dtypes |

When a target is not connected to a source, `gradient` returns `None`; passing `unconnected_gradients=tf.UnconnectedGradients.ZERO` returns zeros instead, printed as `tf.Tensor([0. 0.], shape=(2,), dtype=float32)` in the guide ✅[^autodiff]. For `tape.jacobian`, the sources may be a tensor or a container of tensors, but the target must be a single tensor ✅[^advanced-autodiff].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "`tf.function` just makes Python faster"

**This belief is wrong.** `tf.function` builds a graph of TensorFlow ops: Python operations run only once, at trace time, and if TensorFlow operations depend on results from Python operations, those results are frozen into the graph ✅[^api-function]. Even for TensorFlow code the gain varies: `tf.function` can be faster especially for graphs with many small ops, while graphs with a few expensive ops such as convolutions may not see much speedup ✅[^function].
**Harm:** tracing is expensive, and a `tf.function` that retraces a new graph for every call executes more slowly than the same code without `tf.function` ✅[^function].
**Instead:** debug in eager mode, then decorate, and keep the work in TensorFlow ops (§1, Scope).

### 6.2 Misconception: "`print` runs on every call"

**This belief is wrong.** Plain Python `print` executes only during tracing, while `tf.print` executes every time ✅[^function]; the run in §4.2 shows two `Traced with` lines for three calls.
**Harm:** side effects such as printing can behave unexpectedly inside a `tf.function`, sometimes executing twice or not at all ✅[^function].
**Instead:** use `print` only to see when the function is (re)traced, and `tf.print` for values on every call (same guide, §5.2).

### 6.3 Misconception: "a Python list or counter updates on every call"

**This belief is wrong.** Changing Python global and free variables is a side effect, so it only happens during tracing: the guide calls `side_effect(1)` three times and asserts that `external_list` holds one element ✅[^function].
**Harm:** in the guide's `Model`, a Python counter meant to guard `self.v.assign_add(1)` is captured at the first trace, so the `assign_add` is recorded unconditionally and `v` increases on every call (it prints 1, 2, 3). The guide says this is common among users migrating graph-mode TensorFlow code to TensorFlow 2, who usually notice only after seeing suspicious numerical results or significantly lower performance than expected ✅[^function].
**Instead:** use arguments and TF objects; for list-like accumulation in a loop, use `tf.TensorArray` (§5.2).

### 6.4 Misconception: "creating a `tf.Variable` inside a `tf.function` is fine"

**This belief is wrong.** `tf.function` only supports singleton `tf.Variable`s created once on the first call; the guide's function whose body runs `v = tf.Variable(1.0)` creates a new variable on every call and raises `ValueError` ✅[^function].
**Harm:** the same `ValueError` appears when more than one Keras optimizer is used with one `tf.function`, because optimizers create variables when they first apply gradients, and when different Keras model instances without a defined input shape pass through one `tf.function` ✅[^function].
**Instead:** create variables outside the function (§5.2) or once behind an `is None` check (§4.5); for several optimizers, give each its own `tf.Module` instance or its own `tf.function`; for models, call `model.build(input_shape)` before training ✅[^function].

### 6.5 Misconception: "passing a Python number is the same as passing a tensor"

**This belief is wrong.** `tf.function` treats pure Python values as compile-time constants and builds a separate graph for each set of Python arguments it encounters ✅[^api-function]. The `TraceType` of a Python primitive is its value (`LiteralTraceType<3>`), while a tensor's is its dtype and shape (§3.2); the `num_steps` run in §4.3 traces twice for `10` and `20` but once for `tf.constant(10)` and `tf.constant(20)`.
**Harm:** retracing can be considerably slower than executing a graph that has already been traced ✅[^api-function].
**Instead:** pass numeric arguments as Tensors whenever possible (§5.2).

### 6.6 Misconception: "the tape records everything and can be reused freely"

**This belief is wrong on recording.** By default the tape records operations only after a trainable `tf.Variable` is accessed: in the guide's example, the gradients for a variable with `trainable=False`, for a variable-plus-number result (a tensor) and for a constant all print `None` ✅[^autodiff].
**It is wrong on reuse.** With the default `persistent=False`, a second `gradient` call on a used tape raises `RuntimeError: A non-persistent GradientTape can only be used to compute one set of gradients (or jacobians)` ✅[^backprop-py].
**Harm:** with `watch_accessed_variables=False`, watching a Keras layer's variables before the layer is built watches nothing, so the first iteration gets a list of `None`s instead of gradients ✅[^backprop-py].
**Instead:** call `tape.watch` for tensors, and use `persistent=True` only when several gradients are needed: a persistent tape discards nothing (ops such as ReLU are no longer pruned), so peak memory use is higher ✅[^autodiff].

### 6.7 Other causes of `None` gradients and dtype errors

- **Replacing a variable with a tensor:** `x = x + 1` in a loop turns `x` into an `EagerTensor`, so the next epoch's gradient is `None`; the guide's fix is `x.assign_add(1)`. **Leaving TensorFlow:** a step computed with NumPy breaks the recorded path. **State:** reading a stateful object (a variable, `tf.data.Dataset` iterators, queues) stops gradients from flowing further back ✅[^autodiff].
- **Integers:** watching `tf.constant(10)` logs `The dtype of the watched tensor must be floating (e.g. tf.float32), got tf.int32` and gives `None`; an int constant or variable is easy to create by not specifying the dtype, and since TensorFlow does not cast between types automatically, in practice you will often get a type error instead of a missing gradient. **No registered gradient:** a float op with no registered gradient makes the tape throw an error instead of returning `None`, for example `LookupError: gradient registry has no entry for: AdjustContrastv2` ✅[^autodiff].

### 6.8 Other `tf.function` traps

- **Mutable objects as arguments:** a generic Python object matches an earlier trace by identity even after it changed, so the guide's `evaluate(simple_model, x)` still prints `20.0` after `simple_model.bias += 5.0`; `tf.Variable` attributes updated with `assign_add` give `25.0` without a retrace ✅[^function].
- **Looping over Python data:** a Python loop is unrolled into the graph, so the guide's `train` has 11 nodes for 3 Python pairs and 32 for 10, but 6 for either size when the data is a `tf.data.Dataset` ✅[^function].
- **Errors skipped in graphs:** runtime error checking is not an observable effect, so an operation skipped as unnecessary cannot raise a runtime error; the guide says not to rely on an error being raised while executing a graph, and offers `tf.config.run_functions_eagerly(True)` to run the code normally for comparison ✅[^graphs].
- **Persistent tape inside its context:** at v2.22.0, calling `gradient` on a persistent tape inside its own context logs a warning that this is significantly less efficient, because the gradient ops are recorded on the tape, increasing CPU and memory use ✅[^backprop-py].

### 6.9 The retracing warning in practice (TensorFlow 2.3, community report)

- A user on TensorFlow 2.3.0 and that day's nightly reported that the warning "5 out of the last 5 calls to <function Model.make_predict_function..predict_function …> triggered tf.function retracing" fired constantly when creating many independent models and calling `predict`, and guessed that the warning's counter was global rather than per model. A TensorFlow team member answered that `predict` manages its own `tf.function` and that they thought each new model fell under the warning's cause (1), "creating @tf.function repeatedly in a loop", and suggested `model.predict_step()`, which the reporter said "did indeed work" ✅[^issue-42441].
- The v2.22.0 source settles part of the guess: detectors are kept per key, and the key is the wrapped Python function's `__code__` object when it has one, which the docstring calls "a best-effort to preserve global consistency". The v2.22.0 warning text recommends `reduce_retracing=True` for cause (2), where the 2.3 text in the issue named `experimental_relax_shapes=True` ✅[^polyfn-py], now deprecated (§5.1).

### 6.10 Where the sources disagree

- **Which variables the tape watches.** One passage of the autodiff guide says the tape "will automatically watch a `tf.Variable` but not a `tf.Tensor`", without the trainable condition ✅[^autodiff]. The trainable condition governs: the same guide's section on what the tape watches (§3.6) and the v2.22.0 `tf.Variable` docstring both state it ✅[^variables-py].
- ⚖️ open conflict — **shapes in conditionals.** The AutoGraph limitations page at v2.22.0 (Rank 1) says that a tensor set conditionally by `tf.cond` or an AutoGraph `if` "must have the same shape and dtype in both branches" ✅[^autograph-limits], and a few lines later (Rank 1, same page) that "Shapes are allowed to be inconsistent in conditionals. The result will be a partially dynamic shape." ✅[^autograph-limits] No other saved source settles it; dtype consistency is stated by both passages (§5.2).

### 6.11 Choosing how to limit retracing

| Option | Effect | Trade-off |
|---|---|---|
| Fixed `input_signature` | Constrains the function to one `FunctionType` ✅[^function] | Calls that cannot be dispatched to it throw an error ✅[^function] |
| `reduce_retracing=True` | Traces more generalized graphs by identifying input supertypes ✅[^function] | Less efficient than setting `input_signature` directly ✅[^function] |
| Tensor arguments | One trace per dtype and shape (`TraceType`) ✅[^function] | Retraces when dtype or shape changes |
| Python arguments | Treated as compile-time constants; one trace per value ✅[^api-function] | Only for few distinct values, such as hyperparameters like the number of layers ✅[^api-function] |

## References

- [Better performance with tf.function](https://www.tensorflow.org/guide/function) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: tracing stages, TraceType rules, retracing controls, AutoGraph conversion, side effects, variable creation, misconceptions 1–4, worked examples 4.1–4.5, traps in §6.8. [^function]
- [Introduction to graphs and tf.function](https://www.tensorflow.org/guide/intro_to_graphs?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: eager versus graph execution, PolymorphicFunction, FunctionType, non-strict execution, `run_functions_eagerly`. [^graphs]
- [Introduction to gradients and automatic differentiation](https://www.tensorflow.org/guide/autodiff?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: tape recording and watching, persistent tapes, non-scalar targets, `None` gradients, dtype casting, misconception 6. [^autodiff]
- [Introduction to Tensors](https://www.tensorflow.org/guide/tensor) — TensorFlow team, 2026. Rank 1. Backs: dtype, immutability, shape and rank, ragged and sparse tensors, default dtypes, broadcasting. [^tensor]
- [tf.function API reference](https://www.tensorflow.org/api_docs/python/tf/function?hl=en) — TensorFlow team, v2.22.0. Rank 1. Backs: defaults, deprecated arguments, `input_signature` and `autograph` rules, retracing cost, Python values as constants, variable creation advice, misconceptions 1 and 5. [^api-function]
- [AutoGraph reference: limitations](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/autograph/g3doc/reference/limitations.md) — TensorFlow team, v2.22.0. Rank 1. Backs: rules for TensorFlow control flow, the shapes-in-conditionals conflict. [^autograph-limits]
- [Advanced automatic differentiation](https://www.tensorflow.org/guide/advanced_autodiff?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: `stop_gradient`, higher-order gradients, Jacobians. [^advanced-autodiff]
- [Basic training loops](https://www.tensorflow.org/guide/basic_training_loops?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: worked example 4.7, hand-written loop. [^basic-loops]
- [Writing a training loop from scratch](https://www.tensorflow.org/guide/keras/writing_a_training_loop_from_scratch?hl=en) — TensorFlow team, 2023 (last updated 2023-07-24). Rank 1. Backs: worked example 4.7, eager versus `tf.function` epoch times. [^keras-loop]
- [tensorflow/python/types/core.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/types/core.py) — TensorFlow team, v2.22.0. Rank 1. Backs: Symbol and Value, AtomicFunction and ConcreteFunction. [^core-py]
- [tensorflow/python/ops/variables.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/ops/variables.py) — TensorFlow team, v2.22.0. Rank 1. Backs: `tf.Variable` definition, `trainable` and its default. [^variables-py]
- [tensorflow/python/eager/polymorphic_function/polymorphic_function.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/eager/polymorphic_function/polymorphic_function.py) — TensorFlow team, v2.22.0. Rank 1. Backs: second trace for variables, error texts, `experimental_get_tracing_count`, retracing-warning constants, key and text. [^polyfn-py]
- [tensorflow/python/eager/backprop.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/eager/backprop.py) — TensorFlow team, v2.22.0. Rank 1. Backs: `GradientTape` defaults, RuntimeError text, differentiable dtypes, persistent-tape warning. [^backprop-py]
- [Erroneously triggering tf.function retracing warnings when rapidly creating new TF models (issue #42441)](https://github.com/tensorflow/tensorflow/issues/42441) — GitHub users and a TensorFlow team member, 2020. Rank 6. Backs: §6.9 community report. [^issue-42441]

## Related

- [TensorFlow topic index](../index.md)
- [Neural networks and backpropagation](../../machine-learning/deep-learning/neural-networks-and-backpropagation.md): reverse-mode versus forward-mode automatic differentiation.
- [Gradient descent](../../machine-learning/foundations/gradient-descent.md): what the gradients are used for.
- [Training loop and debugging](../../machine-learning/deep-learning/training-loop-and-debugging.md): the training loop in general.
- [Functions, scopes and closures](../../python/fundamentals/functions-scopes-and-closures.md): what a `tf.function` captures from its closure.
- [Decorators and functools](../../python/iteration-and-functional/decorators-and-functools.md): `@tf.function` as a decorator.
- [Objects, names and types](../../python/fundamentals/objects-names-and-types.md): identity and mutability, behind trace matching by `id()`.
- [Floating-point binary formats](../../floating-point/binary-formats.md) and [rounding and error](../../floating-point/rounding-and-error.md): the formats behind `tf.float32`.
