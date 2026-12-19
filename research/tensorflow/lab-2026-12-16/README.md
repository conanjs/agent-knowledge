# TensorFlow CPU lab, 2026-12-16

One run per behaviour claim, on one machine. Each `probe_<group>.py` prints lines tagged `[pNN]`; `out-<group>.txt` is its standard output and `err-<group>.txt` its standard error, from the run of 2026-12-16. User names in paths are replaced by `<user>`.

| | |
|---|---|
| Machine | Windows 11 (10.0.26300) x86_64, native (no WSL), no GPU used |
| Python | CPython 3.12.7, a virtual environment made with `python -m venv` |
| Packages | `pip install tensorflow==2.22.0 ai-edge-litert==2.4.1`, which resolved `keras` 3.16.0, `numpy` 2.5.5, `h5py` 3.14.0, `protobuf` 7.37.0, `ml_dtypes` 0.7.0; `tensorboard==2.22.0` added later (see below) |
| Environment | `TF_CPP_MIN_LOG_LEVEL=2`, `TF_ENABLE_ONEDNN_OPTS=0` (set in `_util.py`) |

| File | Probes | What it shows |
|---|---|---|
| `probe_env.py` | p50–p52 | versions, `tf.keras` is Keras 3, build info (no CUDA), no GPU on native Windows, `tf.estimator` absent |
| `probe_core.py` | p00–p08 | trace counts, Python side effects, variable creation in `tf.function`, the retracing warning, `input_signature`, `reduce_retracing`, dtype and shape errors, `GradientTape` cases, AutoGraph `while` |
| `probe_data.py`, `probe_data_random.py` | p20–p29 | shuffle/batch order, buffer size, reshuffling, cache and random maps (with and without a global seed), repeat/shuffle order, `drop_remainder`, parallel `map` timing and order, cardinality |
| `probe_keras.py` | p10–p18 | when weights are built, `fit` history, saving formats and their errors, custom objects, `safe_mode`, the `training` argument, `train_step`, callback order, a custom loop, `ModelCheckpoint` file names |
| `probe_devices.py` | p30–p35 | logical devices and the after-initialization error, soft placement, `MirroredStrategy` on two logical CPUs, `compute_average_loss`, the `mixed_float16` policy, `jit_compile=True` on CPU |
| `probe_deploy.py` | p40–p44 | checkpoints and `CheckpointManager`, SavedModel contents and signatures, `.keras` versus `model.export()`, LiteRT conversion with both interpreters, TensorBoard event files |

Two results came from setting the lab up:

- `out-install-long-path.txt`: the first `pip install`, into a virtual environment whose `site-packages` path was 95 characters long, failed with `OSError: [Errno 2] No such file or directory` on a header file whose full path was 271 characters; the machine has `LongPathsEnabled = 0`. The same install into a 38-character path succeeded.
- `out-deploy-without-tensorboard.txt`: `pip install tensorflow==2.22.0` did not install `tensorboard` (it is not in the package's requirements), and `tf.summary.scalar` raised `TBNotInstalledError` until `pip install tensorboard==2.22.0`.

The virtual environment measured 1.8 GB (`du -sh`) after the three installs. It was removed after the run; the scripts need only the two `pip install` lines above to run again.
