---
schema: knowledge-doc/v1
type: how-to
topic: tensorflow/install-and-versions
status: verified
applies-to: ["tensorflow 2.22.0 (PyPI, uploaded 2026-11-30)", "Linux x86_64 and aarch64, WSL2 on Windows 10 19044 or higher, macOS 12 or higher on arm64, native Windows x86_64 (CPU only)", "tensorflow/tensorflow Docker images", "lab: Windows 11 x86_64, CPython 3.12.7, CPU only, 2026-12-16", "GPU lab: tensorflow[and-cuda] 2.22.0 on CPython 3.12.3, Ubuntu 24.04.5 in WSL2 on Windows 11, NVIDIA GeForce GTX 1650 Ti, Windows driver 592.00, 2026-12-19"]
last-verified: 2026-12-19
last-updated: 2026-12-19
derived-from: [tensorflow/install-and-versions/install-and-versions-deep-dive.md]
tags: [tensorflow, install, pip, venv, and-cuda, cuda, cudnn, wsl2, windows, macos, docker, tensorboard, long-paths]
ranked-sources: true
---

# Installing TensorFlow 2.22 with pip or Docker

## Summary
**TL;DR:** Install TensorFlow 2.22.0 from PyPI (the Python Package Index) with pip into a virtual environment on Python 3.10 or later ✅[^pypi]. On Linux and WSL2 (Windows Subsystem for Linux 2), `pip install tensorflow[and-cuda]` also installs the NVIDIA CUDA (Compute Unified Device Architecture) libraries, so only the NVIDIA driver must already be on the machine ✅[^rel][^pip]. Native Windows and macOS installs run on the CPU (central processing unit) only: TensorFlow 2.10 was the last release that supported GPU (graphics processing unit) on native Windows, and there is no official GPU support on macOS ✅[^pip]; from 2.22.0, TensorBoard is a separate install ✅[^rel].
**Use this when:** you set up TensorFlow on a new machine, container or virtual environment; an install fails or the GPU is not found; a script fails because TensorBoard is missing.
**Not this doc:** package names, wheel platforms and the tested CUDA and cuDNN versions per release → `tensorflow/install-and-versions/packages-and-build-configurations.md`; whether Keras 2, TensorFlow Lite or Estimators are still maintained → `tensorflow/install-and-versions/project-status-and-compatibility.md`; GPU memory and placement once installed → `tensorflow/devices-and-performance/`.

## Goal & prerequisites
**End state:** a virtual environment where `import tensorflow` works and, on a machine with an NVIDIA GPU, `tf.config.list_physical_devices('GPU')` returns a list of GPU devices ✅[^pip].

