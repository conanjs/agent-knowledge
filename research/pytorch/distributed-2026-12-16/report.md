# Run report: distributed (2026-12-16)

Saved by the caller from the research-orchestrator's reply.

- **Verdict:** round 1 FAIL (citation integrity 5, rank compliance 2, factual grounding 2, Diátaxis rigor 4; overall 3.25; 107 claims checked: 94 entailed, 10 overstated, 3 contradicted). The fails: two conflicts inside the `torch.distributed` page that the doc never raised (what an omitted `backend` gives; whether `file://` init deletes its file); §4.1 said "two output formats" where the script prints four; §4.3 named a Python version that `harness.json` does not record. Round 2 PASS (5, 5, 4, 4; overall 4.5; 75 claims checked: 73 entailed, 1 observed by the probe, 1 overstated). `status: verified`; 79 ✅ claims and 1 `python3` probe.
- **Tokens:** workers 101,073 + 115,253 + 68,330 + 90,902 = 375,558; judges 204,469 + 202,381 = 406,850; agents total 782,408, plus the orchestrator's own share.
- **Tier B sources (16):** Rank 1 (12): six docs.pytorch.org/docs/2.15 pages, two docs.pytorch.org/tutorials pages, two pytorch/pytorch files at tag v2.15.0, one file each from pytorch/examples and pytorch/tutorials pinned to a commit. Rank 6 (4): discuss.pytorch.org threads, cited only in §6. Proposed rules (none added; V decides): `docs.pytorch.org/docs/`, `docs.pytorch.org/tutorials/` and an org rule `github.com/pytorch/` at Rank 1.
- **Terms dropped:** "WorkerGroup / LocalWorkerGroup" (internals of `torchrun`) and "DeviceMesh" (out of scope). `torch.distributed.launch` kept, marked "to be deprecated in favor of torchrun".
- **Open conflicts (⚖️ in §6):** an omitted `backend` (one passage: the backend registered for the device, since 2.6; a note on the same page: both gloo and nccl are created); `file://` init (one passage: the file is not deleted; a later warning: the method tries its best to remove it).
- **Quotes not found by the check:** none in either round.
- **Left out for want of a source:** the `Steps: 16` value in the §4.1 output.
- **Warnings left after the PASS:** §5.2 says "on Linux, Gloo and NCCL are built in" where the page says "by default"; §4 has no real-run output except the probe.
- **Not covered:** the xccl column of the backend table; the multi-node tutorial page and its `LOCAL_RANK` / `RANK` handling; the `mp.spawn` signature; NCCL environment variables, communication hooks, `ZeroRedundancyOptimizer`, DDP with RPC; saving optimizer state in a snapshot beyond one sentence. The design note's internals describe v1.4, as the note itself warns.
- **Tool notes:** the probe failed twice from timeouts while Docker was under load, then passed on reruns; Stage 1's KB-16 warning that `[^probe-01]` is never cited is wrong (it is cited in §4.3).
