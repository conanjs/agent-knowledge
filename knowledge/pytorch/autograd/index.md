---
schema: topic-index/v1
kind: subtopic
topic: pytorch/autograd
last-updated: 2026-12-16
---

# PyTorch autograd

How PyTorch 2.15 computes gradients: the graph recorded during the forward pass, leaf and non-leaf tensors, `backward()` and accumulation into `.grad`, when the graph is freed, the in-place correctness checks, the switches that stop recording (`no_grad`, `inference_mode`, `detach()`, and `eval()`, which is not one of them), and writing a custom `torch.autograd.Function` checked with `gradcheck`. Not covered: forward-mode automatic differentiation, `torch.func`, `torch.compile`, saved-tensor hooks, multithreaded and distributed autograd, anomaly detection, and the calculus of backpropagation (see `machine-learning/deep-learning/neural-networks-and-backpropagation.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [dynamic-graph-and-backward.md](dynamic-graph-and-backward.md) | concept | Recording during forward, leaves, `backward()` and accumulation, `retain_graph`, the two in-place checks; `None` gradients and memory growth from kept graphs, with a lab run | verified |
| [gradient-modes.md](gradient-modes.md) | reference | Default, no-grad and inference mode, `enable_grad`, `requires_grad`, `detach()` and `eval()`: what each does to recording, to results' flags and to later use; inference tensors | verified |
| [write-a-custom-autograd-function.md](write-a-custom-autograd-function.md) | how-to | Subclass `Function`, `forward`, `backward`, `save_for_backward`, the marking methods, `once_differentiable`, checking with `gradcheck`; troubleshooting table | verified |
| [autograd-deep-dive.md](autograd-deep-dive.md) | deep-dive | The judged deep dive behind the three docs: graph parts, mechanism, grad modes, the custom `Function` contract, printed runs from the official tutorials, misconceptions | verified |

## References
- [Autograd mechanics](https://docs.pytorch.org/docs/2.15/notes/autograd.html) — PyTorch, 2026 (2.15). Backs: subtopic scope.
- [Automatic differentiation package - torch.autograd](https://docs.pytorch.org/docs/2.15/autograd.html) — PyTorch, 2026 (2.15). Backs: subtopic scope.

## Related
- `machine-learning/deep-learning/neural-networks-and-backpropagation.md` — the chain rule that autograd applies.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — where `backward()`, `zero_grad` and `eval()` sit in a training loop.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — saved-tensor hooks and checkpointing.
