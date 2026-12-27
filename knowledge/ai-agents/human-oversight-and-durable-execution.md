---
schema: knowledge-doc/v1
type: concept
topic: ai-agents
status: verified
applies-to: ["Autonomous and long-horizon AI agents", "Durable execution runtimes (Temporal, Restate, Inngest, DBOS, LangGraph)", "EU AI Act Regulation (EU) 2024/1689 & NIST AI RMF 1.0"]
last-verified: 2026-12-25
last-updated: 2026-12-27
ranked-sources: true
tags: [ai-agents, human-oversight, hitl, hotl, hootl, durable-execution, temporal, restate, inngest, dbos, langgraph]
---

# Human oversight and durable execution for autonomous agents

## Summary
**TL;DR:** As agents move from single-turn chat to multi-hour or multi-day tasks, approving every step (**HITL**) bottlenecks throughput and causes alert fatigue, while removing oversight (**HOOTL**) leaves irreversible mistakes unchecked. **Human-on-the-Loop (HOTL)** pairs bounded autonomous execution with risk-tiered escalation and kill switches, while **durable execution** provides the runtime substrate—persisting step outcomes, suspending cleanly during hours- or days-long human pauses, and deterministically replaying after crashes without re-running completed LLM calls or duplicating side effects.
**Use this when:** designing human oversight tiers and escalation controls for autonomous agents, choosing a durable execution runtime (Temporal, Restate, Inngest, DBOS, or LangGraph persistence), or making long-horizon agent workflows survive crashes and async human approvals.
**Not this doc:** LangGraph.js runtime specifics and SQLite checkpointer behavior → `ai-agents/langgraph-js-reference.md`; graph orchestration patterns → `ai-agents/graph-engineering-study-guide.md`; harness guides and sensors → `ai-agents/harness-engineering-deep-dive.md`; choosing between workflows, agents, and orchestrators → `ai-agents/workflows-agents-and-orchestrators.md`.

## Problem
Short-lived conversational agents run inside a single synchronous request: if a process crashes, the user retries; if a tool looks risky, the user approves it immediately in chat. Long-horizon agents break both assumptions.

First, **oversight breaks at scale**. Requiring a human to approve every tool call (HITL) turns a multi-hour autonomous run into a slow macro and invites automation bias as fatigued reviewers rubber-stamp prompts. Removing humans entirely (HOOTL) removes the bottleneck, but lets a single hallucinated parameter issue duplicate payments, corrupt state, or spin through an unbounded retry loop.

Second, **ephemeral processes cannot safely span crashes or human-speed pauses**. Holding a worker process open in memory while waiting 14 hours for a reviewer wastes compute and loses all progress on a deploy, timeout, or pod eviction. Naively restarting the agent from step 1 re-runs expensive LLM inference and risks repeating non-idempotent external side effects.

## Mental model
**Analogy:** Commercial aviation autopilot paired with a flight data recorder. On cruise, the autopilot executes routine adjustments autonomously while pilots monitor instruments, enforce flight-envelope limits, and intervene on alerts or flight-plan changes (**HOTL**), rather than hand-flying every control surface (**HITL**) or leaving the cockpit empty (**HOOTL**). **Durable execution** is the flight recorder coupled with live state restoration: if an avionics computer reboots mid-flight or air-traffic control holds the aircraft on the tarmac for hours, the system replays the recorded log to reconstruct exact state and resumes from the last completed maneuver instead of re-flying from takeoff.

**Artifact:** HOTL risk-tiered routing backed by a durable execution journal.

```mermaid
flowchart LR
    Start(["Task Start"]) --> LLM["Step: LLM Plan / Tool Choice"]
    LLM --> Gate{"Risk Tier & Failure Check"}
    Gate -->|"Low risk / reversible"| Auto["Step: Execute Tool with Idempotency Key"]
    Auto --> Journal[("Durable Event Log / Checkpoints")]
    Journal --> Done{"Goal Met?"}
    Done -->|No| LLM
    Done -->|Yes| End(["Complete + Audit Trail"])
    Gate -->|"High risk / anomaly / budget hit"| Alert["Step: Emit Escalation Alert + Diff"]
    Alert --> Suspend["Durable Wait: Signal / Callback + Timer"]
    Suspend -->|"Human approves"| Auto
    Suspend -->|"Reject / Timeout / Kill Switch"| Abort(["Safe Abort + Audit Trail"])
```

