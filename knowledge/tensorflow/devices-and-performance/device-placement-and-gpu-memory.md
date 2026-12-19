---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/devices-and-performance
status: verified
applies-to: ["TensorFlow 2.22.0 (GPU guide under the v2.22.0 selector, last updated 2026-11-05; `tf.config.experimental.set_memory_growth` API page v2.22.0, last updated 2026-12-02)", "Lab: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16", "GPU lab: TensorFlow 2.22.0 with the and-cuda extra, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, NVIDIA GeForce GTX 1650 Ti (4096 MiB), one run per memory mode, 2026-12-19; placement on the GPU and soft placement with a GPU were not run"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [tensorflow, gpu, device-placement, soft-placement, logical-devices, gpu-memory, memory-growth, memory-limit]
derived-from: [tensorflow/devices-and-performance/devices-and-performance-deep-dive.md]
ranked-sources: true
---

# Device placement and GPU memory in TensorFlow

## Summary
**TL;DR:** TensorFlow names each device with a string, runs an operation on the GPU (Graphics Processing Unit) when the operation has both CPU (Central Processing Unit) and GPU kernels, and by default maps nearly all memory of every visible GPU into the process ✅[^gpu] (one WSL2 lab run departed from that; see Worked example). Memory growth and a hard memory limit change that, but visible devices, memory growth and virtual devices must be set before the GPUs are initialized ✅[^gpu]; in the lab run, splitting a device again after the first operation raised `RuntimeError: Virtual devices cannot be modified after being initialized` ✅[^lab].
**Use this when:** a TensorFlow process takes the whole GPU, two programs share one GPU, a device setting raises "cannot be modified after being initialized", a `tf.device('/GPU:0')` block runs somewhere else, or you need to know what a logical device is.
**Not this doc:** the steps to configure all of this → `tensorflow/devices-and-performance/configure-gpus-and-memory.md`; every call and environment variable in one table → `tensorflow/devices-and-performance/performance-options-reference.md`; training on several devices → `tensorflow/devices-and-performance/distribution-strategies.md`; which platforms have GPU support at all → `tensorflow/install-and-versions/`.

## Problem
A training script on a shared workstation starts, and every other program that needs the GPU suddenly has no memory left, although the model is small. The usual fix, memory growth, is then added after the model is built and either raises an error or, in the official guide's own sample, is caught and only prints a message ✅[^gpu], so the program carries on without memory growth. On a machine with no GPU, a block written as `with tf.device('/GPU:0'):` gave no error at all in the lab run and ran on the CPU ✅[^lab]. All three come from not knowing two rules: which device the runtime picks for an operation, and when the device configuration is frozen.

## Mental model
**Analogy:** a guest who books the whole hotel floor on arrival so that their rooms are adjacent, whether or not they will use them. That is the default GPU memory mode. *Memory growth* is a guest who books one room and adds rooms as the party grows, but never hands a room back. A *memory limit* is a fixed booking of a set number of rooms. Once the hotel has handed out the keys (the devices are initialized), the booking cannot be changed.

Three terms the analogy stands for:
- **Physical device:** the hardware the runtime finds, listed by `tf.config.list_physical_devices('GPU')` ✅[^gpu]. Example: one Tesla T4 card.
- **Logical device:** a device TensorFlow runs operations on. `tf.config.set_logical_device_configuration` creates logical (virtual) devices on a physical one, and `tf.config.list_logical_devices('GPU')` lists them ✅[^gpu]. Example: the guide splits one GPU into two logical GPUs of 1 GB each to test multi-GPU code ✅[^gpu]; the lab split the one CPU into `/device:CPU:0` and `/device:CPU:1` ✅[^lab].
- **Placement:** the choice of device for each operation. *Soft placement* lets the runtime pick an existing supported device when the requested one does not exist ✅[^gpu].

**Artifact:** the device names and the three memory modes, as the guide writes them ✅[^gpu]. Only one of the three blocks is used in a program; they are alternatives.

```python
import tensorflow as tf
# Device names: "/device:CPU:0" (the CPU), "/GPU:0" (first visible GPU),
# "/job:localhost/replica:0/task:0/device:GPU:1" (fully qualified, second GPU)
gpus = tf.config.list_physical_devices('GPU')

# Mode 1, default: no call; nearly all memory of every visible GPU is mapped.

# Mode 2, memory growth: start small, extend as needed, never release.
for gpu in gpus:
    tf.config.experimental.set_memory_growth(gpu, True)

# Mode 3, hard limit: one logical GPU of 1024 MB on the first physical GPU.
tf.config.set_logical_device_configuration(
    gpus[0], [tf.config.LogicalDeviceConfiguration(memory_limit=1024)])
```

## How it works
**3 actors:**
- **Your program** — its job: state device wishes, via `tf.config.*` calls and `with tf.device(...)` blocks.
- **The TensorFlow runtime** — its job: initialize the devices and place each operation, via its kernel registry and the device list.
- **The GPU memory allocator** — its job: reserve GPU memory for the process, via the mode in force at initialization.

```
[your program]                 [TensorFlow runtime]                [GPU memory]
tf.config.* calls ───────────▶ stores the device configuration
(visible devices, growth,             │
 logical devices)                     │
first tensor or op ──────────▶ initializes the devices ──────────▶ default: map nearly all memory
                                      │  (configuration frozen)     growth: start small, extend, keep
                                      │                             limit: logical device of N MB
op, maybe in tf.device(...) ──▶ picks a device for the op
                                 GPU kernel? → GPU, else CPU
                                 requested device missing?
                                   soft placement on → an existing device
                                   soft placement off → error
```

1. **Program: name the devices.** Devices are strings: `"/device:CPU:0"` is the CPU of the machine, `"/GPU:0"` the first GPU visible to TensorFlow, and `"/job:localhost/replica:0/task:0/device:GPU:1"` the fully qualified name of the second visible GPU ✅[^gpu].
2. **Program: configure before the first operation.** `tf.config.set_visible_devices` limits TensorFlow to a set of GPUs, `tf.config.experimental.set_memory_growth` turns on memory growth, and `tf.config.set_logical_device_configuration` creates logical devices, each optionally with a `memory_limit` ✅[^gpu]. The guide's samples say visible devices, memory growth and virtual devices must be set before GPUs have been initialized ✅[^gpu].
3. **Runtime: initialize and allocate.** The default maps nearly all of the GPU memory of all GPUs visible to the process (subject to the `CUDA_VISIBLE_DEVICES` environment variable), to use that memory more efficiently by reducing memory fragmentation ✅[^gpu]. With memory growth, the process starts out allocating very little memory and extends the GPU memory region as the program needs more; that memory is not released, since releasing it can lead to memory fragmentation ✅[^gpu]. If memory growth is enabled for a physical device, the runtime initialization will not allocate all memory on it ✅[^memgrowth]. A logical device with a `memory_limit` sets a hard limit on the total memory to allocate on the GPU ✅[^gpu]. The GPU lab ran each mode once under WSL2; memory growth and the hard limit behaved as described, while the default took less than "nearly all" memory ✅[^gpulab]. The numbers are in the Worked example.
4. **Runtime: the configuration freezes.** After initialization the guide's samples print `Visible devices cannot be modified after being initialized`, `Physical devices cannot be modified after being initialized` and `Virtual devices cannot be modified after being initialized` ✅[^gpu]; `set_memory_growth` raises `RuntimeError` when the runtime is already initialized ✅[^memgrowth].
5. **Runtime: place each operation.** If an operation has both CPU and GPU implementations, the GPU device is prioritized by default; `tf.matmul` has both kernels and goes to `GPU:0` on a machine with `CPU:0` and `GPU:0` ✅[^gpu]. An operation with no GPU implementation falls back to the CPU: the guide's example is `tf.cast`, which it says has only a CPU kernel, so it runs on `CPU:0` even if requested to run on `GPU:0` ✅[^gpu].
6. **Program and runtime: explicit placement.** All operations inside `with tf.device('/CPU:0'):` run on that device; an operation outside any device block gets a device chosen by the runtime, which copies tensors between devices if required ✅[^gpu]. If the requested device does not exist, the guide says you get a `RuntimeError` ending in `.../device:GPU:2 unknown device`, unless `tf.config.set_soft_device_placement(True)` lets TensorFlow choose an existing and supported device ✅[^gpu].
7. **Program: see where things ran.** `tf.debugging.set_log_device_placement(True)` as the first statement of the program prints every tensor allocation and operation with its device ✅[^gpu].

## Worked example
One run of the lab script `probe_devices.py` (probes p30 to p32) on a machine with no GPU: TensorFlow 2.22.0 on native Windows 11, CPU only. Every line below was printed by that run ✅[^lab][^lab-err].

```python
show("p30", "GPUs:", tf.config.list_physical_devices("GPU"), "| built with CUDA:", tf.test.is_built_with_cuda())
cpus = tf.config.list_physical_devices("CPU")
tf.config.set_logical_device_configuration(cpus[0], [tf.config.LogicalDeviceConfiguration(), tf.config.LogicalDeviceConfiguration()])
show("p31", "logical CPUs after split:", [d.name for d in tf.config.list_logical_devices("CPU")])
a = tf.constant([1.0]) + 1                     # first operation: the runtime initializes the devices
show("p31", "tensor device:", a.device)
err("p31-after-init", lambda: tf.config.set_logical_device_configuration(cpus[0], [tf.config.LogicalDeviceConfiguration()] * 3))
err("p31-visible-after-init", lambda: tf.config.set_visible_devices([], "GPU"))
with tf.device("/GPU:0"):
    b = tf.constant([1.0]) * 2
show("p32", "tf.device('/GPU:0') with no GPU: op ran on", b.device, "| soft placement:", tf.config.get_soft_device_placement())
tf.config.set_soft_device_placement(False)     # then the same block again, inside err(...)
```

| Step | Printed | What it shows |
|---|---|---|
| Import | `WARNING:tensorflow:TensorFlow GPU support is not available on native Windows for TensorFlow >= 2.11. Even if CUDA/cuDNN are installed, GPU will not be used.` (on standard error) | Why the GPU list is empty on this platform |
| p30 | `GPUs: [] \| built with CUDA: False` | No physical GPU, and a build without CUDA (Compute Unified Device Architecture, NVIDIA's GPU computing platform) |
| p31 split | `logical CPUs after split: ['/device:CPU:0', '/device:CPU:1']` | One physical CPU became two logical devices before the first operation |
| p31 first op | `tensor device: /job:localhost/replica:0/task:0/device:CPU:0` | The runtime placed the operation on the first logical CPU |
| p31 split again | `RuntimeError: Virtual devices cannot be modified after being initialized` | After the first operation the configuration was frozen |
| p31 visible devices | `no error -> None` | `set_visible_devices([], 'GPU')` after initialization raised nothing on this machine with no GPU |
| p32 soft placement on | `op ran on /job:localhost/replica:0/task:0/device:CPU:0 \| soft placement: True` | The `/GPU:0` request fell back to the CPU, with soft placement reported on |
| p32 soft placement off | `InvalidArgumentError: Could not satisfy device specification '/job:localhost/replica:0/task:0/device:GPU:0'. enable_soft_placement=0. Supported device types [CPU]. All available devices [/job:localhost/replica:0/task:0/device:CPU:0, /job:localhost/replica:0/task:0/device:CPU:1].` | Without soft placement the missing device was an error |

The two logical CPUs are what the lab later used to run `MirroredStrategy` without a GPU (see `tensorflow/devices-and-performance/distribution-strategies.md`). GPU memory itself could not be observed on this machine. For reference, the GPU guide's own notebook run logged `Created device /job:localhost/replica:0/task:0/device:GPU:0 with 13638 MB memory` for a Tesla T4 of compute capability 7.5, and `Executing op MatMul in device /job:localhost/replica:0/task:0/device:GPU:0` for its 2×3 by 3×2 matrix product, which printed `[[22. 28.] [49. 64.]]` ✅[^gpu].

**The memory modes on a GPU (GPU lab, 2026-12-19).** The script `gpu_memory.py` ran once per mode, each in a new process, with TensorFlow 2.22.0 in WSL2 on a GeForce GTX 1650 Ti that `nvidia-smi` reports as 4096 MiB, 33 MiB of it in use before TensorFlow started. Each run set its mode, ran a first operation (a 4 MiB random tensor and a matrix product, placed on `GPU:0`), then allocated a 512 MiB tensor ✅[^gpulab]:

| Mode | Log line on standard error | `nvidia-smi` used after the first operation | After the 512 MiB tensor |
|---|---|---|---|
| Default (no call) | `Created device /job:localhost/replica:0/task:0/device:GPU:0 with 2240 MB memory` | 2342 MiB | 2342 MiB: it fitted in what was already taken |
| `set_memory_growth(gpu, True)` | The same `with 2240 MB memory` | 114 MiB | 626 MiB: the region grew |
| One logical device, `memory_limit=1024` | `with 1024 MB memory` | 1124 MiB | 1124 MiB; a 1536 MiB tensor then raised `ResourceExhaustedError: ... OOM when allocating tensor with shape[402653184] ...` |

The default run departs from the guide's "nearly all memory": the device was created with 2240 MB, and the whole card showed 2342 MiB of 4096 MiB in use, about 57%, of which 33 MiB was in use before TensorFlow started ✅[^gpulab]. That is one run under WSL2; it did not establish why TensorFlow chose 2240 MB, and native Linux may differ. The growth run logged the same 2240 MB while the card showed 114 MiB in use ✅[^gpulab], so the log line gives the size of the device TensorFlow created, not what the process holds (an inference from these two runs): check memory with `nvidia-smi`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Logical devices changed after the first operation | In the lab, `RuntimeError: Virtual devices cannot be modified after being initialized` ✅[^lab] | Virtual devices must be set before GPUs have been initialized ✅[^gpu] |
| `set_memory_growth` after initialization | `RuntimeError` ("Runtime is already initialized"); an invalid `PhysicalDevice` gives `ValueError` ✅[^memgrowth]. The GPU lab's wording: `RuntimeError: Physical devices cannot be modified after being initialized` ✅[^gpulab]; with virtual devices set, see the row on memory growth and logical devices | The guide's own sample catches the `RuntimeError` and only prints `Physical devices cannot be modified after being initialized` ✅[^gpu], so a script written like it continues without memory growth |
| `set_visible_devices` after initialization, machine with no GPU | No error in the lab run ✅[^lab] | An observation of one run with an empty GPU list; on a machine with GPUs the guide's sample prints `Visible devices cannot be modified after being initialized` ✅[^gpu]. Do not read the lab result as permission to call it late |
| Memory growth and logical devices on the same GPU | Not allowed: memory growth cannot be configured on a `PhysicalDevice` with virtual devices configured ✅[^memgrowth]; the GPU lab got `ValueError: Cannot set memory growth on device when virtual devices configured` ✅[^gpulab] | Pick one of the two modes per GPU |
| Memory growth on some GPUs only | The guide's code comment says memory growth currently needs to be the same across GPUs ✅[^gpu] | Its sample sets it in a loop over all GPUs ✅[^gpu] |
| Requested device missing, soft placement off | The guide says `RuntimeError: .../device:GPU:2 unknown device` ✅[^gpu]; the lab run, with `set_soft_device_placement(False)`, raised `InvalidArgumentError: Could not satisfy device specification ... enable_soft_placement=0` ✅[^lab] | The two error types differ; catch both if code must survive a missing device |
| Requested device missing, soft placement on | In the lab, `tf.device('/GPU:0')` ran on `CPU:0` without an error, and `get_soft_device_placement()` printed `True` before any call set it ✅[^lab] | Soft placement chooses an existing supported device ✅[^gpu]; check the placement log rather than trusting the `tf.device` line |
| Op with no GPU kernel inside `tf.device('/GPU:0')` | Runs on the CPU even if requested on the GPU (`tf.cast` in the guide's example) ✅[^gpu] | The fallback is per operation ✅[^gpu] |
| Out-of-memory (OOM) on a shared GPU | The default maps nearly all memory of every visible GPU ✅[^gpu]; memory growth never releases memory ✅[^gpu] | The guide presents the logical device with `memory_limit` as the way to truly bound the memory available to the process ✅[^gpu]. No saved source covers other causes of GPU OOM errors |
| No GPU on native Windows | The import warns that GPU support is not available on native Windows for TensorFlow >= 2.11 and suggests WSL2 (Windows Subsystem for Linux 2) or the TensorFlow-DirectML plugin ✅[^lab-err] | Platform support → `tensorflow/install-and-versions/` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Default (no setting) | Less memory fragmentation ✅[^gpu] | Nearly all memory of every visible GPU is taken ✅[^gpu]; one WSL2 lab run took less (see Worked example) |
| Memory growth | Starts with very little memory and grows as needed ✅[^gpu] | Memory once taken is not released ✅[^gpu]; "platform specific" when set through `TF_FORCE_GPU_ALLOW_GROWTH` ✅[^gpu]; not combinable with logical devices ✅[^memgrowth] |
| Logical device with `memory_limit` | A true bound; common practice for local development when the GPU is shared with other applications such as a workstation GUI ✅[^gpu] | Cannot be changed once the GPUs are initialized ✅[^gpu] |
| Several logical devices on one GPU | Tests multi-GPU code without more hardware ✅[^gpu] | Each gets only its slice of memory (1 GB each in the guide's example) ✅[^gpu] |

## Takeaways
- Put every `tf.config` device call at the top of the program, before the first tensor or operation. [rule-candidate]
- On a shared GPU, use a logical device with `memory_limit`; memory growth does not bound the process. [rule-candidate]
- Do not swallow the `RuntimeError` from a late device setting: it means the setting was not applied.
- Check where operations ran with `tf.debugging.set_log_device_placement(True)`; a `tf.device('/GPU:0')` block can run on the CPU.
- To test multi-device code without a GPU, split the CPU into logical devices first.

## Verification status
- Verified: 62 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/tensorflow/lab-2026-12-16/out-devices.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_devices.py`; p30 no GPU and no CUDA build, p31 two logical CPUs and the after-initialization `RuntimeError`, `set_visible_devices([], 'GPU')` without error, p32 soft placement onto the CPU and the `InvalidArgumentError` with soft placement off. [^lab]
- `research/tensorflow/lab-2026-12-16/err-devices.txt` — standard error of the same run: the "GPU support is not available on native Windows for TensorFlow >= 2.11" warning. [^lab-err]
- `research/tensorflow/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19: TensorFlow 2.22.0 with the `and-cuda` extra, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, NVIDIA GeForce GTX 1650 Ti (4096 MiB); `gpu_memory.py` once per mode (g61 default, g62 growth, g63 `memory_limit=1024`): `Created device` log lines, `nvidia-smi` use, the over-limit `ResourceExhaustedError`, the growth-with-virtual-devices `ValueError`. [^gpulab]
- `tensorflow/devices-and-performance/devices-and-performance-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Use a GPU](https://www.tensorflow.org/guide/gpu?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-05). Rank 1. Backs: device names, placement, soft placement, the three memory modes, the after-initialization messages, the placement log and the T4 run. [^gpu]
- [tf.config.experimental.set_memory_growth](https://www.tensorflow.org/api_docs/python/tf/config/experimental/set_memory_growth?hl=en) — TensorFlow v2.22.0 API reference, 2026 (last updated 2026-12-02). Rank 1. Backs: no full allocation with growth, no growth with virtual devices, `ValueError` and `RuntimeError`. [^memgrowth]

## Related
- `tensorflow/devices-and-performance/configure-gpus-and-memory.md` — the same settings as steps, with checks.
- `tensorflow/devices-and-performance/performance-options-reference.md` — every `tf.config` call and environment variable.
- `tensorflow/devices-and-performance/distribution-strategies.md` — using several devices at once.
- `tensorflow/install-and-versions/` — which platforms and builds have GPU support.
- `performance/accelerator-data-and-cost.md` — accelerator cost and data movement in general.
