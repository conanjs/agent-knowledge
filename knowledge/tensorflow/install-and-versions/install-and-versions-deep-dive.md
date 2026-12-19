---
schema: deep-dive/v1
topic: tensorflow/install-and-versions
status: verified
last-verified: 2026-12-16
applies-to: ["tensorflow 2.22.0 (PyPI, uploaded 2026-11-30)", "tensorflow 2.16–2.21 for the release history", "tf-keras (Keras 2)", "ai-edge-litert (LiteRT)"]
last-updated: 2026-12-19
synthesized-into:
  - { path: tensorflow/install-and-versions/install-tensorflow.md, on: 2026-12-16 }
  - { path: tensorflow/install-and-versions/packages-and-build-configurations.md, on: 2026-12-16 }
  - { path: tensorflow/install-and-versions/project-status-and-compatibility.md, on: 2026-12-16 }
tags: [tensorflow, install, pip, cuda, cudnn, wsl2, docker, keras, tf-keras, litert, tensorflow-lite, versions, security-patches]
ranked-sources: true
---

# TensorFlow 2.22 installation, tested build configurations and project status

## Summary

**TL;DR:** TensorFlow is officially released only to PyPI, and each minor release in the tested build configurations table lists one Python range and, for GPU builds, one cuDNN and CUDA pair: for 2.22.0 that is Python 3.10-3.14 with cuDNN 9.10 and CUDA 12.5, and, for the separate `tensorflow-cuda13` build, Python 3.11-3.14 with cuDNN 9.12 and CUDA 13.0 ✅[^pip][^src]. On Linux and WSL2 (Windows Subsystem for Linux 2), `pip install tensorflow[and-cuda]` pulls the matching NVIDIA libraries; native Windows has had no GPU support after 2.10, the last release with it ✅[^pip]. Several names changed: `tensorflow-gpu` was removed, Keras 2 lives on as `tf-keras`, and TensorFlow Lite is now LiteRT.

**Use this when:** you install or upgrade TensorFlow on Linux, macOS, Windows or WSL2; you pick a Docker image; you see a GPU-not-found or library-mismatch message; you need to know whether a TensorFlow component (Keras 2, TensorFlow Lite, Estimators, Addons, TensorFlow.js) is current, renamed or in maintenance; or you decide how long to stay on an old release.

**Depth:** the pip packages and extras, the install steps per platform, the tested build configurations of 2.16 to 2.22, the Docker images, the version compatibility guarantees, the security patch policy, the status of each renamed or retired component as the projects state it, six common misconceptions, and the conflicts between the project's own pages. It does not cover the APIs themselves, building from source in depth, or GPU tuning at run time.

## 1. Mental model

**The problem.** A TensorFlow wheel is a compiled build, and the project lists for each minor release (one row per version, for example `tensorflow-2.22.0`) the Python versions, compiler and build tool it was tested with, plus the cuDNN and CUDA versions for GPU builds ✅[^src]. Outside that list you are on a combination nobody tested.

**The thesis.** Let pip pick the build. The guide recommends pip "since TensorFlow is only officially released to PyPI", and says not to install TensorFlow with conda, which may not have the latest stable version ✅[^pip]. On Linux and WSL2 the `and-cuda` extra then installs the NVIDIA libraries the release expects (§3.1), so you install only the NVIDIA driver by hand.

**Analogy.** A TensorFlow GPU wheel is like a spare part made for one model year of a car: it fits the Python, CUDA and cuDNN versions it was built against. The "tested build configurations" table is the parts catalogue that says which model year each part fits. For example, the row for `tensorflow-2.22.0` says Python 3.10-3.14, cuDNN 9.10, CUDA 12.5 (§5.1).

**Scope.** Installing, versions, and the projects' own statements about their components on 2026-12-16. Other docs in `knowledge/tensorflow/` cover the APIs.

## 2. Concept architecture

### 2.1 The pip packages