```ts
// One invoice per workflow. The batch controller enforces the run cap and validates amounts.
export async function reconcileRefund(runId: string, invoiceId: string) {
  const plan = await durable.step("llm-plan", () => callModel(invoiceId)); // memoized on replay
  if (plan.amountUsd > 5000 || plan.consecutiveFailures >= 3) {
    await durable.step("notify-reviewer", () => sendEscalation(runId, plan.summary));
    const decision = await durable.waitForSignal("approval", { timeout: "24h" });
    if (!decision?.approved) return { status: "aborted", reason: decision?.reason ?? "timeout" };
  }
  if (plan.amountUsd > 500 && plan.amountUsd <= 5000) {
    await durable.step("notify", () => notifyReviewer(runId, invoiceId, plan.summary));
  }
  return await durable.step("issue-refund", () =>
    paymentsApi.refund(invoiceId, plan.amountUsd, { idempotencyKey: `${runId}:refund:${invoiceId}` })
  );
}
```

## How it works

### The human oversight spectrum (HITL, HOTL, HOOTL)

| Mode | Human authority | When oversight happens | Fit for long-horizon agents |
|---|---|---|---|
| **HITL** (Human-in-the-Loop) | Mandatory approval/veto on every decision cycle ✅[^2] | Synchronous, before each action executes | High-stakes or irreversible actions; bottlenecks routine multi-step loops |
| **HOTL** (Human-on-the-Loop) | Supervisory monitoring, override, and stop control during autonomous operation ✅[^2] | Asynchronous during execution; synchronous only on escalation or risk-tier boundary | Primary production pattern for multi-hour autonomous agents |
| **HOOTL** (Human-out-of-the-Loop) | None during runtime (governed only by pre-deployment design/policy) | Post-hoc audit only (if any) | Strictly low-risk, reversible, sandboxed background tasks |

The European Commission's High-Level Expert Group on AI (HLEG) codified **HITL** (human intervention in every decision cycle), **HOTL** (human intervention during system design and monitoring of autonomous operation), and **Human-in-Command (HIC)** (strategic authority over overall system activity, including deciding whether and when to deploy or disable the system) ✅[^2].

In binding regulation, **Article 14 of the EU AI Act (Regulation (EU) 2024/1689)** mandates that high-risk AI systems include human-machine interfaces enabling natural persons to understand capabilities and limitations, monitor operation for anomalies, remain aware of **automation bias**, correctly interpret outputs, disregard, override, or reverse outputs, and interrupt the system via a "stop" button or equivalent safe-state procedure ✅[^1]. For remote biometric identification under Annex III point 1(a), Article 14(5) requires separate confirmation by at least two competent, trained and authorized people before acting on the identification. An exception applies to law enforcement, migration, border control or asylum where Union or national law considers this disproportionate ✅[^1].

Voluntary standards frame the same controls socio-technically: **NIST AI RMF 1.0 (NIST AI 100-1)** avoids rigid loop acronyms and asks organizations to define and differentiate roles and responsibilities for human-AI configurations (`GOVERN 3.2`) and to define, assess, and document human oversight processes (`MAP 3.5`) ✅[^3]. Frontier-lab engineering guides converge on tiered autonomy: Anthropic advises combining autonomous tool loops with explicit stopping conditions, sandboxes, and human checkpoints on impactful actions ✅[^14], alongside persistent, inspectable artifacts so humans can audit multi-session runs ✅[^15]; OpenAI recommends rating tools by risk level (low, medium, high) and triggering mandatory human intervention on irreversible or high-stakes actions (such as payments, large refunds, or order cancellations) and when failure thresholds are exceeded ✅[^16].

