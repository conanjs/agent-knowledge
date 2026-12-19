---
schema: knowledge-doc/v1
type: reference
topic: tensorflow/install-and-versions
status: verified
applies-to: ["tensorflow 2.22.0 and the release notes of 2.11.1 to 2.22.0", "SECURITY.md and README.md at tag v2.22.0", "TensorFlow version compatibility guide, last updated 2025-02-22", "tf-keras, LiteRT and ai-edge-litert, TensorFlow.js, TensorFlow Addons and Estimator repositories as read on 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [tensorflow/install-and-versions/install-and-versions-deep-dive.md]
tags: [tensorflow, semver, compatibility, savedmodel, graphdef, security, patches, release-cadence, keras, tf-keras, litert, tensorflow-lite, tensorflow-js, estimator, addons, maintenance]
ranked-sources: true
---

# TensorFlow project status: compatibility, security patches, release cadence and retired components

## Summary
**TL;DR:** TensorFlow mostly follows Semantic Versioning 2.0 for its public API (application programming interface), though it sometimes makes breaking changes in minor releases "where the impact is expected to be minor" ✅[^ver]. Security fixes are, in general, batched into a quarterly release ✅[^sec], and an old minor version can stop getting them, as the 2.11.1 notes said of 2.11 ✅[^rel]. Keras 2 lives on as `tf-keras` ✅[^tfkeras], TensorFlow Lite is now LiteRT and in maintenance mode ✅[^litertmig], `tf.estimator` was removed in 2.16.1 ✅[^rel], and TensorFlow Addons is archived ✅[^addons].
**Use this when:** you decide how long to stay on a release, judge whether an upgrade may break code or saved models, or need to know whether Keras 2, TensorFlow Lite, TensorFlow.js, Estimators, Addons or an old package name is current, renamed or retired, and since when.
**Not this doc:** package names, tested CUDA and cuDNN versions and the six install misconceptions → `tensorflow/install-and-versions/packages-and-build-configurations.md`; install steps → `tensorflow/install-and-versions/install-tensorflow.md`; saving and serving models → `tensorflow/deployment/`.

## Scope
Only what the projects themselves state, on their own pages as read on 2026-12-16, plus package dates read from the PyPI JSON API that day and one lab run; where no saved page states something, the doc says so.

Three terms the tables use:
- **Semantic Versioning (semver):** a numbering scheme where each of the three numbers announces how much may break, like a building plan where a new floor number means a rebuild and a new room number means an addition. Example from the guide: TensorFlow 1.2.3 has MAJOR version 1, MINOR version 2 and PATCH version 3 ✅[^ver]. General background: `versioning/semantic-versioning.md`.
- **Public API:** the documented part of a library that its compatibility promise covers, like a shop's counter as opposed to its back room. Example: a function whose name starts with `_` is private and not covered ✅[^ver].
- **Maintenance mode:** a product that still gets safety fixes but no new features, like a car model out of production that still gets recalls. Example: the TensorFlow Lite packages receive only critical security and stability updates ✅[^litertmig].

## Catalog

### Version compatibility
From the TensorFlow version compatibility guide:

| Topic | What the guide states |
|---|---|
| Scheme | TensorFlow mostly follows Semantic Versioning 2.0 for its public API, with versions MAJOR.MINOR.PATCH ✅[^ver] |
| MAJOR | Potentially backwards incompatible changes: code and data that worked with a previous major release will not necessarily work; in some cases graphs and checkpoints may be migratable ✅[^ver] |
| MINOR | Backwards compatible features and speed improvements: code and data that depend only on the non-experimental public API continue to work unchanged; but TensorFlow "sometimes makes breaking changes in new minor releases, where the impact is expected to be minor" ✅[^ver] |
| PATCH | Backwards compatible bug fixes ✅[^ver] |
| Covered | The documented Python functions and classes in `tensorflow` and its submodules, except private (`_`), experimental and `tf.contrib` symbols; a reachable symbol that is not documented is not public; the code in `examples/` and `tools/` is not covered; `tf.compat` (deprecated: no new features and no fixes other than for vulnerabilities, but under the guarantee); the C API in `tensorflow/c/c_api.h`; the protocol buffer files `attr_value`, `config`, `event`, `graph`, `op_def`, `reader_base`, `summary`, `tensor`, `tensor_shape`, `types` ✅[^ver] |
| Not covered | Any symbol in `tf.contrib`; any symbol whose name contains `experimental` or `Experimental`, or whose fully qualified name includes an experimental module, class or package; APIs in languages other than Python and C, such as C++, Java, Go and JavaScript; details of composite ops; floating-point numerical details; the specific random numbers computed; running two different versions in one cluster ("unsupported") ✅[^ver] |
| Changes it reserves | Backwards incompatible behaviour changes when the implementation is clearly broken; changes to APIs with no documented uses, announced with two weeks for feedback; replacing errors with non-error behaviour and changing error message text ✅[^ver] |
| SavedModel | A SavedModel written with one version loads and evaluates with a later version of the same major release; one created with only non-deprecated, non-experimental, non-compatibility APIs in major version N loads and runs in N+1, but only unmodified ✅[^ver] |
| GraphDef | Each version supports an interval of GraphDef versions that stays constant across patch releases, only grows across minor releases and is cut only at a major release; after the upper bound rises to X in a minor release, at least six months pass before the lower bound rises to X ✅[^ver] |
| Checkpoints | The guarantee covers serialized graphs only: code that reads a checkpoint may not be able to read checkpoints generated by the same code running a different version of TensorFlow ✅[^ver] |
| TensorFlow Lite | It has its own version number, because TensorFlow Lite, currently distributed as part of TensorFlow, may change on a different schedule or move to a separate source distribution or repository ✅[^ver] |

### Security patches
| Topic | What the project states |
|---|---|
| How fixes ship | "We will try to fix the problems as soon as possible. Vulnerabilities will, in general, be batched to be fixed at the same time as a quarterly release." ✅[^sec] |
| What users should do | Keep TensorFlow up to date with the latest security patches and follow the sandboxing guideline ✅[^sec] |
| What counts as a vulnerability | Using untrusted models or graphs is equivalent to running untrusted code; issues with a security impact only in a discouraged use, such as running untrusted models or checkpoints, are not treated as vulnerabilities ✅[^sec] |
| Old minor versions | The 2.11.1 notes: "Security vulnerability fixes will no longer be patched to this Tensorflow version"; update to the latest version (recommended) or patch the vulnerabilities yourself ✅[^rel] |
| Patching a version yourself | Clone the repository and switch to the release branch, for example `r2.8` for version 2.8; cherry-pick the changes and resolve conflicts; run the TensorFlow tests; build the pip package from source ✅[^readme] |

### Release cadence, as far as sourced
| Item | What the sources give |
|---|---|
| TensorFlow releases | Upload dates read from the PyPI JSON API on 2026-12-16: 2.20.0 on 2025-08-13, 2.21.0 on 2026-03-06, 2.22.0 on 2026-11-30 ✅[^plan]; the 2.22.0 wheels carry upload times on 2026-11-30 ✅[^pypi] |
| Security fixes | Batched with "a quarterly release" ✅[^sec] |
| LiteRT | "LiteRT provides nightly builds and targets stable releases on a 6-8 week cadence." ✅[^litert] |
| TensorFlow.js | The releases page marks `tfjs-v4.22.0` as Latest, released "21 Oct 21:21" with no year shown ✅[^tfjs]; the PyPI and npm registries gave 4.22.0 on 2024-10-21 and no release since ✅[^plan] |

### Status of components and package names
| Component | Status, in the project's words | Date or version |
|---|---|---|
| Keras 3 (`keras`) | "Keras 3.0 will be the default Keras version. You may need to update your script to use Keras 3.0." ✅[^rel] | From 2.16.1 ✅[^rel]; 2.22.0 depends on `keras>=3.12.0` ✅[^pypi] |
| Keras 2 (`tf-keras`, imported as `tf_keras`) | "The TensorFlow-specific implementation of the Keras API, which was the default Keras from 2019 to 2023"; "a pure TensorFlow implementation of Keras, based on the legacy tf.keras codebase", while the "main" version of Keras is now Keras 3 ✅[^tfkeras] | Default from 2019 to 2023 ✅[^tfkeras]; `tf-keras` 2.22.0 uploaded 2026-12-01 ✅[^plan] |
| TensorFlow Lite packages | "TensorFlow Lite is now LiteRT"; the packages "are in maintenance mode and receive only critical security and stability updates", and new features and performance work go to LiteRT and its CompiledModel API ✅[^litertmig] | Migration page last updated 2026-12-10 ✅[^litertmig] |
| `tf.lite` inside `tensorflow` | "LiteRT code base will decouple from TensorFlow repository, and `tf.lite` will be removed in future TensorFlow Python package" ✅[^rel] | Announced in 2.20.0 ✅[^rel]; still present in 2.22.0, whose notes list `tf.lite` changes ✅[^rel], and in the lab `hasattr(tf, "lite")` was `True` ✅[^lab-env] |
| `tf.lite.Interpreter` | Gives a deprecation warning redirecting to `ai_edge_litert.interpreter` ✅[^rel] | Since 2.19.0 ✅[^rel]; removal date in Lookup notes |
| `tflite-runtime` | Replaced: "replace the pip package from tflite-runtime to ai-edge-litert" ✅[^litertmig] | 2.14.0, uploaded 2023-10-03, was the latest release on 2026-12-16 ✅[^plan] |
| `ai-edge-litert` | "Use Python 3.11 or later with ai-edge-litert, litert-torch, litert-quantizer, and the LiteRT CLI. These packages are dropping Python 3.10" ✅[^litertmig] | 2.4.1, uploaded 2026-11-26 ✅[^plan] |
| `@tensorflow/tfjs-tflite` (web) | Replaced by `@litertjs/core` (LiteRT.js) ✅[^litertmig] | — |
| TensorFlow Lite Micro | "TensorFlow Lite Micro stays at tensorflow/tflite-micro" ✅[^litertmig] | — |
| TensorFlow.js | Latest release `tfjs-v4.22.0`; its Core notes list only the monorepo update to 4.22.0 and typo fixes in documentation strings ✅[^tfjs] | 2024-10-21 per the registries ✅[^plan] |
| Estimators (`tf.estimator`) | "The tf.estimator API is removed." ✅[^rel] | Removed in 2.16.1, after the 2.15.0 notes said removal "will be targeted for the 2.16 release" ✅[^rel]; the `tensorflow/estimator` repository was archived on Apr 23, 2025 ✅[^est]; in the lab, `hasattr(tf, "estimator")` was `False` on 2.22.0 ✅[^lab-env] |
| TensorFlow Addons | "TensorFlow Addons (TFA) has ended development and introduction of new features", in "a minimal maintenance and release mode until a planned end of life in May 2024" ✅[^addons] | Repository archived on Mar 11, 2026, read-only ✅[^addons] |
| `tensorflow-gpu` | Removed and replaced with a package that directs users to `tensorflow` ✅[^rel] | 2.12.0 ✅[^rel] |
| `tensorflow-intel` | Windows CPU builds "built, maintained, tested and released by a third party: Intel", "provided as-is" ✅[^pip] | Since 2.10 ✅[^pip]; latest release 2.18.0, uploaded 2024-10-25 ✅[^plan] |
| `tensorflow-macos` | "If you previously installed TensorFlow using `pip install tensorflow-macos`, please update your installation method. Use `pip install tensorflow` from now on." ✅[^rel] | 2.16.1 ✅[^rel] |
| TensorBoard as a dependency | "The TensorBoard (TB) dependency has been removed starting with TF 2.21"; 2.22.0 repeats that it "is no longer included by default" ✅[^rel] | 2.21.0 and 2.22.0 ✅[^rel]; `tensorboard` 2.22.0 uploaded 2026-12-03 ✅[^plan] |

### Keeping Keras 2 code running
The three steps of the 2.16.1 notes ✅[^rel].

| Step | What to do |
|---|---|
| 1 | `pip install tf-keras~=2.16` (the notes' pin for TensorFlow 2.16) |
| 2 | Set `TF_USE_LEGACY_KERAS=1`, directly or with `os.environ` in the program, to switch `tf.keras` to Keras 2; it applies to all packages in the Python runtime |
| 3 | Change `import tensorflow.keras as keras` and `import keras` to `import tf_keras as keras` |

## Lookup notes
- **⚖️ open conflict: when `tf.lite.Interpreter` is removed.** The 2.19.0 notes (Rank 1) say the API `tf.lite.Interpreter` "will be deleted in TF 2.20" ✅[^rel]. The 2.20.0 notes (Rank 1) say only that `tf.lite` "will be removed in future TensorFlow Python package" ✅[^rel]. Lab observation, TensorFlow 2.22.0 on Windows: `tf.lite.Interpreter` still exists and warns "Warning: tf.lite.Interpreter is deprecated and is scheduled for deletion in TF 2.20. Please use the LiteRT interpreter from the ai_edge_litert package."; its result equalled the Keras model's, and so did the `ai_edge_litert` interpreter's ✅[^lab-deploy]. So the 2.20 date was not kept as of 2.22.0, and no saved page gives a new one.
- **No patch window in SECURITY.md.** SECURITY.md at v2.22.0 names no period during which a release gets security fixes ✅[^sec]. The one-year figure comes from older text in the `tensorflow/models` security policy: wherever possible, a fix is also prepared for the branches of all releases at most one year old, and "each version of TensorFlow is supported for only 1 year after the release" ✅[^modsec]. No saved page says whether that still holds for TensorFlow 2.22.
- **No release cadence for TensorFlow itself.** No saved page states how often TensorFlow releases; only the quarterly batching of security fixes ✅[^sec] and LiteRT's 6-8 week cadence ✅[^litert] are stated. The PyPI dates above show the gaps but promise nothing.
- **No tf-keras pin for 2.22.** The notes' `tf-keras~=2.16` is the example for TensorFlow 2.16 ✅[^rel]; no saved page states which `tf-keras` release pairs with TensorFlow 2.22, although `tf-keras` 2.22.0 exists on PyPI ✅[^plan].
- **Python for TensorFlow plus LiteRT.** TensorFlow 2.22.0 accepts Python 3.10 ✅[^pypi], but the LiteRT Python packages say to use Python 3.11 or later ✅[^litertmig]; a project that uses both should pick 3.11 or later. The lab ran both on CPython 3.12.7 ✅[^lab-env][^lab-deploy].
- **Stale page: the Estimator README.** The archived `tensorflow/estimator` README still says "tf.estimator is installed when you install the TensorFlow pip package" ✅[^est], which stopped being true when 2.16.1 removed the API ✅[^rel].
- **Older wording on TensorFlow Lite.** The version guide, last updated on 2025-02-22, still says TensorFlow Lite "is distributed as a part of TensorFlow" ✅[^ver]; the 2.20.0 notes announce the move to the LiteRT repository ✅[^rel].
- **The six install misconceptions**, including "TensorFlow Lite is gone" and "every old minor release gets patch releases", are refuted in `packages-and-build-configurations.md`.

## Takeaways
- Plan regular upgrades to a recent TensorFlow release: an old minor version can stop receiving security fixes, and the current SECURITY.md promises no patch window ✅[^rel][^sec]. [rule-candidate]
- Keep production code off experimental symbols and `tf.contrib`, which no compatibility guarantee covers ✅[^ver]. [rule-candidate]
- Treat a model or checkpoint from an untrusted source as untrusted code ✅[^sec]. [rule-candidate]
- Write new code for Keras 3 and LiteRT; use `tf-keras` and `tf.lite` only as bridges for existing code ✅[^rel][^litertmig].

## Verification status
- Verified: 91 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-env.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run; `has tf.estimator: False | has tf.lite: True | has tf.compat.v1: True`. [^lab-env]
- `research/tensorflow/lab-2026-12-16/out-deploy.txt` — the same lab (`ai-edge-litert` 2.4.1 installed, per the lab's README.md), lines 17–20 (probe p43): a Keras model converted to a 1,004-byte `TFL3` flatbuffer; the `tf.lite.Interpreter` deprecation warning; both `tf.lite.Interpreter` and the `ai_edge_litert` interpreter returned the Keras result. [^lab-deploy]
- `research/tensorflow/research-plan.md` — section 2: package versions and upload dates read from the PyPI JSON API and the npm registry on 2026-12-16. [^plan]
- `tensorflow/install-and-versions/install-and-versions-deep-dive.md` — the deep dive this reference was synthesized from.
- [Install TensorFlow with pip](https://www.tensorflow.org/install/pip?hl=en) — TensorFlow, 2026. Rank 1. Backs: `tensorflow-intel` as Intel's build since 2.10. [^pip]
- [TensorFlow version compatibility](https://www.tensorflow.org/guide/versions) — TensorFlow, 2025. Rank 1. Backs: semver, the public API, what is not covered, SavedModel, GraphDef and checkpoint compatibility, TensorFlow Lite's version number. [^ver]
- [RELEASE.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/RELEASE.md) — TensorFlow, 2026. Rank 1. Backs: Keras 3 default and the Keras 2 steps, `tf.estimator` removal, `tf.lite` and `tf.lite.Interpreter` notes, `tensorflow-gpu`, `tensorflow-macos`, TensorBoard, the 2.11.1 patch statement. [^rel]
- [SECURITY.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/SECURITY.md) — TensorFlow, 2026. Rank 1. Backs: quarterly batching, the security model. [^sec]
- [README.md at v2.22.0](https://github.com/tensorflow/tensorflow/blob/v2.22.0/README.md) — TensorFlow, 2026. Rank 1. Backs: patching guidelines. [^readme]
- [tensorflow 2.22.0 metadata on PyPI](https://pypi.org/pypi/tensorflow/2.22.0/json) — TensorFlow (PyPI), 2026. Rank 1. Backs: `requires_python`, the Keras dependency, upload times. [^pypi]
- [keras-team/tf-keras](https://github.com/keras-team/tf-keras) — Keras team, 2026. Rank 1. Backs: what TF-Keras is and its status. [^tfkeras]
- [google-ai-edge/LiteRT](https://github.com/google-ai-edge/LiteRT) — Google AI Edge, 2026. Rank 1. Backs: LiteRT release cadence. [^litert]
- [Migrate to LiteRT from TensorFlow Lite](https://ai.google.dev/edge/litert/migration?hl=en) — Google AI Edge, 2026. Rank 1. Backs: the rename, maintenance mode, package replacements, Python 3.11 or later. [^litertmig]
- [tensorflow/addons](https://github.com/tensorflow/addons) — TensorFlow, 2026. Rank 1. Backs: Addons status and archive date. [^addons]
- [tensorflow/estimator](https://github.com/tensorflow/estimator) — TensorFlow, 2025. Rank 1. Backs: archive date, the stale install line. [^est]
- [Releases · tensorflow/tfjs](https://github.com/tensorflow/tfjs/releases) — TensorFlow, 2026. Rank 1. Backs: latest TensorFlow.js release and its notes. [^tfjs]
- [Security policy, tensorflow/models](https://github.com/tensorflow/models/security/policy) — TensorFlow, 2026. Rank 1. Backs: the older one-year patch window text. [^modsec]

## Related
- `tensorflow/install-and-versions/packages-and-build-configurations.md` — package names, tested builds and the six misconceptions.
- `tensorflow/install-and-versions/install-tensorflow.md` — the install steps.
- `tensorflow/keras/` — Keras 3 as TensorFlow ships it.
- `tensorflow/deployment/` — SavedModel, LiteRT conversion and TensorBoard in use.
- `versioning/semantic-versioning.md` — what MAJOR.MINOR.PATCH means in general.
- `python/python-versions-and-support-deep-dive.md` — CPython support timeline, for the Python 3.10 versus 3.11 question.
