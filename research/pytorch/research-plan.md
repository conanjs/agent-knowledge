# Research plan: PyTorch in the knowledge base

Status: **done** (outcome in section 11) · Written 2026-12-16 · V asked on 2026-12-16 for PyTorch to be researched end to end (collected, compiled, synthesized into topics and best practices, starting from https://pytorch.org/). This plan takes that request as approval of each run's `plan.md` when it stays inside sections 3 to 5.

## 1. Goal

A new topic `knowledge/pytorch/`: how PyTorch behaves and how to use it well, from the official documentation of the current stable release. One research run per subtopic group produces a judged deep dive; each deep dive is synthesized into small typed docs; the topic gets an index, a learning path and a catalog of numbered best practices.

| In scope | Out of scope |
|---|---|
| Behaviour of the library: tensors, autograd, `torch.nn`, optimizers, data loading, devices, speed, distributed training, saving and export | The theory (gradient descent, backpropagation, normalization, mixed precision as an idea): `knowledge/machine-learning/` already holds it; link, do not repeat |
| Common failures and how to recognize them | The Python language (`knowledge/python/`), IEEE 754 (`knowledge/floating-point/`), general profiling method (`knowledge/performance/`) |
| The status of each shipping path (TorchScript, `torch.export`, ONNX, ExecuTorch, serving) | TensorFlow (`knowledge/tensorflow/`, written by another session; linked by path only) |
| | Domain libraries in depth (torchvision, torchaudio, torchtext), model zoos, tutorials that teach by building |

## 2. Versions (from the official release pages, read 2026-12-16)

| Package | Version | Released | Source |
|---|---|---|---|
| PyTorch (`torch`) | 2.15.0 | 2026-10-28 | https://github.com/pytorch/pytorch/releases/tag/v2.15.0 and https://pypi.org/pypi/torch/json (`requires_python: >=3.11`) |
| torchvision | 0.29.2 | — | https://pypi.org/pypi/torchvision/json |
| ONNX (`onnx`) | 1.23.2 | — | https://pypi.org/pypi/onnx/json |
| ExecuTorch (`executorch`) | 1.6.0 | — | https://pypi.org/pypi/executorch/json |

The previous releases on the same pages: 2.14.1 (2026-09-30), 2.14.0 (2026-09-02), 2.13.0 (2026-07-08). Workers confirm the version each saved page describes; a page of the `stable` docs is taken as 2.15 only when the page says so.

## 3. Target layout

```
knowledge/pytorch/
├── index.md                    topic index
├── learning-path.md            reference: reading order and a map of the official docs
├── best-practices.md           reference: numbered practices, each with its evidence
├── troubleshooting.md          reference: common failures → cause → doc that explains it
├── versions-and-install.md     reference: release line, Python floor, CUDA builds, mismatches
├── tensors/                    one subtopic per run
│   ├── index.md
│   ├── <run>-deep-dive.md      deep-dive/v1, ranked-sources: true
│   └── <typed docs>.md         knowledge-doc/v1, derived-from the deep dive
├── autograd/
├── nn-and-training/
├── data-loading/
├── devices-and-speed/
├── distributed/
└── saving-and-shipping/
```

## 4. Runs

Each run uses the `research-orchestrator` agent (`frameworks/knowledge/agents/research-orchestrator/body.md`) with `RUN = research/pytorch/<slug>-2026-12-16`, `REPO` = the worktree root, `MODE: full-verified`. The first call writes `RUN/plan.md`; after it is checked against this plan, the second call passes `APPROVED: yes`. Runs are independent and go in parallel, in two waves (4, then 3) so that 21 workers do not fetch from docs.pytorch.org at once while eight sibling sessions also fetch.

| # | Run slug | Question | Planned typed docs | CAP |
|---|---|---|---|---|
| 1 | `tensors` | How does a tensor hold data (storage, views, strides, contiguity), and how do dtypes, type promotion, devices, broadcasting and in-place operations behave? | concept: storage, views and strides; reference: dtypes and promotion; concept: broadcasting and in-place operations | 4 |
| 2 | `autograd` | How does autograd record and replay the dynamic graph: `requires_grad`, leaf tensors, `backward`, accumulation, `no_grad` / `inference_mode`, in-place correctness checks, custom `Function`s? | concept: the dynamic graph and `backward`; reference: gradient modes; how-to: write a custom `Function` | 4 |
| 3 | `nn-and-training` | How do `Module`, parameters, buffers, `state_dict`, initialization and train/eval modes work, and how do optimizers and schedulers fit into a correct training loop? | concept: modules, parameters, buffers; reference: optimizers and schedulers (call order, `zero_grad`); how-to: a training loop | 4 |
| 4 | `data-loading` | How do `Dataset`, `DataLoader`, samplers, collation, worker processes and pinned memory work, and what goes wrong with workers (randomness, memory, start methods)? | concept: the loading pipeline; reference: `DataLoader` options; concept: workers and their pitfalls | 4 |
| 5 | `devices-and-speed` | What are the CUDA semantics (asynchronous execution, memory caching, out-of-memory), and how do automatic mixed precision, `torch.compile`, channels-last, the profiler and the reproducibility settings behave, with their limits? | concept: CUDA semantics and memory; how-to: mixed precision; concept: `torch.compile`; reference: reproducibility settings; how-to: profile a model | 5 |
| 6 | `distributed` | How does `DistributedDataParallel` train on several processes (process groups, backends, samplers, synchronized batch norm, checkpoints), and what does `torch.distributed` provide? | concept: DDP mechanism; how-to: a DDP script; reference: launch and environment | 4 |
| 7 | `saving-and-shipping` | How are models saved and loaded safely (`state_dict`, `weights_only`), and what are `torch.export`, ONNX export, ExecuTorch, TorchScript's status and the serving options? | concept: serialization and `weights_only`; reference: export paths compared; how-to: export with `torch.export` and to ONNX | 5 |

Common failures are covered by each run's `pitfall` profile, then gathered in `troubleshooting.md`:

| Failure | Run |
|---|---|
| Silent broadcasting bugs (for example a loss between shapes `(N,)` and `(N, 1)`) | tensors |
| Detached graphs, memory growth from kept graphs (accumulating a loss tensor) | autograd |
| Forgetting `eval()`, `zero_grad`, scheduler order | nn-and-training |
| Worker randomness, copy-on-access memory growth, deadlocks | data-loading |
| CUDA out-of-memory, non-determinism, version and CUDA build mismatches | devices-and-speed |
| Checkpoints saved with `module.` prefixes, unsynchronized samplers | distributed |
| Unsafe pickle loading, export failures on dynamic control flow | saving-and-shipping |

Sub-question template per profile, so the deep dives line up:

| Profile | Must find |
|---|---|
| `taxonomy` | The official names and terms of the area, from the API reference and notes pages |
| `ground-truth` | What the Rank 1 pages say the behaviour is, with their modal verbs, defaults and version notes |
| `practitioner` | What the official tutorials, recipes and the PyTorch blog recommend, with the reported result |
| `pitfall` | Each known failure or misconception: stated, refuted, its harm, what to do instead (official notes first, then forum and issue reports as Rank 6) |

## 5. Seed sources (candidates from general knowledge, not yet fetched; workers confirm each URL)

| Run | Rank 1 seeds |
|---|---|
| tensors | `docs.pytorch.org/docs/stable/tensor_view.html`, `.../notes/broadcasting.html`, `.../tensor_attributes.html`, `.../tensors.html`, `.../storage.html` |
| autograd | `.../notes/autograd.html`, `.../autograd.html`, `.../notes/extending.html`, `.../notes/faq.html` |
| nn-and-training | `.../notes/modules.html`, `.../optim.html`, `.../nn.init.html`, `.../generated/torch.nn.Module.html` |
| data-loading | `.../data.html`, `.../notes/randomness.html`, `.../notes/multiprocessing.html` |
| devices-and-speed | `.../notes/cuda.html`, `.../amp.html`, `.../notes/amp_examples.html`, `.../generated/torch.compile.html`, `.../torch.compiler.html`, `.../notes/randomness.html`, `.../profiler.html`, `pytorch.org/get-started/locally/` |
| distributed | `.../notes/ddp.html`, `.../distributed.html`, `.../generated/torch.nn.parallel.DistributedDataParallel.html`, `.../generated/torch.nn.SyncBatchNorm.html` |
| saving-and-shipping | `.../notes/serialization.html`, `.../generated/torch.load.html`, `.../export.html`, `.../onnx.html`, `.../jit.html`, `docs.pytorch.org/executorch/stable/`, `docs.pytorch.org/serve/` |

## 6. Lab

Where the saved pages do not settle a behaviour claim, one small CPU-only run settles it (per V's standing rule: one real run per claim, no repeated runs). Scripts and outputs go in `research/pytorch/lab-2026-12-16/`; the docs cite them as local artifacts with the versions (`torch` 2.15.0 CPU wheel, the Python and OS versions the run prints). The virtual environment, wheels and caches are removed afterwards. GPU behaviour (CUDA memory, AMP speed, DDP on several GPUs) cannot be run here and rests on the documentation alone; the docs say so.

## 7. Phases

| Phase | What | Gate |
|---|---|---|
| 1 | Scaffold `knowledge/pytorch/index.md` and the root row (the orchestrator's `topic:` must name an existing folder) | validator passes |
| 2 | Wave A: runs 1–4, plan then approved run | each `plan.md` inside this plan |
| 3 | Wave B: runs 5–7 | same |
| 4 | Lab for unsettled claims | versions recorded, leftovers removed |
| 5 | Promote each judged deep dive into its subtopic; synthesize the typed docs (`deep-dive.schema.md` §Synthesis) | DD-3, KD-7 |
| 6 | Topic index, `learning-path.md`, `best-practices.md`, `troubleshooting.md`, `versions-and-install.md` | `review-knowledge-doc` skill, `pnpm run verify-before-commit` |
| 7 | Commit locally (no push, no pull request: V decides) | — |

## 8. Token estimate

From the orchestrator's measured figures (a worker ≈ 135k tokens at CAP 4; a judge round ≈ 2,600 tokens per claim, at most 80 claims) and the software-roles outcome (636k to 1,009k per run, 8 runs):

| Part | Arithmetic | Tokens |
|---|---|---|
| One run at CAP 4 | 4 × 135k workers + 208k judge + ~150k writing and patching | ~0.9M |
| One run at CAP 5 | 4 × ~170k workers + 208k + ~150k | ~1.0M |
| All 7 runs | 5 × 0.9M + 2 × 1.0M | ~6.5M |
| Synthesis, topic docs, review | 7 × ~150k + ~300k | ~1.35M |
| **Total** | | **~7.9M** |

## 9. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| docs.pytorch.org rate-limits while eight sibling sessions fetch | Workers fail to save pages | Two waves; workers back off instead of retrying hard; a page that still fails is listed in the run's report |
| The `stable` docs move to a newer release mid-run | Claims mix two versions | `applies-to` names 2.15; workers record the version each page shows |
| GPU and multi-GPU behaviour cannot be run in the lab | Claims rest on documentation only | Docs mark them as from the documentation; no probe is invented |
| Fast-moving areas (`torch.compile`, `torch.export`, ExecuTorch, TorchScript's status) | Docs go stale quickly | `applies-to` pinned; `versions-and-install.md` records what was read and when |
| Each deep dive holds at most 80 judged claims | A broad run (5, 7) cannot cover everything | CAP 5 for breadth of sources; what a run leaves out is listed in its report and in the tracker |

## 10. Done means

- Each subtopic has a deep dive with judge verdict PASS (`status: verified`), or `draft` with a **Known issues:** line.
- Every typed doc cites the original sources, not the deep dive (KD-7).
- `best-practices.md` numbers each practice and gives its evidence.
- `pnpm run verify-before-commit` passes and the `review-knowledge-doc` skill ran on every doc.
- The work is committed locally; anything left open is a `TRACKER.md` item.

## 11. Outcome (2026-12-16)

| Run | Judge rounds | Final verdict | Typed docs |
|---|---|---|---|
| `tensors` | 3 (FAIL, FAIL, PASS) | PASS | 3 |
| `autograd` | 1 | PASS | 3 |
| `nn-and-training` | 1 | PASS | 3 |
| `data-loading` | 1 | PASS | 3 |
| `devices-and-speed` | 2 (FAIL, PASS) | PASS | 4 |
| `distributed` | 2 (FAIL, PASS) | PASS | 3 |
| `saving-and-shipping` | 2 (FAIL, PASS) | PASS | 3 |

- **Docs:** 7 deep dives, 22 typed docs in the subtopics, 4 topic-level docs (`learning-path.md`, `best-practices.md` with `PT-1` to `PT-30`, `troubleshooting.md`, `versions-and-install.md`), 8 indexes. Each run's `report.md` holds its scores and gaps.
- **Review:** after synthesis, one independent reviewer per subtopic compared the typed docs' claims with the saved passages under each run's `cache/` and fixed or narrowed what did not match; the judged deep dives were not changed after PASS, except relative links in the Related sections of two of them.
- **Lab:** `lab-2026-12-16/`, eight scripts, each run once on PyTorch 2.15.0+cpu (one re-run of `p07` for a console encoding error). No GPU and no multi-process run: section 9's third risk stands.
- **Tokens (approximate, from the subagents' reported usage):** runs ~6.4M, synthesis ~1.6M, reviews ~1.45M, total ~9.5M against the ~7.9M estimated; the difference is the review pass (estimated at ~0.3M with synthesis) and three runs needing patch rounds.
- **Checks:** `pnpm run verify-before-commit` on 2026-12-16; the `--urls` check was not run.
- **Left open:** listed in `TRACKER.md` (added on 2026-12-16).
- **Known inconsistency:** the ExecuTorch documentation saved on 2026-12-16 labels itself 1.5, while PyPI listed `executorch` 1.6.0 the same day; the saving-and-shipping docs apply to 1.5 as read.