| Name | What it is |
|---|---|
| `tensorflow` | The main package. Its 2.22.0 wheels cover CPython 3.10 to 3.14 on macOS arm64, Linux x86_64 and aarch64 (tagged `manylinux_2_27`) and Windows x86_64 (`win_amd64`), uploaded on 2026-11-30 ✅[^pypi] |
| `tensorflow[and-cuda]` | An optional install method for Linux, added in 2.14, that installs the necessary NVIDIA CUDA libraries through pip, as long as the NVIDIA driver is already installed; aside from the driver, no other pre-existing NVIDIA CUDA packages are necessary ✅[^rel] |
| `tensorflow-cpu`, `tf-nightly`, `tensorflow_cuda13` | `tensorflow-cpu` is the CPU-only build and `tf-nightly` the preview (nightly) build; for Linux x86, 2.22.0 also has a separate `tensorflow_cuda13` wheel labelled "GPU support (CUDA 13)", listed for Python 3.11 to 3.14 ✅[^pip] |
| `tensorflow-intel` | Since 2.10, Windows CPU builds for x86/x64 are built, maintained, tested and released by Intel; installing the Windows-native `tensorflow` or `tensorflow-cpu` package installs Intel's `tensorflow-intel` package, provided as-is ✅[^pip] |
| `tensorflow-gpu`, `tensorflow-macos` | `tensorflow-gpu` removed; `tensorflow-macos` superseded. 2.12 removed `tensorflow-gpu` and `tf-nightly-gpu` and replaced them with packages that direct users to switch to `tensorflow` or `tf-nightly`; the 2.16.1 notes tell Apple Silicon users who installed `tensorflow-macos` to use `pip install tensorflow` from now on ✅[^rel] |

### 2.2 The Keras family

- **Keras 3** (`keras`): from TensorFlow 2.16, Keras 3.0 is the default Keras version ✅[^rel]; the `tensorflow` 2.22.0 package depends on `keras>=3.12.0` ✅[^pypi].
- **TF-Keras** (`tf-keras`, imported as `tf_keras`): "a pure TensorFlow implementation of Keras, based on the legacy tf.keras codebase"; the README adds that the "main" version of Keras is now Keras 3, a multi-backend implementation supporting JAX, PyTorch and TensorFlow ✅[^tfkeras].
- **`TF_USE_LEGACY_KERAS=1`**: the environment variable that switches `tf.keras` to Keras 2 (§4.4).

### 2.3 On-device and web runtimes

"TensorFlow Lite is now LiteRT": existing `.tflite` models run on LiteRT without changes; in Python, `tflite-runtime` is replaced by `ai-edge-litert`; on the web, `@tensorflow/tfjs-tflite` is replaced by `@litertjs/core` (LiteRT.js); and TensorFlow Lite Micro stays at `tensorflow/tflite-micro` ✅[^litertmig]. The `tf.lite` module still ships inside the `tensorflow` package (§6.3).

### 2.4 What the compatibility guarantee covers

- **Public API**: all the documented Python functions and classes in the `tensorflow` module and its submodules, except private symbols (names starting with `_`) and experimental and `tf.contrib` symbols; a symbol that is reachable but not documented is not public. The guarantee also covers `tf.compat` (deprecated, with no fixes other than for vulnerabilities), the C API in `tensorflow/c/c_api.h` and a listed set of protocol buffer files ✅[^ver].
- **Serialized data**: a SavedModel contains one or more graphs encoded as GraphDefs and a checkpoint with the saved tensor values of variables; each GraphDef carries a version number separate from the TensorFlow version ✅[^ver].

## 3. How it works

### 3.1 What pip installs

1. **Python check.** The `tensorflow` 2.22.0 release declares `requires_python >=3.10` ✅[^pypi].
2. **The extra.** For `tensorflow[and-cuda]`, release 2.22.0 adds CUDA 12 pip packages: `nvidia-cublas-cu12`, `nvidia-cuda-cupti-cu12`, `nvidia-cuda-nvcc-cu12`, `nvidia-cuda-nvrtc-cu12` and `nvidia-cuda-runtime-cu12` (each at least a 12.5 release and below 13.0), `nvidia-cudnn-cu12` (`>=9.10.2.21, <10.0`), `nvidia-cufft-cu12`, `nvidia-curand-cu12`, `nvidia-cusolver-cu12`, `nvidia-cusparse-cu12`, `nvidia-nccl-cu12` (`>=2.30.7, <3.0`), `nvidia-nvjitlink-cu12` and `nvidia-nvshmem-cu12` ✅[^pypi].
3. **What is no longer pulled in.** In 2.22.0 the TensorBoard dependency is no longer included by default: users of `tf.summary.*` or `tf.keras.callbacks.TensorBoard` must `pip install tensorboard`, otherwise TensorFlow raises an `ImportError` ✅[^rel].

