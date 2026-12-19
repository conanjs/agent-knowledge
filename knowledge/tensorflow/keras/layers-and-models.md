---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/keras
status: verified
applies-to: ["TensorFlow 2.22.0 with Keras 3 (keras >= 3.12.0)", "keras.io guides and API pages, tensorflow.org v2.22.0 API pages, read 2026-12-16", "Lab: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, keras, keras-3, layer, model, build, call, weights, sequential, functional-api, subclassing, training-argument, dropout, batch-normalization]
derived-from: [tensorflow/keras/keras-deep-dive.md]
ranked-sources: true
---

# Keras layers and models: weights, `call` and the `training` argument

## Summary
**TL;DR:** A Keras layer is a callable object with a computation (`call()`) and a state (weight variables), and weights that depend on the input shape are created in `build()`, which the first call runs ✅[^tflayer]. Keras offers three ways to build a model: Sequential, functional and subclassed ✅[^kmodels]; in the lab they differed in *when* the weights existed: a functional model had its 49 parameters as soon as it was built, while a Sequential model without an `Input` and a subclassed model had 0 weights until their first call ✅[^lab]. Layers such as `BatchNormalization` and `Dropout` behave differently in training and in inference, which the `training` argument of `call()` selects ✅[^ksub].
**Use this when:** you choose between Sequential, functional and subclassed models; `model.weights` is empty or `count_params()` fails right after building; you write a custom layer; dropout or batch normalization acts differently than expected outside `fit()`.
**Not this doc:** `compile()`, `fit()`, `train_step` and custom loops → `tensorflow/keras/training-with-fit-and-custom-loops.md`; saving and reloading, including subclassed models → `tensorflow/keras/saving-and-loading-keras-models.md`; which Keras ships with TensorFlow 2.22 → `tensorflow/keras/keras-3-and-tensorflow.md`; why dropout and batch normalization have two modes → `machine-learning/deep-learning/normalization-and-dropout.md`.

## Problem
Three surprises come from the same two facts. Code that reads `model.weights` or calls `model.count_params()` right after building a model finds nothing there, because the weights do not exist yet. A validation loop written by hand quietly applies dropout, or shifts the statistics batch normalization uses at inference, because it called the model in the wrong mode. A custom layer that should behave like dropout does nothing during `fit()`, because its `call()` never looked at the mode. The two facts: Keras creates many weights lazily, on the first call; and some layers have a training mode and an inference mode.

## Mental model
**Analogy:** a layer is a tailor's pattern that is cut only when the first customer arrives. `Dense(8)` knows it will produce 8 outputs, but not how many inputs it will get, so it cannot cut its kernel (the weight matrix) until it sees the first input's shape. The `training` argument is a two-position switch on some machines in the line: "rehearsal" (dropout drops values, batch normalization uses the current batch and updates its running averages) and "performance" (dropout passes values through, batch normalization uses the stored averages).

Two terms the analogy stands for:
- **Weight:** a variable a layer holds and training changes. Example: `Dense(8)` on 4 inputs holds a kernel of shape `(4, 8)` and a bias of shape `(8,)`.
- **Building:** creating the weights once the input shape is known. Example: the first call of a `Dense(8)` layer on a `(1, 4)` batch creates its `(4, 8)` kernel.

**Artifact:** a custom layer that shows both facts. The weight is created in `build()`, which Keras runs on the first call, and `call()` accepts the reserved `training` argument.

```python
import keras
from keras import layers

class Scale(layers.Layer):
    def build(self, input_shape):                     # run once, by the first call
        self.w = self.add_weight(shape=(input_shape[-1],), initializer="ones")

    def call(self, inputs, training=None):            # the forward pass
        if training:                                  # rehearsal only: add noise
            inputs = inputs + keras.random.normal(keras.ops.shape(inputs), stddev=0.1)
        return inputs * self.w

layer = Scale()                     # no weights yet: the input width is unknown
y = layer(keras.ops.ones((2, 3)))   # build() runs here with input_shape (2, 3)
```

## How it works
1. **A layer is computation plus state.** A layer is a callable object that takes one or more tensors and outputs one or more tensors; its computation is defined in `call()`, and it holds a state made of weight variables ✅[^tflayer].
2. **Where the weights come from.** State can be created in `__init__()`, for instance with `self.add_weight()`, or in the optional `build()` method, which the first `__call__()` invokes with the input shapes, which may not have been known when the layer was created ✅[^tflayer]. `__call__()` builds the layer automatically, by calling `build()`, if it has not been built yet ✅[^tflayer].
3. **Layers nest.** Assigning a layer instance as an attribute of another layer makes the outer layer track the weights the inner layer creates; nested layers should be instantiated in `__init__()` or `build()` ✅[^tflayer].
4. **Two reserved `call()` arguments.** A layer may use `training` (a boolean: training mode or inference mode) and `mask` (a boolean tensor of masked timesteps, used for example in RNN layers) ✅[^tflayer]. RNN is a recurrent neural network, a layer that reads a sequence one step at a time.
5. **A model is a layer with loops.** The `Model` class has the same API as `Layer`, plus the built-in training, evaluation and prediction loops (`fit()`, `evaluate()`, `predict()`), the list of its inner layers in `model.layers`, and the saving APIs (`save()`, `save_weights()`) ✅[^ksub].
6. **Three ways to build a model.** Keras names them ✅[^kmodels]:

   | Way | What it is | When Keras suggests it |
   |---|---|---|
   | Sequential | A simple list of layers | Limited to single-input, single-output stacks ✅[^kmodels] |
   | Functional API | A graph of layer calls on `keras.Input` tensors | Arbitrary architectures; "for most people and most use cases" ✅[^kmodels] |
   | Model subclassing | A `keras.Model` subclass whose `call()` you write | Complex, out-of-the-box research use cases ✅[^kmodels] |

7. **Functional models check shapes while you build them.** The input specification (shape and dtype) is created in advance with `Input`; every layer call checks that the specification it receives matches its assumptions and raises an error if not, so this debugging happens during model construction, not at execution time ✅[^kfunc]. In the lab run, a functional model reported `built = True` and 49 parameters before it was ever called ✅[^lab].
8. **A subclassed model's layers get their weights on the first call.** In the Functional API guide's comparison, the subclassed `MLP` creates its two `Dense` layers in `__init__()`, and the guide's code comment says that model does not have a state until it is called at least once; the guide calls `mlp(ops.zeros((1, 32)))` to create it ✅[^kfunc]. That follows from step 2 for layers whose weights are built from the input shape; a layer that creates its weights in `__init__()` with `add_weight()` has them from construction ✅[^tflayer].
9. **The `training` argument switches modes.** Layers such as `BatchNormalization` and `Dropout` behave differently in training and in inference, and exposing a boolean `training` argument in `call()` is what lets `fit()` and the other built-in loops use such a layer correctly ✅[^ksub].
10. **`BatchNormalization` in each mode.** In training (`fit()`, or a call with `training=True`) it normalizes with the mean and standard deviation of the current batch, `gamma * (batch - mean(batch)) / sqrt(var(batch) + epsilon) + beta`; in inference (`evaluate()`, `predict()`, or `training=False`, which is the default) it uses `self.moving_mean` and `self.moving_var` in place of the batch statistics ✅[^tfbn]. `moving_mean` and `moving_var` are non-trainable variables updated each time the layer is called in training mode, as `moving_mean * momentum + mean(batch) * (1 - momentum)` and the same for the variance ✅[^tfbn]; the constructor defaults are `momentum=0.99` and `epsilon=0.001` ✅[^tfbn].

## Worked example
One run of the lab script `probe_keras.py` (TensorFlow 2.22.0, Keras 3.16.0, CPU only). The input `x` is a NumPy array of shape `(64, 4)`.

**When the weights appear (p11).** The same two-layer network, `Dense(8, activation="relu")` then `Dense(1, activation="sigmoid")`, built three ways:

```python
seq = keras.Sequential([layers.Dense(8, activation="relu"), layers.Dense(1, activation="sigmoid")])
seq(x[:1])                                   # first call, on a (1, 4) batch

inp = keras.Input(shape=(4,))
fn = keras.Model(inp, layers.Dense(1, activation="sigmoid")(layers.Dense(8, activation="relu")(inp)))

class Sub(keras.Model):                      # layers created in __init__()
    def __init__(self, units=8, **kw):
        super().__init__(**kw)
        self.d1 = layers.Dense(units, activation="relu")
        self.d2 = layers.Dense(1, activation="sigmoid")
    def call(self, x, training=False):
        return self.d2(self.d1(x))
sub = Sub(); sub(x[:1])
```

| Model | Before the first call | After the first call |
|---|---|---|
| Sequential, no `Input` | `built = False`, `weights = 0` | `built = True`, `weights = 4`, `params = 49` |
| Functional, `Input(shape=(4,))` | `built = True`, `params = 49` | (not called) |
| Subclassed | `weights = 0` | `params = 49` |

The lab printed these values ✅[^lab]. The 49 parameters are the four weight tensors: a `(4, 8)` kernel and 8 biases, then an `(8, 1)` kernel and 1 bias, so 32 + 8 + 8 + 1 = 49.

**The two modes (p15).** A `Dropout(0.5)` layer called three times on a row of eight ones, then a fresh `BatchNormalization()` layer called on the batch `[[1.0], [3.0]]`, first in training mode, then in inference mode ✅[^lab]:

| Call | Printed |
|---|---|
| `Dropout(0.5)`, `training=False` | `[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0]` |
| `Dropout(0.5)`, `training=True` | `[2.0, 2.0, 0.0, 2.0, 0.0, 2.0, 0.0, 0.0]` |
| `Dropout(0.5)`, no `training` argument | `[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0]` |
| `BatchNormalization`, `training=True` | `[-1.0, 1.0]`; `moving_mean` afterwards `[0.02]` (printed `0.019999999552965164`) |
| `BatchNormalization`, `training=False` | `[0.9800000190734863, 2.9790000915527344]` (the script rounds to 3 decimals, so `[0.98, 2.979]` as floats) |

The batch-normalization numbers follow from the formulas in How it works, step 10. The batch `[1, 3]` has mean 2 and variance 1, so training mode gives `(1 - 2) / sqrt(1.001) ≈ -1.0` and `(3 - 2) / sqrt(1.001) ≈ 1.0`. The same call moved `moving_mean` from its initial 0 to `0 × 0.99 + 2 × 0.01 = 0.02`, and `moving_var` from 1 to `1 × 0.99 + 1 × 0.01 = 1.0`. Inference mode then gives `(1 - 0.02) / sqrt(1.001) ≈ 0.98` and `(3 - 0.02) / sqrt(1.001) ≈ 2.979`. The kept dropout values are `2.0` because dropout scales the survivors by `1 / (1 - rate)`; `machine-learning/deep-learning/normalization-and-dropout.md` explains why.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Built-in `Dropout` called directly with no `training` argument | In the lab run, the output equalled the input, the same as `training=False` ✅[^lab] | An observation of Keras 3.16.0. For `BatchNormalization` the API page states that `training=False` is the default ✅[^tfbn]; no saved page states it for `Dropout` |
| Custom layer written like the guide's `CustomDropout`, called with `training` unset | No dropout: that layer applies dropout only when `training` is truthy and otherwise returns its inputs ✅[^ksub] | `None` is falsy; `fit()` passes the mode in, a direct call does not |
| Validation pass run with `training=True` | `BatchNormalization` updates its moving statistics on every training-mode call ✅[^tfbn], so later inference uses statistics shifted by the validation data; in the lab, one training-mode call moved `moving_mean` from 0 to 0.02 ✅[^lab] | Call `model(x, training=False)` for validation |
| `layer.trainable = False` on `BatchNormalization` | The layer then also runs in inference mode, unlike other layers, where a frozen state and inference mode are two separate ideas ✅[^tfbn] | A special case of that layer; a change of `trainable` after `compile()` takes effect only when `compile()` is called again ✅[^tfbn] |
| A `tf.Variable` set as an attribute of a Keras 3 layer | It is not tracked, and the model warns that it does not have any trainable weights ✅[^kmig] | Use `self.add_weight()` or `keras.Variable` ✅[^kmig] |
| Python `if` on a tensor inside `call()` | Can raise `OperatorNotAllowedInGraphError` when the layer runs in a graph, as under `predict()` ✅[^kmig] | Keras 3 does not enable TF autograph on `call()`; use cond ops or decorate `call()` with `@tf.function` ✅[^kmig] |
| `model.weights` or `count_params()` read on a subclassed model before its first call | In the lab, `len(sub.weights)` was 0 before the call and `count_params()` was 49 after it ✅[^lab] | The guide creates the state with one call on zeros ✅[^kfunc]; or build a functional model on `keras.Input` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Sequential | A plain list of layers ✅[^kmodels] | Single input and single output only ✅[^kmodels]; without an `Input`, no weights until the first call (lab) ✅[^lab] |
| Functional | Shape errors at construction ✅[^kfunc]; a data structure that can be saved and recreated without the original code, plotted, and inspected node by node ✅[^kfunc] | Does not support dynamic architectures ✅[^kfunc] |
| Subclassing | Flexibility for models that are not directed acyclic graphs of layers, such as a Tree-RNN ✅[^kfunc] | Python bytecode, not a data structure: serializing it needs `get_config()` and `from_config()` at the model level ✅[^kfunc]; weights built from shapes appear only after the first call (lab) ✅[^lab] |

## Takeaways
- Prefer the functional API on `keras.Input`: shapes are checked while building and the weights exist before training. [rule-candidate]
- In any custom `call()` whose behaviour differs between training and inference, accept `training=None` and branch on it. [rule-candidate]
- Call the model with `training=False` in hand-written validation and inference code; never with `training=True`. [rule-candidate]
- Create weights with `add_weight()` or `keras.Variable`, never as `tf.Variable` attributes. [rule-candidate]
- On a subclassed model, call it once on a dummy batch before reading its weights.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-keras.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_keras.py`; p11 when Sequential, functional and subclassed models get their weights, p15 `Dropout` and `BatchNormalization` with and without `training`. [^lab]
- `tensorflow/keras/keras-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [tf.keras.Layer | TensorFlow v2.22.0](https://www.tensorflow.org/api_docs/python/tf/keras/Layer?hl=en) — Google (tensorflow.org), 2026. Rank 1. Backs: the layer contract, where weights are created, `build`, nesting, the reserved `call()` arguments. [^tflayer]
- [Models API](https://keras.io/api/models/) — Keras team (keras.io), 2026. Rank 1. Backs: the three ways to create models. [^kmodels]
- [The Functional API](https://keras.io/guides/functional_api/) — Keras team (keras.io), 2023. Rank 1. Backs: construction-time checks, the subclassed `MLP` state comment, functional versus subclassed strengths and weaknesses. [^kfunc]
- [Making new layers and models via subclassing](https://keras.io/guides/making_new_layers_and_models_via_subclassing/) — Keras team (keras.io), 2023. Rank 1. Backs: `Model` versus `Layer`, the `training` argument, `CustomDropout`. [^ksub]
- [tf.keras.layers.BatchNormalization | TensorFlow v2.22.0](https://www.tensorflow.org/api_docs/python/tf/keras/layers/BatchNormalization) — Google (tensorflow.org), 2026. Rank 1. Backs: training versus inference formulas, moving statistics, defaults, `trainable = False`. [^tfbn]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras team (keras.io), 2023. Rank 1. Backs: untracked `tf.Variable` attributes, no autograph in `call()`. [^kmig]

## Related
- `tensorflow/keras/training-with-fit-and-custom-loops.md` — how `fit()` and a custom loop pass `training`.
- `tensorflow/keras/saving-and-loading-keras-models.md` — why a subclassed model needs `get_config()` to reload.
- `tensorflow/keras/keras-3-and-tensorflow.md` — Keras 3 in TensorFlow 2.22 and the Keras 2 to 3 changes.
- `tensorflow/core/` — `tf.Variable`, `tf.function` and autograph.
- `tensorflow/lab-setup.md` — how to repeat the lab run quoted here.
- `machine-learning/deep-learning/normalization-and-dropout.md` — why dropout and batch normalization have two modes.
- `machine-learning/deep-learning/neural-networks-and-backpropagation.md` — layers, weights and the forward pass in general.
