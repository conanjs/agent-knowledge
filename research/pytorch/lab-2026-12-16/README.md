# PyTorch CPU lab, 2026-12-16

Eight probe scripts that show how PyTorch behaves in the cases the `knowledge/pytorch/` docs describe. Each ran once; its output is in `out/`.

## Versions

| Part | Version |
|---|---|
| PyTorch | 2.15.0+cpu (wheel from `https://download.pytorch.org/whl/cpu`) |
| Python | 3.12.7 (CPython, a `venv` virtual environment) |
| NumPy | 2.5.5 |
| onnx / onnxscript / onnx-ir | 1.23.2 / 0.7.2 / 1.2.0 |
| OS | Windows 11 Pro, build 10.0.26300, x64 |
| GPU | none used: `torch.version.cuda` is `None`, `torch.cuda.is_available()` is `False` |

## How it was run

```console
$ python -m venv ptlab
$ ptlab/Scripts/python -m pip install torch==2.15.0 numpy onnx==1.23.2 onnxscript \
    --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple
$ ptlab/Scripts/python p01_tensors.py > out/p01_tensors.txt 2>&1     # and so on for p02 … p07
```

`p07_saving.py` ran with the environment variable `PYTHONUTF8=1`: without it, on this Windows console code page (cp1252), `torch.onnx.export` raised `UnicodeEncodeError` when it printed a check mark to redirected output. That first failure was an output-encoding problem of the probe, not of the export.

The virtual environment lived outside the repository and was deleted after the runs.

## Probes

| Script | Shows |
|---|---|
| `p01_tensors.py` | Views share storage; strides and contiguity; `view` versus `reshape`; basic versus advanced indexing; type promotion; the `(N, 1)` minus `(N,)` broadcast in a loss; in-place broadcasting; `from_numpy` sharing |
| `p02_autograd.py` | Leaf and non-leaf tensors; gradient accumulation; a second `backward`; `detach`; `no_grad` versus `inference_mode`; in-place errors; a kept graph when summing loss tensors; `retain_grad`; a custom `Function` with `gradcheck` |
| `p03_nn.py` | Parameters, buffers and unregistered attributes; `load_state_dict` strictness; dropout and batch norm in train and eval mode; `zero_grad`; scheduler before optimizer; an optimizer holding a replaced parameter; default `Linear` initialization |
| `p04_data.py` | `default_collate`; random numbers in two workers; an `IterableDataset` duplicated by two workers; a seeded shuffle; `drop_last`; `pin_memory` with no accelerator |
| `p05_speed.py` | Seeding; `use_deterministic_algorithms` on CPU; autocast on CPU; `GradScaler` without CUDA; channels-last strides; moving to a missing CUDA device; the profiler on CPU |
| `p06_compile.py` | `torch.compile` with the default backend (failed here: no C++ compiler `cl` on the machine) and with `backend="eager"`; a graph break on a data-dependent branch |
| `p08_recompile_limit.py` | The names `torch._dynamo.config` has for the recompile limit (`recompile_limit` and `cache_size_limit`) and their values |
| `p07_saving.py` | `torch.load` and `weights_only`; a pickle that runs code; a checkpoint dictionary; a saved view carrying its whole storage; the `module.` prefix; `torch.export` with static and dynamic batch and a data-dependent branch; ONNX export; the TorchScript deprecation warning |

## Limits

- One machine, one run each, CPU only. Nothing here shows CUDA memory, mixed-precision speed, multi-GPU or multi-node behaviour.
- The default start method for worker processes on Windows is `spawn`; Linux results for worker behaviour can differ.
- `torch.compile`'s default backend was not exercised, because it needs a C++ compiler that this machine does not have.
