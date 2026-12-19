REQUEST: V asked on 2026-12-16: research PyTorch (the current stable release, starting from https://pytorch.org/ and its docs) and compile it into the knowledge-base topic `knowledge/pytorch/` with best practices. This run covers one subtopic group: How do torch.nn Module, parameters and buffers, state_dict, initialization and train/eval modes work, and how do optimizers and learning-rate schedulers fit into a correct training loop (zero_grad, backward, step, scheduler order)? Include the failures of forgetting eval(), forgetting zero_grad and calling the scheduler before the optimizer.
RUN: D:\Company\agent-knowledge\.claude\worktrees\kb-pytorch-04e81c\research\pytorch\nn-and-training-2026-12-16
REPO: D:\Company\agent-knowledge\.claude\worktrees\kb-pytorch-04e81c
MODE: full-verified
CAP: 4
SEEDS (candidates, not yet fetched; the workers confirm each URL; ground-truth and taxonomy get the reference and notes pages, practitioner the official tutorials/recipes/blog, pitfall the notes pages and the forum):
- https://docs.pytorch.org/docs/stable/notes/modules.html
- https://docs.pytorch.org/docs/stable/optim.html
- https://docs.pytorch.org/docs/stable/nn.init.html
- https://docs.pytorch.org/docs/stable/generated/torch.nn.Module.html

Context you need:
- The doc's `topic:` is `pytorch` (folder `knowledge/pytorch/` exists). The current stable release, read from https://github.com/pytorch/pytorch/releases and PyPI on 2026-12-16, is PyTorch 2.15.0 (released 2026-10-28, requires Python >= 3.11). Take every version from the saved pages; never assume one. `applies-to` names the version the pages show.
- Already in the knowledge base, to link instead of repeating: the theory in `knowledge/machine-learning/` (for example `machine-learning/deep-learning/neural-networks-and-backpropagation.md`, `training-loop-and-debugging.md`, `optimizers-and-learning-rate-schedules.md`, `normalization-and-dropout.md`, `mixed-precision-and-memory-saving.md`, `distributed-training.md`, `machine-learning/ml-systems/reproducibility-and-determinism.md`, `model-compression-and-quantization.md`), `knowledge/python/`, `knowledge/floating-point/`, `knowledge/performance/`. Other PyTorch subtopic groups (tensors, autograd, nn-and-training, data-loading, devices-and-speed, distributed, saving-and-shipping) have their own runs: stay inside this run's question.
- Eight other sessions are fetching web sources at the same time: tell every worker to back off on rate limits (wait, then one retry) instead of retrying hard, and to list a page that still fails rather than loop on it.
- Probes: only CPU-only `python3` probes that need nothing but the standard library can run in the harness; do not write probes that need `torch` unless the harness image has it. Claims about torch behaviour rest on the saved pages.