### 3.2 Linux with a GPU, and the fix when the GPU is not found

1. Install the NVIDIA GPU driver and check it with `nvidia-smi`; create and activate a venv; upgrade pip; run `pip install tensorflow[and-cuda]`; then check that `tf.config.list_physical_devices('GPU')` returns a list of GPU devices ✅[^pip].
2. If that check fails, the guide says the most likely cause is that components aren't being detected and/or conflict with the existing system CUDA installation, and fixes it by symlinking the NVIDIA shared libraries from the pip packages into the `tensorflow` package directory and linking `ptxas` into the venv ✅[^pip].

### 3.3 Windows, WSL2 and macOS

- **Native Windows**: TensorFlow 2.10 was the last release that supported GPU on native Windows; from 2.11 you install TensorFlow in WSL2, or install `tensorflow` or `tensorflow-cpu` and optionally try the TensorFlow-DirectML-Plugin ✅[^pip].
- **WSL2**: GPU access is supported on Windows 10 19044 or higher (version 21H2), and the install commands are the Linux ones: `pip install tensorflow[and-cuda]` for GPU, `pip install tensorflow` for CPU ✅[^pip].
- **macOS**: there is no official GPU support on macOS; TensorFlow 2.16 was the last release that supported macOS x86, and the 2.22.0 macOS wheels are arm64 (`macosx_12_0_arm64`) ✅[^pip].

### 3.4 Docker

1. Docker is the easiest way to get GPU support on Linux because only the NVIDIA GPU driver is required on the host, not the CUDA Toolkit; GPU support in Docker needs the NVIDIA Container Toolkit, and `nvidia-container-runtime` is only available for Linux ✅[^docker].
2. Docker versions earlier than 19.03 need `nvidia-docker2` and `--runtime=nvidia`; 19.03 and later use the `nvidia-container-toolkit` package and `--gpus all` ✅[^docker].
3. The images live in the `tensorflow/tensorflow` Docker Hub repository and are tested for each release: `latest` is the latest CPU release, `nightly` the unstable nightly, a version tag pins a release, and each tag has `-gpu` and `-jupyter` variants that can be combined, such as `latest-gpu-jupyter` ✅[^docker].

## 4. Worked examples

The blocks below repeat the cited guides' commands and described outputs; no run output was captured in this research run.

### 4.1 Linux or WSL2 with an NVIDIA GPU

```bash
nvidia-smi                       # the driver must already be installed
python3 -m venv tf
source tf/bin/activate
pip install --upgrade pip
pip install tensorflow[and-cuda]
python3 -c "import tensorflow as tf; print(tf.config.list_physical_devices('GPU'))"
```

If a list of GPU devices is returned, the install succeeded; if not, the guide continues with the symlink step of §3.2 ✅[^pip].

### 4.2 Native Windows, CPU only

```bash
python3 -m pip install tensorflow
python3 -c "import tensorflow as tf; print(tf.reduce_sum(tf.random.normal([1000, 1000])))"
```

These are the guide's Windows CPU commands; the verification prints a tensor ✅[^pip]. The requirements in §5.2 (Visual C++ Redistributable, long paths) apply.

### 4.3 Docker with a GPU

```bash
docker run --gpus all -it --rm tensorflow/tensorflow:latest-gpu \
  python -c "import tensorflow as tf; print(tf.reduce_sum(tf.random.normal([1000, 1000])))"
```

This is the page's GPU example; the GPU image can take a while to set up, and `docker exec` can reuse a container for repeated runs ✅[^docker].

### 4.4 Keeping Keras 2 code running

