# PyTorch GPU lab, 2026-12-19

Seven probe scripts for the GPU and multi-process claims of `knowledge/pytorch/devices-and-speed/` and `knowledge/pytorch/distributed/`, which the CPU lab of 2026-12-16 (`research/pytorch/lab-2026-12-16/`) could not run. Each claim ran once; the output of each run is in `out/`. User names in paths are replaced by `<user>`.

## Versions

| Part | Version |
|---|---|
| PyTorch | 2.15.0+cu132 (wheel from `https://download.pytorch.org/whl/cu132`), `torch.version.cuda` 13.2 |
| Triton | 3.9.0 (installed by the wheel) |
| cuDNN / NCCL (as PyTorch reports them) | 92600 / 2.30.7 |
| Python | 3.12.3 (Ubuntu's `python3`, a `venv` made with `--without-pip` and pip 26.3.1 from `pip.pyz`, because the image had no `python3.12-venv`) |
| NumPy | 2.5.5 |
| OS | Ubuntu 24.04.5 LTS in WSL2 (kernel 6.18.58.1-microsoft-standard-WSL2) on Windows 11 Pro build 10.0.26300 |
| GPU | NVIDIA GeForce GTX 1650 Ti, 4 GiB, compute capability 7.5 (Turing), no Tensor Cores |
| Driver | `nvidia-smi` 590.62 in WSL reports `Driver Version: 592.00` and `CUDA Version: 13.1` (output: `research/tensorflow/gpu-lab-2026-12-19/out/out-nvidia-smi.txt`, same machine and day) |

The wheel is built for CUDA 13.2 while `nvidia-smi` reports CUDA 13.1; every probe below ran on the GPU anyway. The build's `get_arch_list()` starts at `sm_75`, this card's architecture.

## How it was run

```console
$ python3 -m venv --without-pip pt && pt/bin/python pip.pyz install pip
$ pt/bin/python -m pip install torch==2.15.0 numpy \
    --index-url https://download.pytorch.org/whl/cu132 --extra-index-url https://pypi.org/simple
$ pt/bin/python g01_env.py > out/g01_env.txt 2>&1                        # g02 ... g04, g07 the same way
$ CUDA_LAUNCH_BLOCKING=1 pt/bin/python g02_async_timing.py > out/g02_async_timing_launch_blocking.txt 2>&1
$ pt/bin/torchrun --standalone --nproc_per_node=2 g05_ddp.py gloo > out/g05_ddp_gloo.txt 2>&1
$ NCCL_DEBUG=WARN pt/bin/torchrun --standalone --nproc_per_node=2 g05_ddp.py nccl
$ NCCL_DEBUG=WARN pt/bin/torchrun --standalone --nproc_per_node=2 g05_ddp.py nccl-legacy
$ NCCL_DEBUG=WARN NCCL_MULTI_RANK_GPU_ENABLE=1 pt/bin/torchrun --standalone --nproc_per_node=2 g05_ddp.py nccl
$ pt/bin/torchrun --standalone --nproc_per_node=1 g06_default_backend.py
$ TORCHINDUCTOR_CACHE_DIR=~/gpulab/inductor-cache TRITON_CACHE_DIR=~/gpulab/triton-cache pt/bin/python g07_compile.py
```

## Probes and what each showed

| Script | Output | Shows |
|---|---|---|
| `g01_env.py` | `g01_env.txt` | Versions, the device, the build's architecture list |
| `g02_async_timing.py` | `g02_async_timing.txt`, `g02_async_timing_launch_blocking.txt` | 20 matrix products of 4096 × 4096 float32: `perf_counter` read without `synchronize()` gave 0.0021 s, after `synchronize()` 1.7444 s, CUDA events 1.7642 s, after `.item()` 1.9071 s. With `CUDA_LAUNCH_BLOCKING=1` the reading without `synchronize()` was already 1.7837 s |
| `g03_memory.py` | `g03_memory.txt` | A 256 MiB and a 64 MiB tensor: allocated 320 MiB, reserved 320 MiB. After `del` of the 256 MiB tensor: allocated 64, reserved still 320, and `nvidia-smi` still 408 MiB used. After `empty_cache()`: reserved 64, `nvidia-smi` 152 MiB. Then an 8 GiB tensor on the 4 GiB card was allocated, filled and read **without an error** (see Limits) |
| `g04_amp.py` | `g04_amp.txt` | `torch.mm` on float32 inputs inside `autocast` gave float16, a sum float32, parameters stayed float32; the scaler was enabled with scale 65536.0; three steps of the documented loop with `unscale_` and clipping kept the scale at 65536.0; a forced overflow gave non-finite gradients, `scaler.step` left the weights unchanged and `update()` halved the scale to 32768.0; `binary_cross_entropy` inside `autocast` raised `RuntimeError: torch.nn.functional.binary_cross_entropy and torch.nn.BCELoss are unsafe to autocast.`, while `binary_cross_entropy_with_logits` ran |
| `g05_ddp.py` | `g05_ddp_gloo.txt` | 2 processes, both on `cuda:0`, backend `gloo`: DDP construction replaced rank 1's weights by rank 0's (weight sum -0.373566 became -0.326053); the weight-gradient sum printed after the last step of each epoch was equal on both ranks (for example 19.617468 after the first) while the local losses differed; the final weight sums were equal (-0.038818). Without `set_epoch()` rank 0 got `[4, 7, 2, 1]` in epochs 0, 1 and 2; with it, `[4, 7, 2, 1]`, `[5, 2, 7, 1]`, `[0, 7, 6, 1]` |
| `g05_ddp.py` | `g05_ddp_nccl.txt` | Backend `nccl`, same 2 processes on one GPU: `init_process_group` itself failed with `RuntimeError: Failed to initialize NCCL communicator: invalid usage`; with `NCCL_DEBUG=WARN`, NCCL logged `Multiple Ranks are using the same GPU/Partition. Set NCCL_MULTI_RANK_GPU_ENABLE=1 to enable this configuration.` |
| `g05_ddp.py` | `g05_ddp_nccl_legacy.txt` | Backend `nccl-legacy`: `init_process_group` succeeded on both ranks; the first `all_reduce` then failed with `DistBackendError: NCCL error ... invalid usage` and the same NCCL warning |
| `g05_ddp.py` | `g05_ddp_nccl_multi_rank_gpu.txt` | Backend `nccl` with `NCCL_MULTI_RANK_GPU_ENABLE=1`: the whole job ran, with the same indices, gradients and final weights as the `gloo` run |
| `g06_default_backend.py` | `g06_default_backend.txt` | `init_process_group()` with no backend, 1 process, CUDA present: `get_backend_config()` printed `cuda:nccl`, `get_backend()` printed `undefined`; `all_reduce` on a CUDA tensor worked, on a CPU tensor it raised `RuntimeError: No backend type associated with device type cpu` |
| `g07_compile.py` | `g07_compile_no_gcc.txt` | Without `gcc`/`g++` on the machine, the default backend failed on CUDA with `InductorError: RuntimeError: Failed to find C compiler. Please specify via CC environment variable or set triton.knobs.build.impl.` and on CPU with `InductorError: InvalidCxxCompiler: No working C++ compiler found in torch._inductor.config.cpp.cxx: (None, 'g++')`; `torch._dynamo.explain` still counted 2 graphs and 1 graph break |

## Limits

- One machine, one GPU, one run per claim. No speed claims: the GTX 1650 Ti has no Tensor Cores, so the timings in `g02` only show the gap between enqueueing and finishing work, and `g04` measures no time at all.
- The 2-process DDP job shares one GPU, which the DDP tutorial says is not possible; it ran with `gloo`, and with `nccl` only after `NCCL_MULTI_RANK_GPU_ENABLE=1`. Nothing here shows several GPUs or several machines.
- The 8 GiB allocation on a 4 GiB card succeeded in WSL2, with `nvidia-smi` capped at 3894 MiB used and `memory_allocated()` reporting 8256 MiB. The official CUDA and PyTorch pages read for this lab do not explain it; the likely cause, the Windows driver's fallback to shared system memory, is unconfirmed. Do not expect the same on native Linux.
- In WSL2, `torch.cuda.mem_get_info()` reported about 717 MiB more memory in use than `nvidia-smi` in the five table steps of `g03`, and about 202 MiB more while the 8 GiB tensor was alive; the lab did not find why.
- `torch.compile`'s default backend never ran to the end: WSL had no `gcc` or `g++`, and installing `build-essential` needs `sudo`, which asks for V's password; the lab did not install it. To finish the probe: `sudo apt-get install -y build-essential python3.12-dev` in WSL, then rerun `g07_compile.py` with the command above; whether it then compiles on this card is unchecked.

The virtual environment, the pip cache, the Inductor and Triton caches lived outside the repository under `~/gpulab` in WSL and were deleted after the runs.
