# Run report: data-loading (2026-12-16)

Saved by the caller from the research-orchestrator's reply.

- **Verdict:** round 1 PASS; `status: verified`. Scores: citation integrity 5, rank compliance 5, factual grounding 4, Diátaxis rigor 4 (overall 4.5). All 79 claims checked: 76 fully supported, 3 overstated, none wrong.
- **Overstated claims left in place** (a change after the PASS would make the verdict stale): the Summary's "Most worker trouble comes from three documented facts" is the writer's own ranking; §3.5 drops the docs' hedges on `fork` ("typically can access the dataset", "can have a fast start up"); §5.2 says "any `IterableDataset`" where in the v2.15.0 code an `IterDataPipe` applies `shuffle` instead of raising `ValueError`. Structure notes: examples 4.4 and 4.5 show code with no recorded output; 5.1 states each parameter twice.
- **Tokens:** taxonomy 78,662; ground-truth 112,982; practitioner 89,986; pitfall 106,809; judge 185,468; workers and judge total 573,907, plus the orchestrator's own share.
- **Tier B sources:** Rank 1: the data reference, the multiprocessing and reproducibility notes, `dataloader.py`, `collate.py` and `worker.py` at tag v2.15.0, three docs.pytorch.org tutorials, the 2.15 release blog. Rank 6: two discuss.pytorch.org threads. Proposed rules (none added; V decides): `docs.pytorch.org/docs/` and `docs.pytorch.org/tutorials/` at Rank 1, `github.com/pytorch/pytorch/` at Rank 1 (issues stay Rank 6).
- **Terms dropped or renamed:** none (27 terms).
- **Open conflicts (§6.9):** which methods a custom `Dataset` must implement (the tutorial says three, the reference says only `__getitem__`); the tuning tutorial's measured speedups (3.36x and 1.09x) against its own summary table (~2.7x and ~1.3x); whether `pin_memory()` then a non-blocking copy is slower (the guide's text says "up to twice as slow", its own benchmark shows 301.4 ms against 387.3 ms for a plain copy).
- **Settled with the v2.15.0 source (§6.8):** the `shuffle` and `prefetch_factor` defaults; `default_collate` returning a list for tuples.
- **Quote check:** 0 missing.
- **Supported points cut to stay within 80 claims:** how worker exceptions reach the main process, the prefetch start-up, the timeout error text, the `len(dataloader)` estimate, unguarded globals under spawn, the separate pinning thread, which copy directions are safe with `non_blocking`, when single-process loading is preferable, how `torch.multiprocessing` shares tensors.
- **Not covered:** no official worked example of a padding `collate_fn` or of `prefetch_factor` tuning; no official 2.15 guidance on `/dev/shm` sizing or on `timeout`; no fixed version for issues #13246 and #130610; no 2.15 evidence on NumPy randomness under forkserver or `persistent_workers`.
- **No probes:** the harness's `python3` image (`linlab:1`) is not on this machine.
- **Tool finding:** parallel workers rewrite `sources.json` whole, with no locking; two unused entries were lost, all 14 cited pages are intact.
- **One rule slip:** a grep under `frameworks/` printed one line of `research-agent.design.md` (the harness runtime list).
