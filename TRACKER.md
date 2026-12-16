# Tracker

Work this repo still owes, carried from one session to the next. Format and tool: tracker/v1 (agent-config, home/hooks/tracker/runtime/).

## Open

### T-3 Keep the agent message-error notes and turn them into lessons
- status: open
- next: Add each new misreading to research/_notes/agent-message-errors.md after every run (words, read as, expected, fix); after Phase 4, move the tested ones into instruction-wording-findings.md as IW rows and settle the open entries E8, E19, E20
- from: 2026-11-22

### T-50 perf-patterns skill: one index per kind of repository, measured
- status: open
- next: V's plan (2026-11-26): when a perf-reviewer agent is set up per kind of repo (client, server, data), give each an index with only its rows. Build the split from skills/perf-patterns/SKILL.md (its domain groups), run arm S with each smaller index on the samples of its domains, and compare class ids, trap results and USD per review with round 3 (0.084 USD with 135 rows; calibration doc 6.5). Calibration runs cost money: get V's go-ahead with an estimate first
- from: 2026-11-26

### T-184 EF Core on PostgreSQL: recheck the concurrent Migrate() race after an upstream fix
- status: waiting
- priority: low
- next: Startup migrate, idempotent script and kill-lock reran on Npgsql 11.0.0 on 2026-12-04 (research/dotnet/efcore-lab/postgres/npgsql11/rerun-2026-12-04/): lock behaviour same as 10.0.4. Left: when npgsql/efcore.pg#4163 or dotnet/efcore#39868 merges, or 11.0.1 ships (both PRs open, 11.0.0 newest on 2026-12-04), rerun npgsql11/run.sh with the fixed version (3 lock-race runs) and update the #4162 rows in knowledge/ef-core/applying-migrations.md
- waiting-on: npgsql/efcore.pg#4163, dotnet/efcore#39868 or Npgsql EF 11.0.1
- from: 2026-12-03
- updated: 2026-12-04
- note: V, 2026-12-04: done as far as we can go; the rest waits on upstream (both PRs open, unmerged; do not build unmerged PR code). Docs already state current behaviour and the workaround (SQL script or bundle)

### T-204 Settle the 3 T-200 D-list claims that need outside resources
- status: open
- next: research/_audit/t200-plan-2026-12-04/README.md section 5: MinIO wrong-region answer (needs a MinIO image source), the Deno GitHub Actions workflow (needs a push and an Actions run, V's OK as T-29), a glibc/ICU collation change (large image downloads): ask V which are worth it
- from: 2026-12-04

### T-216 PyTorch KB: run the GPU and multi-process claims
- status: open
- next: knowledge/pytorch/devices-and-speed/ and distributed/ rest on documentation only (lab 2026-12-16 was CPU-only Windows): on a CUDA machine run once each of async timing, allocated vs reserved memory, autocast+GradScaler, a 2-process DDP job with set_epoch; also torch.compile's default backend (lab had no C++ compiler). Record in research/pytorch/ and the matching docs
- from: 2026-12-16

### T-217 PyTorch KB: docs the runs left out
- status: open
- next: From the run reports in research/pytorch/*-2026-12-16/report.md: a DDP constructor-options reference, an ExecuTorch how-to (docs read were 1.5, PyPI had 1.6.0 on 2026-12-16), AOTInductor, SafeTensors and CVE-2025-32434 in serialization, data-loading gaps (padding collate example, /dev/shm, forkserver NumPy seeding), torch.func, FSDP; see knowledge/pytorch/learning-path.md 'Not covered here yet'
- from: 2026-12-16

### T-218 PyTorch KB: V to decide source-rank rules and tool findings
- status: open
- next: Proposed for source-ranks.json (none added): docs.pytorch.org/ Rank 1, github.com/pytorch/ Rank 1, pytorch.org/get-started/ Rank 1, raw.githubusercontent.com/pytorch/pytorch/ Rank 1, pytorch.org/blog/ Rank 4, blog.trailofbits.com/ Rank 4. Tool findings: parallel workers overwrite sources.json without a lock; ledger/stage1 checks default to cap 4 (CAP 5 runs need --cap 5); the 10-15 s probe timeout is short under Docker load; KB-16 false positive on pytorch/distributed/distributed-deep-dive.md [^probe-01]; validator --urls not run for pytorch
- from: 2026-12-16
