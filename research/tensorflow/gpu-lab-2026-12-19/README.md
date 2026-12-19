# TensorFlow GPU, Serving and TensorFlow.js lab, 2026-12-19

One run per behaviour claim that the CPU lab of 2026-12-16 (`research/tensorflow/lab-2026-12-16/`) could not make: GPU memory modes, a `memory_limit` logical device, XLA with `jit_compile=True` on a GPU, the `mixed_float16` policy on a GPU, a TensorFlow Serving REST call, and `tensorflowjs_converter`. Each script prints lines tagged `[gNN]`; `out/out-<name>.txt` is its standard output and `out/err-<name>.txt` its standard error. User names in paths are replaced by `<user>`.

## Versions

| Part | Version |
|---|---|
| Machine | Windows 11 Pro build 10.0.26300; Ubuntu 24.04.5 LTS in WSL2 (kernel 6.18.58.1-microsoft-standard-WSL2) |
| GPU | NVIDIA GeForce GTX 1650 Ti, 4096 MiB, compute capability 7.5 (Turing), no Tensor Cores |
| Driver | `nvidia-smi` in WSL2 (`out/out-nvidia-smi.txt`): `NVIDIA-SMI 590.62`, `Driver Version: 592.00`, `CUDA Version: 13.1`; XLA logged `Driver: 13.1.0[592.0.0]; Runtime: 12.9.0; Toolkit: 12.5.0; DNN: 9.29.0` |
| Python | CPython 3.12.3 (Ubuntu's `python3`), a virtual environment made with `python3 -m venv --without-pip` and pip 26.3.1 from `pip.pyz`, because the image had no `python3.12-venv`: a plain `python3 -m venv` printed the ensurepip message and still exited 0 (`out/out-venv-without-package.txt`) |
| TensorFlow venv | `pip install "tensorflow[and-cuda]==2.22.0"` resolved `keras` 3.16.0, `numpy` 2.5.5, `h5py` 3.14.0, `protobuf` 7.37.1, `ml_dtypes` 0.7.0 and the CUDA 12 pip packages: `nvidia-cublas-cu12` 12.9.3.13, `nvidia-cuda-runtime-cu12` 12.9.79, `nvidia-cuda-nvcc-cu12` 12.9.86, `nvidia-cudnn-cu12` 9.29.0.40, `nvidia-nccl-cu12` 2.32.7, `nvidia-nvshmem-cu12` 3.9.1 and the others in `out/pip-list-tf.txt` |
| TensorFlow Serving | Docker image `tensorflow/serving:2.22.0` (image id `sha256:3fc9bdec…`, 1.09 GB), CPU image; `tensorflow_model_server --version` printed `TensorFlow ModelServer: 2.22.0` and `TensorFlow Library: 2.22.0-dev0+selfbuilt`; Docker Desktop on Windows |
| tensorflowjs venv | A second virtual environment: `pip install tensorflowjs==4.22.0` resolved `tensorflow` 2.19.0, `tf_keras` 2.19.0, `keras` 3.16.0, `jax` 0.11.2, `flax` 0.12.12, `numpy` 2.1.3, `tensorflow-decision-forests` 1.12.0, `ydf` 0.16.0, `tensorflow-hub` 0.16.1, `protobuf` 5.29.6, `setuptools` 84.2.1 |
| TensorFlow.js | `@tensorflow/tfjs` 4.22.0 (pure JavaScript, CPU backend) on Node.js 24.22.1 on Windows |

## How it was run

No CUDA toolkit or cuDNN was installed by hand: the GPU stack was the Windows driver plus the `nvidia-*-cu12` pip wheels that the `and-cuda` extra pulled in. `sudo` in WSL2 needs V's password, so nothing was installed with `apt`; that is why the environments were made with `--without-pip`.

```console
$ python3 -m venv --without-pip tf && tf/bin/python pip.pyz install pip
$ tf/bin/python -m pip install "tensorflow[and-cuda]==2.22.0"
$ tf/bin/python gpu_env.py > out/out-env.txt 2> out/err-env.txt
$ for m in default growth limit; do TF_CPP_MIN_LOG_LEVEL=0 tf/bin/python gpu_memory.py $m > out/out-memory-$m.txt 2> out/err-memory-$m.txt; done
$ TF_CPP_MIN_LOG_LEVEL=0 tf/bin/python gpu_xla.py > out/out-xla.txt 2> out/err-xla.txt
$ CUDA_VISIBLE_DEVICES= TF_CPP_MIN_LOG_LEVEL=0 tf/bin/python gpu_xla.py > out/out-xla-cpu-only.txt 2> out/err-xla-cpu-only.txt
$ tf/bin/python gpu_mixed_precision.py > out/out-mixed-precision.txt 2> out/err-mixed-precision.txt
$ tf/bin/python export_model.py <scratch>/tfmodels > out/out-export.txt      # writes <scratch>/tfmodels/my_model/1
$ tf/bin/saved_model_cli show --dir <scratch>/tfmodels/my_model/1 --tag_set serve --signature_def serving_default
```

TensorFlow Serving, from PowerShell on Windows, with the SavedModel folder on a Windows path:

```console
> docker run -d --name gpulab-tfserving -p 8500:8500 -p 8501:8501 `
    --mount "type=bind,source=<scratch>\tfmodels\my_model,target=/models/my_model" `
    -e MODEL_NAME=my_model tensorflow/serving:2.22.0
> bash serving_calls.sh > out/out-serving-rest.txt        # seven curl calls, after the "Exporting HTTP/REST API" log line
> docker logs gpulab-tfserving > out/out-serving-log.txt; docker exec gpulab-tfserving tensorflow_model_server --version
> docker rm -f gpulab-tfserving
```

`tensorflowjs_converter`, in its own virtual environment, as the converter's README advises:

```console
$ python3 -m venv --without-pip tfjs && tfjs/bin/python pip.pyz install pip
$ tfjs/bin/python -m pip install tensorflowjs==4.22.0
$ tfjs/bin/tensorflowjs_converter --input_format=tf_saved_model --output_format=tfjs_graph_model \
    --signature_name=serving_default --saved_model_tags=serve <scratch>/tfmodels/my_model/1 <scratch>/web_model
      # failed: out/err-tfjs-converter-fresh-install.txt
$ tfjs/bin/python -m pip install "protobuf==6.31.1"     # out/out-tfjs-protobuf-upgrade.txt; the same command failed again:
      # out/err-tfjs-converter-after-protobuf.txt
$ tfjs/bin/python -m pip install "setuptools<81"        # out/out-tfjs-setuptools-downgrade.txt; resolved 80.10.2
$ tfjs/bin/tensorflowjs_converter ...                    # the same command: out/out-tfjs-converter.txt, exit 0
$ tfjs/bin/python -m pip list > out/pip-list-tfjs.txt    # the converter environment after both fixes
> node tfjs_load.mjs <scratch>\web_model                 # in a folder with npm install @tensorflow/tfjs@4.22.0
```

## Probes and what each showed

| Script | Tags | Output | Shows |
|---|---|---|---|
| `gpu_env.py` | g60 | `out-env.txt` | TensorFlow 2.22.0, Keras 3.16.0; `is_built_with_cuda: True`; one GPU, `{'compute_capability': (7, 5), 'device_name': 'NVIDIA GeForce GTX 1650 Ti'}` |
| `gpu_memory.py default` | g61 | `out-memory-default.txt`, `err-memory-default.txt` | No memory setting: standard error logged `Created device /job:localhost/replica:0/task:0/device:GPU:0 with 2240 MB memory`; after a first 4 MiB operation `nvidia-smi` showed 2342 MiB of 4096 MiB used (33 MiB before), and still 2342 MiB after a 512 MiB tensor; `set_memory_growth` after the first operation raised `RuntimeError: Physical devices cannot be modified after being initialized` |
| `gpu_memory.py growth` | g62 | `out-memory-growth.txt`, `err-memory-growth.txt` | `set_memory_growth(gpu, True)` before the first operation: the same `with 2240 MB memory` log line, but `nvidia-smi` showed 114 MiB used after the first operation and 626 MiB after the 512 MiB tensor; the late call raised the same `RuntimeError` |
| `gpu_memory.py limit` | g63 | `out-memory-limit.txt`, `err-memory-limit.txt` | One logical device with `memory_limit=1024`: logged `with 1024 MB memory`; `nvidia-smi` showed 1124 MiB used; a 512 MiB tensor fitted, a 1536 MiB tensor raised `ResourceExhaustedError: ... OOM when allocating tensor with shape[402653184] and type float ... by allocator GPU_0_bfc`, with the allocator's summary `pool size 1.00GiB, pool limit 1.00GiB` on standard error; `set_memory_growth` on that GPU, before and after initialization, raised `ValueError: Cannot set memory growth on device when virtual devices configured` |
| `gpu_xla.py` | g64 | `out-xla.txt`, `err-xla.txt`; `out-xla-cpu-only.txt`, `err-xla-cpu-only.txt` | `@tf.function(jit_compile=True)` of `reduce_sum(a * b + a)` returned 8.0 on `GPU:0`; a repeated call kept 1 trace, a new shape `[8]` made 2; the HLO module's first line and a `fusion` in the optimized HLO; `Compiled cluster using XLA!` on standard error. The OpenXLA page's function body `return tf.unique(x)`, with `jit_compile=True` added (the page's snippet uses plain `@tf.function`), compiled and returned `y=[1, 2]`, `idx=[0, 0, 1]`; its HLO root has the bounded dynamic shape `s32[<=3]`; the script printed no device for this call. The same results in the CPU-only run with `CUDA_VISIBLE_DEVICES=` (`step` then ran on `CPU:0`) |
| `gpu_mixed_precision.py` | g65 | `out-mixed-precision.txt` | `keras.config.set_dtype_policy("mixed_float16")`: `compile` gave a `LossScaleOptimizer` around `RMSprop`; a `Dense` layer computed in float16 with a float32 kernel placed on `GPU:0`, its output float16 and the model's `Activation(..., dtype="float32")` output float32; `initial_scale` 32768.0 before `fit` (the optimizer was not built yet); after 2 epochs of 8 steps the loss scale was still 32768.0 and the losses 2.8413 and 2.3379. No time was measured |
| `export_model.py` | g66 | `out-export.txt`, `out-saved-model-cli.txt` | A `Dense(1)` model with weights 2 and 3 and bias 1 predicted `[[9.0]]` for `[[1, 2]]`; `model.export()` wrote signatures `['serve', 'serving_default']`, input `keras_tensor` (float32, `[None, 2]`), output `output_0`; `saved_model_cli` printed `Method name is: tensorflow/serving/predict` |
| `serving_calls.sh` | — | `out-serving-rest.txt`, `out-serving-log.txt` | The server logged `Successfully loaded servable version {name: my_model version: 1}` and `Exporting HTTP/REST API at:localhost:8501 ...`. Status: version `"1"`, `"state": "AVAILABLE"`, `"error_code": "OK"`. `instances` `[[1.0, 2.0]]` gave `"predictions": [[9.0]]`, also at `/versions/1:predict`; columnar `inputs` with two rows gave `"outputs": [[9.0], [1.0]]`; the model name `half` gave `HTTP/1.1 404 Not Found` with `"Servable not found for request: Latest(half)"`; a body with both keys gave `HTTP/1.1 400 Bad Request`, `... expecting only one of 'inputs' or 'instances' keys to exist`; `/metadata` listed the signatures `serving_default`, `serve` and `__saved_model_init_op`. The model was exported on the GPU machine and served by the CPU image without a device error |
| `tensorflowjs_converter` | g67 | `out-tfjs-converter*.txt`, `err-tfjs-converter*.txt` | Fresh install: the import failed with `google.protobuf.runtime_version.VersionError: Detected incompatible Protobuf Gencode/Runtime versions when loading yggdrasil_decision_forests/dataset/data_spec.proto: gencode 6.31.1 runtime 5.29.6`. After `protobuf==6.31.1` (pip warned that `tensorflow` 2.19.0 requires `protobuf<6.0.0dev`): `ModuleNotFoundError: No module named 'pkg_resources'` from `tensorflow_hub`. After `setuptools<81`: exit 0, `--version` printed `tensorflowjs 4.22.0` with `keras 2.19.0`, `tensorflow 2.19.0`; the output folder held `model.json` (1973 bytes) and `group1-shard1of1.bin` (12 bytes) |
| `python3 -m venv` (no `--without-pip`) | — | `out-venv-without-package.txt` | Without `python3.12-venv`: "The virtual environment was not created successfully because ensurepip is not available", `apt install python3.12-venv`, "You may need to use sudo with that command"; exit code 0 |
| `pip list` (tfjs venv) | — | `pip-list-tfjs.txt` | After both fixes: `tensorflow` 2.19.0, `tensorflow-hub` 0.16.1, `tensorflowjs` 4.22.0, `protobuf` 6.31.1, `setuptools` 80.10.2, `ydf` 0.16.0, no `nvidia-*` packages |
| `tfjs_load.mjs` | g68 | `out-tfjs-load.txt` | `model.json` had `format: graph-model`, `generatedBy: 2.22.0`, `convertedBy: TensorFlow.js Converter v4.22.0`; `tf.loadGraphModel(tf.io.fromMemory(...))` returned an object whose class is `GraphModel` (`instanceof tf.GraphModel: true`); input `keras_tensor` `[-1, 2]` float32; `predict([[1, 2]])` gave `[[9]]` |

## Limits

- One machine, one GPU, one run per claim.
- No speed claims: the GTX 1650 Ti has no Tensor Cores, so a `mixed_float16` timing on it would mislead; no script prints a time.
- The memory numbers are WSL2 numbers: the default mode logged 2240 MB for a card that `nvidia-smi` reports as 4096 MiB, and the lab did not establish how TensorFlow chose that figure. Native Linux may differ.
- TensorFlow Serving ran in the CPU image; the GPU image `tensorflow/serving:2.22.0-gpu` was not run. The gRPC port was published but not called. The `regress` and `classify` endpoints were not called.
- TensorFlow.js was loaded in Node.js with the pure-JavaScript CPU backend, not in a browser and not with `@tensorflow/tfjs-node`; the WebGL warm-up was not exercised.
- The `tensorflowjs` dependency failures belong to the versions pip resolved on 2026-12-19; later resolutions may differ.

The virtual environments, the pip and npm caches, the SavedModel and the converted model lived outside the repository and were deleted after the runs; the `tensorflow/serving:2.22.0` image was removed.