The 2.16.1 notes give three steps: install `tf-keras` with `pip install tf-keras~=2.16`; set `TF_USE_LEGACY_KERAS=1` (directly, or with `os.environ` in the program) to switch `tf.keras` to Keras 2, which applies to all packages in the Python runtime; and change `import tensorflow.keras as keras` and `import keras` to `import tf_keras as keras` ✅[^rel]. The pin `~=2.16` is the notes' example for TensorFlow 2.16; the saved pages give no tf-keras pin for 2.22.

### 4.5 Moving a Python TensorFlow Lite program to LiteRT

```bash
python3 -m pip install ai-edge-litert
```

```python
from ai_edge_litert.interpreter import Interpreter
interpreter = Interpreter(model_path=args.model_file)
```

This replaces the `tflite-runtime` package; the `CompiledModel` API is imported from the same package (`ai_edge_litert.compiled_model`) ✅[^litertmig].

## 5. Reference & invariants

### 5.1 Tested build configurations, Linux

The source guide's CPU and GPU tables, merged, for the releases from 2.16 on ✅[^src]:

| Version | Python | Compiler | Bazel | cuDNN | CUDA |
|---|---|---|---|---|---|
| tensorflow-2.22.0 | 3.10-3.14 | Clang 18.1.8 | 7.7.0 | 9.10 | 12.5 |
| tensorflow-cuda13-2.22.0 | 3.11-3.14 | Clang 18.1.8 | 7.7.0 | 9.12 | 13.0 |
| tensorflow-2.21.0 | 3.10-3.13 | Clang 18.1.8 | 7.4.1 | 9.3 | 12.5 |
| tensorflow-2.20.0 | 3.9-3.13 | Clang 18.1.8 | 7.4.1 | 9.3 | 12.5 |
| tensorflow-2.19.0 | 3.9-3.12 | Clang 18.1.8 | 6.5.0 | 9.3 | 12.5 |
| tensorflow-2.18.0 | 3.9-3.12 | Clang 17.0.6 | 6.5.0 | 9.3 | 12.5 |
| tensorflow-2.17.0 | 3.9-3.12 | Clang 17.0.6 | 6.5.0 | 8.9 | 12.3 |
| tensorflow-2.16.1 | 3.9-3.12 | Clang 17.0.6 | 6.5.0 | 8.9 | 12.3 |

On Windows, the tested CPU configuration of 2.22.0 is Python 3.10-3.14, CLANG 18.1.4, Bazel 7.7.0, and the last Windows GPU row is `tensorflow_gpu-2.10.0` (Python 3.7-3.10, MSVC 2019, cuDNN 8.1, CUDA 11.2) ✅[^srcwin].

### 5.2 Requirements

- **Python**: support for Python 3.9 was removed starting with TF 2.21, and 2.22.0 added support for Python 3.14 ✅[^rel].
- **Operating systems and pip**: Ubuntu 16.04 or higher (64-bit), and TensorFlow only officially supports Ubuntu among Linux distributions; macOS 12.0 (Monterey) or higher (64-bit, no GPU support); native Windows 7 or higher (64-bit, no GPU support after TF 2.10); WSL2 on Windows 10 19044 or higher (64-bit); pip 19.0 or higher on Linux (manylinux2014 support) and Windows, 20.3 or higher on macOS ✅[^pip].
- **Native Windows**: the Microsoft Visual C++ Redistributable for Visual Studio 2015, 2017 and 2019 (its `msvcp140_1.dll` is required starting with TensorFlow 2.1.0, and older redistributables may not provide it), and long paths enabled ✅[^pip].
- **CPU, GPU and driver**: TensorFlow binaries use AVX instructions, which may not run on older CPUs; supported GPUs are NVIDIA cards with CUDA architectures 3.5, 5.0, 6.0, 7.0, 7.5, 8.0 and higher; the NVIDIA driver must be 525.60.13 or higher on Linux and 528.33 or higher for WSL on Windows ✅[^pip].

### 5.3 Version compatibility rules

