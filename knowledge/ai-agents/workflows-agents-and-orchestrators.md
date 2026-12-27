---
schema: knowledge-doc/v1
type: concept
topic: ai-agents
status: verified
applies-to: ["LLM applications and agent harnesses", "OpenAI Agents SDK", "Google ADK", "LangGraph"]
last-verified: 2026-12-25
last-updated: 2026-12-27
ranked-sources: true
tags: [workflows, agents, orchestrator, multi-agent, handoffs, supervisor, autonomy, architecture]
---

# Workflows, agents, and orchestrators

## Summary
**TL;DR:** LLM systems sit on a three-tier autonomy spectrum: **workflows** keep control flow in deterministic code, **single agents** hand the act-observe-decide loop to one model, and **orchestrators** coordinate multiple specialized agents through either centralized delegation or peer handoffs. Climb a tier only when the simpler one breaks, because each step trades predictability and token spend (measured by Anthropic at roughly 4× chat tokens for single agents and 15× for multi-agent research systems) for adaptability and parallel context capacity.
**Use this when:** deciding between a scripted pipeline, a single autonomous agent, or a multi-agent team; choosing between a centralized manager (`agents as tools`) and decentralized peer handoffs; auditing why a multi-agent system is slow, costly, or less accurate than a single agent.
**Not this doc:** vendor CLI and SDK matrices for code-vs-model execution → [harness-engineering-deep-dive.md](harness-engineering-deep-dive.md) (§6.5); per-turn token accounting and local multi-role measurements → [efficient-coding-agents-deep-dive.md](efficient-coding-agents-deep-dive.md); explicit state-graph primitives → [graph-engineering-study-guide.md](graph-engineering-study-guide.md); host-specific subagent inheritance and isolation → [subagent-execution-boundaries.md](subagent-execution-boundaries.md); approval gates and crash-resumable execution → [human-oversight-and-durable-execution.md](human-oversight-and-durable-execution.md).

## Problem
Without a clear boundary between workflows, single agents, and multi-agent orchestrators, teams routinely pick the wrong tier of autonomy. Wrapping a predictable, linear task in an autonomous multi-agent hierarchy multiplies token spend, latency, and coordination failures—and empirical evaluations show multi-agent setups actually degrade accuracy on tightly sequential work ✅[^5][^8]. Conversely, forcing an open-ended task into rigid prompt chains or overloading a single agent with sprawling conditional prompts and semantically overlapping tools causes brittle failures and wrong tool calls ✅[^7][^9].

## Mental model
**Analogy:** a restaurant kitchen operating at three levels of autonomy:
- **Workflow:** an assembly line with printed station cards (prep → sear → plate). Code fixes the sequence; each LLM call applies judgment only inside its assigned station.
- **Single agent:** one versatile chef with access to the whole pantry and a taste-and-adjust loop. The chef decides which pan or ingredient to use next until the dish passes its taste test.
- **Orchestrator:** an executive chef running separate line cooks (sauce, grill, pastry) in parallel for a multi-course banquet, issuing isolated tickets and plating the combined output—or, in a **decentralized handoff**, passing the guest directly from the sommelier to the pastry chef without mediating every exchange.

**Artifact:** the three tiers and the two multi-agent topologies side by side.

```mermaid
flowchart LR
  subgraph T1["Tier 1: Workflow (code-directed)"]
    direction LR
    WIn[Input] --> W1[LLM Step A] --> WGate{Code Check} --> W2[LLM Step B] --> WOut[Output]
  end

  subgraph T2["Tier 2: Single Agent (model-directed)"]
    direction LR
    AIn[Goal] --> AL[LLM Reasoner]
    AL -->|Tool call| AT["Tools and environment"]
    AT -->|Feedback| AL
    AL -->|Stop condition met| AOut[Output]
  end

  subgraph T3A["Tier 3a: Centralized Orchestrator"]
    direction LR
    Lead["Lead Orchestrator"] -->|Tool call| Sub1[Worker 1]
    Lead -->|Tool call| Sub2[Worker 2]
    Sub1 -->|Summary| Lead
    Sub2 -->|Summary| Lead
  end

  subgraph T3B["Tier 3b: Decentralized Handoffs"]
    direction LR
    P1[Triage Agent] -->|Handoff| P2[Billing Specialist]
    P2 -->|Handoff| P3[Support Specialist]
  end
```

