---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/devices-and-performance
status: verified
applies-to: ["TensorFlow 2.22.0 (mixed-precision guide, last updated 2026-11-05; its code uses Keras 2 `tf.keras.mixed_precision` names)", "Keras 3.16.0 (`loss_scale_optimizer.py` and `trainer.py` at tag v3.16.0; keras.io API pages read 2026-12-16)", "OpenXLA TensorFlow page last updated 2025-01-11, its `tf.function` tutorial last updated 2026-07-28", "Lab: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16; every speed-up here comes from the documentation, not from the lab", "GPU lab: TensorFlow 2.22.0 with the and-cuda extra, Keras 3.16.0, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, NVIDIA GeForce GTX 1650 Ti (compute capability 7.5, no Tensor Cores), 2026-12-19; dtypes, loss scale and compilation only, no timing"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [tensorflow, keras, mixed-precision, float16, bfloat16, dtype-policy, loss-scaling, loss-scale-optimizer, xla, jit-compile]
derived-from: [tensorflow/devices-and-performance/devices-and-performance-deep-dive.md]
ranked-sources: true
---

# Mixed precision and XLA in TensorFlow and Keras 3

## Summary
**TL;DR:** A Keras dtype policy such as `"mixed_float16"` computes in float16 and keeps variables in float32 ✅[^k-policy]; with that policy, Keras 3.16 `compile` wraps the optimizer in a `LossScaleOptimizer` so that `fit` scales the loss, while a custom loop must use the wrapper itself ✅[^k-trainer-src][^mp]. Mixed precision speeds up only recent NVIDIA GPUs, Cloud TPUs and recent Intel CPUs ✅[^mp]. XLA (Accelerated Linear Algebra) compiles a TensorFlow function into fused kernels ✅[^xla]; with `jit_compile=True` the whole function must compile, and each new input shape, dtype or non-tensor argument costs a new compilation ✅[^xla][^hf-xla].
**Use this when:** you turn on `mixed_float16` or `mixed_bfloat16`, write a custom training loop under mixed precision, see a float16 model output or NaN (Not a Number) losses, port the TensorFlow guide's `get_scaled_loss` code to Keras 3, or decide whether to set `jit_compile`.
**Not this doc:** why float16 gradients underflow and how loss scaling works in any framework → `machine-learning/deep-learning/mixed-precision-and-memory-saving.md`; the float16 and bfloat16 formats → `floating-point/binary-formats.md`; every option and default in one table → `tensorflow/devices-and-performance/performance-options-reference.md`; `tf.function` tracing → `tensorflow/core/`.

## Problem
float32 everywhere leaves the 16-bit hardware of a modern GPU idle, and a float32 tensor takes twice the memory of a float16 one ✅[^mp]. Running everything in float16 is not safe either: float16 overflows above 65504 and underflows below about 6.0 × 10⁻⁸, and gradients can underflow to zero during the backward pass ✅[^mp]. The working middle ground has three rules that are easy to miss: variables stay float32, the model's output must be float32, and the loss must be scaled when float16 is used. The TensorFlow guide teaches that last rule with Keras 2 method names that the Keras 3.16 class does not define ✅[^mp][^k-lso-src]. XLA has the same shape of trap: it can speed a model up, but a function called with many different shapes pays the compilation again and again ✅[^hf-xla].

## Mental model
**Analogy for mixed precision:** an accountant who does the rough arithmetic on scratch paper (fast, 16-bit) but writes every balance into the ledger in full precision (32-bit variables). Loss scaling is weighing a feather together with a known heavy weight, then subtracting the weight: tiny gradients become big enough to register, and are scaled back before use.

**Analogy for XLA:** a cook who fetches the milk, the sugar and the bowl in one trip instead of three. Without XLA, `tf.reduce_sum(x + y * z)` launches three GPU kernels; XLA *fuses* them into one kernel that keeps `y*z` and `x+y*z` in GPU registers instead of writing them to memory ✅[^xla].

Terms:
- **Dtype policy:** a layer's computation dtype and variable dtype; every layer has one ✅[^k-policy]. Example: `mixed_float16` gives compute dtype float16, variable dtype float32 ✅[^mp].
- **Loss scale:** the factor the loss is multiplied by so intermediate float16 gradients do not underflow; the final gradients are divided by it ✅[^k-lso]. Example: the `LossScaleOptimizer` default `initial_scale=32768.0` ✅[^k-lso].
- **`jit_compile=True`:** explicit XLA compilation of one function ✅[^xla]; JIT (just-in-time) means the function is compiled when it is called ✅[^hf-xla].

**Artifact:** a Keras 3.16 model under mixed precision with a float32 output, and an XLA-compiled function.

```python
import keras, tensorflow as tf
from keras import layers

keras.config.set_dtype_policy("mixed_float16")      # Keras 3 name for the global policy
inputs = keras.Input((784,))
x = layers.Dense(4096, activation="relu")(inputs)   # float16 compute, float32 kernel
x = layers.Dense(10)(x)                             # logits, float16
outputs = layers.Activation("softmax", dtype="float32")(x)   # output forced to float32
model = keras.Model(inputs, outputs)
model.compile(optimizer="rmsprop", loss="sparse_categorical_crossentropy")
# compile wrapped the optimizer: auto_scale_loss=True and the policy is mixed_float16

@tf.function(jit_compile=True)                      # whole function compiled by XLA, or an error
def step(a, b):
    return tf.reduce_sum(a * b + a)
```

## How it works
**Mixed precision under `fit`, 4 actors:**
- **The dtype policy** — its job: set each layer's compute and variable dtype, via `keras.config.set_dtype_policy` or a layer's `dtype` argument.
- **Each layer** — its job: cast inputs and variables to its compute dtype, via its call.
- **`model.compile`** — its job: wrap the optimizer for loss scaling, via its `auto_scale_loss` argument.
- **`LossScaleOptimizer`** — its job: scale the loss, unscale the gradients and adjust the scale, via `scale_loss` and `apply`.

```
policy "mixed_float16" ──▶ layer call: inputs → float16, float32 variables → float16 copies
                                 │
compile(auto_scale_loss=True) ──▶ optimizer = LossScaleOptimizer(inner)
                                 │
train step:  loss ──▶ scale_loss(loss) = loss × scale ──▶ gradients (scaled)
                                 │
             apply(grads): all finite? ──yes──▶ grads ÷ scale ──▶ inner optimizer updates float32 variables
                                 │                               (scale × 2 after dynamic_growth_steps finite steps)
                                 └──no───▶ skip the step, scale × 0.5
```

1. **Policy: compute versus variables.** Every layer has a dtype policy, a layer's `dtype` argument overrides it, and a global policy can be set; the string `"mixed_float16"` or `"mixed_bfloat16"` makes the compute dtype float16 or bfloat16 and keeps variables in float32 ✅[^k-policy]. The Keras 3 call is `keras.config.set_dtype_policy("mixed_float16")` ✅[^k-policy]; the TensorFlow guide writes the global policy as `mixed_precision.set_global_policy('mixed_float16')` ✅[^mp] (the lab ran `keras.mixed_precision.set_global_policy` on Keras 3.16.0 ✅[^lab]).
2. **Layer: casts.** Each layer casts its floating-point inputs to its compute dtype, so a `mixed_float16` layer outputs float16; its float32 variables are cast to float16 when the layer is called, to avoid dtype mismatches ✅[^mp]. Passing `dtype='float32'` to a layer overrides its policy to float32 ✅[^mp].
3. **What stays float32.** Variables, for numeric stability ✅[^mp]. The model output: a softmax at the end of the model should be float32, and whatever the model ends in, the output should be float32 ✅[^mp]. Input processing that runs on the CPU, which runs float16 operations slower than float32 ✅[^mp]. Most other layers have sufficient precision under `mixed_float16` and `mixed_bfloat16` ✅[^mp].
4. **`compile`: the wrapper.** In Keras 3.16, if `auto_scale_loss` is `True` (the default) and the model's dtype policy is `"mixed_float16"`, `compile` wraps the optimizer in a `LossScaleOptimizer`, unless it already is one ✅[^k-trainer-src]. `mixed_bfloat16` does not meet that condition, and the TensorFlow guide says bfloat16 needs no loss scaling ✅[^mp].
5. **`LossScaleOptimizer`: the dynamic scale.** On a step with a nonfinite gradient the loss scale is halved and the step is skipped ✅[^k-lso]; after `dynamic_growth_steps` consecutive steps with finite gradients the scale is multiplied by 2 ✅[^k-lso-src]. Defaults: `initial_scale=32768.0`, `dynamic_growth_steps=2000` ✅[^k-lso].
6. **Custom loop: you call the wrapper.** A custom loop under `mixed_float16` must explicitly use loss scaling ✅[^mp]. In Keras 3.16 `scale_loss(loss)` multiplies the loss by the current scale, and `apply(grads, variables)` divides finite gradients by the scale before passing them to the inner optimizer ✅[^k-lso-src]. With the TensorFlow backend, `apply` raises `ValueError("apply() must be called in a replica context.")` in a cross-replica context ✅[^k-lso-src].
7. **When it helps.** Mixed precision runs on most hardware but speeds up only recent NVIDIA GPUs, Cloud TPUs and recent Intel CPUs ✅[^mp]. NVIDIA GPUs of compute capability 7.0 or higher gain most, because their Tensor Cores (special hardware units) accelerate float16 matrix multiplications and convolutions; older GPUs get no math speed-up, but memory and bandwidth savings can enable some ✅[^mp]. Intel CPUs from the 4th Gen Xeon (Sapphire Rapids) gain most, from bfloat16 through AMX (Advanced Matrix Extensions) instructions, which requires TensorFlow 2.12 or later; for TPUs (Tensor Processing Units) and CPUs the guide says to use `mixed_bfloat16` instead ✅[^mp]. Very small toy models typically do not benefit, because TensorFlow runtime overhead dominates ✅[^mp]. Tensor Cores require certain tensor dimensions to be a multiple of 8 ✅[^mp]. Compute capability 7.0 or higher does not by itself mean Tensor Cores: NVIDIA lists the GeForce GTX 1650 Ti at compute capability 7.5 ✅[^nv-cc], and its comparison table shows no Tensor Cores for the GTX 16 Series ✅[^nv-compare]. The GPU lab of 2026-12-19 ran on that card, so it checked dtypes and the loss scale on a GPU, never speed ✅[^gpulab].
8. **XLA: what it changes.** Without XLA the TensorFlow executor runs each operation individually with a precompiled GPU kernel; XLA compiles the graph into kernels generated for the given model, and fusion is its most important optimization because memory bandwidth is typically the scarcest resource on accelerators ✅[^xla].
9. **XLA: explicit compilation.** `tf.function(jit_compile=True)` has must-compile semantics: the entire function compiles with XLA, or `errors.InvalidArgumentError` is raised; functions whose tensor dimensions cannot be inferred without running them, such as one returning `tf.unique(x)`, do not compile ✅[^xla] (for a lab result on TensorFlow 2.22.0, see Edge cases); a function is compiled if at least one function in its call stack has `jit_compile=True` ✅[^xla]. A Keras model takes `jit_compile=True` in `model.compile` ✅[^xla].
10. **XLA: the compile cache.** The compiled binary is reused for calls with the same tensor shapes and dtypes and the same non-tensor arguments; a different shape, dtype or non-tensor argument triggers a new, costly compilation ✅[^hf-xla].
11. **Keras `jit_compile="auto"`.** The 3.16 default resolves, with the TensorFlow backend, to no XLA when `run_eagerly=True`, on CPU-only machines and whenever a `tf.distribute` strategy is in use, and otherwise to XLA if the model supports it ✅[^k-trainer-src].
12. **XLA: auto-clustering.** Without code changes, `TF_XLA_FLAGS=--tf_xla_auto_jit=2` lets XLA find and compile clusters inside TensorFlow functions on GPU; on CPU it also needs `--tf_xla_cpu_global_jit`; in TF2 only code inside `tf.function` is clustered, and auto-clustering on CPU and multi-GPU is experimental ✅[^xla].

## Worked example
One run of the lab script `probe_devices.py`, probes p34 and p35: TensorFlow 2.22.0, Keras 3.16.0, CPU only. The script set the policy with `keras.mixed_precision.set_global_policy("mixed_float16")`, a name Keras 3.16.0 accepted in this run ✅[^lab].

```python
keras.mixed_precision.set_global_policy("mixed_float16")
d = layers.Dense(4)
out = d(np.ones((2, 3), "float32"))                     # float32 input
inp = keras.Input((3,)); h = layers.Dense(4)(inp)
o16 = layers.Activation("softmax")(h)
o32 = layers.Activation("softmax", dtype="float32")(h)
m = keras.Model(inp, o32); m.compile(optimizer="sgd", loss="sparse_categorical_crossentropy")

@tf.function(jit_compile=True)
def xla(a, b):
    return tf.reduce_sum(a * b + a)
xla(tf.ones([4]), tf.ones([4]))
```

| Probe | Printed | What it shows |
|---|---|---|
| p34 layer | `policy: mixed_float16 \| Dense output dtype: <dtype: 'float16'> \| kernel dtype: float32 \| layer.compute_dtype: float16 \| variable_dtype: float32` | A float32 input came out float16; the kernel stayed float32 |
| p34 output | `softmax output dtype by default: float16 \| with dtype='float32': float32` | The final softmax is float16 unless it is given `dtype='float32'` |
| p34 compile | `optimizer after compile under mixed_float16: LossScaleOptimizer \| inner: SGD` | `compile` wrapped the `"sgd"` optimizer, as the 3.16 source says it does |
| p34 float16 range | `max = 65504.0 \| tiny = 6.103515625e-05 \| float16(1e-8) = 0.0 \| float16(70000) = inf` | NumPy's float16 limits: 1e-8 became 0 and 70000 became infinity; the cast also printed `RuntimeWarning: overflow encountered in cast` on standard error ✅[^lab-err] |
| p35 | `no error -> 8.0` | `jit_compile=True` compiled and ran on this CPU build: sum of `1·1 + 1` over 4 elements is 8.0 |

Both lab results are about dtypes and compilation, not speed: the guide itself says `mixed_float16` on any x86 CPU runs significantly slower ✅[^mp], and Keras's `"auto"` setting would not use XLA on this CPU-only machine ✅[^k-trainer-src]. For speed on supported hardware, the guide's own notebook (its `nvidia-smi -L` listed four Tesla T4 GPUs) trained its `mixed_float16` model with `fit(batch_size=8192)` for 5 epochs: 130 ms/step in epoch 1, 68–69 ms/step afterwards, test accuracy 0.914 ✅[^mp]. The OpenXLA tutorial trained one `Dense(10)` layer on MNIST in batches of 100 for 1000 steps inside `@tf.function(jit_compile=True)`, logged `Compiled cluster using XLA!` and reached accuracy 0.8789, without a timing ✅[^xla-jit].

**On a GPU (GPU lab, 2026-12-19).** The scripts `gpu_mixed_precision.py` and `gpu_xla.py` ran once each with TensorFlow 2.22.0 and Keras 3.16.0 in WSL2 on a GeForce GTX 1650 Ti. This time the policy was set with `keras.config.set_dtype_policy("mixed_float16")`, the Keras 3 name; the model was `Dense(256, relu)`, `Dense(10)` and `Activation("softmax", dtype="float32")`, compiled with `"rmsprop"` and fitted for 2 epochs of 8 steps on random data ✅[^gpulab]:

| Probe | Printed | What it shows |
|---|---|---|
| g65 compile | `optimizer: LossScaleOptimizer \| inner: RMSprop` | The same wrapping as on the CPU |
| g65 layer | `Dense compute dtype: float16 \| kernel dtype: float32 \| kernel on: /job:localhost/replica:0/task:0/device:GPU:0` | The float32 kernel lives on the GPU; the computation is float16 |
| g65 outputs | `Dense output dtype: <dtype: 'float16'> \| model output dtype: <dtype: 'float32'>` | The `dtype="float32"` softmax gave a float32 model output |
| g65 scale | `initial_scale before fit: 32768.0 \| built: False`, then `loss scale after 16 steps: 32768.0 \| iterations: 16` | The default scale; no step overflowed, so it was never halved, and 16 steps are fewer than the 2000 that doubling needs |
| g64 | `jit_compile=True result: 8.0 \| on: .../device:GPU:0 \| traces: 1`; `same shape again \| traces: 1`; `new shape [8] \| traces: 2` | The same function as p35, now on the GPU: one trace per input shape |
| g64 HLO | `HloModule a_inference_step_15__.2, entry_computation_layout={(f32[4]{0}, f32[4]{0})->f32[]}`; `HLO has a fusion after optimization: True` | `experimental_get_compiler_ir(...)(stage="hlo")` shows the compiled module; the optimized one contains a fused kernel |

Standard error logged `XLA service ... initialized for platform CUDA` and `Compiled cluster using XLA!` ✅[^gpulab]. Before `fit` the script printed the optimizer's `initial_scale` with `built: False`, and after `fit` the current scale ✅[^gpulab]. No line is a timing, because the card has no Tensor Cores (step 7 of How it works).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `Dense(10, activation='softmax')` as the last layer under `mixed_float16` | The output is float16; the guide marks it INCORRECT ✅[^mp] | If the tensor from the final softmax to the loss is float16 or bfloat16, numeric issues may occur; a float16 softmax in the middle of a model is fine ✅[^mp]. Fix: `Dense` logits plus `Activation('softmax', dtype='float32')`, or `Activation('linear', dtype='float32')` for other outputs ✅[^mp] |
| Guide code `optimizer.get_scaled_loss` / `get_unscaled_gradients` on Keras 3.16 | The 3.16 `LossScaleOptimizer` defines `scale_loss`, not `get_scaled_loss`, and its `apply` unscales the gradients itself ✅[^k-lso-src] | The guide uses Keras 2 names ✅[^mp]; since TensorFlow 2.16, `tf.keras` is Keras 3 unless `tf_keras` is installed and `TF_USE_LEGACY_KERAS=1` is set before any `import tensorflow` ✅[^k-migrate] |
| `LossScaleOptimizer(..., dynamic=False)` | `ValueError` ✅[^k-lso-src] | For a fixed scale, set `loss_scale_factor` on the inner optimizer ✅[^k-lso-src] |
| First steps of training | The `LossScaleOptimizer` will likely skip the first few steps; the guide says this does not affect training quality ✅[^mp]. In the GPU lab's small `Dense` model the scale stayed 32768.0 through all 16 `fit` steps, so none was skipped for overflow ✅[^gpulab] | The loss scale starts high so that the right scale is found quickly ✅[^mp] |
| `mixed_float16` on a CPU | Runs, but `mixed_float16` on all x86 CPUs and `mixed_bfloat16` on CPUs without AMX run significantly slower ✅[^mp] | No 16-bit speed-up on that hardware ✅[^mp] |
| GPU of compute capability 6.0 (P100) | Not expected to show a significant speed-up ✅[^mp] | No Tensor Cores ✅[^mp] |
| GPU of compute capability 8.0 or more, toy model | Likely no gain over float32 ✅[^mp] | TensorFloat-32 already uses lower-precision math in certain float32 operations such as `tf.linalg.matmul`; real-world models still typically gain from memory bandwidth savings ✅[^mp] |
| `mixed_float16` on TensorFlow 2.1 with an RTX 2080 Ti | One user saw training almost 10 times slower and NaN losses ✅[^gh-37130] | A TensorFlow contributor reproduced the slowness on 2.1 but not on 2.2rc0 ✅[^gh-37130]; a report about an old version, not current behaviour |
| `jit_compile=True` with a function using `tf.unique` | OpenXLA's page (last updated 2025-01-11, no TensorFlow version named) says XLA can not currently compile such functions, and must-compile semantics turn that into `errors.InvalidArgumentError`, not a silent fallback ✅[^xla]. On TensorFlow 2.22.0, the lab ran the page's function body, `return tf.unique(x)`, with `jit_compile=True` added: it compiled and returned `y=[1, 2]`, `idx=[0, 0, 1]` for `[1, 1, 2]`, in the GPU run and in the CPU-only run (`CUDA_VISIBLE_DEVICES=`) ✅[^gpulab] | The page's reason: dimensions cannot be inferred without running the function ✅[^xla]. The lab's HLO (the compiler's intermediate program) gave the output the bounded shape `s32[<=3]`, an upper bound in place of an unknown length ✅[^gpulab]. One run on one version: the page's example may be out of date (inference, unconfirmed), so test the operation on your version |
| `mixed_float16` on a GPU of compute capability 7.5 without Tensor Cores (GeForce GTX 16 Series, such as the GTX 1650 Ti) | Runs: in the GPU lab a `Dense` layer computed in float16 with a float32 kernel on `GPU:0` ✅[^gpulab] | No Tensor Cores (step 7 of How it works), so the guide's Tensor Core speed-up does not apply; the lab took no timing. For older GPUs the guide allows only memory and bandwidth savings ✅[^mp]; it means GPUs below compute capability 7.0, so applying that to a 7.5 card without Tensor Cores is an inference |
| `compile(jit_compile=True)` with `run_eagerly=True`, or with a multi-replica `tf.distribute` strategy other than `TPUStrategy` | Turned off with a warning ✅[^k-trainer-src] | The custom-loop path differs: OpenXLA says XLA:GPU works with `MirroredStrategy` or `MultiWorkerMirroredStrategy` by annotating the step function with `jit_compile=True` ✅[^xla] |
| Model with a layer that lacks XLA support, op determinism enabled, or TensorFlow with a GPU on Apple-silicon macOS | Keras 3.16 treats the model as not supporting XLA ✅[^k-trainer-src] | `model_supports_jit` checks each case ✅[^k-trainer-src] |
| `Detected unsupported operations when trying to compile graph ... on XLA_GPU_JIT` | Training fails on GPU ✅[^k-migrate] | Set `jit_compile=False` in `compile` or on the model ✅[^k-migrate]. The migration guide says `jit_compile` is True by default on GPU in Keras 3 ✅[^k-migrate]; the 3.16 source's default is `"auto"` (step 11) |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `mixed_float16` | The guide says the API can improve performance by more than 3 times on modern GPUs ✅[^mp] (not measured in the labs; see step 7 of How it works); float16 tensors take half the memory, which for many real-world models allows double the batch size ✅[^mp] | Needs loss scaling and a float32 output ✅[^mp]; slower on x86 CPUs ✅[^mp] |
| `mixed_bfloat16` | The policy for TPUs and CPUs ✅[^mp]; no loss scaling ✅[^mp] | Speed-up only on hardware with bfloat16 support, such as Cloud TPUs or Intel CPUs with AMX ✅[^mp] |
| `float32` | The default; no loss scaling or output override needed | No 16-bit speed-up; the guide measures mixed precision by switching back to `float32` and comparing time per step ✅[^mp] |
| `jit_compile=True` | Fused kernels; in Hugging Face's test on "a 3090", a GPT-2 next-token function took 48.8 ms eagerly and 1.6 ms on its second XLA call ✅[^hf-xla] | The first XLA call took 3951.0 ms; a new shape, dtype or non-tensor argument cost 24.9–27.1 ms on a tiny function ✅[^hf-xla]; must compile or raise ✅[^xla] |
| `jit_compile="auto"` (Keras 3.16 default) | XLA only where the model supports it and no strategy is active ✅[^k-trainer-src] | No XLA on CPU-only machines or under `tf.distribute` ✅[^k-trainer-src] |
| Padding inputs to a few lengths (`pad_to_multiple_of`) | Limits the number of shapes, so XLA compiles fewer times ✅[^hf-xla] | Wasted compute on padding |

## Takeaways
- Under `mixed_float16`, end every model in a float32 layer: `Activation('softmax', dtype='float32')` or `Activation('linear', dtype='float32')`. [rule-candidate]
- In a Keras 3 custom loop, use `LossScaleOptimizer.scale_loss` and `apply`; do not port the guide's `get_scaled_loss` and `get_unscaled_gradients`. [rule-candidate]
- Check the hardware before turning on mixed precision, and compare time per step against `float32`.
- Keep input shapes few under XLA; pad to fixed lengths when inputs vary.
- Leave Keras `jit_compile` on `"auto"` unless a measurement says otherwise; set it to `False` when XLA rejects an operation.

## Verification status
- Verified: 104 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/tensorflow/lab-2026-12-16/out-devices.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_devices.py` (which set the policy with `keras.mixed_precision.set_global_policy`); p34 the `mixed_float16` dtypes, the float16 softmax output, `LossScaleOptimizer` after `compile`, float16 limits; p35 `jit_compile=True` on CPU. [^lab]
- `research/tensorflow/lab-2026-12-16/err-devices.txt` — standard error of the same run: the `RuntimeWarning: overflow encountered in cast` from the float16 cast. [^lab-err]
- `research/tensorflow/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19: TensorFlow 2.22.0 with the `and-cuda` extra, Keras 3.16.0, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, NVIDIA GeForce GTX 1650 Ti; one run each of `gpu_mixed_precision.py` (g65: `mixed_float16` dtypes on the GPU, `LossScaleOptimizer`, the loss scale through `fit`, no timing) and `gpu_xla.py` (g64: `jit_compile=True` on the GPU, traces per shape, HLO and fusion, the OpenXLA `tf.unique` example compiling on the GPU and on the CPU). [^gpulab]
- `tensorflow/devices-and-performance/devices-and-performance-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Mixed precision](https://www.tensorflow.org/guide/mixed_precision) — TensorFlow guide, 2026 (last updated 2026-11-05). Rank 1. Backs: casts, what stays float32, float16 range, loss scaling in `fit` and custom loops (Keras 2 names), hardware, skipped steps, batch size, the T4 run. [^mp]
- [Mixed precision policy API](https://keras.io/api/mixed_precision/policy/) — Keras, 2026 (source link at tag v3.16.0). Rank 1. Backs: dtype policy, `keras.config.set_dtype_policy`. [^k-policy]
- [Loss Scale Optimizer](https://keras.io/api/optimizers/loss_scale_optimizer/) — Keras, 2026. Rank 1. Backs: what loss scaling does, halving and skipping, the signature and defaults. [^k-lso]
- [keras/src/optimizers/loss_scale_optimizer.py at v3.16.0](https://github.com/keras-team/keras/blob/v3.16.0/keras/src/optimizers/loss_scale_optimizer.py) — Keras team, tag v3.16.0. Rank 1. Backs: `scale_loss`, `apply` unscaling, doubling, `dynamic=False`, the replica-context `ValueError`. [^k-lso-src]
- [keras/src/trainers/trainer.py at v3.16.0](https://github.com/keras-team/keras/blob/v3.16.0/keras/src/trainers/trainer.py) — Keras team, tag v3.16.0. Rank 1. Backs: `auto_scale_loss`, `jit_compile="auto"` resolution, the warnings, `model_supports_jit`. [^k-trainer-src]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras, 2026. Rank 1. Backs: `tf.keras` is Keras 3 from TensorFlow 2.16, `TF_USE_LEGACY_KERAS`, the `XLA_GPU_JIT` error and fix, its `jit_compile` default statement. [^k-migrate]
- [XLA: Optimizing Compiler for Machine Learning](https://openxla.org/xla/tf2xla) — OpenXLA Project, 2025 (last updated 2025-01-11). Rank 1. Backs: fusion, must-compile semantics, nesting, Keras `compile`, strategies, auto-clustering. [^xla]
- [Use XLA with tf.function](https://openxla.org/xla/tf2xla/tutorials/jit_compile) — OpenXLA Project, 2026. Rank 1. Backs: the MNIST run. [^xla-jit]
- [CUDA GPU Compute Capability](https://developer.nvidia.com/cuda-gpus) — NVIDIA Developer, 2026. Rank 1. Backs: the GeForce GTX 1650 Ti is in the compute capability 7.5 row. [^nv-cc]
- [Compare Current and Previous GeForce Series of Graphics Cards](https://www.nvidia.com/en-us/geforce/graphics-cards/compare/) — NVIDIA, 2026. Rank 1. Backs: the GTX 16 Series has no Tensor Cores ("-" in the "Tensor Cores (AI)" row), the RTX 20 Series has second-generation ones. [^nv-compare]
- [Faster Text Generation with TensorFlow and XLA](https://huggingface.co/blog/tf-xla-generate) — Hugging Face blog, 2022. Rank 4. Backs: the compile cache, the GPT-2 and `max_plus_constant` timings, padding. [^hf-xla]
- [Half precision training very slow and returning nan loss (issue #37130)](https://github.com/tensorflow/tensorflow/issues/37130) — GitHub issue, tensorflow/tensorflow, 2020. Rank 6. Backs: Edge cases, the TensorFlow 2.1 report. [^gh-37130]

## Related
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — loss scaling and 16-bit training in general.
- `floating-point/binary-formats.md` — binary16 (float16) and bfloat16: range, precision, normal and subnormal numbers.
- `tensorflow/devices-and-performance/performance-options-reference.md` — policies, `LossScaleOptimizer` and `jit_compile` settings in tables.
- `tensorflow/devices-and-performance/distribution-strategies.md` — the replica context that `LossScaleOptimizer.apply` needs.
- `tensorflow/core/` — `tf.function` and tracing, which XLA builds on.