- TensorFlow mostly follows Semantic Versioning 2.0 for its public API, with versions MAJOR.MINOR.PATCH: MAJOR may break code and data; MINOR keeps working the code and data that depend only on the non-experimental public API, though TensorFlow sometimes makes breaking changes in minor releases "where the impact is expected to be minor"; PATCH is backwards compatible bug fixes ✅[^ver].
- Not covered by any compatibility guarantee: any symbol in `tf.contrib`, any symbol whose name contains `experimental` or `Experimental` or whose fully qualified name includes an experimental module, class or package, and TensorFlow APIs in languages other than Python and C, such as C++, Java, Go and JavaScript ✅[^ver].
- SavedModels written with one version load and evaluate in a later version with the same major release; a SavedModel created only with non-deprecated, non-experimental, non-compatibility APIs in major version N loads and runs in major version N+1, unmodified ✅[^ver].
- Each TensorFlow version supports an interval of GraphDef versions that stays constant across patch releases, only grows across minor releases, and is cut only at a major release; this covers serialized graphs only, and code that reads a checkpoint may not be able to read checkpoints written by the same code under a different TensorFlow version ✅[^ver].

### 5.4 Security patches

- SECURITY.md at v2.22.0 says vulnerabilities will, in general, be batched to be fixed at the same time as a quarterly release, and that it is important to keep TensorFlow up to date with the latest security patches ✅[^sec].
- It treats using untrusted models or graphs as equivalent to running untrusted code, and does not treat as vulnerabilities the issues that have a security impact only when TensorFlow is used in a discouraged way, such as running untrusted models or checkpoints ✅[^sec].
- To patch a version yourself, the README says to switch to that version's release branch (for example `r2.8` for version 2.8), cherry-pick the changes, run the TensorFlow tests and build the pip package from source ✅[^readme].

### 5.5 Status of renamed and retired components, as the projects state it

| Component | Status |
|---|---|
| Keras 2 (`tf-keras`) | The repository describes it as the TensorFlow-specific implementation of the Keras API "which was the default Keras from 2019 to 2023" ✅[^tfkeras] |
| TensorFlow Lite packages | In maintenance mode, receiving only critical security and stability updates; new features and performance work go to LiteRT and its CompiledModel API ✅[^litertmig] |
| LiteRT | Provides nightly builds and targets stable releases on a 6-8 week cadence ✅[^litert] |
| `tf.lite` in TensorFlow | The 2.20 notes say the LiteRT code base will decouple from the TensorFlow repository and `tf.lite` will be removed in a future TensorFlow Python package, and tell users to migrate to LiteRT ✅[^rel] |
| Estimators | The `tf.estimator` API was removed in 2.16.1 ✅[^rel] |
| TensorFlow Addons | Ended development and entered a minimal maintenance and release mode until a planned end of life in May 2024; the repository was archived by the owner on Mar 11, 2026 and is read-only ✅[^addons] |
| TensorFlow.js | The releases page marks `tfjs-v4.22.0` as Latest, released "21 Oct" (the page shows no year), and its Core notes list only the monorepo version bump and documentation typo fixes ✅[^tfjs] |
| `ai-edge-litert` | The migration guide says to use Python 3.11 or later; the LiteRT Python packages are dropping Python 3.10 ✅[^litertmig] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Six misconceptions

**Misconception 1: "`pip install tensorflow` gives GPU support on native Windows."** This is false for every release after 2.10. TensorFlow 2.10 was the last release that supported GPU on native Windows; the guide's Windows GPU recipe pins `tensorflow<2.11` with the comment "Anything above 2.10 is not supported on the GPU on Windows Native", and the Windows-native `tensorflow` package installs Intel's CPU build, `tensorflow-intel` ✅[^pip]. The harm: a Windows user who expects the GPU gets a CPU-only TensorFlow. Do instead: install TensorFlow in WSL2 with `tensorflow[and-cuda]` (§3.3), or stay on native Windows with `tensorflow-cpu` and the optional TensorFlow-DirectML-Plugin. The README at v2.22.0 still says the current release "includes support for CUDA-enabled GPU cards (Ubuntu and Windows)" ✅[^readme], and the pip guide itself still carries the stale note "GPU support is available for Ubuntu and Windows with CUDA®-enabled cards." under System requirements ✅[^pip]; the rest of the install guide, the Windows source guide and the 2.11.1 notes all say otherwise, so both lines are out of date.