| Tier | Who owns control flow | Context topology | Best fit |
|---|---|---|---|
| **Workflow** | Application code (fixed or branching graph) | Separate, narrow prompts per step | Predictable multi-step tasks where consistency and auditability matter |
| **Single agent** | One LLM in a feedback loop | One growing shared context window | Open-ended tasks whose step count cannot be predicted in advance |
| **Orchestrator (multi-agent)** | Lead orchestrator (code or LLM) or peer handoff rules | Isolated worker windows (centralized) or transferred thread state (handoffs) | Parallelizable breadth-first exploration, context isolation, or distinct domain specialists |

## How it works

### 1. Tier 1 — Workflows (code-directed control flow)
Anthropic defines **workflows** as systems where LLMs and tools are orchestrated through predefined code paths, built on the "augmented LLM" (a base model paired with retrieval, tools, and memory) ✅[^7]. Rather than asking a model to invent the execution plan at runtime, application code determines step order, retries, and gates. Four foundational workflow patterns appear across Anthropic's guide and LangGraph's workflow documentation ✅[^3][^7]:

1. **Prompt chaining:** sequential LLM calls where each step processes the previous output, optionally separated by deterministic programmatic checks ✅[^7].
2. **Routing:** a classifier or LLM inspects an input and dispatches it to a specialized prompt, downstream handler, or model tier (for example, cheap models for routine queries and frontier models for hard ones) ✅[^7]. LangChain distinguishes a stateless upfront **router** from a stateful multi-turn supervisor ✅[^4].
3. **Parallelization:** running LLM calls concurrently, either by **sectioning** a task into independent subtasks or by **voting** across multiple runs to raise confidence or run safety checks ✅[^7].
4. **Evaluator-optimizer:** one LLM generates a draft while a second evaluates it against explicit criteria and feeds critique back in a bounded loop ✅[^3][^7].

Vendor SDKs expose these patterns as explicit primitives: OpenAI's Agents SDK documents **orchestrating via code** for deterministic routing, chaining, parallel execution, and evaluator loops ✅[^1], while Google's Agent Development Kit (ADK) provides deterministic workflow controllers (`SequentialAgent`, `ParallelAgent`, `LoopAgent`) that run sub-agents without consulting an LLM for orchestration—though the ADK workflow-agents documentation marks those template classes as superseded by more flexible graph-based workflow structures ✅[^2][^10]. For a vendor-by-vendor table comparing programmatic and model-driven orchestration across Anthropic, OpenAI, and Google, see [harness-engineering-deep-dive.md](harness-engineering-deep-dive.md) (§6.5).

### 2. Tier 2 — Single autonomous agents (model-directed loops)
An **agent** flips control ownership: the LLM dynamically directs its own processes and tool usage in a loop driven by environmental feedback (tool results, compiler errors, API responses) until a stopping condition is met ✅[^7][^9]. Typical stopping conditions include goal completion, a maximum turn or token cap, an error threshold, or a pause for human approval on high-risk actions ✅[^7][^9].

Both Anthropic and OpenAI recommend starting with the simplest design—often direct LLM API calls or a workflow—and maximizing a single agent before splitting into multiple agents ✅[^7][^9]. When a single agent needs domain-specific procedures without paying multi-agent coordination overhead, LangChain documents the **skills** pattern: one agent keeps control of the loop and loads specialized instructions on demand instead of spawning separate agent instances ✅[^4].

### 3. Tier 3 — Orchestrators and multi-agent topologies
When a task's subtasks cannot be predicted ahead of time or overwhelm one context window, work is split across multiple agents. Two design axes govern Tier 3:

- **Code-driven vs. model-driven orchestration:** application code can fan out and join subagents deterministically when the decomposition is fixed ✅[^1][^2], whereas Anthropic's **orchestrator-workers** pattern uses a central LLM to analyze an open-ended request, dynamically break it into subtasks, delegate to workers, and synthesize their results ✅[^7][^8].
- **Centralized manager vs. decentralized handoffs:** multi-agent frameworks converge on two contrasting coordination topologies ✅[^1][^4][^9][^10]:

