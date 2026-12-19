---
schema: knowledge-doc/v1
type: how-to
topic: pytorch/devices-and-speed
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15, source at tag v2.15.0)", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64", "GPU lab: PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, NVIDIA GeForce GTX 1650 Ti (compute capability 7.5, no Tensor Cores), 2026-12-19"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, amp, automatic-mixed-precision, autocast, gradscaler, float16, bfloat16, gradient-clipping, gradient-accumulation, unscale, troubleshooting]
derived-from: [pytorch/devices-and-speed/devices-and-speed-deep-dive.md]
ranked-sources: true
---

# Using automatic mixed precision in a PyTorch training step

## Summary
**TL;DR:** Automatic mixed precision (AMP) training with float16 ordinarily uses `torch.autocast` and `torch.amp.GradScaler` together ✅[^amp]. Wrap only the forward pass and the loss in `autocast`, call `scaler.scale(loss).backward()` outside it, then `scaler.step(optimizer)` and `scaler.update()` ✅[^amp-ex]. To clip gradients, call `scaler.unscale_(optimizer)` first; with gradient accumulation, unscale, step and update only once per effective batch ✅[^amp-ex].
**Use this when:** you add mixed precision to a training loop on a CUDA device, add gradient clipping or accumulation to a loop that already uses a `GradScaler`, or an AMP loop raises an error, skips steps or produces NaN (not-a-number) values.
**Not this doc:** why mixed precision and loss scaling work → `machine-learning/deep-learning/mixed-precision-and-memory-saving.md`; the float16 and bfloat16 number formats → `floating-point/binary-formats.md`; the plain training loop → `pytorch/nn-and-training/write-a-training-loop.md`; GPU timing and memory → `pytorch/devices-and-speed/cuda-semantics-and-memory.md`.

**Evidence note:** two labs stand behind this doc. The CPU lab of 2026-12-16 shows CPU autocast and a `GradScaler` on a machine without CUDA. The GPU lab of 2026-12-19 ran the CUDA loop of this doc once on an NVIDIA GeForce GTX 1650 Ti: float16 autocast, the scaler's starting scale, `unscale_` with clipping, a skipped step and the `BCELoss` rule ✅[^gpulab]. Speed rests on the documentation only (see What to expect).

## Goal & prerequisites
**End state:** a training step in which each operation runs in the dtype autocast picks for it, the gradients are scaled so that small float16 values do not underflow, and the optimizer still receives unscaled gradients.

**You need:**
- PyTorch 2.15 and a CUDA device. On CPU, mixed precision with bfloat16 uses only `torch.autocast`, without a scaler ✅[^amp].
- A working full-precision loop with a model, an optimizer and a loss function (`pytorch/nn-and-training/write-a-training-loop.md`).
- The current spellings: `torch.cuda.amp.autocast`, `torch.cpu.amp.autocast`, `torch.cuda.amp.GradScaler` and `torch.cpu.amp.GradScaler` are deprecated in favour of `torch.amp.autocast("cuda", ...)` and `torch.amp.GradScaler("cuda", ...)`, or `"cpu"` ✅[^amp].

**What to expect.** Some operations, like linear layers and convolutions, are much faster in the lower-precision type, while others, like reductions, often require the dynamic range of float32; mixed precision tries to match each operation to its appropriate datatype ✅[^amp]. The tuning guide puts the gain at up to 3x overall speedup on Volta (an NVIDIA GPU generation) and newer GPU architectures ✅[^tuning]. No speed was measured in either lab. The GPU lab's GeForce GTX 1650 Ti is listed under compute capability 7.5 ✅[^nv-cc], and NVIDIA's comparison table shows no Tensor Cores for the GTX 16 series it belongs to ✅[^nv-compare] (the table names the series, not this model); a float16 timing from it would not show what the hardware that the speed-up relies on gives (see the Tensor Core row of Troubleshooting).

**Three words used below.** Think of a workshop with two rulers.

| Term | Plain meaning | In code |
|---|---|---|
| Autocast | A foreman who hands each job the coarse ruler (float16, fast) or the fine ruler (float32, wide range), job by job | `with torch.autocast(device_type="cuda", dtype=torch.float16):` |
| Underflow | A measurement too small for the coarse ruler, written down as zero | A float16 gradient that flushes to zero, so the update for that parameter is lost ✅[^amp] |
| Gradient scaling | Enlarging the drawing before measuring, and dividing the result back afterwards | `scaler.scale(loss).backward()`, later `scaler.step(optimizer)` |

