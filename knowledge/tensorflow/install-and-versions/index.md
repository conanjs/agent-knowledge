---
schema: topic-index/v1
kind: subtopic
topic: tensorflow/install-and-versions
last-updated: 2026-12-16
---

# TensorFlow installation, versions and project status

How to install TensorFlow 2.22 with pip on Linux, macOS, native Windows and WSL2 (Windows Subsystem for Linux 2) or with Docker; which pip packages exist and which are renamed or retired; which Python, CUDA and cuDNN versions each release was tested with; and what the project itself states about version compatibility, security patches, release cadence and the status of Keras 2, TensorFlow Lite (now LiteRT), TensorFlow.js, Estimators and TensorFlow Addons. Not covered: building from source beyond the tested tables, GPU tuning after install (see `tensorflow/devices-and-performance/`), and the APIs themselves (the sibling subtopics).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [install-tensorflow.md](install-tensorflow.md) | how-to | pip into a venv per platform, the `and-cuda` extra, Docker images, checks with the lab's real output, and fixes for GPU-not-found, cuDNN mismatch, Windows long paths and missing TensorBoard | verified |
| [packages-and-build-configurations.md](packages-and-build-configurations.md) | reference | Every package name and its status in the source's words, the `and-cuda` pins, tested Python/cuDNN/CUDA per release on Linux and Windows, 2.22.0 platform matrix, six misconceptions and the pip guide's stale lines | verified |
| [project-status-and-compatibility.md](project-status-and-compatibility.md) | reference | Semver and SavedModel/GraphDef guarantees, the security-patch policy, what is and is not stated about release cadence, and the dated status of Keras 2, LiteRT, `tf.lite`, TensorFlow.js, Estimators, Addons and old package names | verified |
| [install-and-versions-deep-dive.md](install-and-versions-deep-dive.md) | deep-dive | Install, tested builds, Docker, compatibility rules, security patches, component status, six misconceptions and the conflicts between the project's own pages, end to end; synthesized into the three docs above | verified |

## References
- [Install TensorFlow 2](https://www.tensorflow.org/install) — TensorFlow, living. Backs: subtopic scope.

## Related
- `tensorflow/devices-and-performance/` — using the GPU once installed.
- `tensorflow/deployment/` — TensorBoard, SavedModel and LiteRT in use.
- `tensorflow/keras/` — Keras 3 as TensorFlow ships it.
