# Run report: devices-and-speed (2026-12-16)

Saved by the caller from the research-orchestrator's reply.

- **Verdict:** round 1 FAIL (overall 4.25: citations 5, ranks 5, grounding 3, structure 4; 68 claims checked: 58 supported, 9 overstated, 1 unsupported; the critical failure was the probe claim giving a Python version and run date the harness does not record). The 12 listed findings were patched. Round 2 PASS (overall 4.5: citations 5, ranks 5, grounding 4, structure 4; 70 claims checked: 67 supported, 2 overstated, 1 probe observation). `status: verified`; 80 ✅ claims and 1 probe.
- **Warnings left after the PASS:** the 2.15 tutorial label in §1 cites only one of the four tutorials; the rule that `BCELoss` raises an error under autocast leaves out "on CUDA"; §3.5 and §5.4 name `recompile_limit` with no caveat although §6.3 lists that name as an open conflict; examples 4.1 and 4.7 show code but no recorded output.
- **Tokens:** taxonomy 105,792; ground-truth 140,703; practitioner 112,428; pitfall 88,311; judges 208,898 and 199,104; agents total 855,236, plus the orchestrator (about 200k).
- **Tier B sources:** all 21 PyTorch pages Rank 1 (docs.pytorch.org/docs/2.15, docs.pytorch.org/tutorials, pytorch.org/get-started, `grad_scaler.py` at v2.15.0); one discuss.pytorch.org thread Rank 6, cited only in §6. Proposed rules (none added; V decides): `docs.pytorch.org/docs/`, `docs.pytorch.org/tutorials/`, `pytorch.org/get-started/`, `github.com/pytorch/pytorch/` at Rank 1.
- **Term renamed:** `PYTORCH_CUDA_ALLOC_CONF` became `PYTORCH_ALLOC_CONF` (the 2.15 CUDA notes call the old name a backward-compatible alias).
- **Open conflicts (both between Rank 1 pages):** the recompile limit's setting name, `recompile_limit` (troubleshooting and API pages) or `cache_size_limit` ("Dealing with Recompilations" page), default 8 on all; the minimum Python version, 3.11 or later in the install page's note against 3.10 to 3.14 in its Windows section.
- **Settled conflict:** the saved install selector says "Stable (2.7.0)" with CUDA 11.8, 12.6 and 12.8, while the stable docs redirect to 2.15; the doc tells readers not to use that list or command.
- **Quotes not found by the check:** 2 in round 1, none in round 2.
- **Left out for want of a source:** the `CUBLAS_WORKSPACE_CONFIG` values; which CUDA builds 2.15 ships with (only the tutorials' `+cu132` tag); a driver compatibility table and the "driver too old" error text; a page defining `record_function`; a bfloat16 AMP example; printed output of `memory_allocated` / `memory_reserved`.
- **Not covered:** MPS and XPU, multi-GPU, the CUDA graphs API beyond the compile modes, profiler memory and TensorBoard views; `large_segment_size_mb`, `garbage_collection_threshold`, CPU autocast op lists and `export_chrome_trace` were cut to stay within 80 claims.
- **Probe:** `probe-01` (standard library only) shows that a function with `torch.compile`'s parameter shape rejects `mode` passed positionally.
- **Rank deviation:** the pitfall worker kept Rank 1 official pages because the brief named them as seeds.