| Dimension | Centralized orchestrator / manager (`agents as tools`) | Decentralized handoffs (peer / swarm) |
|---|---|---|
| **Graph edge** | Bounded tool call from manager to specialist ✅[^1][^9] | One-way execution transfer (`handoff`) between peers ✅[^1][^9] |
| **Who owns the user reply** | The central manager retains control and synthesizes the final response ✅[^1][^4][^9] | The receiving specialist takes over and replies directly to the user ✅[^1][^4] |
| **Context behavior** | Workers run statelessly in clean, isolated context windows and return compressed results ✅[^4][^8] | Active conversation history and state variables (such as `active_agent`) transfer to the next peer ✅[^1][^4] |
| **SDK primitives** | OpenAI `Agent.as_tool()`, Google ADK `AgentTool`, LangGraph subagents / supervisor ✅[^1][^4][^10] | OpenAI `handoffs` (`transfer_to_<agent>`), Google ADK `sub_agents` delegation, LangGraph state-driven handoffs ✅[^1][^4][^10] |

### 4. Decision criteria and cost/reliability reality
Published vendor measurements and multi-agent scaling studies show why climbing a tier must be earned by task structure:

- **Token cost scales steeply with autonomy:** Anthropic reported that single-agent loops consume roughly **4×** the tokens of standard chat interactions, whereas multi-agent orchestrator-worker systems consume roughly **15×** ✅[^8]. On BrowseComp, token usage alone explained **80%** of performance variance, validating multi-agent context expansion only for high-value tasks that justify the compute ✅[^8].
- **Parallelizability decides whether multi-agent wins or loses:** on breadth-first research, Anthropic's orchestrator-worker system outperformed a single-agent baseline by **90.2%** ✅[^8], and a Google Research, MIT, and DeepMind scaling study measured an **80.8%** gain for centralized coordination on parallelizable financial reasoning ✅[^5]. In that study's sequential planning evaluations, however, every tested multi-agent architecture degraded performance by **39%–70%** due to communication overhead and compounding errors ✅[^5], and Anthropic notes that most coding tasks have fewer truly parallelizable subtasks than research ✅[^8].
- **Verification topology governs error amplification:** in the same scaling study, independent agents working without central checks amplified errors by **17.2×**, whereas centralized orchestrator verification contained error amplification to **4.4×** ✅[^5]. Separately, an analysis of 1,600+ execution traces across 7 multi-agent frameworks cataloged 14 recurring failure modes across system design, inter-agent misalignment, and task verification, finding gains over single agents often minimal ✅[^6].
- **Concrete triggers to leave a single agent:** OpenAI identifies two breaking points that justify splitting a single agent: (1) sprawling conditional *if-then-else* prompt logic that stops scaling, and (2) **tool overload** caused primarily by semantic overlap among tools—some agents handle 15+ distinct tools reliably yet fail with fewer than 10 overlapping ones ✅[^9]. First tighten tool names and descriptions; split across specialized agents only when overlap or context pressure persists ✅[^9]. For local measurements showing how an LLM orchestrator's repeated start-up block inflates sequential coding cost, see [efficient-coding-agents-deep-dive.md](efficient-coding-agents-deep-dive.md) (§4.1) and [harness-lab/lab-notebook.md](harness-lab/lab-notebook.md).

## Worked example
Consider one recurring product-ops task: **"Compare 4 competitor pricing pages against our internal enterprise SLA credit policy and draft a price-match decision brief."** The token multipliers below anchor to Anthropic's published ~4× (single agent) and ~15× (multi-agent) ratios relative to a baseline chat turn ✅[^8]; exact step counts are illustrative for this scenario.

1. **Mapped to a Workflow (Tier 1 — code-directed):**
   - *Step 1 (code):* fetch the 4 known competitor URLs and the SLA policy document in parallel.
   - *Step 2 (parallel LLM sectioning):* run 4 independent extraction calls with a fixed JSON schema (`tier`, `unit_price`, `minimum_seat_commitment`).
   - *Step 3 (LLM synthesis):* feed the 4 JSON objects plus SLA rules into 1 drafting call.
   - *Step 4 (gate):* run a deterministic schema check (or 1 bounded evaluator-optimizer pass).
   - *Outcome:* fixed **5–6 LLM calls**, deterministic latency and audit trail. **Breaks if** a competitor hides enterprise add-ons behind an unindexed PDF or secondary link that code did not fetch.