### Operational controls for HOTL
Making HOTL operational on long-horizon runs requires five runtime controls rather than prompt-only instructions:

1. **Risk tiers and approval budgets:** Partition tools by reversibility and blast radius—auto-execute read-only and reversible actions within per-run spend/action caps, and pause for explicit human approval (or dual confirmation) on irreversible or high-value actions ✅[^16][^1].
2. **Anomaly and failure-threshold escalation:** Escalate automatically when an agent hits consecutive tool failures, contradictory outputs, guardrail rejections, or iteration ceilings instead of letting it loop silently ✅[^16][^14].
3. **Kill switches and safe-state pauses:** Provide an out-of-band interrupt or pause control that halts pending side effects and transitions the run to a safe state ✅[^1].
4. **Anti-automation-bias review artifacts:** Present reviewers with structured diffs, tool evidence, and explicit risk reasons rather than raw token dumps so humans can verify decisions without rubber-stamping ✅[^1][^15].
5. **Immutable audit trails:** Persist every step's inputs, outputs, signals, and overrides in an append-only execution log so post-incident review can reconstruct why each action occurred ✅[^4][^15].

### Durable execution mechanics
Durable execution lets a long-running workflow resume across process crashes, restarts, network partitions, and long human pauses by persisting execution progress externally ✅[^4][^8]. Four mechanisms make this work:

1. **Deterministic orchestration vs. isolated side effects:** Control flow runs inside a deterministic workflow/handler, while every non-deterministic operation—LLM calls, external API requests, database writes, timestamps, random IDs—is wrapped in an isolated unit (Activity, `ctx.run`, `step.run`, or `@DBOS.step`) whose serialized output is committed to persistent storage ✅[^4][^5][^8][^9][^11].
2. **Event history and deterministic replay:** On crash recovery or wake-up from a pause, a worker reloads the persisted event history or journal and replays the workflow code from line one; whenever replay reaches a completed step, the runtime returns the stored result instead of re-executing the step, resuming live execution at the first unrecorded step ✅[^4][^8][^9][^11].
3. **Idempotency keys for at-least-once side effects:** A worker can complete an external API call and crash right before committing the checkpoint, causing the runtime to retry the step on recovery ✅[^5][^9]. Because retries may repeat a step, mutating tools must accept deterministic idempotency keys (such as `workflowRunId + stepId`) so retries cannot duplicate charges or writes ✅[^5].
4. **Durable timers and external signals:** Pausing for a human decision or cooldown records a wake-up deadline or callback handle in the durable store and can free the worker until an external signal arrives or the timer fires ✅[^6][^8][^10][^12].

### Runtime comparison

| Runtime | Durability mechanism | Human pause / signal primitive | Infrastructure footprint | Best fit for agents |
|---|---|---|---|---|
| **Temporal** | Append-only Event History + deterministic workflow replay; non-deterministic work in Activities ✅[^4][^5] | **Signals** (async write), **Updates** (sync validated write), **Queries** (read-only), durable timers ✅[^6] | Dedicated Temporal Server (self-hosted or Cloud) + workers | High-scale, multi-day agent workflows needing strict retry/visibility control |
| **Restate** | Execution journal + replay; side effects wrapped in `ctx.run` ✅[^8] | **Awakeables** (`ctx.awakeable` one-shot callback ID/promise) + `ctx.sleep` ✅[^8] | Single-binary Restate server; suspends cleanly on FaaS/Lambda ✅[^8] | Serverless or microservice agents needing lightweight suspension |
| **Inngest** | Step memoization keyed by stable step ID (`step.run`); replays skip memoized steps ✅[^9] | `step.waitForEvent` (match expression + durable timeout) + `step.sleep` ✅[^10] | Managed Cloud or self-hosted server calling serverless HTTP endpoints | Event-driven TypeScript/Python/Go agents on serverless hosts |
| **DBOS** | In-process library checkpointing `@DBOS.workflow` / `@DBOS.step` results into PostgreSQL or SQLite tables ✅[^11] | `DBOS.recv` / `DBOS.send` + `DBOS.sleep`; `suspend=True` suspends the waiting workflow ✅[^12] | No separate orchestrator cluster; uses existing PostgreSQL (prod) or SQLite (local) ✅[^11] | Teams wanting durable agents directly on an existing Postgres database |
| **LangGraph** | Per-thread state checkpointer with configurable `durability` (`sync`, `async`, or `exit`) ✅[^13] | `interrupt()` + `Command({ resume })` across processes (`ai-agents/langgraph-js-reference.md`) | Library + checkpointer backend (SQLite, Postgres, Redis) | Graph-native stateful agent loops, fan-out, and time-travel debugging |

