---
schema: knowledge-doc/v1
type: reference
topic: tensorflow/install-and-versions
status: verified
applies-to: ["tensorflow 2.22.0 (PyPI, uploaded 2026-11-30)", "tested build configurations of tensorflow 2.10.0 to 2.22.0 as tensorflow.org lists them on 2026-12-16", "pip guide last updated 2026-12-08"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [tensorflow/install-and-versions/install-and-versions-deep-dive.md]
tags: [tensorflow, pip, packages, wheels, and-cuda, cuda, cudnn, tested-build-configurations, python-versions, platforms, tensorflow-gpu, tensorflow-intel, tensorflow-cpu-aws, misconceptions]
ranked-sources: true
---

# TensorFlow pip packages, tested build configurations and platform support

## Summary
**TL;DR:** One pip package, `tensorflow`, serves every platform: its 2.22.0 release has wheels for CPython 3.10 to 3.14 on Linux x86_64 and aarch64, macOS arm64 and Windows x86_64 ✅[^pypi]. Each GPU (graphics processing unit) build is tested with one cuDNN (CUDA Deep Neural Network library) and CUDA (Compute Unified Device Architecture) pair: cuDNN 9.10 with CUDA 12.5 for `tensorflow-2.22.0`, and cuDNN 9.12 with CUDA 13.0, on Python 3.11 to 3.14, for `tensorflow-cuda13-2.22.0` ✅[^src]. `tensorflow-gpu` was removed in 2.12 and replaced with a package that directs users to switch to `tensorflow` ✅[^rel], and several lines of the pip guide are older than the 2.22.0 release (Lookup notes).
**Use this when:** you choose a package name or extra, check which Python, CUDA and cuDNN a release was tested with, check whether a platform has a 2.22.0 wheel or GPU support, or meet an install claim that sounds wrong.
**Not this doc:** the install steps and their errors → `tensorflow/install-and-versions/install-tensorflow.md`; the maintenance status and dates of Keras 2, LiteRT, Estimators and Addons, and the compatibility and security policies → `tensorflow/install-and-versions/project-status-and-compatibility.md`.

## Scope
The pip package names around TensorFlow 2.22.0 and what each one is now, the pins of the `and-cuda` extra, the tested build configurations from 2.10.0 to 2.22.0 on Linux and Windows, and the Python versions and platforms 2.22.0 supports, as the project's own pages state them on 2026-12-16.

Two terms the tables use:
- **Tested build configuration:** the project's record of what a release was compiled and tested with, like a parts catalogue that says which model year a spare part fits. The row `tensorflow-2.22.0 | 3.10-3.14 | Clang 18.1.8 | Bazel 7.7.0 | 9.10 | 12.5` reads: Python 3.10 to 3.14, compiler Clang 18.1.8, build tool Bazel 7.7.0, cuDNN 9.10, CUDA 12.5 ✅[^src]. Outside that combination you run something nobody tested.
- **Wheel platform tag:** the part of a wheel's file name that names the operating system and processor it runs on, like the plug type printed on an appliance. In `tensorflow-2.22.0-cp312-cp312-manylinux_2_27_aarch64.whl`, `cp312` is CPython 3.12 and `manylinux_2_27_aarch64` the Linux ARM 64-bit platform tag ✅[^pypi].

CUDA is Compute Unified Device Architecture, NVIDIA's GPU computing platform; cuDNN is the CUDA Deep Neural Network library; WSL2 is Windows Subsystem for Linux 2; MSVC is Microsoft Visual C++; CPU is central processing unit; AWS is Amazon Web Services.

## Catalog

### Package names
| Package | Status, in the source's words | What installing it gives you |
|---|---|---|
| `tensorflow` | Current; pip is recommended "since TensorFlow is only officially released to PyPI" ✅[^pip] | The main package, wheels in the platform table below; it depends on `keras>=3.12.0` and `numpy>=1.26.0` ✅[^pypi]; the pip guide labels its Linux x86 wheels "GPU support (CUDA 12)" ✅[^pip] |
| `tensorflow[and-cuda]` | "a new, optional installation method for Linux", added in 2.14 ✅[^rel] | The NVIDIA CUDA libraries through pip, as long as the NVIDIA driver is already installed; aside from the driver, no other pre-existing NVIDIA CUDA packages are necessary ✅[^rel]; pins in the next table |
| `tensorflow[gcs-filesystem]` | 2.20.0: the `tensorflow-io-gcs-filesystem` package "is now optional, due its uncertain, and limited support" ✅[^rel] | `tensorflow-io-gcs-filesystem>=0.23.1`, which 2.22.0 requests only outside Windows below Python 3.13, and on Windows below Python 3.12 ✅[^pypi] |
| `tensorflow-cpu` | "For the CPU-only build, use the pip package named tensorflow-cpu" ✅[^pip] | Linux x86 `tensorflow_cpu-2.22.0` wheels, "CPU-only", for Python 3.10 to 3.14 ✅[^pip] |
| `tensorflow_cuda13` | Listed for Linux x86 under "GPU support (CUDA 13)" ✅[^pip] | `tensorflow_cuda13-2.22.0` wheels for Python 3.11 to 3.14 only, given as wheel URLs ✅[^pip]; tested as `tensorflow-cuda13-2.22.0` with cuDNN 9.12 and CUDA 13.0 ✅[^src] |
| `tf-nightly`, `tf-nightly-cpu` | "the preview build (nightly)" ✅[^pip]; the README offers both "for testing" ✅[^readme] | Nightly binaries |
| `tensorflow-tpu` | 2.16.1: "now available for easier TPU based installs" ✅[^rel] | A TPU (Tensor Processing Unit, Google's machine-learning accelerator) install |
| `tensorflow-intel` | "Starting with TensorFlow 2.10, Windows CPU-builds for x86/x64 processors are built, maintained, tested and released by a third party: Intel"; the packages "are provided as-is" ✅[^pip] | Not a dependency of 2.22.0 (Lookup notes) ✅[^pypi] |
| `tensorflow-cpu-aws` | "Starting with TensorFlow 2.10, Linux CPU-builds for Aarch64/ARM64 processors are built, maintained, tested and released by a third party: AWS" ✅[^pip] | Superseded: since 2.16.1, aarch64 Linux wheels are published to `tensorflow` itself (Lookup notes) ✅[^rel] |
| `tensorflow-gpu`, `tf-nightly-gpu` | 2.12.0: "Removed redundant packages", "replaced with packages that direct users to switch to `tensorflow` or `tf-nightly` respectively" ✅[^rel] | A package that tells you to switch; since TensorFlow 2.1 the only difference between the two sets of packages was their names, "so there is no loss of functionality or GPU support" ✅[^rel] |
| `tensorflow_gpu` (wheel name) | The name of the GPU rows for 1.x releases in the Linux tables ✅[^src], and for releases up to 2.10.0 in the Windows GPU table ✅[^srcwin] | Historical only |
| `tensorflow-macos` | 2.16.1: "If you previously installed TensorFlow using `pip install tensorflow-macos`, please update your installation method. Use `pip install tensorflow` from now on." ✅[^rel] | Use `tensorflow` on Apple Silicon |
| `keras` | 2.16.1: "Keras 3.0 will be the default Keras version" ✅[^rel] | Keras 3; the lab's `pip install tensorflow==2.22.0 ai-edge-litert==2.4.1` resolved `keras` 3.16.0 ✅[^lab-setup] |
| `tensorboard` | 2.21.0: "The TensorBoard (TB) dependency has been removed starting with TF 2.21"; 2.22.0: "no longer included by default" ✅[^rel] | Install it yourself for `tf.summary.*` or `tf.keras.callbacks.TensorBoard` ✅[^rel] |

`tf-keras`, `ai-edge-litert` and `tflite-runtime` are in `project-status-and-compatibility.md`.

### What `tensorflow[and-cuda]` pins in 2.22.0
All from the release metadata ✅[^pypi].

| Package | Version range |
|---|---|
| `nvidia-cublas-cu12` | `>=12.5.3.2, <13.0` |
| `nvidia-cuda-cupti-cu12` | `>=12.5.82, <13.0` |
| `nvidia-cuda-nvcc-cu12` | `>=12.5.82, <13.0` |
| `nvidia-cuda-nvrtc-cu12` | `>=12.5.82, <13.0` |
| `nvidia-cuda-runtime-cu12` | `>=12.5.82, <13.0` |
| `nvidia-cudnn-cu12` | `>=9.10.2.21, <10.0` |
| `nvidia-cufft-cu12` | `>=11.2.3.61, <12.0` |
| `nvidia-curand-cu12` | `>=10.3.6.82, <11.0` |
| `nvidia-cusolver-cu12` | `>=11.6.3.83, <12.0` |
| `nvidia-cusparse-cu12` | `>=12.5.1.3, <13.0` |
| `nvidia-nccl-cu12` | `>=2.30.7, <3.0` |
| `nvidia-nvjitlink-cu12` | `>=12.5.82, <13.0` |
| `nvidia-nvshmem-cu12` | `>=3.2.5` |

### Tested build configurations, Linux GPU
From the "GPU" table of the source-build guide ✅[^src].

| Version | Python | cuDNN | CUDA |
|---|---|---|---|
| tensorflow-2.22.0 | 3.10-3.14 | 9.10 | 12.5 |
| tensorflow-cuda13-2.22.0 | 3.11-3.14 | 9.12 | 13.0 |
| tensorflow-2.21.0 | 3.10-3.13 | 9.3 | 12.5 |
| tensorflow-2.20.0 | 3.9-3.13 | 9.3 | 12.5 |
| tensorflow-2.19.0 | 3.9-3.12 | 9.3 | 12.5 |
| tensorflow-2.18.0 | 3.9-3.12 | 9.3 | 12.5 |
| tensorflow-2.17.0 | 3.9-3.12 | 8.9 | 12.3 |
| tensorflow-2.16.1 | 3.9-3.12 | 8.9 | 12.3 |
| tensorflow-2.15.0 | 3.9-3.11 | 8.9 | 12.2 |
| tensorflow-2.14.0 | 3.9-3.11 | 8.7 | 11.8 |
| tensorflow-2.13.0 | 3.8-3.11 | 8.6 | 11.8 |
| tensorflow-2.12.0 | 3.8-3.11 | 8.6 | 11.8 |
| tensorflow-2.11.0 | 3.7-3.10 | 8.1 | 11.2 |
| tensorflow-2.10.0 | 3.7-3.10 | 8.1 | 11.2 |

### Tested build configurations, Windows
From the Windows source-build guide ✅[^srcwin].

| Version | Python | Compiler | Build tools | cuDNN | CUDA |
|---|---|---|---|---|---|
| tensorflow-2.22.0 (CPU) | 3.10-3.14 | CLANG 18.1.4 | Bazel 7.7.0 | — | — |
| tensorflow-2.21.0 (CPU) | 3.10-3.13 | CLANG 18.1.4 | Bazel 7.4.1 | — | — |
| tensorflow-2.20.0 (CPU) | 3.9-3.13 | CLANG 18.1.4 | Bazel 7.4.1 | — | — |
| tensorflow-2.19.0 (CPU) | 3.9-3.12 | CLANG 18.1.4 | Bazel 6.5.0 | — | — |
| tensorflow-2.18.0 (CPU) | 3.9-3.12 | CLANG 17.0.6 | Bazel 6.5.0 | — | — |
| tensorflow-2.17.0 (CPU) | 3.9-3.12 | CLANG 17.0.6 | Bazel 6.5.0 | — | — |
| tensorflow-2.16.1 (CPU) | 3.9-3.12 | CLANG 17.0.6 | Bazel 6.5.0 | — | — |
| tensorflow-2.15.0 (CPU) | 3.9-3.11 | MSVC 2019 | Bazel 6.1.0 | — | — |
| tensorflow_gpu-2.10.0 (GPU, the last GPU row) | 3.7-3.10 | MSVC 2019 | Bazel 5.1.1 | 8.1 | 11.2 |

The page's note above the GPU table: "GPU support on native-Windows is only available for 2.10 or earlier versions, starting in TF 2.11, CUDA build is not supported for Windows" ✅[^srcwin].

### Python and platform support of 2.22.0
The release declares `requires_python >=3.10` and the classifiers Python 3.10, 3.11, 3.12, 3.13 and 3.14 and `Environment :: GPU :: NVIDIA CUDA :: 12` ✅[^pypi]. Python 3.14 support was added in 2.22.0, and support for Python 3.9 was removed starting with TF 2.21 ✅[^rel].

| Platform | 2.22.0 wheel tag | GPU | Operating system requirement |
|---|---|---|---|
| Linux x86_64 | `manylinux_2_27_x86_64`, CPython 3.10 to 3.14 ✅[^pypi] | CUDA 12 build, with `[and-cuda]`; a separate CUDA 13 build for Python 3.11 to 3.14 ✅[^pip] | Ubuntu 16.04 or higher (64-bit); TensorFlow only officially supports Ubuntu, though the instructions may also work for other distributions ✅[^pip] |
| Linux aarch64 | `manylinux_2_27_aarch64`, CPython 3.10 to 3.14 ✅[^pypi] | None: listed as "Linux Arm64 (CPU-only)" ✅[^pip] | As above |
| macOS arm64 | `macosx_12_0_arm64`, CPython 3.10 to 3.14 ✅[^pypi] | None: "no GPU support" ✅[^pip] | macOS 12.0 (Monterey) or higher (64-bit) ✅[^pip] |
| macOS x86 | None: "TensorFlow 2.16 was the last TensorFlow release that supported macOS x86" ✅[^pip]; the 2.16.1 notes said Mac x86 builds would no longer be released as a pip package from TF 2.17 onwards ✅[^rel] | — | — |
| Windows x86_64, native | `win_amd64`, CPython 3.10 to 3.14 ✅[^pypi] | None: "Windows (CPU-only)", and "no GPU support after TF 2.10" ✅[^pip] | Windows 7 or higher (64-bit) ✅[^pip] |
| WSL2 | The Linux wheels; the install commands are the Linux ones ✅[^pip] | Supported, with `[and-cuda]` ✅[^pip] | Windows 10 19044 or higher (64-bit), which is version 21H2 ✅[^pip] |

### Other requirements
| Requirement | Value |
|---|---|
| pip | 19.0 or higher for Linux (requires manylinux2014 support) and Windows; 20.3 or higher for macOS ✅[^pip] |
| NVIDIA GPU driver | 525.60.13 or higher on Linux; 528.33 or higher for WSL on Windows ✅[^pip] |
| GPU | NVIDIA cards with CUDA architectures 3.5, 5.0, 6.0, 7.0, 7.5, 8.0 and higher ✅[^pip] |
| CPU | AVX (Advanced Vector Extensions) instructions, which may not run on older CPUs ✅[^pip] |
| Native Windows | The Microsoft Visual C++ Redistributable for Visual Studio 2015, 2017 and 2019, whose `msvcp140_1.dll` is required starting with TensorFlow 2.1.0, and long paths enabled ✅[^pip]; the lab's 2.22.0 Windows wheel reported `'msvcp_dll_names': 'msvcp140.dll,msvcp140_1.dll'` in its build info ✅[^lab-env] |

## Lookup notes

### Six misconceptions, each refuted
1. **"`pip install tensorflow` gives GPU support on native Windows."** False after 2.10: TensorFlow 2.10 was the last release that supported GPU on native Windows, and the guide's Windows GPU recipe pins `tensorflow<2.11` with the comment "Anything above 2.10 is not supported on the GPU on Windows Native" ✅[^pip]. In the lab, the 2.22.0 Windows wheel reported `'is_cuda_build': False` and an empty GPU list ✅[^lab-env], and warned that GPU support is not available on native Windows for TensorFlow >= 2.11 ✅[^lab-gpuwarn]. Do instead: WSL2 with `tensorflow[and-cuda]`, or `tensorflow-cpu` with the optional TensorFlow-DirectML-Plugin ✅[^pip].
2. **"Any CUDA version works."** Not what the project documents: each GPU release has one tested cuDNN and CUDA pair (table above) ✅[^src], the pip guide sends users who want different NVIDIA library versions to the source-build guide ✅[^pip], and the 2.22.0 `and-cuda` extra accepts only `-cu12` packages, each below a next major version except `nvidia-nvshmem-cu12`, and cuDNN from 9.10.2.21 ✅[^pypi]. In one reported mismatch, TensorFlow skipped the GPU: in issue 62412, a 2.19.0 GPU image looked for `libcudnn.so.9`, found cuDNN 8, printed "Cannot dlopen some GPU libraries" and "Skipping registering GPU devices..." ✅[^issue62412]. Do instead: let `tensorflow[and-cuda]` install the libraries on Linux and WSL2, or use a `-gpu` Docker image.
3. **"`tensorflow-gpu` is the GPU package."** False since 2.12: `tensorflow-gpu` and `tf-nightly-gpu` were removed and replaced with packages that direct users to switch to `tensorflow` or `tf-nightly` ✅[^rel]. Old pages keep the name alive: the TensorFlow Addons README still says "Similar extras exist for the tensorflow-gpu and tensorflow-cpu packages" ✅[^addons]. Do instead: depend on `tensorflow`, with `[and-cuda]` on Linux.
4. **"`tf.keras` and `keras` are different libraries."** False from 2.16: Keras 3.0 is the default Keras version ✅[^rel]. In the lab with 2.22.0, `tf.keras.__name__` was `keras._tf_keras.keras`, `tf.keras.__version__` was 3.16.0, and `tf.keras.Model is keras.Model` was `True` ✅[^lab-env]. The library that really is separate is TF-Keras, "a pure TensorFlow implementation of Keras, based on the legacy tf.keras codebase" ✅[^tfkeras].
5. **"TensorFlow Lite is gone."** False: "TensorFlow Lite is now LiteRT", and existing `.tflite` models run on LiteRT without changes ✅[^litertmig]; `tf.lite` still ships in 2.22.0, whose notes list `tf.lite` changes ✅[^rel], and in the lab `hasattr(tf, "lite")` was `True` ✅[^lab-env]. The other half is true: the TensorFlow Lite packages are in maintenance mode and receive only critical security and stability updates ✅[^litertmig].
6. **"Every old minor release gets patch releases."** False: the 2.11.1 notes say security vulnerability fixes will no longer be patched to that version, and offer updating to the latest version (recommended) or patching yourself ✅[^rel]; SECURITY.md at v2.22.0 says vulnerabilities will, in general, be batched to be fixed at the same time as a quarterly release ✅[^sec]. The policy details are in `project-status-and-compatibility.md`.

### Stale statements on the pip guide
The guide was last updated on 2026-12-08 ✅[^pip], yet it keeps lines that older releases explain:
- **Python range.** Its Software requirements say "Python 3.9–3.12" ✅[^pip], while 2.22.0 declares `requires_python >=3.10` ✅[^pypi] and the same guide warns that as of TensorFlow 2.21, Python 3.9 is no longer supported, naming 3.10-3.14 as an example of a supported version ✅[^pip].
- **macOS.** Its macOS steps say "macOS 10.12.6 (Sierra) or higher" and "Requires Python 3.9–3.11" ✅[^pip], while its System requirements say macOS 12.0 (Monterey) ✅[^pip] and the 2.22.0 macOS wheels are tagged `macosx_12_0_arm64` ✅[^pypi].
- **CUDA and cuDNN.** It lists "CUDA® Toolkit 12.3" and "cuDNN SDK 8.9.7" ✅[^pip]; the 2.16.1 notes say TensorFlow pip packages are now built with CUDA 12.3 and cuDNN 8.9.7 ✅[^rel], while 2.22.0 is tested with CUDA 12.5 and cuDNN 9.10 ✅[^src].
- **Linux ARM.** It says installing `tensorflow` on an ARM machine installs AWS's `tensorflow-cpu-aws` ✅[^pip]; the 2.16.1 notes say full aarch64 Linux and Arm64 macOS wheels are now published to the `tensorflow` PyPI repository and no longer redirect to a separate package ✅[^rel], and 2.22.0 has its own `manylinux_2_27_aarch64` wheels ✅[^pypi].
- **Windows and Intel.** It says installing the Windows-native `tensorflow` or `tensorflow-cpu` installs Intel's `tensorflow-intel` ✅[^pip]; the 2.22.0 metadata lists no `tensorflow-intel` among its requirements ✅[^pypi], the requirements of the 2.22.0 package installed in the lab did not name it ✅[^lab-tb], and the PyPI JSON API on 2026-12-16 gave `tensorflow-intel` 2.18.0, uploaded 2024-10-25, as its latest release ✅[^plan]. No saved page says in which release the redirect ended.
- **"Ubuntu and Windows".** A note under System requirements says "GPU support is available for Ubuntu and Windows with CUDA®-enabled cards" ✅[^pip], the same claim as the README at v2.22.0, which says the current release "includes support for CUDA-enabled GPU cards (Ubuntu and Windows)" ✅[^readme]; both contradict the guide's own "no GPU support after TF 2.10" for native Windows ✅[^pip].
- **Windows step by step.** The Windows Native steps install Miniconda, create a conda environment with `python=3.9`, install `cudatoolkit=11.2 cudnn=8.1.0` with conda and run `pip install "tensorflow<2.11"` ✅[^pip]; the recipe for 2.10, on a Python that 2.22.0 does not accept.

### Reading the tables
- **One row per minor release.** The Linux tables list `tensorflow-2.16.1`, not 2.16.0, and have no rows for patch releases such as 2.16.2 or 2.19.1 ✅[^src], which RELEASE.md does list ✅[^rel]. The Windows CPU table has no `tensorflow-2.13.0` row ✅[^srcwin].
- **Two Python ranges for 2.22.0.** `tensorflow-2.22.0` is tested on Python 3.10-3.14, but `tensorflow-cuda13-2.22.0` on 3.11-3.14 ✅[^src].
- **⚖️ open conflict: the supported Clang version on Windows.** The Windows source guide (Rank 1) says Clang will be the preferred compiler for Windows CPU wheels starting with TF 2.16.1 and "The currently supported version is LLVM/clang 17.0.6" ✅[^srcwin]; its own tested table (Rank 1) lists CLANG 18.1.4 for 2.19.0 to 2.22.0 ✅[^srcwin]. In the lab, `tf.version.COMPILER_VERSION` of the 2.22.0 Windows wheel printed `MSVC 194234435` ✅[^lab-env]; no saved page says how that string relates to either Clang version.
- **No `2.22.0` Docker tag on the saved pages.** The Docker page's version-tag example is 2.8.3, and the page was last updated on 2025-06-14 ✅[^docker].

## Takeaways
- Take the Python, CUDA and cuDNN versions from the tested build table of the release you install, not from the pip guide's requirements list ✅[^src][^pip]. [rule-candidate]
- Depend on `tensorflow`, with `[and-cuda]` on Linux and WSL2; never on `tensorflow-gpu` ✅[^rel]. [rule-candidate]
- Use Python 3.11 or later if a project may move to the CUDA 13 build ✅[^src].

## Verification status
- Verified: 112 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/README.md` — lab of 2026-12-16: TensorFlow 2.22.0, CPython 3.12.7, Windows 11 x86_64 native, CPU only, one run; `pip install tensorflow==2.22.0 ai-edge-litert==2.4.1` resolved `keras` 3.16.0. [^lab-setup]
- `research/tensorflow/lab-2026-12-16/out-env.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run; `tf.keras` is Keras 3, build info (`is_cuda_build: False`, `msvcp_dll_names`), `tf.version.COMPILER_VERSION` `MSVC 194234435`, empty GPU list, `tf.lite` present. [^lab-env]
- `research/tensorflow/lab-2026-12-16/err-env.txt` — standard error of the same run: the native-Windows GPU warning. [^lab-gpuwarn]
- `research/tensorflow/lab-2026-12-16/out-deploy-without-tensorboard.txt` — the same lab: the `Requires:` list of the installed `tensorflow` 2.22.0, which names no `tensorflow-intel` and no `tensorboard`. [^lab-tb]
- `research/tensorflow/research-plan.md` — section 2: package versions and upload dates read from the PyPI JSON API on 2026-12-16, including `tensorflow-intel` 2.18.0 (2024-10-25). [^plan]
- `tensorflow/install-and-versions/install-and-versions-deep-dive.md` — the deep dive this reference was synthesized from.
- [Install TensorFlow with pip](https://www.tensorflow.org/install/pip?hl=en) — TensorFlow, 2026. Rank 1. Backs: package names, third-party builds, wheel list, requirements, Windows GPU status, the stale lines. [^pip]
- [Build from source](https://www.tensorflow.org/install/source?hl=en) — TensorFlow, 2026. Rank 1. Backs: Linux tested build configurations. [^src]
- [Build from source on Windows](https://www.tensorflow.org/install/source_windows?hl=en) — TensorFlow, 2026. Rank 1. Backs: Windows tested build configurations, the Clang note, the GPU note. [^srcwin]
- [RELEASE.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/RELEASE.md) — TensorFlow, 2026. Rank 1. Backs: `and-cuda`, `gcs-filesystem`, `tensorflow-gpu` removal, `tensorflow-macos`, `tensorflow-tpu`, aarch64 wheels, Keras 3 default, TensorBoard, Python support, CUDA 12.3 in 2.16, the 2.11.1 patch statement. [^rel]
- [SECURITY.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/SECURITY.md) — TensorFlow, 2026. Rank 1. Backs: quarterly batching of fixes. [^sec]
- [README.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/README.md) — TensorFlow, 2026. Rank 1. Backs: nightly packages, the "Ubuntu and Windows" GPU line. [^readme]
- [tensorflow 2.22.0 metadata on PyPI](https://pypi.org/pypi/tensorflow/2.22.0/json) — TensorFlow (PyPI), 2026. Rank 1. Backs: `requires_python`, classifiers, dependencies, extras and pins, wheel list. [^pypi]
- [Docker](https://www.tensorflow.org/install/docker) — TensorFlow, 2025. Rank 1. Backs: version-tag example, last-updated date. [^docker]
- [keras-team/tf-keras](https://github.com/keras-team/tf-keras) — Keras team, 2026. Rank 1. Backs: what TF-Keras is. [^tfkeras]
- [Migrate to LiteRT from TensorFlow Lite](https://ai.google.dev/edge/litert/migration?hl=en) — Google AI Edge, 2026. Rank 1. Backs: the rename, maintenance mode. [^litertmig]
- [tensorflow/addons](https://github.com/tensorflow/addons) — TensorFlow, 2026. Rank 1. Backs: the `tensorflow-gpu` extras line. [^addons]
- [Issue 62412: TF 2.15 GPU Docker image does not find GPU drivers](https://github.com/tensorflow/tensorflow/issues/62412) — GitHub issue, 2023. Rank 6. Backs: the cuDNN 9 versus 8 mismatch. [^issue62412]

## Related
- `tensorflow/install-and-versions/install-tensorflow.md` — the install steps these tables support.
- `tensorflow/install-and-versions/project-status-and-compatibility.md` — Keras 2, LiteRT, Estimators, Addons, and the version and security policies.
- `tensorflow/devices-and-performance/` — GPU use after install.
- `python/python-versions-and-support-deep-dive.md` — CPython release and support timeline.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — cuDNN and determinism.