2. **Mapped to a Single Agent (Tier 2 — model-directed loop):**
   - One augmented LLM receives `fetch_url`, `search_kb`, and `check_sla` tools.
   - *Turn 1:* fetches the internal SLA policy and searches for the 4 pricing pages.
   - *Turns 2–5:* fetches each pricing page, discovers a hidden enterprise addendum link on Competitor C, and follows it dynamically.
   - *Turn 6:* compares terms against SLA thresholds and outputs the decision brief.
   - *Outcome:* ~**6–8 round trips** (~4× chat token budget ✅[^8]). Handles unexpected links smoothly, **but** every raw pricing page remains in the single conversation window and is re-read on all later turns.

3. **Mapped to an Orchestrator-Workers system (Tier 3 — centralized manager):**
   - *Turn 1 (Lead Orchestrator):* decomposes the request into 4 independent competitor-research tickets and 1 SLA-eligibility check, spawning 5 isolated workers concurrently (`Agent.as_tool()` / subagents ✅[^1][^4]).
   - *Worker loops (parallel):* each worker runs 2–4 tool calls in its own clean window, follows secondary links, discards raw HTML, and returns a 300-token structured summary ✅[^8].
   - *Turn 2 (Lead Orchestrator):* verifies completeness across the 5 summaries and synthesizes the final brief.
   - *Outcome:* ~**15×** chat token spend ✅[^8], low wall-clock latency via parallelism, and zero raw-page pollution in the lead context. Justified when competitor scope is open-ended and high-value; wasteful when the 4 URLs are static and known in advance.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Multi-agent split on tightly coupled sequential work (such as dependent code edits) | In the planning benchmark, performance fell 39%–70% | Sequential dependencies limit parallelism and compound handoff loss and coordination overhead ✅[^5][^8] |
| Model orchestrator with no effort-scaling rules | Lead over-spawns workers for trivial lookups (early Anthropic runs spawned 50 subagents for simple queries) | Without explicit scaling guidance (1 agent for fact-finding, 2–4 for comparisons), the orchestrator treats every sub-question as a parallel search ✅[^8] |
| Independent parallel workers with no central verifier | Errors amplify up to 17.2× in the final output | Unchecked parallel branches propagate hallucinations directly; centralized orchestrator verification cuts amplification to 4.4× ✅[^5] |
| Fewer than 10 semantically overlapping tools in one agent | Model picks the wrong tool or loops between similar actions | Tool overload is driven by similarity and overlap rather than raw tool count ✅[^9] |
| Decentralized peer handoffs without loop limits | Two specialists bounce control back and forth without converging | Peer handoffs pass full initiative without a central supervisor tracking global progress ✅[^1][^4] |
| Hybrid composition (code workflow wrapping autonomous agent nodes) | Deterministic outer stages enforce order and gates while inner nodes adapt via tool loops | Workflows and agents compose cleanly when code owns invariants and models own local exploration ✅[^1][^2][^7] |
| Heavy multi-agent framework wrapping a simple task | Harder debugging and minimal benchmark gain over a single agent | Abstraction layers obscure prompts and tool feedback while introducing misalignment and verification failure modes ✅[^6][^7] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| **Workflow (code-directed)** | Predictable execution, straightforward debugging, lowest token spend, enforceable gates ✅[^1][^2][^7] | Rigid when required steps or data sources only emerge mid-run ✅[^7] |
| **Single autonomous agent (with skills)** | Adapts to unexpected tool output, keeps shared state in one window, avoids handoff loss ✅[^4][^7][^9] | Context grows every turn (~4× chat tokens); degrades under sprawling rules or overlapping tools ✅[^8][^9] |
| **Centralized orchestrator (`agents as tools`)** | Isolated worker contexts, a unified reply and gains on parallel research tasks. The scaling study measured 4.4× error amplification versus 17.2× without coordination ✅[^1][^5][^8] | ~15× chat token cost, orchestrator overhead, and losses on sequential planning ✅[^5][^8] |
| **Decentralized peer handoffs (swarm)** | Specialists talk directly to the user without manager narration; modular domain ownership ✅[^1][^4][^9] | Harder end-to-end tracing, conversation-state drift across hops, and higher risk of routing misalignment ✅[^4][^6] |