### Why HOTL needs durable execution
HOTL is a **governance architecture** (autonomous execution within guardrails, escalating exceptions to humans); durable execution is the **runtime substrate** that makes HOTL viable past a few minutes. Without durable execution, pausing for a human reviewer holds a live process open or discards multi-step LLM state on restart—pushing teams either into fragile manual state machines or unsafe HOOTL runs. With durable execution, an agent runs autonomously across hours, checkpoints each LLM reasoning turn and tool result, can release the worker when a risk tier triggers escalation, enforces a durable SLA timer if no reviewer responds, and resumes days later from the exact pre-gate state while its execution log serves as the audit trail ✅[^4][^6][^8][^12].

## Worked example
An overnight billing-reconciliation agent (`run-2026-12-25-001`) audits 45 disputed invoices under a HOTL policy: refunds ≤ USD 500 auto-execute (Tier 1, capped at 50/run); refunds above USD 500 through USD 5,000 run automatically with a reviewer notification (Tier 2). Refunds > USD 5,000 require human approval within 24 hours (Tier 3) ✅[^16]; 3 consecutive tool errors halt and escalate ✅[^16].

1. **02:00 UTC — Autonomous batch start:** The durable workflow starts and loops through invoices. For each invoice, the LLM analysis runs inside a wrapped step (`analyze-<invoiceId>`) and low-risk refunds run inside `refund-<invoiceId>` with deterministic key `run-2026-12-25-001:refund:<invoiceId>` ✅[^5].
2. **02:14 UTC — Worker crash during invoice #29:** The host container is evicted for a node upgrade after 28 invoices are reconciled. A replacement worker pulls the event journal, replays steps 1–28 using cached step outputs—making zero duplicate LLM calls and zero duplicate payment API calls—and resumes live execution at invoice #29 ✅[^4][^5].
3. **02:22 UTC — Tier 3 escalation on `INV-8841` (USD 14,200):** The agent flags a duplicate enterprise charge of USD 14,200, exceeding the USD 5,000 autonomous ceiling. It checkpoints the structured evidence diff, sends a Slack/email approval link embedding the callback handle (an Awakeable ID or Workflow ID), registers a 24-hour durable timer, and suspends without keeping a dedicated worker running ✅[^6][^8].
4. **16:05 UTC (13h 43m later) — Async human approval:** A finance reviewer inspects the structured diff and clicks Approve. The approval endpoint delivers the signed signal/callback payload to the durable runtime, which wakes a worker, replays prior checkpoints, and executes `issue_refund(INV-8841, 14200, idempotencyKey="run-2026-12-25-001:refund:INV-8841")` once ✅[^5][^6][^8].
5. **16:07 UTC — Completion:** The remaining 16 routine invoices finish autonomously. The durable event history retains every LLM decision, tool call, crash recovery, and the finance reviewer's approval timestamp for the configured retention period.

## Edge cases