**Misconception 2: "Any CUDA version works."** False: each GPU release is tested with one cuDNN and CUDA pair (§5.1), and the `and-cuda` extra of 2.22.0 accepts only CUDA 12 packages below 13.0 and cuDNN 9 from `9.10.2.21` ✅[^pypi]. The harm: the guide names a conflict with the existing system CUDA installation as the most likely cause of a failed GPU check (§3.2), and in GitHub issue 62412 a TensorFlow 2.19 GPU image tried to load cuDNN 9 (`libcudnn.so.9`) while the image shipped cuDNN 8, so TensorFlow printed "Cannot dlopen some GPU libraries" and skipped registering the GPU devices ✅[^issue62412]. Do instead: on Linux and WSL2 let `tensorflow[and-cuda]` install the CUDA libraries, or use a `-gpu` Docker image, which needs only the host driver (§3.4).

**Misconception 3: "`tensorflow-gpu` is the GPU package."** False since 2.12: `tensorflow-gpu` and `tf-nightly-gpu` were removed and replaced with packages that direct users to switch to `tensorflow` or `tf-nightly`, so the name no longer delivers TensorFlow itself; since 2.1 the only difference between the two sets of packages was their names, "so there is no loss of functionality or GPU support" in switching ✅[^rel]. Old docs keep the name alive: the TensorFlow Addons README still says extras exist for the `tensorflow-gpu` package ✅[^addons]. Do instead: depend on `tensorflow`, or `tensorflow[and-cuda]` on Linux.

**Misconception 4: "`tf.keras` and `keras` are different libraries."** False from TensorFlow 2.16 on: Keras 3 is the default Keras version, and to keep Keras 2 the notes tell you to replace both `import tensorflow.keras as keras` and `import keras` with `import tf_keras as keras` ✅[^rel]. The library that is really separate is TF-Keras (Keras 2), built on the legacy `tf.keras` codebase, while the main Keras is Keras 3 ✅[^tfkeras]. The harm: scripts written for Keras 2 may need to be updated to use Keras 3, and `TF_USE_LEGACY_KERAS=1` applies to all packages in the Python runtime, not just one ✅[^rel]. Do instead: write new code for Keras 3; for old code, install `tf-keras` and set the variable (§4.4).

**Misconception 5: "TensorFlow Lite is gone."** False: TensorFlow Lite is now LiteRT, existing `.tflite` models run on LiteRT without changes, and because the Interpreter API is supported on the CPU in LiteRT 2.x you only swap the TensorFlow Lite package for the matching LiteRT package, with no code changes ✅[^litertmig]. The harm of acting on the belief is rewriting or reconverting models and code that keep working. The opposite error costs too: the TensorFlow Lite packages are in maintenance mode, so a program that stays on them gets only critical security and stability updates ✅[^litertmig]. Do instead: swap `tflite-runtime` for `ai-edge-litert` (§4.5), then move to the CompiledModel API for new features.

**Misconception 6: "Every old minor release gets patch releases."** False: the 2.11.1 notes say security vulnerability fixes will no longer be patched to that version, and that you can update to the latest version (recommended) or patch the vulnerabilities yourself ✅[^rel]. The older policy text still shown for `tensorflow/models` says a fix is prepared, wherever possible, for the branches of all releases at most one year old, and that each TensorFlow version is supported for only 1 year after the release ✅[^modsec]. The harm: a team pinned to an old minor keeps known vulnerabilities unless it patches and rebuilds TensorFlow itself (§5.4). Do instead: plan regular upgrades to a recent release.

### 6.2 Other install pitfalls

