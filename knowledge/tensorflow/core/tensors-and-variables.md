---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/core
status: verified
applies-to: ["TensorFlow 2.22.0 (source files at tag v2.22.0; tensorflow.org guides last updated 2026-11-05, which do not name the version behind their printed outputs)", "Lab run of 2026-12-16: TensorFlow 2.22.0, CPython 3.12.7, Windows 11 x86_64, CPU only"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, tensor, variable, dtype, shape, broadcasting, eager-execution]
derived-from: [tensorflow/core/core-deep-dive.md]
ranked-sources: true
---

# TensorFlow tensors, variables and eager execution

## Summary
**TL;DR:** A `tf.Tensor` is an immutable multi-dimensional array whose elements share one dtype (data type) ✅[^tensor]; a `tf.Variable` holds state whose value is changed with its assign methods, and its type and shape are fixed when it is built ✅[^variables-py]. TensorFlow 2 runs operations eagerly, one at a time from Python ✅[^function][^graphs], and does not cast between dtypes for you ✅[^autodiff]: in the lab, `tf.constant(1) + tf.constant(1.0)` raised `InvalidArgumentError` ✅[^lab].
**Use this when:** a TensorFlow operation fails with a dtype or shape error, you need to update a value in place, or you want to know which dtype a Python number becomes.
**Not this doc:** graphs and tracing → [tf-function-tracing-and-autograph.md](tf-function-tracing-and-autograph.md); gradients → [gradient-tape.md](gradient-tape.md); the full list of error messages → [tf-function-rules-and-errors.md](tf-function-rules-and-errors.md).

## Problem
Python and NumPy habits fail on tensors. `1 + 1.0` works in Python, but adding an integer tensor to a float tensor raises an error; `t[0] = 9` raises an error; assigning a longer vector to a variable raises an error; and a `(2, 3)` array plus a `(3,)` array works while `(2, 3)` plus `(2, 4)` does not. Each error follows from three rules: tensors never change, every tensor has exactly one dtype, and shapes combine only in the ways broadcasting allows.

## Mental model
**Analogy:** a tensor is a printed table: a fixed grid, every cell holding the same kind of value (all whole numbers or all decimals), and no eraser; to change a cell you print a new table. A variable is a whiteboard with a fixed frame: you can wipe it and write new numbers of the same kind, but you cannot make the frame bigger. Eager execution is a pocket calculator: each operation gives its answer as soon as you press the key.

**Artifact:**
```python
import tensorflow as tf

t = tf.constant([1, 2, 3])   # tf.Tensor: dtype int32, shape (3,)
u = t + 1                    # a new tensor; t itself never changes
v = tf.Variable([1.0, 2.0])  # tf.Variable: dtype float32, shape (2,)
v.assign([5.0, 6.0])         # same shape and dtype: allowed
v.assign_add([0.5, 0.5])     # in-place update through an assign method
```

## How it works
1. **A tensor has one dtype and never changes.** Tensors are multi-dimensional arrays with a uniform type called a dtype, and all tensors are immutable: you can never update a tensor's contents, only create a new one ✅[^tensor]. A TensorFlow function that expects a tensor also accepts anything `tf.convert_to_tensor` can convert: `tf.convert_to_tensor([1,2,3])` prints `shape=(3,), dtype=int32` ✅[^tensor].
2. **Shape, rank and axis.** The shape is the length (number of elements) of each axis; the rank is the number of axes, so a scalar has rank 0, a vector rank 1 and a matrix rank 2; an axis (or dimension) is one particular dimension ✅[^tensor]. Analogy: a shape `(3, 2, 5)` is "3 pages of 2 rows of 5 cells". The base `tf.Tensor` must be "rectangular": along each axis every element is the same size; ragged tensors and sparse tensors handle other shapes ✅[^tensor].
3. **Which dtype a Python value gets.** When no dtype is given, TensorFlow converts Python integers to `tf.int32` and Python floats to `tf.float32`, and otherwise uses the rules NumPy uses when converting to arrays; `tf.cast` converts from type to type ✅[^tensor]. TensorFlow does not cast between types automatically ✅[^autodiff], so an `int32` tensor and a `float32` tensor do not combine until one is cast.
4. **Broadcasting.** Under certain conditions smaller tensors are "stretched" to fit larger ones in a combined operation: a scalar is broadcast to the other argument's shape, and axes of length 1 can be stretched to match the other argument, with both arguments stretched in the same computation if needed ✅[^tensor]. Analogy: one price tag applied to every item on a shelf, without printing a tag per item. Most of the time broadcasting never materializes the expanded tensors in memory, while `tf.broadcast_to` does materialize them ✅[^tensor].
5. **Eager execution.** In TensorFlow 2, eager execution is on by default ✅[^function]: TensorFlow operations are executed by Python, operation by operation, and return results back to Python ✅[^graphs]. In the v2.22.0 source, a `Value` is a tensor that can be associated with a value (an "eager tensor"), and a `Symbol` is a symbolic "graph" tensor that represents the output of an op definition and does not carry a value ✅[^core-py]. In the lab run, a Python `print` inside a `tf.function` showed such a graph tensor, `Tensor("x:0", shape=(), dtype=int32)`, with no value in it ✅[^lab]; how that happens is in [tf-function-tracing-and-autograph.md](tf-function-tracing-and-autograph.md).
6. **A variable is a mutable container.** A `tf.Variable` maintains shared, persistent state manipulated by a program; its initial value defines its type and shape, which are fixed after construction, and the value changes through one of the assign methods ✅[^variables-py]. Like any tensor, a variable can be used as an input to operations ✅[^variables-py]. The constructor's `shape` argument can make the shape less defined than the initial value, for example `tf.TensorShape(None)` ✅[^variables-py].
7. **State versus value.** A `tf.Tensor` has a value but no state, while a `tf.Variable` has internal state, its value, which is read whenever the variable is used ✅[^autodiff]. The `trainable` constructor argument separates trainable model parameters from other variables such as a step counter; if `True`, gradient tapes watch uses of the variable automatically, and it defaults to `True` unless `synchronization` is set to `ON_READ` ✅[^variables-py]. Variables assigned to attributes of a `tf.Module` subclass are tracked automatically, which is what lets them be saved to checkpoints or SavedModels ✅[^variables-py].