| Case | What happens | Why |
|---|---|---|
| Worker crashes after external tool succeeds, before checkpoint commits | The step retries on recovery and calls the external API a second time | A retry can repeat an unrecorded effect; mutating tools require deterministic idempotency keys (`runId + stepId`) to make retries safe ✅[^5][^9] |
| Deploying changed workflow logic while runs are suspended for human approval | Replay throws a non-determinism error or maps a cached result to the wrong step | Replaying an existing history against modified control flow or renamed step IDs violates history alignment; use workflow versioning or keep step IDs stable across active runs ✅[^4][^9] |
| Long-running agent loop accumulates tens of thousands of tool events | Temporal warns at 10,240 events / 10 MB and fails the execution at 51,200 events / 50 MB | Unbounded histories degrade replay latency and persistence stability; checkpoint state and roll over via Continue-As-New ✅[^7] |
| Non-deterministic code (`Date.now()`, `Math.random()`, raw `fetch`) placed outside a step/activity | Replay follows a different branch or repeats external calls | Code outside wrapped steps executes on every replay; isolate all I/O and non-determinism inside activities/steps or runtime clock/random APIs ✅[^4][^8][^9] |
| Human reviewer ignores an escalation alert | The agent stays suspended indefinitely if no timeout is configured | Pair every external wait (`waitForEvent`, `recv`, awakeable, or signal wait) with a durable timer that routes to a backup reviewer or safe abort ✅[^10][^12] |
| Side effect placed before `interrupt()` inside the same replayable graph node | The side effect runs again when a human resumes the thread | Runtimes like LangGraph re-execute the interrupted node from its start on resume (`ai-agents/langgraph-js-reference.md`); place side effects after the pause or in a separate checkpointed step ✅[^13] |
| High-frequency, low-signal approval prompts sent to human reviewers | Reviewers approve faulty actions without catching errors | Alert fatigue triggers automation bias, undermining effective oversight; reserve synchronous approvals for high-risk tiers and show concise evidence diffs ✅[^1] |

## Trade-offs

| Option | Gains | Costs |
|---|---|---|
| **HITL on every tool call** | Maximum pre-action control; simple mental model | Severe latency bottleneck on multi-step work; induces reviewer fatigue and automation bias |
| **HOTL with risk tiers + durable pauses** | Scales to multi-hour autonomous runs while gating high-impact/anomalous actions | Requires upfront risk classification, escalation UX, SLA timeouts, and durable runtime plumbing |
| **HOOTL (fully autonomous)** | Zero human latency; lowest coordination overhead | Unsuitable for high-risk or irreversible actions; legally restricted for EU AI Act high-risk systems |
| **Dedicated orchestrator (Temporal, Restate)** | Mature replay engine, timers, signals/awakeables, visibility UI, cross-service scale | Additional cluster/service to operate (or managed cloud cost) and strict determinism rules |
| **Serverless event-driven (Inngest)** | Fits existing serverless HTTP deployments with zero always-on workers; simple `step.run` API | Requires keeping step IDs stable and managing replay overhead on many small steps |
| **Database-backed library (DBOS, LangGraph checkpointer)** | Zero extra orchestration infrastructure beyond Postgres/SQLite; low adoption friction | Ties workflow throughput and scaling characteristics to the backing relational database |

## Takeaways
- Classify every agent tool by reversibility and blast radius: auto-execute low-risk reversible actions under HOTL monitoring, and gate irreversible or high-value actions behind explicit human approval. [rule-candidate]
- Never hold a live worker process open while waiting on human review; suspend the run in a durable execution engine with a bounded durable timer and a safe fallback path. [rule-candidate]
- Wrap every LLM call, tool invocation, clock read, and random ID inside a durable step/activity, and pass deterministic idempotency keys (`runId + stepId`) to every mutating external API. [rule-candidate]
- Keep orchestration control flow deterministic and step IDs stable across deploys; roll over long-horizon loops (such as Continue-As-New) before hitting event history limits. [rule-candidate]
- Pair every autonomous loop with an out-of-band kill switch, consecutive-failure escalation threshold, and an immutable execution log that serves as both replay state and audit trail. [rule-candidate]

## Verification status
- Verified: 45 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-25

