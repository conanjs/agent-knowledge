# Run report: tensors (2026-12-16)

Saved by the caller from the research-orchestrator's reply.

- **Verdict:** round 1 FAIL 4.25 (citation integrity 5, rank compliance 5, factual grounding 3, structure 4): the `as_strided` claims in §3.1 and §4.7 cited only the probe, not the docstring. Round 2 FAIL 4.5 (5, 5, 3, 5): probe-01 hand-computed its fixed case instead of running it through the broadcasting rule. Round 3 PASS 4.75 (5, 5, 4, 5): 75 claims entailed, 4 observed by probes, 1 soft warning. All 80 claims were checkable in each round. `status: verified`.
- **Soft warning left in place:** §6.2 says older versions "viewed such tensors as one-dimensional", where the page limits that to "certain pointwise functions".
- **Tokens:** taxonomy 68,877; ground-truth 105,811; practitioner 72,638; pitfall 81,021; judges 174,377 + 167,769 + 169,078; agents total 839,571, plus the orchestrator's own share.
- **Tier B sources (18):** Rank 1: 15 docs.pytorch.org pages (docs and tutorials) and two source files at tag v2.15.0 (`_torch_docs.py`, `_tensor_docs.py`). Rank 4: one pytorch.org blog post. Rank 6: two discuss.pytorch.org threads, cited only in §6. Proposed rules (none added; V decides): `docs.pytorch.org/docs/` and `docs.pytorch.org/tutorials/` at Rank 1, `raw.githubusercontent.com/pytorch/pytorch/` at Rank 1, `pytorch.org/blog/` at Rank 4.
- **Terms:** none dropped or renamed. "category" (Tensor Attributes) is the main term; "type kind" is named as its synonym.
- **Open conflict:** §6.16, complex dtypes in type promotion: the page says "Complex types are not yet supported", yet its own example gives complex64 + complex128 → complex128.
- **Quotes not found by the check:** 4 in round 1 (the judge's paraphrases of docstring markup); none in rounds 2 and 3.
- **Left out for want of a source:** the formula that maps an index to a storage element (given only as what probe-02 observes); a 2.15 text for the MSELoss size warning (only a 2022 forum thread); a `keepdim=True` example; the error message `view()` raises on a non-contiguous tensor.
- **Not covered:** cut to stay within 80 claims: the `view(dtype)` conditions, the `data_ptr` caveat, `torch.layout`, the `torch.device` context manager, `requires_grad` being dropped by an integer `to()`. Out of scope by plan: autograd, CUDA streams, `non_blocking`, compile, sparse and quantized tensors, autocast, saving, DataLoader.
- **Probes and Docker:** the harness image `linlab:1` did not exist on this machine; the orchestrator built it from the Dockerfile in `knowledge/linux/lab-setup.md` and left it in place (`docker rmi linlab:1` removes it). Containers took about 28 s to start under load, past the harness's 10 s timeout; runs were repeated until both probes passed, with the `expect` values unchanged.