## Steps
1. **Leave the model and the inputs in default precision.** You should not call `half()` or `bfloat16()` on the model or the inputs when using autocasting ✅[^amp].
2. **Create one scaler, once, before the training loop.** The examples create the `GradScaler` once at the beginning of training ✅[^amp-ex]. Its defaults are `device="cuda"`, `init_scale=2.**16`, `growth_factor=2.0`, `backoff_factor=0.5`, `growth_interval=2000` and `enabled=True` ✅[^gradscaler].
3. **Per batch, clear the gradients** with `optimizer.zero_grad()` ✅[^amp-ex].
4. **Run the forward pass and the loss inside `torch.autocast`.** `autocast` should wrap only the forward pass or passes of the network, including the loss computation ✅[^amp]. With `dtype=None` it uses float16 for CUDA and bfloat16 for CPU ✅[^amp].
5. **Leave the `autocast` block, then call `scaler.scale(loss).backward()`.** This creates scaled gradients; backward passes under autocast are not recommended, and backward operations run in the same dtype autocast chose for the corresponding forward operations ✅[^amp-ex].
6. **Only if you clip or inspect gradients, call `scaler.unscale_(optimizer)` now, then clip.** All gradients produced by `scaler.scale(loss).backward()` are scaled, so to modify or inspect the `.grad` attributes between `backward()` and `scaler.step(optimizer)` you should unscale them first; after `unscale_` you clip as usual, for example with `torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm)` ✅[^amp-ex].
7. **Call `scaler.step(optimizer)` instead of `optimizer.step()`.** It first unscales the gradients of the optimizer's assigned parameters, unless `unscale_` was already called for this optimizer this iteration; if the gradients contain no infs or NaNs it calls `optimizer.step()`, otherwise it skips it ✅[^amp-ex].
8. **Call `scaler.update()`** to update the scale for the next iteration ✅[^amp-ex].

The steps as one loop, with clipping. `Net`, `loss_fn`, `loader`, `epochs` and `max_norm` are yours. This listing was assembled from the cited official examples. The GPU lab ran the same sequence once, with a `Linear(64, 64)`, `ReLU`, `Linear(64, 1)` model, an MSE loss and `max_norm=1.0`, for three steps: the model output was float16, the loss float32, and the scale stayed at 65536.0 ✅[^gpulab].

```python
model = Net().cuda()                                          # step 1: default precision
optimizer = torch.optim.SGD(model.parameters(), lr=0.01)
scaler = torch.amp.GradScaler("cuda")                         # step 2

for epoch in range(epochs):
    for inputs, targets in loader:
        optimizer.zero_grad()                                 # step 3
        with torch.autocast(device_type="cuda", dtype=torch.float16):
            loss = loss_fn(model(inputs), targets)            # step 4
        scaler.scale(loss).backward()                         # step 5: outside autocast
        scaler.unscale_(optimizer)                            # step 6: only when clipping
        torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm)
        scaler.step(optimizer)                                # step 7
        scaler.update()                                       # step 8
```

**Variant A: gradient accumulation** (adding up the gradients of several small batches before one optimizer update). The scale should be calibrated for the effective batch, so the inf/NaN check, step skipping and scale updates should happen once per effective batch; while the gradients of one effective batch accumulate they should remain scaled and the scale factor should remain constant ✅[^amp-ex]. Change the loop in four places ✅[^amp-ex]:
- divide the loss by `iters_to_accumulate` inside the `autocast` block;
- call `scaler.scale(loss).backward()` on every batch;
- only when `(i + 1) % iters_to_accumulate == 0`: optionally `scaler.unscale_(optimizer)` and clip, then `scaler.step(optimizer)` and `scaler.update()`;
- call `optimizer.zero_grad()` right after that `update()`, not at the top of every batch.

**Variant B: several losses or optimizers.** With multiple losses you must call `scaler.scale` on each of them individually; with multiple optimizers you may call `scaler.unscale_` on any of them and must call `scaler.step` on each of them; `scaler.update` should only be called once, after all optimizers used this iteration have been stepped ✅[^amp-ex].

**Variant C: the step is inside `torch.compile`.** The default `torch._functorch.config.backward_pass_autocast` is `"same_as_forward"`, which assumes the compiled backward runs under the same autocast context as the compiled forward; because the steps above run backward outside autocast, set it to `"off"` for the compiled region ✅[^amp].

