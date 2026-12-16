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

### T-216 TensorFlow KB: decide source-rank rules for tensorflow.org, keras.io, ai.google.dev/edge/litert, openxla.org, github.com/tensorflow and github.com/keras-team/keras
- status: open
- next: V reads the proposed rules in research/tensorflow/*/report.md and approves or rejects each; none was added
- from: 2026-12-16

### T-217 TensorFlow KB: run the GPU, TensorFlow Serving and tensorflowjs_converter behaviours in a lab
- status: open
- next: On a Linux or WSL2 machine with an NVIDIA GPU and Docker, run one probe per documentation-only statement (memory growth, memory_limit, mixed precision speed, XLA, Serving REST call, tfjs conversion) and record it in knowledge/tensorflow/lab-setup.md
- from: 2026-12-16

### T-218 TensorFlow KB: patch the judge's remaining warnings in the six promoted deep dives
- status: open
- next: Apply the warnings listed in research/tensorflow/*/verdicts/ to knowledge/tensorflow/*/*-deep-dive.md; the typed docs already carry the corrected wording
- from: 2026-12-16

### T-219 TensorFlow KB: settle the open conflicts and unsourced points
- status: open
- next: Work through the open conflicts in each doc's pitfalls section (map parallelism default, tf.lite.Interpreter removal version, ai-edge-litert minimum Python, reset_states vs reset_state, REST regress result key) and the gaps in research/tensorflow/*/report.md
- from: 2026-12-16
