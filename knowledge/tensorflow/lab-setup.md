---
schema: knowledge-doc/v1
type: how-to
topic: tensorflow
status: verified
applies-to: ["TensorFlow 2.22.0", "Keras 3.16.0", "ai-edge-litert 2.4.1", "tensorboard 2.22.0", "CPython 3.12.7 on Windows 11 x86_64, native, CPU only (lab run of 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, lab, probes, virtual-environment, windows, reproducibility]
ranked-sources: true
---

# TensorFlow lab setup and probe list

## Summary
**TL;DR:** The behaviour claims in the `tensorflow/` docs that are marked as lab observations come from six small Python scripts ("probes") run once on 2026-12-16 in a throwaway virtual environment with `tensorflow` 2.22.0 on native Windows, CPU only ✅[^lab]. Two `pip install` lines rebuild the environment; each probe prints lines tagged `[pNN]` that the docs quote.
**Use this when:** you want to repeat a lab observation quoted in a `tensorflow/` doc, check it on another version, or add a probe.
**Not this doc:** installing TensorFlow for real work, with GPU support → `tensorflow/install-and-versions/install-tensorflow.md`.

## Goal & prerequisites
**End state:** a virtual environment (an isolated folder of Python packages, like a separate toolbox per job, for example `C:\tfl`) in which the probe scripts in `research/tensorflow/lab-2026-12-16/` run and print the same tagged lines as the saved `out-*.txt` files.

**Prerequisites:**
- A CPython version that `tensorflow` 2.22.0 has a wheel for; the lab used CPython 3.12.7 ✅[^lab].
- On Windows, a short folder path for the environment, or long paths enabled: the official pip guide says to make sure long paths are enabled on Windows ✅[^pip].
- About 2 GB of free disk: the lab environment measured 1.8 GB with `du -sh` after all three installs ✅[^lab].
- No GPU is needed: the probes are CPU-only by design, so nothing here shows GPU memory, GPU speed or multi-GPU behaviour.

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

## Verify
Run `C:\tfl\Scripts\python probe_env.py`. The lab run printed, among other lines ✅[^lab]:

```
[p50] tensorflow 2.22.0 | git v2.22.0-rc1-2-gb3c3b32d1f3 | compiler MSVC 194234435
[p50] keras 3.16.0 | backend: tensorflow | numpy 2.5.5
[p51] is_built_with_cuda: False | GPUs: [] | CPUs: [PhysicalDevice(name='/physical_device:CPU:0', device_type='CPU')]
```

A different `keras` or `numpy` version on the second line means pip resolved newer packages than the lab had; the quoted outputs may then differ.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `pip install` ends with `OSError: [Errno 2] No such file or directory` naming a file deep inside `site-packages\tensorflow\include\...` | A Windows path over 260 characters with long paths off. In the lab, an environment whose `site-packages` path was 95 characters long failed on a header file whose full path was 271 characters, on a machine with the registry value `LongPathsEnabled` at 0; the same install into a 38-character path succeeded ✅[^lab]. The official error list has the same message with "[long path name]" ✅[^errors] | Use a short path such as `C:\tfl`, or enable long paths ✅[^pip] |
| `import tensorflow` fails with `ModuleNotFoundError: No module named 'tensorflow.python'` | The install above stopped half-way, leaving a partial package; seen in the lab after the long-path failure ✅[^lab] | Delete the environment and install again in a short path |
| `TBNotInstalledError: TensorBoard is not installed, missing implementation for tf.summary.scalar` | `tensorboard` is not installed: `pip install tensorflow==2.22.0` did not bring it in the lab ✅[^lab], and the release notes say the dependency was removed starting with 2.21 ✅[^rel] | `pip install tensorboard` |
| A warning that GPU support is not available on native Windows | Printed by TensorFlow 2.22.0 when a probe listed GPU devices on native Windows in the lab ✅[^lab] | Expected for this CPU-only lab; for GPU work see `tensorflow/install-and-versions/install-tensorflow.md` |

## Rollback
Delete the environment folder (`C:\tfl` in the steps above); nothing else is installed. The lab's own environment was removed after the run of 2026-12-16; the scripts and outputs stay in `research/tensorflow/lab-2026-12-16/`.

## Takeaways
- A lab observation in these docs is one run on one machine: re-run the probe before relying on it for another TensorFlow or Keras version.
- On Windows, create TensorFlow environments in short paths.
- Install `tensorboard` explicitly from TensorFlow 2.21 on.

## Verification status
- Verified: 14 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/` — the probe scripts, their saved outputs (`out-*.txt`, `err-*.txt`) and a README with the environment; lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run per probe. `out-install-long-path.txt` holds the failed install, `out-deploy-without-tensorboard.txt` the missing-TensorBoard error. [^lab]
- [Install TensorFlow with pip](https://www.tensorflow.org/install/pip) — TensorFlow, living. Rank 1. Backs: long paths must be enabled on Windows. [^pip]
- [Build and install error messages](https://www.tensorflow.org/install/errors) — TensorFlow, living. Rank 1. Backs: the "[long path name]" install error is a listed error. [^errors]
- [RELEASE.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/RELEASE.md) — TensorFlow, 2026. Rank 1. Backs: the TensorBoard dependency was removed starting with 2.21; `tf.summary` needs `tensorboard` installed separately. [^rel]

## Related
- `tensorflow/install-and-versions/install-tensorflow.md` — installing for real work, on every platform.
- `tensorflow/learning-path.md` — where each subtopic fits.
- `python/modules-and-packaging/virtual-environments-and-packaging.md` — what a virtual environment is.
- `machine-learning/lab-setup.md` — the lab behind the machine-learning docs.