- **A `==X.Y.Z` pin can miss a `.post1` fix.** TensorFlow 2.15.0 requested `tensorrt` packages that cannot be found unless the user installs them beforehand or provides additional installation flags, so `pip install tensorflow[and-cuda]` installed 2.14 instead or failed with an installation error; 2.15.0.post1 fixed it for Linux x86_64, but `tensorflow[and-cuda]==2.15.0` does not install the fix: use `==2.15.0.post1` or `==2.15.*` ✅[^rel].
- **Old GPUs and PTX.** The packages contain no PTX code except for the latest supported CUDA architecture, so TensorFlow fails to load on older GPUs when `CUDA_FORCE_PTX_JIT=1` is set; the error "Status: device kernel image is invalid" means the package has no PTX for your architecture ✅[^pip].
- **A GPU image that does not see the GPU.** In issue 62412, the `2.15.0-gpu-jupyter` image printed "Could not find cuda drivers on your machine, GPU will not be used." and returned an empty device list while `nvidia-smi` reported the GPU, and the same machine worked with a TF 2.14 image ✅[^issue62412].
- **Python 3.10 is fine for TensorFlow 2.22, while LiteRT tells users to move to 3.11+.** TensorFlow 2.22.0 accepts Python 3.10 (§3.1), while the migration guide says to use Python 3.11 or later with `ai-edge-litert` because the LiteRT Python packages are dropping Python 3.10 (§5.5).

### 6.3 Conflicts between the project's own pages

- **Python range (settled).** The pip guide (Rank 1) still lists "Python 3.9–3.12" under Software requirements, and its macOS steps say macOS 10.12.6 and "Requires Python 3.9–3.11" ✅[^pip]. These lose to the 2.21 and 2.22 release notes (§5.2), to PyPI's `requires_python >=3.10` (§3.1), to the `macosx_12_0_arm64` wheel tag (§3.3) and to the guide's own warning that Python 3.9 is no longer supported as of TensorFlow 2.21.
- **CUDA and cuDNN (settled).** The pip guide (Rank 1) still lists CUDA Toolkit 12.3 and cuDNN SDK 8.9.7 ✅[^pip]; those are the versions the 2.16 notes say the pip packages were built with ✅[^rel]. For 2.22.0 the tested table (§5.1) and the PyPI pins (§3.1) govern.
- **Linux ARM packages (settled).** The pip guide (Rank 1) says installing `tensorflow` on an ARM machine installs AWS's `tensorflow-cpu-aws` package ✅[^pip]. The 2.16.1 notes (Rank 1) say full aarch64 Linux and Arm64 macOS wheels are now published to the `tensorflow` PyPI repository and no longer redirect to a separate package ✅[^rel], and the 2.22.0 release on PyPI carries its own `manylinux_2_27_aarch64` wheels (§2.1).
- **TensorFlow Lite's place (not a conflict).** The versions guide, last updated 2025-02-22, says TensorFlow Lite is currently distributed as a part of TensorFlow and reserves the right to move it into a separate source distribution or repository ✅[^ver]. The LiteRT pages and the 2.20 notes describe that move (§5.5), and the 2.22.0 notes still list `tf.lite` changes, such as QUI4 support in the Dequantize operator ✅[^rel].
- ⚖️ open conflict: **when `tf.lite.Interpreter` goes away.** The 2.19.0 notes (Rank 1) say `tf.lite.Interpreter` gives a deprecation warning redirecting to `ai_edge_litert.interpreter` and "will be deleted in TF 2.20" ✅[^rel]. The 2.20.0 notes (Rank 1) say only that `tf.lite` "will be removed in future TensorFlow Python package" ✅[^rel]. No saved page says whether `tf.lite.Interpreter` is still in 2.22.0.
- ⚖️ open conflict: **the supported Clang version.** The Windows source guide (Rank 1) says Clang will be the preferred compiler for Windows CPU wheels starting with TF 2.16.1 and "The currently supported version is LLVM/clang 17.0.6" ✅[^srcwin]; its own tested table (Rank 1) lists CLANG 18.1.4 for 2.19.0 to 2.22.0 ✅[^srcwin].
- **Docker page details.** The page's verification command passes both `--runtime=nvidia` and `--gpus all`, although its own note says nvidia-docker v2 uses `--runtime=nvidia` instead of `--gpus all`; its version-tag example is 2.8.3, and the page was last updated on 2025-06-14 ✅[^docker]. No saved page confirms a `2.22.0` image tag.

