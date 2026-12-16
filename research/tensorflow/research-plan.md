# Research plan: TensorFlow with Keras in the knowledge base

Status: **done** (outcome in section 9) · written 2026-12-16 · V asked on 2026-12-16 for nine technology topics to be researched in parallel, each "collected, compiled and synthesized into topics and best practices"; TensorFlow is one of them. This plan takes that request as approval of each run's `plan.md` when it stays inside sections 1 to 5, as the software-roles and C++ plans did (`research/software-roles/research-plan.md`, `research/cpp/research-plan.md`).

## 1. Goal

A new topic `knowledge/tensorflow/`: how TensorFlow 2.22 and Keras 3 work, how to use them correctly, what goes wrong and why, and where the project stands on 2026-12-16.

| In scope | Out of scope |
|---|---|
| Tensors and variables, eager execution, `tf.function` (tracing, AutoGraph, retracing), `GradientTape` | Machine-learning theory (backpropagation, optimizers, mixed-precision theory): `knowledge/machine-learning/` has it, so docs link there |
| Keras 3 as TensorFlow ships it: layers, the three ways to build a model, `compile`/`fit`, custom training loops, callbacks, saving formats, multi-backend status | PyTorch (its own topic, `knowledge/pytorch/`, written by another session; linked by path only) |
| `tf.data` input pipelines and the order of their steps | The Python language (`knowledge/python/`), IEEE 754 (`knowledge/floating-point/`), general performance engineering (`knowledge/performance/`) |
| GPU setup and memory, mixed precision, XLA (Accelerated Linear Algebra, TensorFlow's optional compiler), distribution strategies | One company's training setup (KB-2: company-neutral) |
| Checkpoints, SavedModel, the `.keras` format, TensorFlow Serving, LiteRT (formerly TensorFlow Lite), TensorFlow.js, TensorBoard | Rules an agent must follow: a rules framework cites these docs instead |
| Installation, platform support (Windows included), CUDA build matching, release cadence and maintenance status, from the project's own statements | TensorFlow 1.x APIs, except where a 2.x page names them as legacy |

## 2. Versions (taken on 2026-12-16, never assumed)

Read from the PyPI JSON API (`https://pypi.org/pypi/<package>/json`) and the npm registry on 2026-12-16:

| Package | Latest stable | Uploaded | Notes from the package metadata |
|---|---|---|---|
| `tensorflow` | 2.22.0 | 2026-11-30 | `requires_python >=3.10`; wheels for CPython 3.10 to 3.14 on Linux x86_64 and aarch64 (`manylinux_2_27`), macOS arm64 (`macosx_12_0`) and Windows x86_64 (`win_amd64`); depends on `keras>=3.12.0`, `numpy>=1.26.0`. Previous stable: 2.21.0 (2026-03-06), 2.20.0 (2025-08-13) |
| `keras` | 3.16.0 | 2026-12-03 | `requires_python >=3.11`. Previous: 3.15.1 (2026-07-29); a 3.12.x patch line was still released on 2026-07-29 (3.12.4) |
| `tf-keras` (Keras 2, the legacy package) | 2.22.0 | 2026-12-01 | |
| `ai-edge-litert` (LiteRT runtime) | 2.4.1 | 2026-11-26 | wheels also for Windows arm64 |
| `tensorboard` | 2.22.0 | 2026-12-03 | |
| `tensorflow-serving-api` | 2.21.0 | 2026-09-29 | 2.22.0rc0 uploaded 2026-11-24 |
| `tensorflowjs` (converter) and `@tensorflow/tfjs` (npm) | 4.22.0 | 2024-10-21 | no release since |
| `tflite-runtime` | 2.14.0 | 2023-10-03 | no release since |
| `tensorflow-intel` | 2.18.0 | 2024-10-25 | no release since |

Workers confirm each figure against the project's release notes at the release tag and the install pages; the docs record what the saved pages say.

## 3. Decisions (defaults taken; V can change any)

| Id | Question | Default taken | Why |
|---|---|---|---|
| D1 | Keras 2 (`tf-keras`) or Keras 3? | **Keras 3** as the main line; `tf-keras` only in the versions doc | `tensorflow` 2.22.0 depends on `keras>=3.12.0` |
| D2 | Other Keras backends (JAX, PyTorch, OpenVINO)? | Only "multi-backend status": what it means for TensorFlow users and which features are backend-specific | The topic is TensorFlow |
| D3 | Verification depth | **`full-verified`**, CAP 4 | Same as the software-roles runs; the task asks for it |
| D4 | Lab | **One small CPU-only lab**, native Windows wheel of `tensorflow` 2.22.0 in a throwaway virtual environment, one run per claim, removed afterwards | The research harness has no TensorFlow runtime; behaviour claims the docs do not settle (retracing counts, side effects, pipeline order) are cheap to show |
| D5 | GPU behaviour | **Docs only** | The lab is CPU-only; each doc says so |

## 4. Target layout

```
knowledge/tensorflow/
├── index.md
├── learning-path.md                 reference: reading stages and a map of the official guides
├── best-practices.md                reference: numbered practices TF-1…, each with its evidence
├── versions-and-support.md          reference: versions, platform support, what is in maintenance (from run 6)
├── lab-setup.md                     how-to: the CPU-only lab and the probes behind the docs
├── core/                            tensors, variables, eager, tf.function, GradientTape
├── keras/                           layers, models, compile/fit, custom loops, callbacks, saving
├── data/                            tf.data pipelines
├── devices-and-performance/         GPU, memory growth, mixed precision, XLA, distribution strategies
├── deployment/                      checkpoints, SavedModel, Serving, LiteRT, TensorFlow.js, TensorBoard
└── install-and-versions/            installing, CUDA builds, Windows, release cadence, maintenance status
```

Each subtopic holds `index.md`, `<subtopic>-deep-dive.md` (deep-dive/v1, `ranked-sources: true`) and the typed docs synthesized from it. Common failures live in each doc's pitfalls section and are gathered by link in `best-practices.md`.

## 5. Runs

Each run uses the `research-orchestrator` agent (`frameworks/knowledge/agents/research-orchestrator/body.md`) with `RUN = research/tensorflow/<slug>-2026-12-16`, `REPO` = this worktree, `MODE: full-verified`, CAP 4. The six runs are independent and start together. Seeds are candidates from general knowledge; workers confirm each URL and rank.

| Run (slug) | Question | Seeds | Misconceptions to target |
|---|---|---|---|
| `core` | How do tensors, variables, eager execution, `tf.function` (tracing, AutoGraph, retracing) and `GradientTape` work in TensorFlow 2.22, and what rules must code inside a `tf.function` follow? | tensorflow.org/guide/tensor, /guide/variable, /guide/function, /guide/intro_to_graphs, /guide/autodiff, /guide/advanced_autodiff; API pages `tf.function`, `tf.GradientTape`; AutoGraph reference in the tensorflow repo at tag v2.22.0 | `tf.function` just makes Python faster; `print` runs on every call; a Python list or counter updates on every call; creating a `tf.Variable` inside a `tf.function` is fine; passing Python numbers is the same as passing tensors (retracing storm); the tape records everything forever |
| `keras` | How does Keras 3, as TensorFlow 2.22 uses it, build and train models (layers, Sequential, functional and subclassed models, `compile`/`fit`, custom `train_step` and training loops, callbacks), which saving formats does it have, and what does multi-backend mean for a TensorFlow user? | keras.io/getting_started, keras.io/guides (sequential_model, functional_api, making_new_layers_and_models_via_subclassing, training_with_built_in_methods, custom_train_step_in_tensorflow, writing_a_custom_training_loop_in_tensorflow, writing_your_own_callbacks, serialization_and_saving, migrating_to_keras_3); keras.io/api; keras GitHub release notes for 3.16.0; tensorflow.org/guide/keras | `tf.keras` is Keras 2; `model.save("dir")` writes a SavedModel; a subclassed model saves like a functional one; `training=True` does not matter; custom objects reload without registration; Keras 3 code runs unchanged on every backend |
| `data` | How does a `tf.data` input pipeline work (sources, `map`, `batch`, `shuffle`, `cache`, `prefetch`, `interleave`), in which order should the steps go, and how is its performance measured and tuned? | tensorflow.org/guide/data, /guide/data_performance, /guide/data_performance_analysis; API pages `tf.data.Dataset`, `tf.data.AUTOTUNE`, `tf.data.Options`; /guide/tfrecord | shuffle after batch shuffles examples; a small `buffer_size` shuffles fully; `cache` after random augmentation keeps it random; `repeat` before `shuffle` is the same as after; `prefetch` anywhere helps equally; `num_parallel_calls` keeps order free of cost |
| `devices-and-performance` | How does TensorFlow 2.22 place work on GPUs and manage their memory, and how do mixed precision, XLA and distribution strategies speed up training, with which conditions and limits? | tensorflow.org/guide/gpu, /guide/mixed_precision, /xla, /guide/distributed_training, /tutorials/distribute/custom_training, /guide/profiler; API pages `tf.config.experimental.set_memory_growth`, `tf.distribute.MirroredStrategy`; keras.io/api/mixed_precision and keras.io/guides/distributed_training_with_tensorflow | TensorFlow uses only the memory it needs; memory growth can be set any time; mixed precision is always faster and needs no code change; the output layer can stay float16; XLA always speeds up; `MirroredStrategy` needs no batch-size or learning-rate thought; batch size means per replica |
| `deployment` | How does TensorFlow 2.22 save and ship models (checkpoints, SavedModel and signatures, the `.keras` file, TensorFlow Serving, LiteRT conversion and runtime, TensorFlow.js conversion) and how does TensorBoard record a run? | tensorflow.org/guide/checkpoint, /guide/saved_model, /tfx/guide/serving and /tfx/serving/serving_basic, /tfx/serving/docker; ai.google.dev/edge/litert (overview, conversion, inference, migration from TFLite); tensorflow.org/js/guide/conversion and the tfjs repo README; tensorflow.org/tensorboard/get_started and /tensorboard/scalars_and_keras; keras.io/api/models/model_saving_apis | a checkpoint is a whole model; SavedModel keeps Python code; any model converts to LiteRT or TensorFlow.js; `tf.lite` is still the place for the interpreter; a `.keras` file can be served directly by TensorFlow Serving; H5 is the recommended format |
| `install-and-versions` | How is TensorFlow 2.22 installed on each platform (Linux, macOS, Windows native and WSL2), which Python, CUDA and cuDNN builds does each release need, and what does the project itself say about its release cadence, version compatibility and which parts are in maintenance (Keras 2 `tf-keras`, TensorFlow Lite to LiteRT, TensorFlow.js, estimators, add-ons)? | tensorflow.org/install, /install/pip, /install/source (tested build configurations), /install/source_windows, /install/docker, /guide/versions; github.com/tensorflow/tensorflow RELEASE.md and SECURITY.md at tag v2.22.0 and the release pages for 2.22.0, 2.21.0, 2.20.0; pypi.org/project/tensorflow, /project/keras, /project/tf-keras, /project/ai-edge-litert; github.com/keras-team/tf-keras README; github.com/google-ai-edge/LiteRT README; github.com/tensorflow/tfjs releases; github.com/tensorflow/addons README | `pip install tensorflow` gives GPU support on Windows; any CUDA version works; `tensorflow-gpu` is the GPU package; `tf.keras` and `keras` are different libraries; TensorFlow Lite is gone; patch releases exist for every old minor |

Sub-questions per profile follow one template:

| Profile | Template |
|---|---|
| `taxonomy` | The exact names the official guides and API reference use, and what each is not |
| `ground-truth` | The mechanism step by step, exact defaults, flags and limits, and every rule the official pages state with its modal verb |
| `practitioner` | Worked examples with real inputs and outputs from official guides and the TensorFlow or Keras blogs |
| `pitfall` | What people believe that is wrong, what it breaks, which version changed it, what to do instead (issues, forum, Stack Overflow) |

## 6. Phases

| Phase | What | Gate |
|---|---|---|
| 1 | Scaffold `knowledge/tensorflow/` indexes and the one row in `knowledge/index.md` | validator green |
| 2 | Six run plans (`plan.md`), checked against section 5, then the six runs in parallel | each judge verdict |
| 3 | CPU-only lab while the runs work: one run per behaviour claim, outputs kept in `research/tensorflow/lab-2026-12-16/` | outputs saved, environment removed |
| 4 | Promote each deep dive, synthesize typed docs | validator green |
| 5 | `versions-and-support.md`, `lab-setup.md`, `learning-path.md`, `best-practices.md`, indexes | `review-knowledge-doc`, `pnpm run verify-before-commit`, local commit |

## 7. Cost estimate

From the software-roles runs: a run averaged about 0.8M tokens (0.64M to 1.06M) and a synthesis about 0.23M.

| Part | Arithmetic | Tokens |
|---|---|---|
| Six runs | 6 × 0.8M | ~4.8M |
| Six syntheses | 6 × 0.23M | ~1.4M |
| Lab, root docs, review | assumed | ~0.5M |
| **Total** | | **~6.7M** |

## 8. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| No rank rule covers tensorflow.org, keras.io, ai.google.dev or github.com/tensorflow | Sources are tier B; the judge ranks them | Each report lists the judge's ranks; rules are proposed to V, none added |
| Eight other sessions fetch at the same time | HTTP 429 | The fetch tool waits and retries; workers drop a refused page instead of retrying hard |
| tensorflow.org guides lag the release (some still describe Keras 2 behaviour) | A guide and Keras 3 disagree | keras.io and the release notes govern for Keras; the conflict goes under pitfalls (KB-17) |
| The lab is CPU-only and on Windows | GPU, XLA speed and multi-GPU claims are not run | Docs say "from the documentation" for those |
| TensorFlow Serving has no 2.22.0 stable release on 2026-12-16 | Version mismatch in examples | The deployment docs name the Serving version they describe |

## 9. Outcome (2026-12-16)

All six runs finished with a PASS from the `knowledge-judge` (model `claude-opus-5-5`). The score is the judge's weighted score out of 5.

| Run | Round 1 | Final | Tokens the orchestrator reported |
|---|---|---|---|
| `core` | PASS 4.5 | PASS 4.5 | 562,919 |
| `data` | PASS 4.5 | PASS 4.5 | 493,723 |
| `install-and-versions` | PASS 4.5 | PASS 4.5 | 601,007 |
| `deployment` | PASS 4.25 | PASS 4.25 | 577,179 |
| `keras` | FAIL 4.00 (an unqualified "must end in `.keras`", overstatements) | PASS 4.75 in round 2 | 719,108 |
| `devices-and-performance` | FAIL 4.25 (13 overstatements, an unsourced GPU model) | PASS 4.5 in round 2 | 853,635 |
| **Sum** | | | **3,807,571** (estimate was ~4.8M) |

Each run's `report.md` holds the verdict, the judge's source ranks and the gaps.

**What was written.** Six subtopic folders, each with an index, the promoted deep dive and its typed docs (23 typed docs in all: core 4, data 3, install-and-versions 3, keras 4, deployment 5, devices-and-performance 5), plus `lab-setup.md`, `learning-path.md` and `best-practices.md` at the topic root.

**Deviation from section 4.** The planned root doc `versions-and-support.md` was not written. Its content is `install-and-versions/project-status-and-compatibility.md` and `install-and-versions/packages-and-build-configurations.md`, so that one place holds the version facts.

**Lab.** `research/tensorflow/lab-2026-12-16/` (TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 native, CPU only). Seven probe scripts, all exit 0. Two setup findings were kept as evidence: the install fails on a path over 260 characters when Windows long paths are off, and `tf.summary` raises `TBNotInstalledError` until `tensorboard` is installed. The environment was removed after the run.

**Review.** After synthesis, one independent reader per subtopic sampled about 600 ✅ claims against the saved pages and the lab outputs and corrected about 30 wordings in place (overstated modals, two wrong memory addresses, a wrong attribution, claim counts). None of the corrections changed a rule.

**Left open** (each is an item in `TRACKER.md`):

1. No rank rule covers `www.tensorflow.org/`, `keras.io/`, `ai.google.dev/edge/litert/`, `openxla.org/xla/`, `github.com/tensorflow/` or `github.com/keras-team/keras/`; the judge ranked them per run. Rules are proposed to V, none added.
2. Nothing was run on a GPU, on TensorFlow Serving or with `tensorflowjs_converter`; those statements come from the documentation and say so.
3. The promoted deep dives keep the judge's unpatched warnings; the typed docs carry the corrected wording.
4. Open conflicts and unsourced points are listed in each doc's pitfalls section and in each run's `report.md`.