## Takeaways
- Default to the lowest autonomy tier that solves the task: direct LLM calls or a deterministic workflow before a single agent, and a single agent (with clean tools or on-demand skills) before multi-agent orchestration. [rule-candidate]
- Keep control flow in code whenever step order, branching logic, or verification gates are known ahead of time; delegate routing to a model only when the next step genuinely requires open-ended judgment. [rule-candidate]
- Reserve orchestrator-worker architectures for high-value, parallelizable, context-heavy tasks where isolated worker windows justify roughly 15× chat token spend; keep tightly coupled sequential work in one agent or a deterministic workflow. [rule-candidate]
- Pick centralized manager delegation (`agents as tools`) when one agent must synthesize and verify subagent outputs; pick decentralized handoffs when a domain specialist should own the user conversation directly. [rule-candidate]
- Pair every autonomous loop and orchestrator with explicit stopping conditions, effort-scaling rules, and non-overlapping tool schemas before scaling out to more agents. [rule-candidate]

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-25

## References
- [Agent orchestration - OpenAI Agents SDK](https://openai.github.io/openai-agents-python/multi_agent/) — OpenAI, living. Rank 1. Backs: How it works §1, §3; Worked example; Edge cases; Trade-offs. [^1]
- [Template agent workflows - Agent Development Kit (ADK)](https://adk.dev/agents/workflow-agents/) — Google, living. Rank 1. Backs: How it works §1, §3; Edge cases; Trade-offs. [^2]
- [Workflows and agents](https://docs.langchain.com/oss/python/langgraph/workflows-agents) — LangChain, living. Rank 1. Backs: How it works §1. [^3]
- [Multi-agent](https://docs.langchain.com/oss/python/langchain/multi-agent) — LangChain, living. Rank 1. Backs: How it works §1, §2, §3; Worked example; Edge cases; Trade-offs. [^4]
- [Towards a Science of Scaling Agent Systems](https://arxiv.org/abs/2512.08296) — Yubin Kim et al. (Google Research, MIT, Google DeepMind), 2025. Rank 2. Backs: Problem; How it works §4; Edge cases; Trade-offs. [^5]
- [Why Do Multi-Agent LLM Systems Fail?](https://arxiv.org/abs/2503.13657) — Mert Cemri et al., 2025. Rank 2. Backs: How it works §4; Edge cases; Trade-offs. [^6]
- [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) — Erik Schluntz and Barry Zhang (Anthropic), 2024. Rank 4. Backs: Problem; How it works §1, §2, §3; Edge cases; Trade-offs. [^7]
- [How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) — Jeremy Hadfield et al. (Anthropic), 2025. Rank 4. Backs: Problem; How it works §3, §4; Worked example; Edge cases; Trade-offs. [^8]
- [A practical guide to building agents](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf) — OpenAI, 2025. Rank 4. Backs: Problem; How it works §2, §3, §4; Edge cases; Trade-offs. [^9]
- [Developer's guide to multi-agent patterns in ADK](https://developers.googleblog.com/developers-guide-to-multi-agent-patterns-in-adk/) — Google, 2025. Rank 4. Backs: How it works §1, §3. [^10]

## Related
- [Harness engineering, end to end](harness-engineering-deep-dive.md) — guides, sensors, and vendor comparison of code-driven vs. model-driven orchestration (§6.5).
- [Efficient coding agents, end to end](efficient-coding-agents-deep-dive.md) — token cost arithmetic, measured nine-role overhead, and single-agent vs. orchestrator trials (§4.1).
- [Graph Engineering — An Introductory Study Guide](graph-engineering-study-guide.md) — explicit state-graph modeling for nodes, edges, and runtime state.
- [Subagents: task, context and permission boundaries](subagent-execution-boundaries.md) — host-specific subagent context inheritance, isolation, and turn limits.
- [Human oversight and durable execution](human-oversight-and-durable-execution.md) — approval gates, checkpoints, and crash-resumable execution for long-running loops.
