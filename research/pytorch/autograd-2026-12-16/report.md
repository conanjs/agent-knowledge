# Run report: autograd (2026-12-16)

Saved by the caller from the research-orchestrator's reply.

- **Verdict:** round 1 PASS, overall 4.5 (citation integrity 5, rank compliance 5, factual grounding 4, Diátaxis rigor 4); `status: verified`. All 79 claims checked: 73 match their source, 5 go further than the source (WARN), 1 has no source (SOFT_WARN, §6). Validator PASS, ledgers PASS.
- **Tokens:** taxonomy 86,391; ground-truth 109,513; practitioner 83,906; pitfall 86,501; judge 180,238; orchestrator 180,608 (from the task notification). Total about 727k.
- **Tier B sources (17):** Rank 1 (12): docs.pytorch.org 2.15 notes, reference, FAQ, the `no_grad` and `inference_mode` pages, the C++ Gradient Modes page (labelled main), two 2.15 tutorials, `__init__.py`, `function.py` and `VariableTypeUtils.h` at tag v2.15.0. Rank 4 (2): two Preferred Networks posts on pytorch.org/blog. Rank 6 (3): discuss.pytorch.org threads. Proposed rules (none added; V decides): `docs.pytorch.org/docs/` and `docs.pytorch.org/tutorials/` at Rank 1.
- **WARNs left in place** (a change after the PASS would make the verdict stale): §3.2 step 3 leaves out the "non-sparse gradient" condition; §3.5 and §5.4 leave out that the "view of a leaf" error fires only for views created the default way (`CreationMeta::DEFAULT`); §5.3 bullets 1–2 state as fixed rules what the page words as "can return", "should only", "should return"; §6.1 calls `loss.data[0]` "an older API", which no saved page says.
- **Terms dropped or renamed:** none (42 terms). "Inference tensor" rests on the C++ page labelled main, not 2.15, and the doc says so.
- **Conflicts:** none open. The `retain_graph` forum advice lost to the 2.15 docstring; `loss.data[0]` lost to `float(loss)`; the two wordings of when the version check fires agree once `function.py` is read; "always a zero gradient" versus `None` depends on `set_materialize_grads`; `.data` versus the FAQ's "underlying data" is about reading values.
- **Quote check:** 9 found, 0 missing.
- **Probe dropped:** the `python3` probe image (`linlab:1`) does not exist on this machine and the run timed out.
- **Left out for want of a source:** `.item()` and `.numpy()` as ways a graph gets detached; the 2.15 wording of the second-backward error; the thread-local scope of `enable_grad` and `set_grad_enabled`; the `zero_grad` `set_to_none` default; the zeroing-gradients recipe and the autograd quickstart.
- **Rules bent by workers:** the pitfall worker kept 3 forum threads where the limit is 2 per site (the third is the only source on `.data`); taxonomy and ground-truth list the 2.15 targets of the redirecting seed URLs as seeds.
- **Not covered:** forward-mode AD, `torch.func`, `torch.compile`, saved-tensor hooks, multithreaded and distributed autograd, anomaly detection.