## Worked example
One run of the lab script's dtype and shape checks, TensorFlow 2.22.0 on CPU:

```python
tf.constant(1) + tf.constant(1.0)          # int32 + float32
(tf.constant(1.0) + 1).dtype               # float32 tensor + Python int
tf.ones([2, 3]) + tf.ones([2, 4])          # shapes (2, 3) and (2, 4)
(tf.ones([2, 3]) + tf.ones([3])).shape     # shapes (2, 3) and (3,)
(tf.ones([3, 1]) + tf.ones([1, 4])).shape  # shapes (3, 1) and (1, 4)
tf.Variable([1.0, 2.0]).assign([1.0, 2.0, 3.0])
t = tf.constant([1, 2, 3]); t.__setitem__(0, 9)   # what t[0] = 9 calls
```

1. `tf.constant(1)` had dtype `int32` and `tf.constant(1.0)` had dtype `float32` ✅[^lab], the defaults for Python integers and floats ✅[^tensor].
2. Adding them raised `InvalidArgumentError: cannot compute AddV2 as input #1(zero-based) was expected to be a int32 tensor but is a float tensor [Op:AddV2] name:` ✅[^lab]: the second input (index 1) did not match the first input's dtype, and no automatic cast happened ✅[^autodiff].
3. A `float32` tensor plus the Python integer `1` gave a `float32` result ✅[^lab]. The lab only observed this; the saved guides do not state the rule for mixing a Python number with a tensor.
4. `(2, 3) + (2, 4)` raised `InvalidArgumentError: {{function_node __wrapped__AddV2_device_/job:localhost/replica:0/task:0/device:CPU:0}} Incompatible shapes: [2,3] vs. [2,4] [Op:AddV2] name:` ✅[^lab]. Neither case the guide gives for broadcasting, a scalar or an axis of length 1, applies to the last axes 3 and 4 ✅[^tensor].
5. `(2, 3) + (3,)` gave shape `(2, 3)`, and `(3, 1) + (1, 4)` gave `(3, 4)` ✅[^lab]: in the second case both arguments were stretched, which the guide allows ✅[^tensor].
6. Assigning three values to a two-element variable raised `ValueError: Cannot assign value to variable ' Variable:0': Shape mismatch.The variable shape (2,), and the assigned value shape (3,) are incompatible.` ✅[^lab], because a variable's shape is fixed after construction ✅[^variables-py].
7. Item assignment on a tensor raised `AttributeError: 'tensorflow.python.framework.ops.EagerTensor' object has no attribute '__setitem__'` ✅[^lab]: an eager tensor has no way to change its contents, since all tensors are immutable ✅[^tensor].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `int32` tensor meets `float32` tensor | `InvalidArgumentError … expected to be a int32 tensor but is a float tensor` in the lab ✅[^lab] | No automatic casting ✅[^autodiff]; convert one side with `tf.cast` ✅[^tensor] |
| A Python list versus a NumPy array of integers | `tf.reduce_max([1,2,3])` gives an `int32` result, `tf.reduce_max(np.array([1,2,3]))` an `int64` one ✅[^tensor] | Python integers become `int32`; other inputs follow NumPy's conversion rules ✅[^tensor] |
| `tf.matmul` of two `(2, 3)` matrices | `InvalidArgumentError: {{function_node __wrapped__MatMul_device_/job:localhost/replica:0/task:0/device:CPU:0}} Matrix size-incompatible: In[0]: [2,3], In[1]: [2,3] [Op:MatMul] name:` in the lab ✅[^lab] | A matrix product needs the first operand's 3 columns to meet a second operand with 3 rows; transpose one side |
| A list with rows of different lengths | `ValueError: Can't convert non-rectangular Python sequence to Tensor.` ✅[^tensor] | The base `tf.Tensor` must be rectangular; build a ragged tensor with `tf.ragged.constant` instead ✅[^tensor] |
| Assigning a value of another shape to a variable | `ValueError: … Shape mismatch.` in the lab ✅[^lab] | Type and shape are fixed after construction; declare a less defined `shape` when building it if the shape must vary ✅[^variables-py] |
| `x = x + 1` where `x` was a variable | `x` becomes an `EagerTensor`; the variable is no longer updated, and gradients for the new `x` come back `None` in a later tape ✅[^autodiff] | A variable plus a number returns a tensor; the guide's fix is `x.assign_add(1)` ✅[^autodiff]. Details in [gradient-tape.md](gradient-tape.md) |
| `tf.broadcast_to` versus implicit broadcasting | `tf.broadcast_to` builds the full expanded tensor ✅[^tensor] | It does nothing special to save memory, unlike a mathematical op ✅[^tensor] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| State in a `tf.Variable`, changed with `assign`, `assign_add`, `assign_sub` | Persistent state that tapes watch when trainable and that `tf.Module` tracks for checkpoints ✅[^variables-py] | Type and shape fixed at construction ✅[^variables-py] |
| Pure functional style: state passed in and returned as tensors | No variable to create or manage across `tf.function` calls; the API page shows it for simple cases ✅[^api-function] | Every caller must thread the state through |
| Explicit `dtype=` or `tf.cast` at boundaries | Dtype errors appear where the data enters, not deep in a model | More code; a cast to an integer type loses the decimal part, as the guide's `float16` to `uint8` cast shows (`[2 3 4]` from `[2.2, 3.3, 4.4]`) ✅[^tensor] |

