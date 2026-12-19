---
schema: topic-index/v1
kind: topic
topic: pytorch
last-updated: 2026-12-16
---

# PyTorch

PyTorch 2.15, the Python tensor and deep-learning library, written from the official documentation at docs.pytorch.org and the project's release notes: tensors, autograd, `torch.nn` and the training loop, data loading, devices and speed, distributed training, and saving and shipping models. Not covered: the theory of machine learning (see `machine-learning/`), the Python language (see `python/`) and TensorFlow (see `tensorflow/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | Reading order in seven stages with self-checks, a map of the official documentation's areas to these docs, and what is not covered yet | verified |
| [best-practices.md](best-practices.md) | reference | Thirty numbered practices (`PT-1` to `PT-30`) across tensors, autograd, training, data loading, devices, distributed training and shipping, each with its evidence | verified |
| [troubleshooting.md](troubleshooting.md) | reference | Common failures by symptom: silent wrong results, error messages (many printed by the lab), memory growth, hangs; each with its cause and the doc that explains it | verified |
| [versions-and-install.md](versions-and-install.md) | reference | The 2.13 to 2.15 release line, wheel and Python requirements, accelerator builds (CUDA, ROCm, MPS), and the breaking changes of 2.15 | verified |

## Subtopics
| Subtopic | Covers | Docs |
|---|---|---|
| [tensors/](tensors/index.md) | Storage, size, strides and views, contiguity, dtypes and type promotion, devices, broadcasting, in-place operations | 4 |
| [autograd/](autograd/index.md) | The graph recorded in the forward pass, leaves, `backward()` and accumulation, `no_grad` and `inference_mode`, custom `Function` | 4 |
| [nn-and-training/](nn-and-training/index.md) | `nn.Module`, parameters and buffers, `state_dict`, train and eval mode, optimizers, schedulers, initialization, the training loop | 4 |
| [data-loading/](data-loading/index.md) | `Dataset`, samplers, collation, every `DataLoader` option, worker processes, pinned memory | 4 |
| [devices-and-speed/](devices-and-speed/index.md) | CUDA execution and memory, automatic mixed precision, `torch.compile`, channels last, the profiler, reproducibility and its limits | 5 |
| [distributed/](distributed/index.md) | `DistributedDataParallel`, process groups and backends, `DistributedSampler`, `torchrun` | 4 |
| [saving-and-shipping/](saving-and-shipping/index.md) | Checkpoints, `torch.load` and `weights_only`, `torch.export`, ONNX, ExecuTorch, the status of TorchScript and TorchServe | 4 |

## References
- [PyTorch documentation](https://docs.pytorch.org/docs/stable/index.html) — PyTorch Foundation, living. Backs: topic scope.
- [PyTorch 2.15.0 Release](https://github.com/pytorch/pytorch/releases/tag/v2.15.0) — PyTorch, 2026. Backs: the stable release on 2026-12-16.

## Related
- `machine-learning/` — the theory behind what PyTorch computes.
- `python/` — the language PyTorch programs are written in.
- `floating-point/` — the number formats behind tensor dtypes.
- `performance/` — measuring and profiling in general.
