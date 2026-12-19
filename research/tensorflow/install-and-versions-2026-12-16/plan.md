# Plan: TensorFlow 2.22 install and versions (research run 2026-12-16)

## Question

How is TensorFlow 2.22 installed on each platform (Linux, macOS, Windows native, WSL2; pip packages and extras such as `tensorflow[and-cuda]`; Docker images), which Python, CUDA and cuDNN builds does each release need (the tested build configurations), what happens on a version or CUDA build mismatch, and what does the project itself say about where it stands: release cadence, version compatibility policy, security patch policy, and which parts are in maintenance or renamed (Keras 2 as `tf-keras`, TensorFlow Lite to LiteRT, TensorFlow.js, Estimators, TensorFlow Addons, `tensorflow-gpu`, `tensorflow-intel`)?

Version context given by V (PyPI, 2026-12-16): tensorflow 2.22.0 (uploaded 2026-11-30, `requires_python >=3.10`, wheels for CPython 3.10–3.14 on Linux x86_64/aarch64, macOS arm64, Windows x86_64); keras 3.16.0; tf-keras 2.22.0; ai-edge-litert 2.4.1; @tensorflow/tfjs 4.22.0 (2024-10-21). Workers confirm these from the saved pages; the doc states only what a saved page says.

Rule for the status part: only the projects' own statements (release notes, READMEs, official docs and blog posts, GitHub repos of `tensorflow`, `keras-team`, `google-ai-edge`). Third-party pages may back install pitfalls (`## 6.`), never the status of a component.

## Sub-questions per profile

- **taxonomy:** the names a reader must keep apart, from the install and versions pages: the pip packages (`tensorflow`, `tensorflow[and-cuda]`, `tensorflow-cpu`, `tf-nightly`, `tensorflow-gpu`, `tensorflow-intel`, `tensorflow-macos`/`tensorflow-metal` if still named), `keras` vs `tf.keras` vs `tf-keras` (Keras 2), TensorFlow Lite vs LiteRT (`ai-edge-litert`), TensorFlow.js; what "tested build configuration" means; what the version compatibility guide calls the public API, and which surfaces (Python API, SavedModel, GraphDef, checkpoints) it covers. Output: the checked terms every later worker uses.
- **ground-truth:** the exact facts from Rank 1 sources: system requirements per platform for 2.22 (Python range, OS versions, glibc if stated), the step-by-step pip install for each platform, what `tensorflow[and-cuda]` pulls in, the tested build configurations table rows for 2.22 and the recent releases (Python, compiler, Bazel, CUDA, cuDNN), the 2.22.0 release notes (breaking changes, platform or Python changes, deprecations), the semantic-versioning and compatibility guarantees of the versions guide, and SECURITY.md's statement on which versions get security patches.
- **practitioner:** how the project tells users to run it in practice: the official Docker images and tags (`latest`, `latest-gpu`, `-jupyter`), the NVIDIA Container Toolkit requirement, Windows native vs WSL2 (the last native-Windows GPU release, what the docs prescribe instead), building from source on Windows only where it bears on install choice, and the READMEs of `tf-keras` and LiteRT: how to keep using Keras 2 (`TF_USE_LEGACY_KERAS`), how to install and import LiteRT, and what each README says about its status.
- **pitfall:** what goes wrong and the six target misconceptions, each with a refuting source: "`pip install tensorflow` gives GPU support on native Windows"; "any CUDA version works"; "`tensorflow-gpu` is the GPU package"; "`tf.keras` and `keras` are different libraries"; "TensorFlow Lite is gone"; "every old minor release gets patch releases". Plus the error messages of a mismatch ("Could not find cuda drivers", cuDNN version mismatch, DLL load failures on Windows, Python version with no wheel) and what the official pages or project issues say causes them; the status of TensorFlow Addons, Estimators and TensorFlow.js from their own repos and release notes.

## Out of scope

- How the APIs work (`tf.function`, Keras APIs, `tf.data`), GPU memory and mixed precision at run time, SavedModel and serving: other runs of the `tensorflow` topic cover them.
- Building TensorFlow from source in depth (only the tested-configuration tables and what they imply for prebuilt wheels).
- PyTorch and other frameworks.

Docs in `knowledge/` that already cover part of it, linked under `## Related` instead of repeated:
- `knowledge/versioning/semantic-versioning.md`: what MAJOR.MINOR.PATCH means in general.
- `knowledge/python/modules-and-packaging/virtual-environments-and-packaging.md`: virtual environments and pip.
- `knowledge/python/python-versions-and-support-deep-dive.md`: CPython release and support timeline.
- `knowledge/windows/containers/windows-containers-and-wsl.md`: what WSL 2 is.
- `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md`: cuDNN defined, determinism (PyTorch side).
- `knowledge/tensorflow/index.md`: the topic index this doc will be listed in.

## Run settings

- `topic: tensorflow`
- `MODE: full-verified`
- `CAP: 4` sources per profile
- Seeds (candidates; workers confirm each URL):
  - taxonomy: https://www.tensorflow.org/install , https://www.tensorflow.org/guide/versions
  - ground-truth: https://www.tensorflow.org/install/pip , https://www.tensorflow.org/install/source , https://github.com/tensorflow/tensorflow/blob/v2.22.0/RELEASE.md , https://github.com/tensorflow/tensorflow/blob/v2.22.0/SECURITY.md
  - practitioner: https://www.tensorflow.org/install/docker , https://www.tensorflow.org/install/source_windows , https://github.com/keras-team/tf-keras , https://github.com/google-ai-edge/LiteRT
  - pitfall: https://github.com/tensorflow/addons , https://github.com/tensorflow/tfjs/releases (plus issues and forum threads about "Could not find cuda drivers", Windows DLL load failures, CUDA/cuDNN mismatches)
- Probes: none planned. Install behaviour needs a GPU, a CUDA stack or native Windows, which the harness runtimes (`node24`, `python3`, `c`, `tsc`) do not provide; at most a `python3` probe if a claim is about version-string parsing.

## Token estimate

- 4 workers × about 135k = about 540k.
- Judge: up to 80 claims × about 2,600 = about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k).
- Orchestrator (reading passages, writing, scripts): about 150–250k.
- Total: about 0.9M expected, about 1.4M at most.
