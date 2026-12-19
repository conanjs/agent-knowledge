---
schema: knowledge-doc/v1
type: reference
topic: pytorch
status: verified
applies-to: ["PyTorch 2.15.0 (released 2026-10-28)", "lab: PyTorch 2.15.0+cpu, Python 3.12.7, Windows 11 x64", "GPU lab of 2026-12-19: PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, versions, install, cuda, wheels, python, release-notes, compatibility]
ranked-sources: true
---

# PyTorch 2.15 versions, wheels and install mismatches

## Summary
**TL;DR:** On 2026-12-16 the stable release is PyTorch 2.15.0, published on 2026-10-28 ✅[^rel]. Its wheels (prebuilt packages) need Python 3.11 or newer, the default wheel from PyPI (the Python Package Index) is built for CUDA 13.2, and a CUDA 13 wheel needs NVIDIA driver 580 or newer ✅[^rel][^pypi]. A wheel is built for one accelerator runtime: a CPU-only wheel cannot use a GPU however the machine is set up ✅[^lab].
**Use this when:** you choose a PyTorch version for a project, an install picks a wheel that does not match the machine, or you upgrade from 2.14 and need the changes that break existing code.
**Not this doc:** how CUDA devices and memory behave once installed → `pytorch/devices-and-speed/cuda-semantics-and-memory.md`; the reading order of this topic → `pytorch/learning-path.md`.

## Scope
PyTorch 2.15.0 as its release notes and its PyPI page describe it, read on 2026-12-16. "Wheel" means the prebuilt package `pip` downloads, like a ready-made part instead of one you machine yourself; its file name says what it was built for, for example `torch-2.15.0-cp312-cp312-win_amd64.whl` is for CPython 3.12 on 64-bit Windows ✅[^pypi]. "CUDA" (Compute Unified Device Architecture) is NVIDIA's GPU (graphics processing unit) computing runtime; a wheel tagged `cu132` was built against CUDA 13.2 ✅[^rel]. Building from source and the nightly builds are not covered.

## Catalog
### Release line

| Version | Published on PyPI | Note |
|---|---|---|
| 2.15.0 | 2026-10-28 | The stable release on 2026-12-16 ✅[^rel][^pypi] |
| 2.14.1 | 2026-09-30 | ✅[^pypi-all] |
| 2.14.0 | 2026-09-02 | ✅[^pypi-all] |
| 2.13.0 | 2026-07-08 | ✅[^pypi-all] |

### What a 2.15.0 wheel needs

| Requirement | Value | Source |
|---|---|---|
| Python | 3.11 or newer (`requires_python: >=3.11`); wheels exist for CPython 3.11, 3.12, 3.13, 3.14 and 3.15, and free-threaded builds `3.14t` and `3.15t` | ✅[^pypi][^rel] |
| Python 3.10 | No wheel: on Python 3.10, `pip` cannot find a 2.15 wheel; the notes say to upgrade Python or stay on 2.14 | ✅[^rel] |
| Platforms on PyPI | Linux x86-64 and AArch64 (`manylinux_2_28`), macOS 14 or newer on Apple silicon (`macosx_14_0_arm64`), 64-bit Windows (`win_amd64`) | ✅[^pypi] |
| Wheel size | About 126 MB (Windows), 138 MB (macOS), 483 MB (Linux AArch64) and 539 MB (Linux x86-64) for CPython 3.12 | ✅[^pypi] |

### Accelerator builds

| Build | How the release notes say to get it | Conditions |
|---|---|---|
| CUDA 13.2 (`cu132`) | `pip install torch`: the default PyPI wheel moved from CUDA 13.0 to CUDA 13.2 | CUDA 13 wheels need NVIDIA driver 580 or newer and a GPU of the Turing generation (`sm_75`) or newer ✅[^rel]. In the GPU lab, the `cu132` wheel ran on a card of compute capability 7.5 in WSL2, where `nvidia-smi` reported `Driver Version: 592.00` and `CUDA Version: 13.1`; `torch.cuda.get_arch_list()` began at `sm_75` ✅[^gpulab] |
| CUDA 13.4 (`cu134`) | `pip install torch --index-url https://download.pytorch.org/whl/cu134` | Same driver and GPU floor ✅[^rel] |
| CUDA 12.6, CUDA 13.0 | Not built for 2.15; the notes say hosts with a CUDA 12.x driver, and Maxwell, Pascal and Volta GPUs, should stay on 2.14 (`pip install torch==2.14.0 --index-url https://download.pytorch.org/whl/cu126`, or `cu130`) | ✅[^rel] |
| ROCm 7.14 and 10.0 (AMD GPUs) | `pip install torch --index-url https://download.pytorch.org/whl/rocm7.14`, or `rocm10.0` | ROCm 7.2 wheels are dropped ✅[^rel] |
| MPS (Metal Performance Shaders, Apple GPUs) | Part of the macOS wheel | Needs macOS 15 or newer; on macOS 14 `torch.backends.mps.is_available()` returns `False`, and CPU use still works ✅[^rel] |
| CPU only (`+cpu`) | `--index-url https://download.pytorch.org/whl/cpu` (the index the lab used) | In the lab run, this wheel reported its version as `2.15.0+cpu`, `torch.version.cuda` as `None` and `torch.cuda.is_available()` as `False` ✅[^lab] |

### Changes in 2.15 that break code written for 2.14

| Area | Change | What to do |
|---|---|---|
| Import | `importlib.reload(torch)`, or importing `torch` again after a failed import, raises `ImportError` | Restart the process ✅[^rel] |
| Loading | Nested tensors are no longer on the default allowlist of `torch.load(..., weights_only=True)` | Allow them with `torch.serialization.safe_globals`, or use `weights_only=False` for trusted files only ✅[^rel] |
| Distributed | `backend="nccl"` creates a rewritten implementation; `nccl-legacy` and `TORCH_DIST_USE_NCCL2=0` restore the old one for this release only and are announced for removal in the next | Each process group is bound to one CUDA device; pass `device_id` if needed ✅[^rel] |
| Distributed checkpoints | Checkpoints saved by 2.15's distributed checkpointing record tensor strides and cannot be loaded by 2.14 or earlier | Upgrade readers before writers ✅[^rel] |
| Optimizers | Passing a bare `set` of parameters emits a `FutureWarning` and is announced to become an error | Pass a list ✅[^rel] |
| Wheels | Linux CUDA wheels no longer bring in the cuRAND library | Extensions that call the cuRAND host API install it themselves ✅[^rel] |
| Apple GPUs | The MPS backend needs macOS 15 | Upgrade macOS or stay on 2.14 ✅[^rel] |

## Lookup notes
- **A build mismatch shows at first use, not at install.** In the lab, the CPU-only wheel installed and imported without complaint; moving a tensor with `.to("cuda")` then raised `AssertionError: Torch not compiled with CUDA enabled` ✅[^lab]. Check `torch.__version__` (the suffix after `+`), `torch.version.cuda` and `torch.cuda.is_available()` right after installing.
- **The driver, not the installed CUDA toolkit, is what the release notes name as the requirement** for CUDA 13 wheels: driver 580 or newer ✅[^rel].
- **The version selector on the install page can lag behind the release.** The copy of `pytorch.org/get-started/locally/` saved on 2026-12-16 showed "Stable (2.7.0)" with CUDA 11.8, 12.6 and 12.8 in its static text, although the stable documentation was 2.15 (`research/pytorch/devices-and-speed-2026-12-16/report.md`). Take build names from the release notes of the version you install.
- **An index URL selects the build.** `--index-url` replaces PyPI for the whole command, so other packages in the same command must exist on that index or come through `--extra-index-url`; the lab installed `onnx` this way ✅[^lab].
- The release notes list many more changes (profiler, compiler, FSDP2, pipelining); the table above keeps those that touch the areas this topic covers ✅[^rel].

## Takeaways
- Pin the PyTorch version and the build tag (`cu132`, `cu134`, `cpu`) together; the version alone does not say which accelerator the wheel can use.
- Before upgrading to 2.15, check the Python version (3.11 or newer) and, for NVIDIA GPUs, the driver (580 or newer).
- After any install, print `torch.__version__`, `torch.version.cuda` and `torch.cuda.is_available()` before debugging anything else.

## Verification status
- Verified: 31 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- [PyTorch 2.15.0 Release](https://github.com/pytorch/pytorch/releases/tag/v2.15.0) — PyTorch, 2026. Rank 1. Backs: release date, Python floor, CUDA and ROCm builds, driver floor, MPS requirement, the breaking changes table. The text read is saved as `research/pytorch/versions-2026-12-16/release-v2.15.0-body.md`. [^rel]
- [torch 2.15.0 on PyPI](https://pypi.org/project/torch/2.15.0/) — PyTorch on the Python Package Index, 2026. Rank 1. Backs: `requires_python`, the wheel file names, platforms and sizes (saved as `research/pytorch/versions-2026-12-16/pypi-torch-2.15.0-files.json`). [^pypi]
- [torch release history on PyPI](https://pypi.org/project/torch/#history) — PyTorch on the Python Package Index, living. Rank 1. Backs: the upload dates of 2.13.0 to 2.14.1. [^pypi-all]
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, the `cu132` wheel, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti); `README.md` holds the install command, `out/g01_env.txt` the build and device lines, and `research/tensorflow/gpu-lab-2026-12-19/out/out-nvidia-smi.txt` the `nvidia-smi` output of the same machine that day. [^gpulab]
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `README.md` holds the install command, `out/p05_speed.txt` the version line and the `.to("cuda")` error. [^lab]

## Related
- `pytorch/devices-and-speed/cuda-semantics-and-memory.md` — what a CUDA device does once the right build is installed.
- `pytorch/saving-and-shipping/serialization-and-weights-only.md` — the `weights_only` allowlist the nested-tensor change touches.
- `pytorch/distributed/process-groups-backends-and-launch.md` — the backends the NCCL change touches.
- `python/modules-and-packaging/` — wheels, indexes and virtual environments in general.
- `versioning/` — what a version number promises.