**Variant D: CPU.** The CPU training example wraps the forward pass and the loss in `torch.autocast(device_type="cpu", dtype=torch.bfloat16)` and then calls `loss.backward()` and `optimizer.step()` directly, with no scaler ✅[^amp].

## Verify
| Check | Command | Expected result |
|---|---|---|
| Autocast is choosing dtypes | Inside the `autocast` block, print the dtype of the output of an operation on the float16 list, such as `torch.mm(a_float32, b_float32)` | `torch.float16`: in the page's CUDA example the inputs are float32, the operation runs in float16 and produces float16 output, with no manual casts ✅[^amp]. The GPU lab printed `torch.float16` for `torch.mm` on two float32 inputs, and `torch.float32` for a `sum()` of that result ✅[^gpulab] |
| The parameters stayed in default precision | `print(next(model.parameters()).dtype)` | The dtype the model was created with (`torch.float32` by default): the page's example creates the model and the optimizer in default precision, and step 1 never casts them ✅[^amp]. GPU lab: `torch.float32` ✅[^gpulab] |
| The scaler is active | `print(scaler.is_enabled())` | `True` on a machine with CUDA; the method returns whether the instance is enabled ✅[^gradscaler]. GPU lab: `True` ✅[^gpulab] |
| The scale behaves | `print(scaler.get_scale())` now and then, not every step: the call incurs a CPU-GPU synchronization ✅[^gradscaler] | `65536.0` at the start, the default `init_scale` of `2.**16`; later it is multiplied by `backoff_factor` (0.5) after a skipped step and by `growth_factor` (2.0) after `growth_interval` (2000) consecutive unskipped iterations ✅[^gradscaler]. GPU lab: `65536.0` at the start and after three normal steps, `32768.0` after one skipped step ✅[^gpulab] |
| Steps are rarely skipped after warm-up | Count the iterations in which the weights do not change | Skips in the first few iterations, while the scale calibrates, are expected; after that step skipping should occur rarely, once every few hundred or thousand iterations ✅[^gradscaler] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `binary_cross_entropy` or `BCELoss` raises an error inside an `autocast` region on CUDA | The page's section on CUDA operations: their backward passes can produce gradients that are not representable in float16, so the two raise an error in autocast-enabled regions ✅[^amp]. The GPU lab's forward call raised `RuntimeError: torch.nn.functional.binary_cross_entropy and torch.nn.BCELoss are unsafe to autocast.` ✅[^gpulab] | Combine the sigmoid layer and the loss with `torch.nn.functional.binary_cross_entropy_with_logits()` or `torch.nn.BCEWithLogitsLoss`, which are safe to autocast ✅[^amp]; in the GPU lab it ran and returned a float32 loss ✅[^gpulab] |
| Gradient clipping seems to have no effect, or clips everything | The gradients were clipped while still scaled: their norm or maximum magnitude is scaled too, so the threshold, meant for unscaled gradients, is invalid ✅[^amp-ex] | Call `scaler.unscale_(optimizer)` between `backward()` and the clipping call (step 6) ✅[^amp-ex] |
| `RuntimeError: unscale_() has already been called on this optimizer since the last update().` | `unscale_` was called twice for one optimizer between steps ✅[^gradscaler] | Call `unscale_` only once per optimizer per `step` call, and only after all gradients for that optimizer's parameters have been accumulated ✅[^amp-ex] |
| `RuntimeError: unscale_() is being called after step().` | The order of step 6 and step 7 is reversed ✅[^gradscaler] | Unscale and clip before `scaler.step(optimizer)` |
| `RuntimeError: step() has already been called since the last update().` | `scaler.step` ran twice for one optimizer without an `update()` in between ✅[^gradscaler] | Call `scaler.update()` once per iteration, after the step or steps ✅[^amp-ex] |
| `RuntimeError: Closure use is not currently supported if GradScaler is enabled.` | A `closure` argument was passed to `scaler.step` ✅[^gradscaler] | Use an optimizer call that needs no closure with the scaler |
| The weights do not change in some of the first iterations | The scale factor often causes infs or NaNs to appear in the gradients for the first few iterations as its value calibrates, and `scaler.step` skips the underlying `optimizer.step()` for those iterations ✅[^gradscaler] | Nothing: the skip leaves the parameters uncorrupted, and `update()` multiplies the scale by `backoff_factor` ✅[^gradscaler]. The GPU lab forced one such step by multiplying a summed output by 1000: the scaled gradients were not finite, `scaler.step` left the first layer's weights unchanged, and `update()` lowered the scale from 65536.0 to 32768.0 ✅[^gpulab] |
| NaNs in the loss or the gradients, or a scale that falls below 1 | AMP with float16 may not work for every model: most models pretrained in bfloat16 cannot operate in the float16 range, whose maximum is 65504, and cause gradients to overflow instead of underflow, and the scale factor may decrease under 1 ✅[^amp] | Verify that the model is compatible with float16 ✅[^amp] |
| With gradient accumulation, updates are wrong or training diverges | Gradients were unscaled, or the scale changed, before accumulation was complete: the next backward pass adds scaled gradients to unscaled ones, and the unscaled sum the step must apply cannot be recovered ✅[^amp-ex] | Call `unscale_` just before `step`, and `update` only at the end of iterations in which you stepped for a full effective batch (Variant A) ✅[^amp-ex] |
| A type mismatch error after leaving the `autocast` block | Floating-point tensors produced in the region may be float16, and using them afterwards with tensors of a different dtype may cause type mismatch errors ✅[^amp] | Cast the tensor back with `.float()`; if it is already float32 the cast is a no-op ✅[^amp] |
| A type mismatch error inside the `autocast` block | The page calls this a bug ✅[^amp] | File an issue; meanwhile a nested `torch.autocast(device_type="cuda", enabled=False)` block with inputs cast by `.float()` forces a subregion to run in float32 ✅[^amp] |
| An operation does not run in float16 although it is on the float16 list | Only out-of-place operations and tensor methods are eligible: in-place variants and calls with an explicit `out=` tensor do not go through autocasting, operations called with an explicit `dtype=` are not eligible, and operations in float64 or non-floating-point dtypes run in those types ✅[^amp] | Prefer out-of-place operations in autocast-enabled regions ✅[^amp] |
| Autocast has no effect in the model's worker threads | The autocast state is thread-local ✅[^amp]. With `DistributedDataParallel` and several GPUs per process, a side thread may run the forward pass on each device ✅[^amp-ex] | Apply `autocast` as part of the model's `forward` method ✅[^amp-ex]; the reference shows it as a decorator, `@torch.autocast(device_type="cuda")` on `forward` ✅[^amp]. With one GPU per process, `autocast` and `GradScaler` usage is not affected ✅[^amp-ex] |
| A custom `torch.autograd.Function` fails under autocast | Changes are required if the function takes multiple floating-point tensor inputs, wraps an autocastable operation, or requires a particular dtype ✅[^amp-ex] | If you can edit it, decorate `forward` with `torch.amp.custom_fwd` and `backward` with `torch.amp.custom_bwd`; if not, disable autocast around the call and pass `.float()` inputs ✅[^amp-ex] |
| A compiled training step computes gradients in an unexpected dtype | `backward_pass_autocast` defaults to `"same_as_forward"`, while this loop runs backward outside autocast ✅[^amp] | Set `torch._functorch.config.backward_pass_autocast` to `"off"` for the compiled region (Variant C) ✅[^amp] |
| A warning that `GradScaler` is enabled but CUDA is not available, and the scaler does nothing | In v2.15.0, a scaler created for device `"cuda"` warns and disables itself when CUDA is not available ✅[^gradscaler]. In the lab run on a CPU-only build, `torch.amp.GradScaler("cuda")` printed `GradScaler('cuda') without CUDA enabled: False` with the warning `torch.cuda.amp.GradScaler is enabled, but CUDA is not available. Disabling.` ✅[^lab] | Expected on such a machine: with a disabled scaler, `step()` simply invokes `optimizer.step()` and the other methods become no-ops ✅[^gradscaler] |
| On CPU, the weights are still float32 under `autocast` | Expected. In the lab run, a `Linear(4, 4)` called under `torch.autocast(device_type="cpu", dtype=torch.bfloat16)` printed `output dtype inside cpu autocast(bfloat16): torch.bfloat16 \| weight dtype unchanged: torch.float32` ✅[^lab] | Nothing to fix. With `dtype=torch.float16` on CPU the same call printed `cpu autocast float16 linear dtype: torch.float16` in the lab run ✅[^lab]; the page says that on CPU float16 shares the operation lists of bfloat16 ✅[^amp] |
| No speedup from AMP on a GPU with Tensor Cores | Tensor Cores are specialized hardware designed to compute matrix-matrix multiplications ✅[^tuning]. To use them, AMP should be enabled and matrix and tensor dimensions should satisfy the requirements of the kernels that use them; the guide says to set sizes to multiples of 8 ✅[^tuning] | Pad layer sizes that are derived from other parameters, such as a vocabulary size ✅[^tuning] |