## Takeaways
- Give every tensor that will meet float data a float dtype at creation (`1.0`, or `dtype=tf.float32`), and cast explicitly at boundaries. [rule-candidate]
- Update variables with `assign`, `assign_add` or `assign_sub`; never rebind the name with `v = v + 1`. [rule-candidate]
- To "change" a tensor, compute a new one; there is no item assignment.

## Verification status
- Verified: 54 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-core.txt` — lab run of 2026-12-16 (script `probe_core.py`): TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run; probe p06 prints the dtype, shape, `MatMul`, assign and item-assignment errors and the broadcast shapes in the Worked example; probe p01 prints a graph tensor from inside a `tf.function`. [^lab]
- `tensorflow/core/core-deep-dive.md` — the deep dive this doc was distilled from; not cited for facts.
- [Introduction to Tensors](https://www.tensorflow.org/guide/tensor) — TensorFlow team, 2026. Rank 1. Backs: dtype, immutability, `tf.convert_to_tensor`, shape and rank, rectangular, ragged and sparse tensors, default dtypes, `tf.cast`, broadcasting, `tf.broadcast_to`, the non-rectangular error. [^tensor]
- [Better performance with tf.function](https://www.tensorflow.org/guide/function) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: eager execution on by default. [^function]
- [Introduction to graphs and tf.function](https://www.tensorflow.org/guide/intro_to_graphs?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: eager execution runs operation by operation. [^graphs]
- [Introduction to gradients and automatic differentiation](https://www.tensorflow.org/guide/autodiff?hl=en) — TensorFlow team, 2026 (last updated 2026-11-05). Rank 1. Backs: no automatic casting, state versus value, replacing a variable with a tensor. [^autodiff]
- [tf.function API reference](https://www.tensorflow.org/api_docs/python/tf/function?hl=en) — TensorFlow team, v2.22.0. Rank 1. Backs: the pure functional style for state. [^api-function]
- [tensorflow/python/types/core.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/types/core.py) — TensorFlow team, v2.22.0. Rank 1. Backs: `Symbol` and `Value`. [^core-py]
- [tensorflow/python/ops/variables.py at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/tensorflow/python/ops/variables.py) — TensorFlow team, v2.22.0. Rank 1. Backs: `tf.Variable` definition, fixed type and shape, assign methods, `shape` argument, `trainable` and its default, tracking by `tf.Module`. [^variables-py]

## Related
- [tf-function-tracing-and-autograph.md](tf-function-tracing-and-autograph.md) — how eager code becomes a graph.
- [gradient-tape.md](gradient-tape.md) — why trainable variables, not tensors, get gradients by default.
- [tf-function-rules-and-errors.md](tf-function-rules-and-errors.md) — every error message in one table.
- `tensorflow/data/` — feeding tensors from input pipelines.
- `floating-point/binary-formats.md` — the formats behind `float16`, `float32` and `float64`.
- `python/fundamentals/objects-names-and-types.md` — names, rebinding and mutability in Python, behind `x = x + 1`.
