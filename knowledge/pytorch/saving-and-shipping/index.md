---
schema: topic-index/v1
kind: subtopic
topic: pytorch/saving-and-shipping
last-updated: 2026-12-16
---

# PyTorch saving and shipping

How a PyTorch 2.15 model leaves the process that trained it. One half stays in Python: what `torch.save` writes, `state_dict` checkpoints against pickling a whole module, and `torch.load` with its `weights_only` default, the allowlist (`safe_globals`, `add_safe_globals`), `map_location` and `mmap`. The other half leaves eager Python: `torch.export` (`ExportedProgram`, `.pt2` files, strict and non-strict tracing, dynamic shapes), ONNX export through `torch.onnx.export` with `dynamo=True`, ExecuTorch 1.5 for devices, and the stated status of TorchScript and TorchServe with the serving options the project names. The lab behind these docs ran once on a CPU-only Windows build. Not covered: distributed checkpointing (`torch.distributed.checkpoint`), quantization, loading an AOTInductor package in C++, a named replacement for non-LLM serving (the sources name none), the SafeTensors format beyond one mention, the `load_state_dict(strict=...)` contract (see `pytorch/nn-and-training/`), `torch.compile` (see `pytorch/devices-and-speed/`), and the theory of pickle (see `python/standard-library/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [serialization-and-weights-only.md](serialization-and-weights-only.md) | concept | The `torch.save` file layout, `state_dict` against whole-module pickles, `torch.load` device mapping and `mmap`, the restricted `weights_only` unpickler, its limits and its allowlist; a lab run with a pickle that runs code; one open conflict on the default when `pickle_module` is passed | verified |
| [export-paths-compared.md](export-paths-compared.md) | reference | Path, target, artifact and status for `torch.export`, ONNX, ExecuTorch, AOTInductor, TorchScript and TorchServe; parameter tables for `torch.export.export` and `torch.onnx.export`; IR levels; lookup notes on the `strict` default and 0/1 specialization | verified |
| [export-a-model.md](export-a-model.md) | how-to | Export with a static and a dynamic batch, save and reload a `.pt2`, export to ONNX and check the file; expected results from the lab; troubleshooting for data-dependent branches and shape specialization | verified |
| [saving-and-shipping-deep-dive.md](saving-and-shipping-deep-dive.md) | deep-dive | Checkpoints, the weights-only loader, `torch.export`, ONNX, ExecuTorch, AOTInductor and the status of TorchScript and TorchServe end to end, with misconceptions, two pickle probes and one open conflict; synthesized into the three docs above | verified |

## References
- [Serialization semantics — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/serialization.html) — PyTorch Foundation, 2026. Backs: the checkpoint half of the subtopic scope.
- [torch.export — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/export.html) — PyTorch Foundation, 2026. Backs: the export half of the subtopic scope.

## Related
- `pytorch/nn-and-training/` — `state_dict`, `load_state_dict` and train and eval modes.
- `pytorch/tensors/` — storages and views, which decide what a saved tensor carries.
- `pytorch/devices-and-speed/` — `torch.compile`, the just-in-time sibling of `torch.export`.
- `pytorch/distributed/` — the wrappers that add the `module.` prefix to checkpoint keys.
- `python/standard-library/pickle-serialization.md` — pickle and why unpickling runs code.
- `machine-learning/ml-systems/model-compression-and-quantization.md` — shrinking a model before shipping it.