## References
- [Regulation (EU) 2024/1689 (EU AI Act), Article 14: Human oversight](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689) — European Union, 2024. Rank 1. Backs: High-risk human oversight obligations, automation bias, override/stop controls, two-person verification, Edge cases. [^1]
- [Ethics guidelines for trustworthy AI](https://digital-strategy.ec.europa.eu/en/library/ethics-guidelines-trustworthy-ai) — European Commission High-Level Expert Group on AI (HLEG), 2019. Rank 1. Backs: HITL, HOTL, and Human-in-Command (HIC) oversight taxonomy. [^2]
- [AI Risk Management Framework (AI RMF 1.0), NIST AI 100-1](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf) — NIST, 2023. Rank 1. Backs: GOVERN 3.2 human-AI configurations and MAP 3.5 human oversight processes. [^3]
- [Temporal Durable Execution](https://docs.temporal.io/encyclopedia/durable-execution) — Temporal, living. Rank 1. Backs: Durable execution model, event history replay, deterministic workflows, Worked example, Edge cases. [^4]
- [Temporal Activities](https://docs.temporal.io/activities) — Temporal, living. Rank 1. Backs: Isolating non-deterministic side effects, at-least-once retries, idempotency keys, Worked example, Edge cases. [^5]
- [Temporal Workflow Message Passing](https://docs.temporal.io/encyclopedia/workflow-message-passing) — Temporal, living. Rank 1. Backs: Signals, Updates, and Queries for external/human interaction, Worked example. [^6]
- [Temporal Event History](https://docs.temporal.io/workflow-execution/event) — Temporal, living. Rank 1. Backs: Event History limits (10,240 warning / 51,200 or 50 MB max) and Continue-As-New in Edge cases. [^7]
- [Restate Actions](https://docs.restate.dev/foundations/actions) — Restate, living. Rank 1. Backs: Execution journal replay, `ctx.run`, durable `ctx.sleep`, `ctx.awakeable` callbacks, FaaS suspension, Worked example, Edge cases. [^8]
- [Inngest: How functions are executed](https://www.inngest.com/docs/learn/how-functions-are-executed) — Inngest, living. Rank 1. Backs: Step memoization (`step.run`), stable step IDs, replay behavior, Edge cases. [^9]
- [Inngest: `step.waitForEvent()`](https://www.inngest.com/docs/reference/functions/step-wait-for-event) — Inngest, living. Rank 1. Backs: Event-driven suspension, match keys, durable timeouts, Edge cases. [^10]
- [DBOS Architecture](https://docs.dbos.dev/architecture) — DBOS, living. Rank 1. Backs: In-process library checkpointing into PostgreSQL or SQLite with no separate orchestrator server. [^11]
- [DBOS Python Workflow Communication](https://docs.dbos.dev/python/tutorials/workflow-communication) — DBOS, living. Rank 1. Backs: `DBOS.recv`, `DBOS.send`, durable `DBOS.sleep`, `suspend=True` suspended waits, Edge cases. [^12]
- [LangGraph Durable Execution](https://docs.langchain.com/oss/python/langgraph/durable-execution) — LangChain, living. Rank 1. Backs: LangGraph durability modes (`sync`, `async`, `exit`) and checkpointer-backed resume semantics. [^13]
- [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) — Anthropic, 2024. Rank 4. Backs: Scoped agent autonomy, stopping conditions, and human checkpoints. [^14]
- [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) — Justin Young, Anthropic, 2025. Rank 4. Backs: Persistent, inspectable artifacts and auditability across long-horizon sessions. [^15]
- [A practical guide to building agents](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf) — OpenAI, 2025. Rank 4. Backs: Risk-tiered tool safeguards, failure-threshold escalation, mandatory HITL on high-risk actions, Worked example. [^16]

## Related
- `ai-agents/langgraph-js-reference.md` — LangGraph.js checkpointers, `interrupt()`, and cross-process resume facts.
- `ai-agents/graph-engineering-study-guide.md` — Explicit orchestration graphs for routing tasks, retries, and approval gates.
- `ai-agents/harness-engineering-deep-dive.md` — Agent harness guides, sensors, hooks, and long-running session artifacts.
- `ai-agents/workflows-agents-and-orchestrators.md` — Choosing when work belongs in deterministic code, an agent loop, or an orchestrator.
