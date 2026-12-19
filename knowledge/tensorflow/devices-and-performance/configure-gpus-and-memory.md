---
schema: knowledge-doc/v1
type: how-to
topic: tensorflow/devices-and-performance
status: verified
applies-to: ["TensorFlow 2.22.0 (GPU guide under the v2.22.0 selector, last updated 2026-11-05; `tf.config.experimental.set_memory_growth` API page v2.22.0, last updated 2026-12-02)", "Lab: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16", "GPU lab: TensorFlow 2.22.0 with the and-cuda extra, Keras 3.16.0, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, NVIDIA GeForce GTX 1650 Ti (4096 MiB), one run per memory mode, 2026-12-19; the guide's Tesla T4 outputs are quoted beside it"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [tensorflow, gpu, set-visible-devices, memory-growth, memory-limit, logical-devices, log-device-placement, troubleshooting]
derived-from: [tensorflow/devices-and-performance/devices-and-performance-deep-dive.md]
ranked-sources: true
---

# Configure GPUs and GPU memory for a TensorFlow program

## Summary
**TL;DR:** At the very top of the program, before any tensor is created, list the GPUs, restrict the ones TensorFlow may use, and choose either memory growth or a hard memory limit per GPU; then turn on placement logging to check where operations run ✅[^gpu]. Any of these calls made after the GPUs are initialized fails with "cannot be modified after being initialized" or `RuntimeError` ✅[^gpu][^memgrowth].
**Use this when:** a TensorFlow process should use only some GPUs or only part of a GPU's memory, you need to confirm which device an operation ran on, or a device setting raised an error.
**Not this doc:** why TensorFlow allocates the way it does → `tensorflow/devices-and-performance/device-placement-and-gpu-memory.md`; every call in a table → `tensorflow/devices-and-performance/performance-options-reference.md`; installing a GPU build → `tensorflow/install-and-versions/`.

## Goal & prerequisites
**End state:** the process sees only the GPUs you chose, takes only the memory you allowed, and logs the device of each operation.

**Prerequisites:**
- TensorFlow 2.22 with GPU support. On native Windows there is none: the lab's import printed that GPU support is not available on native Windows for TensorFlow >= 2.11 and suggested WSL2 (Windows Subsystem for Linux 2) or the TensorFlow-DirectML plugin ✅[^lab-err]. In WSL2, the GPU lab's `tensorflow[and-cuda]==2.22.0` listed the GeForce GTX 1650 Ti ✅[^gpulab]. Platform support → `tensorflow/install-and-versions/`.
- One decision per GPU: **memory growth** (start small, grow, never release) or a **memory limit** (a logical device of a fixed size). They cannot be combined on one GPU ✅[^memgrowth]. Analogy: renting rooms one at a time as guests arrive versus booking a fixed block up front.
- The configuration code runs before the first tensor or operation of the process ✅[^gpu].

## Steps
1. **Start the program with the device configuration.** Put the calls below directly after `import tensorflow as tf`; the guide's samples say visible devices, memory growth and virtual devices must be set before GPUs have been initialized ✅[^gpu].
2. **List the physical GPUs.**
   ```python
   gpus = tf.config.list_physical_devices('GPU')
   print("Num GPUs Available: ", len(gpus))
   ```
   This is the guide's way to confirm TensorFlow is using the GPU ✅[^gpu].
3. **Restrict the visible GPUs (optional).** The guide restricts TensorFlow to the first GPU with this call ✅[^gpu]:
   ```python
   tf.config.set_visible_devices(gpus[0], 'GPU')
   ```
   The default memory mapping applies to all GPUs visible to the process, subject to `CUDA_VISIBLE_DEVICES` ✅[^gpu].
4. **Choose one memory mode.**
   - *Memory growth*, set the same on every GPU (the guide's code comment says memory growth currently needs to be the same across GPUs) ✅[^gpu]:
     ```python
     for gpu in gpus:
         tf.config.experimental.set_memory_growth(gpu, True)
     ```
     Or set the environment variable `TF_FORCE_GPU_ALLOW_GROWTH` to `true` before starting the process; the guide calls this configuration platform specific ✅[^gpu].
   - *Hard limit*, here 1024 MB (1 GB) on the first GPU ✅[^gpu]:
     ```python
     tf.config.set_logical_device_configuration(
         gpus[0], [tf.config.LogicalDeviceConfiguration(memory_limit=1024)])
     ```
     Two `LogicalDeviceConfiguration(memory_limit=1024)` entries instead create two 1 GB logical GPUs on one physical GPU, for testing multi-GPU code ✅[^gpu].
5. **Do not catch and ignore the `RuntimeError`.** The guide wraps each call in `try: ... except RuntimeError as e: print(e)` ✅[^gpu]; if you keep that, treat a printed message as a failed configuration, not a warning.
6. **Turn on placement logging while checking.** Make `tf.debugging.set_log_device_placement(True)` the first statement of the program; it prints every tensor allocation and operation with its device ✅[^gpu].
7. **Pin an operation to a device where needed.**
   ```python
   with tf.device('/CPU:0'):
       a = tf.constant([[1.0, 2.0, 3.0], [4.0, 5.0, 6.0]])
   ```
   Operations inside the block run on that device; the runtime copies tensors between devices if required ✅[^gpu]. Add `tf.config.set_soft_device_placement(True)` if the code must also run where the requested device does not exist ✅[^gpu].

## Verify
- **GPUs are found.** Expected in the guide's notebook, which had four GPUs: `Num GPUs Available: 4` ✅[^gpu]. On the lab's CPU-only machine, `tf.config.list_physical_devices("GPU")` printed `[]` ✅[^lab]; on the GPU lab's WSL2 machine it printed `[PhysicalDevice(name='/physical_device:GPU:0', device_type='GPU')]` ✅[^gpulab]. An empty list on a GPU machine means TensorFlow found no usable GPU: see Troubleshooting.
- **The settings took effect.** After the configuration, check the logical devices:
  ```python
  print(len(gpus), "Physical GPUs,", len(tf.config.list_logical_devices('GPU')), "Logical GPUs")
  ```
  This is the guide's own check line ✅[^gpu]. If instead a message such as `Visible devices cannot be modified after being initialized` was printed by the `except` branch, the setting was not applied: the guide's notebook printed exactly that message, because its GPUs had already been initialized ✅[^gpu]. The same check on CPUs, from the lab: after splitting the CPU, `tf.config.list_logical_devices("CPU")` printed `['/device:CPU:0', '/device:CPU:1']` ✅[^lab]. With one `memory_limit=1024` logical device on the GPU, the GPU lab's `tf.config.list_logical_devices("GPU")` printed `['/device:GPU:0']` ✅[^gpulab].
- **Memory at start-up.** When the guide's run first created its devices, before any memory setting in the notebook, it logged `Created device /job:localhost/replica:0/task:0/device:GPU:0 with 13638 MB memory: -> device: 0, name: Tesla T4, pci bus id: 0000:00:05.0, compute capability: 7.5` ✅[^gpu]. The saved pages show no such log for memory growth or a memory limit. In the GPU lab the line read the same with no setting and with memory growth, so check memory growth with `nvidia-smi`, not with this line ✅[^gpulab]; the numbers of each mode are in `tensorflow/devices-and-performance/device-placement-and-gpu-memory.md`, Worked example.
- **Placement.** With logging on, the guide's 2×3 by 3×2 `tf.matmul` printed `Executing op MatMul in device /job:localhost/replica:0/task:0/device:GPU:0` and the result `[[22. 28.] [49. 64.]]` ✅[^gpu]. On the lab's CPU-only machine, `tensor.device` printed `/job:localhost/replica:0/task:0/device:CPU:0` ✅[^lab].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `Visible devices cannot be modified after being initialized`, `Physical devices cannot be modified after being initialized` or `Virtual devices cannot be modified after being initialized` ✅[^gpu] (the lab reproduced the last one as a `RuntimeError` ✅[^lab]; the GPU lab's late `set_memory_growth` raised `RuntimeError: Physical devices cannot be modified after being initialized` ✅[^gpulab]) | The call ran after the first tensor or operation | Move all device configuration to the top of the program, before any tensor is allocated or operation executed ✅[^gpu], and start a new process |
| `RuntimeError` from `set_memory_growth` ("Runtime is already initialized") ✅[^memgrowth]; the GPU lab's message was `Physical devices cannot be modified after being initialized` (row above) ✅[^gpulab] | Same cause | Same fix, or set `TF_FORCE_GPU_ALLOW_GROWTH=true` in the environment before the process starts ✅[^gpu] |
| `ValueError` from `set_memory_growth` ✅[^memgrowth] | The argument is not a valid `PhysicalDevice` ✅[^memgrowth] | Pass an item of `tf.config.list_physical_devices('GPU')` |
| Memory growth cannot be set on a GPU; in the GPU lab, `ValueError: Cannot set memory growth on device when virtual devices configured`, before and after the first operation ✅[^gpulab] | The GPU already has logical devices configured ✅[^memgrowth] | Keep either the logical devices (with `memory_limit`) or memory growth |
| `ResourceExhaustedError: ... OOM when allocating tensor with shape[402653184] and type float ... by allocator GPU_0_bfc` (GPU lab, a 1536 MiB tensor under `memory_limit=1024`) ✅[^gpulab] | The tensor does not fit in the logical device's hard limit ✅[^gpu]; the allocator's log line read `pool size 1.00GiB, pool limit 1.00GiB` ✅[^gpulab] | Raise `memory_limit` or allocate less. The same log suggested `TF_GPU_ALLOCATOR=cuda_malloc_async` if the cause is fragmentation ✅[^gpulab]; the saved guide pages do not describe that variable |
| `list_physical_devices('GPU')` returns `[]` on Windows, with the warning `TensorFlow GPU support is not available on native Windows for TensorFlow >= 2.11` ✅[^lab-err] | Native Windows has no GPU support in these versions ✅[^lab-err] | Use WSL2 or the TensorFlow-DirectML plugin, as the warning says ✅[^lab-err]; see `tensorflow/install-and-versions/` |
| `RuntimeError: .../device:GPU:2 unknown device` ✅[^gpu] | The requested device does not exist ✅[^gpu] | Request an existing device, or call `tf.config.set_soft_device_placement(True)` ✅[^gpu] |
| `InvalidArgumentError: Could not satisfy device specification ... enable_soft_placement=0` (lab, with soft placement turned off and no GPU) ✅[^lab] | Same, with soft placement off | Same fix |
| A `tf.device('/GPU:0')` block ran on the CPU | Soft placement chose an existing device: in the lab, with no GPU, the op ran on `CPU:0` and soft placement was `True` ✅[^lab]; or the operation has no GPU kernel ✅[^gpu] | Check the placement log; install a GPU build if no GPU is listed |
| Another application on the same GPU runs out of memory | By default TensorFlow maps nearly all memory of every visible GPU ✅[^gpu]; one WSL2 lab run took less than that, for a cause it did not establish (see `device-placement-and-gpu-memory.md`, Worked example) | Set a `memory_limit`; memory growth alone does not release memory once taken ✅[^gpu] |
| Out of memory when raising the batch size | Not covered by the saved sources beyond the default allocation | Under mixed precision, float16 tensors take half the memory, which for many real-world models allows double the batch size ✅[^mp]; see `tensorflow/devices-and-performance/mixed-precision-and-xla.md` |

## Rollback
1. Delete the `set_visible_devices`, `set_memory_growth`, `set_logical_device_configuration` and `set_log_device_placement` calls, and unset `TF_FORCE_GPU_ALLOW_GROWTH`.
2. Start a new Python process: these settings cannot be changed in a process whose GPUs are already initialized ✅[^gpu]. Without them, TensorFlow returns to mapping nearly all memory of every visible GPU ✅[^gpu].

## Takeaways
- Device configuration is the first code after `import tensorflow`; nothing may create a tensor before it. [rule-candidate]
- Per GPU, choose memory growth or a memory limit, never both. [rule-candidate]
- A message printed from the `except RuntimeError` branch means the setting failed; restart instead of continuing.
- Verify placement with the log, not with the `tf.device` line.

## Verification status
- Verified: 58 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/tensorflow/lab-2026-12-16/out-devices.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_devices.py`; p30 empty GPU list, p31 two logical CPUs, tensor on `CPU:0`, the after-initialization `RuntimeError`, p32 soft placement and the `InvalidArgumentError` without it. [^lab]
- `research/tensorflow/lab-2026-12-16/err-devices.txt` — standard error of the same run: the native-Windows GPU warning. [^lab-err]
- `research/tensorflow/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19: TensorFlow 2.22.0 with the `and-cuda` extra, Keras 3.16.0, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, NVIDIA GeForce GTX 1650 Ti (4096 MiB); `gpu_env.py` (g60) and `gpu_memory.py` run once per mode (g61 default, g62 growth, g63 `memory_limit=1024`): the `Created device` log lines, `nvidia-smi` use, the after-initialization errors, the over-limit out-of-memory error. [^gpulab]
- `tensorflow/devices-and-performance/devices-and-performance-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Use a GPU](https://www.tensorflow.org/guide/gpu?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-05). Rank 1. Backs: every step, the guide's outputs in Verify, the error messages, rollback. [^gpu]
- [tf.config.experimental.set_memory_growth](https://www.tensorflow.org/api_docs/python/tf/config/experimental/set_memory_growth?hl=en) — TensorFlow v2.22.0 API reference, 2026 (last updated 2026-12-02). Rank 1. Backs: growth versus virtual devices, `ValueError`, `RuntimeError`. [^memgrowth]
- [Mixed precision](https://www.tensorflow.org/guide/mixed_precision) — TensorFlow guide, 2026 (last updated 2026-11-05). Rank 1. Backs: Troubleshooting, half the memory with float16. [^mp]

## Related
- `tensorflow/devices-and-performance/device-placement-and-gpu-memory.md` — why the settings behave this way.
- `tensorflow/devices-and-performance/performance-options-reference.md` — the calls and environment variables in one table.
- `tensorflow/devices-and-performance/distribution-strategies.md` — using the configured GPUs together.
- `tensorflow/install-and-versions/` — installing a TensorFlow build that sees the GPU.
