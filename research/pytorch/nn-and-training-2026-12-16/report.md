# Run report: nn-and-training (2026-12-16)

Saved by the caller from the research-orchestrator's reply.

- **Verdict:** round 1, final PASS; `status: verified`. The judge checked all 80 claims: 77 fully backed, 3 say a little more than the page, none contradicted or unsupported. Scores: citation integrity 5, rank compliance 5, factual grounding 4, structure 4 (overall 4.5). All 4 judge quotes found in the saved pages.
- **Warnings left in place:** §5.4 `zero_grad` row says "a modest performance gain" where `optimizer.py` says it "can modestly improve performance"; §6.2 and §6.3 call the forum poster albanD "a maintainer" though the saved page does not show the role; §4.4, §4.5 and §4.7 show code without run output; §6 has no decision table.
- **Tokens:** taxonomy 88,843; ground-truth 105,182; practitioner 73,579; pitfall 113,457; judge 183,414; orchestrator 199,004 (from the task notification). Total about 763k.
- **Tier B sources:** Rank 1: eight `docs.pytorch.org/docs/2.15/` pages, `pytorch/pytorch` at tag v2.15.0 (`optimizer.py`, `lr_scheduler.py`), the 2.15.0 optimization tutorial, the `pytorch/tutorials` transfer-learning source. Rank 6: seven discuss.pytorch.org threads, cited only in §6. Proposed rules (none added; V decides): `docs.pytorch.org/docs/` and `docs.pytorch.org/tutorials/` at Rank 1; `github.com/pytorch/tutorials/` at Rank 1.
- **Terms:** none dropped or renamed (55 taxonomy terms).
- **Conflicts:** none open. Rank 1 won over a forum post twice (optimizer built after `cuda()`, §6.7; BatchNorm in eval mode, §6.10). Per-epoch and per-batch scheduler steps fit together (§6.6). The three official loops put `zero_grad()` in three places, each before the next `backward()` (§6.4).
- **Left out for want of a source:** none. Two sourced claims cut to stay within 80 (accumulation wanted on purpose; the tutorial helper that restores train/eval mode).
- **Not covered:** what `nn.Linear.reset_parameters` does inside; individual optimizers' default `lr` and `betas`; adding parameters after the optimizer is built; no official page shows forgetting `zero_grad()` or a plain tensor attribute failing; Dropout's eval behaviour rests on the forum; no probes (torch cannot run in the harness).