## Rollback
Keep the loop and switch both parts off with their `enabled` arguments, so one flag restores full precision:
- `torch.amp.GradScaler("cuda", enabled=False)`: `step()` simply invokes the underlying `optimizer.step()`, and the other methods become no-ops ✅[^gradscaler].
- `torch.autocast(device_type="cuda", enabled=False)`: `enabled` says whether autocasting should be enabled in the region ✅[^amp].

## Takeaways
- Forward pass and loss inside `autocast`; `backward()`, `step` and `update` outside it. [rule-candidate]
- With a `GradScaler`, never clip or inspect gradients before `scaler.unscale_(optimizer)`. [rule-candidate]
- One `unscale_` per optimizer per step, one `update()` per iteration; with accumulation, both only at the end of an effective batch. [rule-candidate]
- Use `binary_cross_entropy_with_logits` or `BCEWithLogitsLoss` in autocast regions on CUDA. [rule-candidate]
- Do not call `half()` on the model or the inputs; autocast picks dtypes per operation.
- A few skipped optimizer steps at the start are normal; NaNs that persist mean the model may not suit float16.
- On a machine without CUDA a `"cuda"` scaler disables itself with a warning.

## Verification status
- Verified: 82 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p05_speed.txt` holds this run. [^lab]
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, NVIDIA GeForce GTX 1650 Ti 4 GiB, driver 592.00), one run; `g04_amp.py` and `out/g04_amp.txt`. No time was measured. [^gpulab]
- [Automatic Mixed Precision package - torch.amp — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/amp.html) — PyTorch Foundation, 2026. Rank 1. Backs: autocast rules and examples, op eligibility, the `BCELoss` rule on CUDA, gradient scaling, deprecations, `backward_pass_autocast`, the float16 compatibility note. [^amp]
- [Automatic Mixed Precision examples — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/amp_examples.html) — PyTorch Foundation, 2026. Rank 1. Backs: the training loop, clipping, accumulation, multiple losses and optimizers, multiple GPUs, custom autograd functions. [^amp-ex]
- [torch/amp/grad_scaler.py at v2.15.0](https://raw.githubusercontent.com/pytorch/pytorch/v2.15.0/torch/amp/grad_scaler.py) — PyTorch, 2026. Rank 1. Backs: defaults, step and update behaviour, error messages, `get_scale`, `is_enabled`, the no-CUDA warning. [^gradscaler]
- [Performance Tuning Guide](https://docs.pytorch.org/tutorials/recipes/recipes/tuning_guide.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: the stated speedup, Tensor Core requirements. [^tuning]
- [CUDA GPU Compute Capability](https://developer.nvidia.com/cuda-gpus) — NVIDIA, 2026 (read 2026-12-19). Rank 1. Backs: the GeForce GTX 1650 Ti is listed under compute capability 7.5. [^nv-cc]
- [Compare Current and Previous GeForce Series of Graphics Cards](https://www.nvidia.com/en-us/geforce/graphics-cards/compare/) — NVIDIA, 2026 (read 2026-12-19). Rank 1. Backs: the "Tensor Cores (AI)" row is empty ("-") for the GTX 16 series. [^nv-compare]

## Related
- `pytorch/devices-and-speed/cuda-semantics-and-memory.md` — GPU timing, synchronization and memory.
- `pytorch/devices-and-speed/torch-compile.md` — compiling the training step.
- `pytorch/devices-and-speed/reproducibility-and-profiling-settings.md` — channels-last, which the tuning guide pairs with AMP.
- `pytorch/devices-and-speed/devices-and-speed-deep-dive.md` — the full investigation this doc was distilled from.
- `pytorch/nn-and-training/write-a-training-loop.md` — the full-precision loop these steps modify.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — the theory of mixed precision, loss scaling and accumulation.
- `machine-learning/ml-systems/model-compression-and-quantization.md` — float16 and bfloat16 ranges.
- `floating-point/binary-formats.md` — the float16 and bfloat16 formats.