## References

- [Install TensorFlow with pip](https://www.tensorflow.org/install/pip?hl=en) — TensorFlow, 2026. Rank 1. Backs: packages, install steps per platform, requirements, wheel list, Windows GPU status, GPU troubleshooting. [^pip]
- [Build from source](https://www.tensorflow.org/install/source?hl=en) — TensorFlow, 2026. Rank 1. Backs: tested build configurations for Linux. [^src]
- [Build from source on Windows](https://www.tensorflow.org/install/source_windows?hl=en) — TensorFlow, 2026. Rank 1. Backs: Windows tested build configurations, the Clang note. [^srcwin]
- [TensorFlow version compatibility](https://www.tensorflow.org/guide/versions) — TensorFlow, 2025. Rank 1. Backs: semantic versioning, public API, SavedModel, GraphDef and checkpoint compatibility, TensorFlow Lite's place. [^ver]
- [RELEASE.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/RELEASE.md) — TensorFlow, 2026. Rank 1. Backs: release notes 2.11.1 to 2.22.0 (Python support, `and-cuda`, `tensorflow-gpu` removal, Keras 3, `tf.lite`, Estimators, TensorBoard, the 2.11.1 patch statement). [^rel]
- [SECURITY.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/SECURITY.md) — TensorFlow, 2026. Rank 1. Backs: security model, quarterly batching of fixes. [^sec]
- [README.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/README.md) — TensorFlow, 2026. Rank 1. Backs: patching guidelines, the README's GPU install line. [^readme]
- [tensorflow 2.22.0 metadata on PyPI](https://pypi.org/pypi/tensorflow/2.22.0/json) — TensorFlow (PyPI), 2026. Rank 1. Backs: `requires_python`, `and-cuda` pins, the Keras dependency, wheel list and upload date. [^pypi]
- [Docker](https://www.tensorflow.org/install/docker) — TensorFlow, 2025. Rank 1. Backs: images, tags, NVIDIA Container Toolkit, GPU flags. [^docker]
- [keras-team/tf-keras](https://github.com/keras-team/tf-keras) — Keras team, 2026. Rank 1. Backs: what TF-Keras is and its status. [^tfkeras]
- [google-ai-edge/LiteRT](https://github.com/google-ai-edge/LiteRT) — Google AI Edge, 2026. Rank 1. Backs: LiteRT release cadence. [^litert]
- [Migrate to LiteRT from TensorFlow Lite](https://ai.google.dev/edge/litert/migration?hl=en) — Google AI Edge, 2026. Rank 1. Backs: the rename, maintenance mode, package replacements, Python migration. [^litertmig]
- [tensorflow/addons](https://github.com/tensorflow/addons) — TensorFlow, 2026. Rank 1. Backs: Addons status, the `tensorflow-gpu` extras line. [^addons]
- [Releases · tensorflow/tfjs](https://github.com/tensorflow/tfjs/releases) — TensorFlow, 2026. Rank 1. Backs: latest TensorFlow.js release. [^tfjs]
- [Security policy, tensorflow/models](https://github.com/tensorflow/models/security/policy) — TensorFlow, 2026. Rank 1. Backs: the older one-year patch window text. [^modsec]
- [Issue 62412: TF 2.15 GPU Docker image does not find GPU drivers](https://github.com/tensorflow/tensorflow/issues/62412) — GitHub issue, 2023. Rank 6. Backs: the "Could not find cuda drivers" and cuDNN 9 vs 8 failures. [^issue62412]

## Related

- `knowledge/tensorflow/index.md`: the topic index this doc belongs to.
- `knowledge/versioning/semantic-versioning.md`: what MAJOR.MINOR.PATCH means in general.
- `knowledge/python/modules-and-packaging/virtual-environments-and-packaging.md`: virtual environments and pip.
- `knowledge/python/python-versions-and-support-deep-dive.md`: CPython release and support timeline.
- `knowledge/windows/containers/windows-containers-and-wsl.md`: what WSL 2 is.
- `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md`: cuDNN defined, and determinism.