Four terms used below:
- **Virtual environment (venv):** a private folder of packages for one project, like a separate toolbox per job, so one project's upgrade does not break another. `python3 -m venv tf` creates one named `tf`, and the guide calls venv the officially recommended way to create virtual environments ✅[^pip].
- **Wheel:** a pre-built package file that pip unpacks, like a flat-pack cabinet cut for one room size: its name says which Python and platform it fits. Example: `tensorflow-2.22.0-cp312-cp312-win_amd64.whl` is the CPython 3.12 wheel for 64-bit Windows ✅[^pypi].
- **Extra:** a named set of optional dependencies written in square brackets, like ordering a car "with the towing package". The 2.22.0 release declares two: `and-cuda` and `gcs-filesystem` ✅[^pypi].
- **CUDA** (Compute Unified Device Architecture, NVIDIA's GPU computing platform) and **cuDNN** (the CUDA Deep Neural Network library): the GPU libraries a GPU build was compiled against, like the cartridge model a printer accepts. The `tensorflow-2.22.0` GPU build is tested with cuDNN 9.10 and CUDA 12.5 ✅[^src].

Prerequisites (the full table of requirements per platform is in `packages-and-build-configurations.md`):
- **Python:** 2.22.0 declares `requires_python >=3.10` and ships wheels for CPython 3.10 to 3.14 ✅[^pypi]; the separate CUDA 13 build is listed for Python 3.11 to 3.14 only ✅[^pip][^src].
- **pip:** version 19.0 or higher on Linux and Windows, 20.3 or higher on macOS ✅[^pip].
- **GPU only:** an NVIDIA driver 525.60.13 or higher on Linux, 528.33 or higher for WSL on Windows ✅[^pip].
- **Native Windows:** the Microsoft Visual C++ Redistributable for Visual Studio 2015, 2017 and 2019, and long paths enabled ✅[^pip].
- **Docker route:** Docker, plus the NVIDIA Container Toolkit for GPU support on Linux ✅[^docker].

## Steps

### Linux, with or without an NVIDIA GPU
1. GPU only: install the NVIDIA GPU driver, then check that it answers ✅[^pip].
   ```bash
   nvidia-smi
   ```
2. Create and activate a virtual environment ✅[^pip].
   ```bash
   python3 -m venv tf
   source tf/bin/activate
   ```
3. Upgrade pip, since TensorFlow requires a recent version ✅[^pip].
   ```bash
   pip install --upgrade pip
   ```
4. Install TensorFlow, from PyPI and not from conda: the guide says not to install it with conda, which may not have the latest stable version ✅[^pip].
   ```bash
   pip install tensorflow[and-cuda]   # GPU users
   pip install tensorflow             # CPU users
   ```
   These are the guide's commands ✅[^pip]; its quick-start line quotes the extra, `python3 -m pip install 'tensorflow[and-cuda]'` ✅[^pip]. For 2.22.0 the extra adds the CUDA 12 pip packages (`nvidia-*-cu12`, each with a lower bound and, except `nvidia-nvshmem-cu12`, an upper bound; the full list is in `packages-and-build-configurations.md`), among them `nvidia-cudnn-cu12` from 9.10.2.21 to below 10.0 ✅[^pypi]. To pin the release, add `==2.22.0`, as the lab's `pip install tensorflow==2.22.0` did ✅[^lab-setup].
5. Only for the CUDA 13 build (Linux x86): the pip guide lists the `tensorflow_cuda13` 2.22.0 wheels, for Python 3.11 to 3.14, only as wheel URLs in its "Package location" table, which it gives for installation mechanisms that require the URL of the package; for Python 3.12 the URL is `https://storage.googleapis.com/tensorflow/versions/%222.22.0%22/tensorflow_cuda13-2.22.0-cp312-cp312-manylinux_2_27_x86_64.whl` ✅[^pip]. This build is tested with cuDNN 9.12 and CUDA 13.0 ✅[^src].
6. If the code uses `tf.summary.*` or `tf.keras.callbacks.TensorBoard`, install TensorBoard: since 2.22.0 the dependency is no longer included by default ✅[^rel]; the 2.21.0 notes already say the TensorBoard dependency "has been removed starting with TF 2.21" ✅[^rel].
   ```bash
   pip install tensorboard
   ```

### WSL2 on Windows
1. Use Windows 10 19044 or higher, which is Windows 10 version 21H2, the November 2021 update; GPU access in WSL2 is supported from that build ✅[^pip].
2. Install WSL2 and follow NVIDIA's setup for CUDA in WSL, both linked from the pip guide ✅[^pip].
3. Inside WSL2, run the Linux steps 1 to 4 and 6: the commands are the same, `pip install tensorflow[and-cuda]` for GPU and `pip install tensorflow` for CPU ✅[^pip].

   In the GPU lab of 2026-12-19 (Ubuntu 24.04.5 in WSL2, Windows driver 592.00, no CUDA toolkit installed by hand), `nvidia-smi` inside WSL2 listed the GeForce GTX 1650 Ti, and `pip install "tensorflow[and-cuda]==2.22.0"` was enough: it resolved `nvidia-cudnn-cu12` 9.29.0.40, `nvidia-cublas-cu12` 12.9.3.13 and `nvidia-cuda-runtime-cu12` 12.9.79 among the other `nvidia-*-cu12` packages, and the GPU check below listed the GPU without the library-linking fix from Troubleshooting ✅[^gpulab]. The image's `python3` had no `python3.12-venv` package, so the lab made the environment with `python3 -m venv --without-pip` and added pip from the `pip.pyz` zipapp ✅[^gpulab].

### macOS
1. Check the machine: the 2.22.0 macOS wheels are arm64 only (`macosx_12_0_arm64`) ✅[^pypi], the system requirement is macOS 12.0 (Monterey) or higher, and TensorFlow 2.16 was the last release that supported macOS x86 ✅[^pip].
2. Create a virtual environment as in Linux step 2, then upgrade pip and install ✅[^pip].
   ```bash
   pip install --upgrade pip
   pip install tensorflow
   ```
   If the machine used `pip install tensorflow-macos` before, the 2.16.1 notes say to use `pip install tensorflow` from now on ✅[^rel].
3. Expect CPU only: there is currently no official GPU support for running TensorFlow on macOS ✅[^pip].

### Native Windows (CPU only)
1. Install the Microsoft Visual C++ Redistributable for Visual Studio 2015, 2017 and 2019: starting with TensorFlow 2.1.0, its `msvcp140_1.dll` file is required, and older redistributable packages may not provide it ✅[^pip].
2. Make sure long paths are enabled on Windows ✅[^pip]. In the lab, a machine with `LongPathsEnabled = 0` failed the install in a virtual environment whose `site-packages` path was 95 characters long, and the same install into a 38-character path succeeded ✅[^lab-setup].
3. Create a virtual environment with `python -m venv`, as the lab did, in a short path ✅[^lab-setup]; activation on Windows is in `python/modules-and-packaging/virtual-environments-and-packaging.md`.
4. Install ✅[^pip].
   ```bash
   python3 -m pip install tensorflow
   ```
   In the lab, `pip install tensorflow==2.22.0 ai-edge-litert==2.4.1` on CPython 3.12.7 resolved `keras` 3.16.0, `numpy` 2.5.5, `h5py` 3.14.0, `protobuf` 7.37.0 and `ml_dtypes` 0.7.0 ✅[^lab-setup].
5. For a GPU, leave native Windows: from TensorFlow 2.11, install TensorFlow in WSL2, or install `tensorflow` or `tensorflow-cpu` and optionally try the TensorFlow-DirectML-Plugin ✅[^pip].

### Docker
1. Install Docker. For GPU support on Linux, install the NVIDIA Container Toolkit; the host then needs only the NVIDIA GPU driver, not the CUDA Toolkit, and `nvidia-container-runtime` is only available for Linux ✅[^docker].
2. Check the Docker version with `docker -v`: versions earlier than 19.03 need `nvidia-docker2` and `--runtime=nvidia`, and 19.03 or later use the `nvidia-container-toolkit` package and `--gpus all` ✅[^docker].
3. Run a CPU image ✅[^docker].
   ```bash
   docker run -it --rm tensorflow/tensorflow \
     python -c "import tensorflow as tf; print(tf.reduce_sum(tf.random.normal([1000, 1000])))"
   ```
4. Or run a GPU image (it can take a while to set up; `docker exec` reuses a container for repeated runs) ✅[^docker].
   ```bash
   docker run --gpus all -it --rm tensorflow/tensorflow:latest-gpu \
     python -c "import tensorflow as tf; print(tf.reduce_sum(tf.random.normal([1000, 1000])))"
   ```
5. Pick a tag from the `tensorflow/tensorflow` Docker Hub repository: `latest` is the latest CPU release, `nightly` the unstable nightly build, a version tag pins a release, and the `-gpu` and `-jupyter` variants can be combined, as in `latest-gpu-jupyter` ✅[^docker].

## Verify
1. **CPU check.** If a tensor is printed, the install succeeded ✅[^pip].
   ```bash
   python3 -c "import tensorflow as tf; print(tf.reduce_sum(tf.random.normal([1000, 1000])))"
   ```
2. **GPU check (Linux, WSL2).** If a list of GPU devices is printed, the install succeeded; if not, see the first row of Troubleshooting ✅[^pip].
   ```bash
   python3 -c "import tensorflow as tf; print(tf.config.list_physical_devices('GPU'))"
   ```
   The GPU lab in WSL2 printed `[PhysicalDevice(name='/physical_device:GPU:0', device_type='GPU')]`; there, `tf.test.is_built_with_cuda()` returned `True`, `tf.sysconfig.get_build_info()` printed `{'is_cuda_build': True, 'is_rocm_build': False, 'is_tensorrt_build': False}`, without the CUDA and cuDNN version keys, and `tf.config.experimental.get_device_details` returned `{'compute_capability': (7, 5), 'device_name': 'NVIDIA GeForce GTX 1650 Ti'}` ✅[^gpulab]. To read the CUDA versions in use, run a function decorated with `@tf.function(jit_compile=True)` with `TF_CPP_MIN_LOG_LEVEL=0` and look for XLA's `StreamExecutor` log line: the lab's read `Driver: 13.1.0[592.0.0]; Runtime: 12.9.0; Toolkit: 12.5.0; DNN: 9.29.0` ✅[^gpulab]. The line appears only when XLA compiles something: the lab's XLA script logged it, while its three memory runs, also at `TF_CPP_MIN_LOG_LEVEL=0`, did not ✅[^gpulab].
3. **Versions and build.** This script, the lab's `probe_env.py` with its output tags removed, prints what was installed and how it was built:
   ```python
   import sys, platform
   import tensorflow as tf, keras, numpy
   print("python", sys.version.split()[0], "|", platform.platform(), "|", platform.machine())
   print("tensorflow", tf.__version__, "| git", tf.version.GIT_VERSION, "| compiler", tf.version.COMPILER_VERSION)
   print("keras", keras.__version__, "| backend:", keras.backend.backend(), "| numpy", numpy.__version__)
   print("tf.keras is keras:", tf.keras.__name__, "| tf.keras.__version__ =", tf.keras.__version__, "| same Model class:", tf.keras.Model is keras.Model)
   bi = dict(tf.sysconfig.get_build_info())
   print("build info:", {k: bi[k] for k in sorted(bi)})
   print("is_built_with_cuda:", tf.test.is_built_with_cuda(), "| GPUs:", tf.config.list_physical_devices("GPU"), "| CPUs:", tf.config.list_physical_devices("CPU"))
   print("has tf.estimator:", hasattr(tf, "estimator"), "| has tf.lite:", hasattr(tf, "lite"), "| has tf.compat.v1:", hasattr(tf.compat, "v1"))
   ```
   In the lab run on native Windows, with `TF_CPP_MIN_LOG_LEVEL=2` and `TF_ENABLE_ONEDNN_OPTS=0` set ✅[^lab-setup], it printed ✅[^lab-env].
   ```text
   python 3.12.7 | Windows-11-10.0.26300-SP0 | AMD64
   tensorflow 2.22.0 | git v2.22.0-rc1-2-gb3c3b32d1f3 | compiler MSVC 194234435
   keras 3.16.0 | backend: tensorflow | numpy 2.5.5
   tf.keras is keras: keras._tf_keras.keras | tf.keras.__version__ = 3.16.0 | same Model class: True
   build info: {'is_cuda_build': False, 'is_rocm_build': False, 'is_tensorrt_build': False, 'msvcp_dll_names': 'msvcp140.dll,msvcp140_1.dll'}
   is_built_with_cuda: False | GPUs: [] | CPUs: [PhysicalDevice(name='/physical_device:CPU:0', device_type='CPU')]
   has tf.estimator: False | has tf.lite: True | has tf.compat.v1: True
   ```
   and on standard error ✅[^lab-gpuwarn].
   ```text
   WARNING:tensorflow:TensorFlow GPU support is not available on native Windows for TensorFlow >= 2.11. Even if CUDA/cuDNN are installed, GPU will not be used. Please use WSL2 or the TensorFlow-DirectML plugin.
   ```
   Read it this way: `tf.keras` is Keras 3 (the same `Model` class as `keras`), the Windows wheel is not a CUDA build, and the GPU list is empty ✅[^lab-env].
4. **TensorBoard, if the code needs it.** Call `tf.summary.scalar` once: without the `tensorboard` package it raised `TBNotInstalledError` in the lab ✅[^lab-tb], and after `pip install tensorboard==2.22.0` it no longer did ✅[^lab-setup].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `tf.config.list_physical_devices('GPU')` returns `[]` on Linux or WSL2 after `pip install tensorflow[and-cuda]` | The guide's most likely cause: components aren't being detected and/or conflict with the existing system CUDA installation ✅[^pip] | Link the NVIDIA libraries from the pip packages into the `tensorflow` package folder, and `ptxas` into the venv (commands below the table), then repeat the GPU check ✅[^pip] |
| `Cannot dlopen some GPU libraries. ... Skipping registering GPU devices...` | A library mismatch: in issue 62412, the `tensorflow/tensorflow:latest-gpu` image with TensorFlow 2.19.0 tried to load cuDNN 9 (`libcudnn.so.9`) while the image shipped cuDNN 8 ✅[^issue62412] | Provide the cuDNN and CUDA versions the release was tested with (table in `packages-and-build-configurations.md`), or on Linux and WSL2 let `tensorflow[and-cuda]` install them ✅[^pip]; a commenter on that issue reported solving it with `sudo apt-get -y install cudnn9-cuda-12` ✅[^issue62412] |
| `Could not find cuda drivers on your machine, GPU will not be used.` in a GPU image, while `nvidia-smi` shows the GPU | Reported for the TensorFlow 2.15 GPU image, whose device list came back empty; the same machine worked with a TF 2.14 image ✅[^issue62412] | The workaround suggested in that issue was the TF 2.14 image ✅[^issue62412]; check that the host has the NVIDIA driver and the NVIDIA Container Toolkit, the only host parts Docker GPU support needs ✅[^docker] |
| `WARNING:tensorflow:TensorFlow GPU support is not available on native Windows for TensorFlow >= 2.11.` and `GPUs: []` | Native Windows wheels have no CUDA build (`is_cuda_build: False` in the lab) ✅[^lab-env]; TensorFlow 2.10 was the last release that supported GPU on native Windows ✅[^pip] | Install in WSL2 with `tensorflow[and-cuda]`, or stay on `tensorflow-cpu` and optionally try the TensorFlow-DirectML-Plugin ✅[^pip] |
| `ERROR: Could not install packages due to an OSError: [Errno 2] No such file or directory: '...\\client_side_weighted_round_robin.upb_minitable.h'` on Windows | A path too long for Windows: in the lab the header's full path was 271 characters and the machine had `LongPathsEnabled = 0` ✅[^lab-longpath][^lab-setup] | Enable long paths, as the guide requires ✅[^pip]; in the lab, the same install into a 38-character virtual-environment path succeeded ✅[^lab-setup] |
| ``TBNotInstalledError: TensorBoard is not installed, missing implementation for tf.summary.scalar. Please install TensorBoard via `pip install tensorboard`.`` | 2.22.0 no longer includes the TensorBoard dependency (the notes say TensorFlow raises an `ImportError`) ✅[^rel]; in the lab, the installed package's requirements listed no `tensorboard` ✅[^lab-tb] | `pip install tensorboard`; in the lab, the error stopped after `pip install tensorboard==2.22.0` ✅[^lab-setup] |
| `Status: device kernel image is invalid` | The package contains no PTX (Parallel Thread Execution, NVIDIA's portable GPU code) for the GPU's architecture: packages carry PTX only for the latest supported CUDA architecture, so TensorFlow fails to load on older GPUs when `CUDA_FORCE_PTX_JIT=1` is set ✅[^pip] | Build TensorFlow from source to enable the compute capabilities ✅[^pip] |
| Installing 2.22.0 into a Python 3.9 environment | 2.22.0 declares `requires_python >=3.10` ✅[^pypi], and support for Python 3.9 was removed starting with TF 2.21 ✅[^rel] | Use Python 3.10 to 3.14 (3.11 to 3.14 for the CUDA 13 build) ✅[^pip] |
| `pip install tensorflow[and-cuda]` for 2.15 installs TensorFlow 2.14 instead, or fails with an installation error | The 2.15.0 package requested `tensorrt`-related packages that cannot be found unless the user installs them beforehand or provides additional installation flags ✅[^rel] | Use 2.15.0.post1, released for Linux x86_64 without those dependencies: pin `==2.15.0.post1`, or `==2.15.*` for the most recent compatible 2.15; a `tensorflow[and-cuda]==2.15.0` pin does not install the fixed version ✅[^rel] |
| TensorFlow does not run on an older CPU | TensorFlow binaries use AVX (Advanced Vector Extensions) instructions, which may not run on older CPUs ✅[^pip] | Use a CPU that has AVX |
| Keras 2 code fails after an upgrade to 2.16 or later | Keras 3 is the default Keras version from 2.16, and scripts may need updating ✅[^rel] | Update the code, or keep Keras 2 with `tf-keras` (steps in `project-status-and-compatibility.md`) |

Commands for the first row, from the guide, run inside the activated virtual environment ✅[^pip].
```bash
pushd $(dirname $(python -c 'print(__import__("tensorflow").__file__)'))
ln -svf ../nvidia/*/lib/*.so* .
popd
ln -sf $(find $(dirname $(dirname $(python -c "import nvidia.cuda_nvcc;
print(nvidia.cuda_nvcc.__file__)"))/*/bin/) -name ptxas -print -quit) $VIRTUAL_ENV/bin/ptxas
```

## Takeaways
- Install TensorFlow from PyPI with pip into a virtual environment, never with conda ✅[^pip]. [rule-candidate]
- For an NVIDIA GPU, use Linux or WSL2 with `tensorflow[and-cuda]` and install only the driver by hand; do not expect a GPU from native Windows or macOS ✅[^pip]. [rule-candidate]
- List `tensorboard` as its own requirement in any project that writes summaries on TensorFlow 2.22 ✅[^rel]. [rule-candidate]
- On native Windows, enable long paths before the first install; a short virtual-environment path also avoided the failure in the lab ✅[^pip][^lab-setup].
- Pin the exact release you tested, and remember a `==X.Y.Z` pin does not pick up a `.post1` fix ✅[^rel].

## Verification status
- Verified: 92 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/tensorflow/lab-2026-12-16/README.md` — lab of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7 in a `python -m venv` virtual environment, Windows 11 (10.0.26300) x86_64 native, CPU only, one run; `pip install tensorflow==2.22.0 ai-edge-litert==2.4.1` resolved `keras` 3.16.0, `numpy` 2.5.5, `h5py` 3.14.0, `protobuf` 7.37.0, `ml_dtypes` 0.7.0; `TF_CPP_MIN_LOG_LEVEL=2` and `TF_ENABLE_ONEDNN_OPTS=0`; the first install into a 95-character `site-packages` path failed on a 271-character header path with `LongPathsEnabled = 0`, and the same install into a 38-character path succeeded; `pip install tensorflow==2.22.0` did not install `tensorboard`, and `tf.summary.scalar` raised `TBNotInstalledError` until `pip install tensorboard==2.22.0`. [^lab-setup]
- `research/tensorflow/lab-2026-12-16/out-env.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_env.py`; versions, `tf.keras` is Keras 3, build info without CUDA, empty GPU list, `tf.estimator` absent, `tf.lite` present. [^lab-env]
- `research/tensorflow/lab-2026-12-16/err-env.txt` — standard error of the same run: the native-Windows GPU warning. [^lab-gpuwarn]
- `research/tensorflow/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19: Ubuntu 24.04.5 in WSL2 on Windows 11, NVIDIA GeForce GTX 1650 Ti, driver 592.00 (`nvidia-smi` in WSL2: `NVIDIA-SMI 590.62`, `Driver Version: 592.00`, `CUDA Version: 13.1`); a `--without-pip` virtual environment with pip from `pip.pyz`; `pip install "tensorflow[and-cuda]==2.22.0"` and the resolved packages (`out/pip-list-tf.txt`); one run of `gpu_env.py` (g60): CUDA build, one GPU, its details; XLA's CUDA version line from `gpu_xla.py`. [^gpulab]
- `research/tensorflow/lab-2026-12-16/out-install-long-path.txt` — the failed first install of the same lab: the `OSError: [Errno 2]` line with the full header path. [^lab-longpath]
- `research/tensorflow/lab-2026-12-16/out-deploy-without-tensorboard.txt` — the same lab with `tensorflow==2.22.0` installed and no `tensorboard`: the `TBNotInstalledError` on `tf.summary.scalar`, and the installed package's `Requires:` list without `tensorboard`. [^lab-tb]
- `tensorflow/install-and-versions/install-and-versions-deep-dive.md` — the deep dive this how-to was synthesized from.
- [Install TensorFlow with pip](https://www.tensorflow.org/install/pip?hl=en) — TensorFlow, 2026. Rank 1. Backs: install steps per platform, requirements, verification commands, Windows GPU status, wheel URLs, GPU troubleshooting and the symlink fix, PTX and AVX notes. [^pip]
- [Build from source](https://www.tensorflow.org/install/source?hl=en) — TensorFlow, 2026. Rank 1. Backs: tested cuDNN and CUDA versions of the 2.22.0 and CUDA 13 builds. [^src]
- [RELEASE.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/RELEASE.md) — TensorFlow, 2026. Rank 1. Backs: `and-cuda` since 2.14, TensorBoard no longer included in 2.22.0, Python 3.9 removed in 2.21, `tensorflow-macos`, Keras 3 default from 2.16, the 2.15.0.post1 pin caveat. [^rel]
- [tensorflow 2.22.0 metadata on PyPI](https://pypi.org/pypi/tensorflow/2.22.0/json) — TensorFlow (PyPI), 2026. Rank 1. Backs: `requires_python`, extras, `and-cuda` pins, wheel names. [^pypi]
- [Docker](https://www.tensorflow.org/install/docker) — TensorFlow, 2025. Rank 1. Backs: Docker requirements, GPU flags, image tags, run commands. [^docker]
- [Issue 62412: TF 2.15 GPU Docker image does not find GPU drivers](https://github.com/tensorflow/tensorflow/issues/62412) — GitHub issue, 2023. Rank 6. Backs: the "Could not find cuda drivers" and "Cannot dlopen some GPU libraries" reports and the reporter's cuDNN 9 fix. [^issue62412]

## Related
- `tensorflow/install-and-versions/packages-and-build-configurations.md` — every package name, the tested build table and the platform matrix.
- `tensorflow/install-and-versions/project-status-and-compatibility.md` — Keras 2, LiteRT, Estimators and the compatibility and security policies.
- `tensorflow/devices-and-performance/` — what to do with the GPU once TensorFlow sees it.
- `tensorflow/deployment/` — TensorBoard and LiteRT in use.
- `python/modules-and-packaging/virtual-environments-and-packaging.md` — virtual environments and pip in general.
- `windows/containers/windows-containers-and-wsl.md` — what WSL 2 is.
