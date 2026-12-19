---
schema: knowledge-doc/v1
type: how-to
topic: tensorflow
status: verified
applies-to: ["TensorFlow 2.22.0", "Keras 3.16.0", "ai-edge-litert 2.4.1", "tensorboard 2.22.0", "CPython 3.12.7 on Windows 11 x86_64, native, CPU only (lab run of 2026-12-16)", "GPU lab of 2026-12-19: TensorFlow 2.22.0 with the and-cuda extra, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, NVIDIA GeForce GTX 1650 Ti; tensorflow/serving:2.22.0 in Docker; tensorflowjs 4.22.0; @tensorflow/tfjs 4.22.0 on Node.js 24.22.1"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [tensorflow, lab, probes, virtual-environment, windows, reproducibility, gpu, wsl2, tensorflow-serving, tensorflowjs]
ranked-sources: true
---

# TensorFlow lab setup and probe list

## Summary
**TL;DR:** The behaviour claims in the `tensorflow/` docs that are marked as lab observations come from two labs. The CPU lab: six small Python scripts ("probes") run once on 2026-12-16 in a throwaway virtual environment with `tensorflow` 2.22.0 on native Windows, CPU only ✅[^lab]; each prints lines tagged `[pNN]`. The GPU lab: scripts run once on 2026-12-19 with `tensorflow[and-cuda]` 2.22.0 in WSL2 (Windows Subsystem for Linux 2) on an NVIDIA GeForce GTX 1650 Ti, plus one TensorFlow Serving container and one `tensorflowjs_converter` run; its lines are tagged `[gNN]` ✅[^gpulab].
**Use this when:** you want to repeat a lab observation quoted in a `tensorflow/` doc, check it on another version, or add a probe.
**Not this doc:** installing TensorFlow for real work, with GPU support → `tensorflow/install-and-versions/install-tensorflow.md`.

## Goal & prerequisites
**End state:** a virtual environment (an isolated folder of Python packages, like a separate toolbox per job, for example `C:\tfl`) in which the probe scripts in `research/tensorflow/lab-2026-12-16/` run and print the same tagged lines as the saved `out-*.txt` files; for the GPU lab, a second environment in WSL2 in which the scripts in `research/tensorflow/gpu-lab-2026-12-19/` find the GPU, plus a Serving container and a converter environment.

**Prerequisites:**
- A CPython version that `tensorflow` 2.22.0 has a wheel for; the lab used CPython 3.12.7 ✅[^lab].
- On Windows, a short folder path for the environment, or long paths enabled: the official pip guide says to make sure long paths are enabled on Windows ✅[^pip].
- About 2 GB of free disk: the lab environment measured 1.8 GB with `du -sh` after all three installs ✅[^lab].
- No GPU is needed for the CPU lab: its probes are CPU-only by design, so they show no GPU memory, GPU speed or multi-GPU behaviour.
- For the GPU lab: Linux or WSL2 with an NVIDIA GPU and driver, Docker for TensorFlow Serving, and Node.js for loading the TensorFlow.js output. The lab machine had one GeForce GTX 1650 Ti (4096 MiB, compute capability 7.5), Windows driver 592.00, Ubuntu 24.04.5 in WSL2, Docker Desktop and Node.js 24.22.1 ✅[^gpulab]. That card belongs to the GTX 16 series, which NVIDIA's comparison table lists without Tensor Cores ✅[^nv-compare], so the GPU lab measured no speed. Nothing in it shows several GPUs.

## Steps
1. Create the environment in a short path and install the pinned packages:
   ```
   python -m venv C:\tfl
   C:\tfl\Scripts\python -m pip install "tensorflow==2.22.0" "ai-edge-litert==2.4.1"
   C:\tfl\Scripts\python -m pip install "tensorboard==2.22.0"
   ```
   In the lab run the first line resolved `keras` 3.16.0, `numpy` 2.5.5, `h5py` 3.14.0, `protobuf` 7.37.0 and `ml_dtypes` 0.7.0 ✅[^lab]. The third line is needed because, since 2.21, TensorFlow no longer depends on TensorBoard ✅[^rel].
2. Go to the probe folder: `cd research/tensorflow/lab-2026-12-16`.
3. Run one probe and keep both streams, for example `C:\tfl\Scripts\python probe_core.py > out-core.txt 2> err-core.txt`.
4. Compare the `[pNN]` lines with the saved output of the same name. Lines with random values (shuffles, dropout masks, timings) differ between runs; the docs quote them as one run's values.

The probes and what each shows:

| Script | Tags | Shows | Quoted by |
|---|---|---|---|
| `probe_env.py` | p50–p52 | Versions; `tf.keras` is Keras 3; the build has no CUDA; no GPU on native Windows; `tf.estimator` is absent | `install-and-versions/`, `keras/` |
| `probe_core.py` | p00–p08 | Trace counts per argument kind; Python side effects run at trace time; variable creation inside `tf.function`; the retracing warning; `input_signature` and `reduce_retracing`; dtype and shape errors; `GradientTape` cases; an AutoGraph `while` loop | `core/` |
| `probe_data.py`, `probe_data_random.py` | p20–p29 | `shuffle`/`batch` order; buffer size; reshuffling; `cache` and random `map`, with and without a global seed; `repeat`/`shuffle` order; `drop_remainder`; parallel `map` timing and order; cardinality | `data/` |
| `probe_keras.py` | p10–p18 | When weights are built; `fit` history; saving formats and their errors; custom objects and `safe_mode`; the `training` argument; `train_step`; callback order; a custom loop; `ModelCheckpoint` file names | `keras/` |
| `probe_devices.py` | p30–p35 | Logical CPU devices and the after-initialization error; soft placement; `MirroredStrategy` on two logical CPUs; `compute_average_loss`; the `mixed_float16` policy; `jit_compile=True` on CPU | `devices-and-performance/` |
| `probe_deploy.py` | p40–p44 | Checkpoints and `CheckpointManager`; SavedModel files and signatures; `.keras` versus `model.export()`; LiteRT conversion with both interpreters; TensorBoard event files | `deployment/` |

**GPU lab (2026-12-19), in WSL2:**

5. Create the environment. The lab's Ubuntu image had no `python3.12-venv` package, so it made the environment without pip and added pip from the official `pip.pyz` zipapp, then installed the GPU build ✅[^gpulab]:
   ```
   python3 -m venv --without-pip ~/gpulab/tf
   ~/gpulab/tf/bin/python pip.pyz install pip
   ~/gpulab/tf/bin/python -m pip install "tensorflow[and-cuda]==2.22.0"
   ```
   The install resolved `keras` 3.16.0, `numpy` 2.5.5, `protobuf` 7.37.1, `nvidia-cudnn-cu12` 9.29.0.40 and `nvidia-cublas-cu12` 12.9.3.13, among other `nvidia-*-cu12` packages ✅[^gpulab].
6. Run each script from `research/tensorflow/gpu-lab-2026-12-19/`, keeping both streams. Set `TF_CPP_MIN_LOG_LEVEL=0` for `gpu_memory.py` and `gpu_xla.py`, whose evidence includes TensorFlow's own log lines, and run `gpu_memory.py` once per mode, since the memory mode is fixed per process: `TF_CPP_MIN_LOG_LEVEL=0 ~/gpulab/tf/bin/python gpu_memory.py growth > out/out-memory-growth.txt 2> out/err-memory-growth.txt`.
7. Export the SavedModel with `export_model.py <folder>`, start `tensorflow/serving:2.22.0` with that folder mounted, and run `serving_calls.sh`; the README has the exact `docker run` line ✅[^gpulab].
8. Convert the same SavedModel in a separate environment with `tensorflowjs==4.22.0` (it needed two dependency fixes; see Troubleshooting), then load the output with `node tfjs_load.mjs <web_model folder>` in a folder where `@tensorflow/tfjs@4.22.0` is installed ✅[^gpulab].

| Script | Tags | Shows | Quoted by |
|---|---|---|---|
| `gpu_env.py` | g60 | Versions; a CUDA build; the GPU and its compute capability | `install-and-versions/install-tensorflow.md`, `devices-and-performance/configure-gpus-and-memory.md`, `devices-and-performance/performance-options-reference.md` |
| `gpu_memory.py` | g61–g63 | The default, memory-growth and `memory_limit` modes: the `Created device ... MB memory` log line, `nvidia-smi` use, the over-limit out-of-memory error, the after-initialization errors | `devices-and-performance/` |
| `gpu_xla.py` | g64 | `jit_compile=True` on the GPU (and on the CPU with `CUDA_VISIBLE_DEVICES=`): result, traces per shape, HLO, the OpenXLA page's `tf.unique` example | `devices-and-performance/mixed-precision-and-xla.md` |
| `gpu_mixed_precision.py` | g65 | The `mixed_float16` policy on the GPU: dtypes, `LossScaleOptimizer` after `compile`, the loss scale through `fit`; no timing | `devices-and-performance/mixed-precision-and-xla.md` |
| `export_model.py`, `serving_calls.sh` | g66 | A one-layer model with known weights, exported and served over REST | `deployment/serve-a-model-with-tensorflow-serving.md` |
| `tensorflowjs_converter`, `tfjs_load.mjs` | g67–g68 | Conversion to a graph model and loading it with `tf.loadGraphModel` in Node.js | `deployment/convert-to-litert-and-tensorflow-js.md` |

## Verify
Run `C:\tfl\Scripts\python probe_env.py`. The lab run printed, among other lines ✅[^lab]:

```
[p50] tensorflow 2.22.0 | git v2.22.0-rc1-2-gb3c3b32d1f3 | compiler MSVC 194234435
[p50] keras 3.16.0 | backend: tensorflow | numpy 2.5.5
[p51] is_built_with_cuda: False | GPUs: [] | CPUs: [PhysicalDevice(name='/physical_device:CPU:0', device_type='CPU')]
```

A different `keras` or `numpy` version on the second line means pip resolved newer packages than the lab had; the quoted outputs may then differ.

For the GPU lab, run `~/gpulab/tf/bin/python gpu_env.py`. The run of 2026-12-19 printed, among other lines ✅[^gpulab]:

```
[g60] tensorflow 2.22.0 | keras 3.16.0 | python 3.12.3
[g60] is_built_with_cuda: True
[g60] details: {'compute_capability': (7, 5), 'device_name': 'NVIDIA GeForce GTX 1650 Ti'}
```

An empty GPU list there is an install or driver problem, not a lab result: see `tensorflow/install-and-versions/install-tensorflow.md`.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `pip install` ends with `OSError: [Errno 2] No such file or directory` naming a file deep inside `site-packages\tensorflow\include\...` | A Windows path over 260 characters with long paths off. In the lab, an environment whose `site-packages` path was 95 characters long failed on a header file whose full path was 271 characters, on a machine with the registry value `LongPathsEnabled` at 0; the same install into a 38-character path succeeded ✅[^lab]. The official error list has the same message with "[long path name]" ✅[^errors] | Use a short path such as `C:\tfl`, or enable long paths ✅[^pip] |
| `import tensorflow` fails with `ModuleNotFoundError: No module named 'tensorflow.python'` | The install above stopped half-way, leaving a partial package; seen in the lab after the long-path failure ✅[^lab] | Delete the environment and install again in a short path |
| `TBNotInstalledError: TensorBoard is not installed, missing implementation for tf.summary.scalar` | `tensorboard` is not installed: `pip install tensorflow==2.22.0` did not bring it in the lab ✅[^lab], and the release notes say the dependency was removed starting with 2.21 ✅[^rel] | `pip install tensorboard` |
| A warning that GPU support is not available on native Windows | Printed by TensorFlow 2.22.0 when a probe listed GPU devices on native Windows in the lab ✅[^lab] | Expected for this CPU-only lab; for GPU work see `tensorflow/install-and-versions/install-tensorflow.md` |
| `python3 -m venv` prints "The virtual environment was not created successfully because ensurepip is not available" and `apt install python3.12-venv`, yet exits 0 | Ubuntu 24.04.5's `python3` without the `python3.12-venv` package, in the GPU lab's WSL2 image (`out/out-venv-without-package.txt`) ✅[^gpulab] | Install the package; the message adds "You may need to use sudo with that command" ✅[^gpulab]. In the lab, `sudo` needed a password the lab did not have, so it created the environment with `--without-pip` and installed pip with `python pip.pyz install pip` ✅[^gpulab]. A script that creates the environment cannot rely on the exit code: read the output |
| `tensorflowjs_converter` fails at import in a fresh environment: first a protobuf `VersionError`, then `No module named 'pkg_resources'` | Versions that `pip install tensorflowjs==4.22.0` resolved on 2026-12-19 in the GPU lab ✅[^gpulab] | The lab's two fixes, `protobuf==6.31.1` then `setuptools<81`, are described in `tensorflow/deployment/convert-to-litert-and-tensorflow-js.md`, Troubleshooting |

## Rollback
Delete the environment folder (`C:\tfl` in the steps above); nothing else is installed. The lab's own environment was removed after the run of 2026-12-16; the scripts and outputs stay in `research/tensorflow/lab-2026-12-16/`.

For the GPU lab, delete the two WSL2 environments, the pip cache, the exported and converted models and the Node.js folder with its npm cache, and remove the container and the image (`docker rm -f <container>`, `docker rmi tensorflow/serving:2.22.0`). The GPU lab's own copies were removed after the run of 2026-12-19; the scripts and outputs stay in `research/tensorflow/gpu-lab-2026-12-19/`.

## Takeaways
- A lab observation in these docs is one run on one machine: re-run the probe before relying on it for another TensorFlow or Keras version.
- On Windows, create TensorFlow environments in short paths.
- Install `tensorboard` explicitly from TensorFlow 2.21 on.
- Give `tensorflowjs` its own environment, and pin the versions that converted once, before relying on a fresh resolution.
- Read GPU lab numbers as one WSL2 run on a card without Tensor Cores: dtypes, errors and memory modes, never speed.

## Verification status
- Verified: 26 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/tensorflow/lab-2026-12-16/` — the probe scripts, their saved outputs (`out-*.txt`, `err-*.txt`) and a README with the environment; lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run per probe. `out-install-long-path.txt` holds the failed install, `out-deploy-without-tensorboard.txt` the missing-TensorBoard error. [^lab]
- `research/tensorflow/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19: TensorFlow 2.22.0 with the `and-cuda` extra, Keras 3.16.0, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, NVIDIA GeForce GTX 1650 Ti (driver 592.00); `tensorflow/serving:2.22.0`; `tensorflowjs` 4.22.0 in its own environment; `@tensorflow/tfjs` 4.22.0 on Node.js 24.22.1. One run per claim; the README lists commands, versions and every output file, including the two failed converter runs. [^gpulab]
- [Install TensorFlow with pip](https://www.tensorflow.org/install/pip) — TensorFlow, living. Rank 1. Backs: long paths must be enabled on Windows. [^pip]
- [Build and install error messages](https://www.tensorflow.org/install/errors) — TensorFlow, living. Rank 1. Backs: the "[long path name]" install error is a listed error. [^errors]
- [RELEASE.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/RELEASE.md) — TensorFlow, 2026. Rank 1. Backs: the TensorBoard dependency was removed starting with 2.21; `tf.summary` needs `tensorboard` installed separately. [^rel]
- [Compare Current and Previous GeForce Series of Graphics Cards](https://www.nvidia.com/en-us/geforce/graphics-cards/compare/) — NVIDIA, 2026. Rank 1. Backs: the GTX 16 Series column has no Tensor Cores ("-" in the "Tensor Cores (AI)" row). [^nv-compare]

## Related
- `tensorflow/install-and-versions/install-tensorflow.md` — installing for real work, on every platform.
- `tensorflow/learning-path.md` — where each subtopic fits.
- `python/modules-and-packaging/virtual-environments-and-packaging.md` — what a virtual environment is.
- `machine-learning/lab-setup.md` — the lab behind the machine-learning docs.
