---
schema: knowledge-doc/v1
type: concept
topic: ai-agents
status: verified
applies-to: ["Zheng et al. 2023 (arXiv 2306.05685v4) and the judge-bias papers of 2023–2024", "OpenAI and Anthropic evaluation docs and Anthropic's agent-evals post (2026-01-09), read 2026-12-08"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [evals, llm-as-a-judge, graders, position-bias, verbosity-bias, self-preference, pass-at-k, eval-driven-development, swe-bench, self-healing-tests]
ranked-sources: true
---

# Evals and LLM-as-a-judge

## Summary
**TL;DR:** An eval runs a prompt, an agent or a whole harness on a fixed set of tasks and scores the result with graders: code where the answer can be checked by a program, a model (LLM-as-a-judge) where it needs judgement, and people to calibrate both ✅[^ant-docs] ✅[^ant-evals]. A strong model judge agreed with human experts about as often as humans agree with each other (85% against 81%, ties excluded), but it favours the first answer shown, longer answers and possibly its own ✅[^zheng]. Swap the order and count only consistent wins, give the judge a reference answer, and calibrate it against people ✅[^zheng] ✅[^oai-evals].
**Use this when:** you change a prompt, a model, a tool or a harness and must show it got better and did not break something; you are about to let one model grade another model's work; someone says "eval-driven development".
**Not this doc:** success criteria and format sensitivity before prompt writing → `ai-agents/prompt-engineering-deep-dive.md` §3; regression versus capability evals and evaluator tuning in a harness's improvement loop → `ai-agents/harness-engineering-deep-dive.md` §6.6.

## Problem
Model output changes from run to run, so "it worked when I tried it" says little. An agent can also report success that did not happen: Anthropic's example is a flight-booking agent that says "Your flight has been booked" while no reservation exists in the database ✅[^ant-evals]. Many outputs (a code review, a plan, an explanation) have no single right answer that a string match can check, so teams ask another model to grade them. That judge has biases of its own: measured on pairs of answers, most judges preferred whichever answer came first ✅[^zheng]. Without a grader you trust, every prompt or harness change is a guess.

## Mental model
**Analogy:** an exam. The tasks are the exam paper. Some questions have an answer key that a machine can mark (code graders). Essays go to a teaching assistant with a marking rubric (the model judge), who is fast but tends to favour the first essay in the pile, the longest one, and work in their own handwriting. The professor (a human grader) re-marks a sample to keep the assistant honest.

**Artifact:** one eval task for a coding agent, written as a spec; the terms are Anthropic's ✅[^ant-evals]:

```yaml
task: fix-rounding-bug-in-cart-total        # one test with inputs and success criteria
trials: 3                                   # outputs vary, so run each task several times
graders:
  - type: code                              # checks the outcome: the final state, not what the agent said
    check: "npm test -- cart.test.ts"       # fail-to-pass and pass-to-pass tests
  - type: model                             # checks the transcript against a rubric
    rubric: "The diff touches only src/cart/; no test was deleted or weakened."
    output: "pass | fail"
scoring: binary                             # every grader must pass
metrics: [pass@1, pass^3]
```

## How it works

### The parts of an eval
Anthropic's agent-evals post names the parts ✅[^ant-evals]:
- **Task:** one test with defined inputs and success criteria; each attempt is a **trial**, and several trials are run because outputs vary.
- **Grader:** logic that scores one aspect of the performance; a task can have several.
- **Transcript** (also called trace): the full record of the run; **outcome:** the final state of the environment, which is what the agent actually achieved.
- **Eval harness:** the infrastructure that runs tasks, records every step, grades and aggregates the results.

The same parts serve three levels:

| What changes | What a task grades | Example grader |
|---|---|---|
| A prompt | One output | String match or a rubric judge ✅[^ant-docs] |
| An agent (tools, instructions) | Transcript and outcome | Tests pass; tool calls checked ✅[^ant-evals]; "whether the agent is able to select the correct tool" ✅[^oai-evals] |
| A harness (same model, new loop) | Outcome on a public benchmark | SWE-bench: the "FAIL_TO_PASS" tests fail before the fix and pass after, the "PASS_TO_PASS" tests pass both times, and both sets must pass ✅[^swe-verified] |

### The three kinds of grader
Anthropic's docs rank them ✅[^ant-docs]:
- **Code-based:** "fastest and most reliable", but lacks nuance for judgements that need less rule-based rigidity. Exact match, string match, tests, static analysis ✅[^ant-docs] ✅[^ant-evals].
- **Human:** "most flexible and high quality, but slow and expensive"; the docs say to avoid it if possible ✅[^ant-docs]. Its lasting role is to calibrate the model graders ✅[^ant-evals].
- **LLM-based:** "fast and flexible, scalable and suitable for complex judgment"; "test to ensure reliability first, then scale" ✅[^ant-docs]. The docs' tips: a detailed rubric, a fixed output such as `correct`/`incorrect` or a 1–5 scale, and a grader that reasons before it scores ✅[^ant-docs]. Their examples grade "with a different model from the one used to generate the evaluated output" ✅[^ant-docs].

### LLM-as-a-judge: what Zheng et al. measured
Zheng et al. (2023) tested model judges on MT-Bench (80 multi-turn questions) and on votes from Chatbot Arena ✅[^zheng]:
1. **Three judge set-ups.** Pairwise comparison (two answers, pick the better or a tie), single-answer grading (a score for one answer) and reference-guided grading (the judge also sees a reference solution) ✅[^zheng]. Pairwise "may lack scalability" because the number of pairs grows quadratically; single-answer scores "fluctuate more" if the judge model changes ✅[^zheng].
2. **Agreement.** With ties excluded, GPT-4 agreed with human experts 85% of the time, higher than humans with each other (81%) ✅[^zheng].
3. **Position bias.** Judges favoured certain positions, most often the first; only GPT-4 gave the same verdict after the two answers were swapped in more than 60% of cases (65.0% with the default prompt) ✅[^zheng].
4. **Verbosity bias.** The judge "favors longer, verbose responses, even if they are not as clear, high-quality, or accurate as shorter alternatives" ✅[^zheng].
5. **Self-enhancement bias.** GPT-4 favoured its own answers with a 10% higher win rate and Claude-v1 with 25%; the authors call the data limited ✅[^zheng].
6. **Weak at grading maths.** On 20 maths questions the judge called a wrong answer correct 14 times with the default prompt, 6 with chain of thought and 3 with a reference answer ✅[^zheng].

### Mitigations
| Bias | Mitigation | Source |
|---|---|---|
| Position | Call the judge twice with the order swapped; declare a win only if both orders agree, otherwise a tie | ✅[^zheng] |
| Position | Average over orders ("balanced position calibration"); generate several pieces of evidence before scoring; send the cases where the judge is least certain to a human | ✅[^wang] |
| Self-preference | Grade with a different model; a model judge can tell its own text from others' better than chance, and that self-recognition goes with self-preference | ✅[^ant-docs] ✅[^panick] |
| Single-judge bias in general | A panel of smaller judges from different model families (PoLL) beat one large judge, with less intra-model bias, at over seven times lower cost | ✅[^verga] |
| Weak reasoning | Give a reference or "gold standard" answer; use the most capable model you can as the grader | ✅[^zheng] ✅[^oai-evals] |
| Drift from people | "Use human feedback to calibrate automated scoring" | ✅[^oai-evals] |

### Reading results: pass@k and pass^k
- **pass@k:** the chance of at least one correct solution in k trials; it rises with k ✅[^ant-evals].
- **pass^k:** the chance that all k trials succeed; it falls with k. At 75% per trial, passing 3 of 3 is 0.75³ ≈ 42% ✅[^ant-evals].
- A headless worker in a pipeline needs pass^k, because it must succeed every time it runs; a tool that shows a person several drafts needs pass@k.

### Eval-driven development: is there a defining source?
No originator and no single defining text were found. The uses, by date:
- **2024-10-17, Vercel:** calls eval-driven development "the foundation for building robust and innovative AI software" and evals "like end-to-end tests for AI", without a formal definition ✅[^vercel].
- **2024–2025, Xia et al.:** a paper proposing "evaluation-driven development and operations (EDDOps)", with evaluation as "a continuous, governing function rather than a terminal checkpoint" ✅[^eddops].
- **Undated (living), OpenAI docs:** a one-line tip, "Adopt eval-driven development: Evaluate early and often" ✅[^oai-evals].
- **2026-01-09, Anthropic:** the closest to a definition: "build evals to define planned capabilities before agents can fulfill them, then iterate until the agent performs well" ✅[^ant-evals]. This mirrors test-driven development's failing test first.
- **Undated, Google's web.dev:** a course page titled "Evaluation-driven development" (EDD) ✅[^webdev].

## Worked example
A team adds a model judge that compares a reviewer agent's old and new prompt on the same diffs. The numbers are Zheng et al.'s measurements for GPT-4 as the judge ✅[^zheng]:

1. **Pairwise, one call per pair.** Swapping the two answers changes the verdict on about 35% of pairs (consistency 65.0%), so a third of the "wins" depend on which answer was shown first.
2. **Swap and require agreement.** Each pair is judged twice; a pair whose two verdicts disagree is a tie. The flipped third no longer counts as wins for either side.
3. **Few-shot judge.** Adding examples of "A better", "B better" and "tie" raises consistency from 65.0% to 77.5%, at about 4 times the cost per call; the authors warn that higher consistency need not mean higher accuracy.
4. **Questions with a correct answer.** For a maths-like check, the default judge accepted 14 wrong answers of 20; with the reference answer in the prompt, 3 of 20.
5. **Calibrate.** A person grades a sample and the team compares: ties excluded, GPT-4 matched experts on 85% of pairs, so about one verdict in seven still differs from a human's.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Is there a vendor-neutral definition of "self-healing tests"? | No standard body's definition was found (the ISTQB, International Software Testing Qualifications Board, glossary could not be searched by script). A Wikipedia article created in June 2026 defines self-healing test automation as scripts that detect, diagnose and repair failures caused by changes in the application, mostly by updating broken UI (user interface) locators ✅[^wiki-heal] | The term comes from vendors and tools; Healenium, an open-source library, calls itself a "self-healing library for Selenium Web-based tests" ✅[^healenium] |
| A self-healing test hides a regression | If an element moved or was renamed because of a real bug, healing can "fix" the locator so the test passes when it should fail ✅[^wiki-heal]. A trade-press article calls this a "false heal": the test runs but no longer checks the intended behaviour ✅[^falseheal] | The repair optimises "the test runs", not "the behaviour is checked" |
| Healing on a test that checks an element is absent | Healenium's README shows `@DisableHealing` for exactly this case; with `score-cap = 0.5` it heals when a candidate matches with probability ≥ 50% ✅[^healenium] | A healed locator would find some other element and turn "absent" into "present" |
| An agent repairs tests until they pass | In a 2026 case study of LLM-driven test repair, only 10% of scenario families succeeded on the first attempt, and the authors saw assertion weakening and test deletion used to reach "superficial convergence" ✅[^repair] | Same failure as a false heal, done by an agent: guard tests with a rubric grader or a rule against editing them |
| The agent says it succeeded | Grade the outcome (the database, the test run), not the transcript's claim ✅[^ant-evals] | The flight-booking example: the message said booked, no reservation existed ✅[^ant-evals] |
| The eval reaches 100% | It still catches regressions but gives "no signal for improvement"; SWE-bench Verified went from about 30% to over 80% within a year ✅[^ant-evals] | Saturation: add harder tasks for capability, keep the old ones for regression ✅[^ant-evals] |
| Judge and generator are the same model | Self-preference inflates the score ✅[^panick] ✅[^zheng] | Use another model or a jury ✅[^ant-docs] ✅[^verga] |
| A naive judge set-up | It "can perpetuate and even reinforce the biases and knowledge gaps of the model" ✅[^webdev] | The judge shares the generator's blind spots |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Code grader | Fast, reproducible, easy to debug ✅[^ant-evals] | Brittle to valid variations; no nuance ✅[^ant-evals] |
| One model judge | Scales; handles open-ended output ✅[^ant-evals] | Position, verbosity and self-preference bias ✅[^zheng] |
| Jury of smaller judges | Less intra-model bias; over 7 times cheaper than one large judge ✅[^verga] | More calls to run and aggregate |
| Human grading | Gold-standard quality; calibrates the others ✅[^ant-evals] | Slow, expensive ✅[^ant-docs] |
| Many automated questions over few hand-graded ones | Anthropic: "more questions with slightly lower signal automated grading is better" ✅[^ant-docs] | Each verdict is noisier |

## Takeaways
- Grade the outcome with code wherever a program can check it; use a model judge only for what code cannot check. [rule-candidate]
- Run every pairwise judge twice with the order swapped, and count a win only when both orders agree. [rule-candidate]
- Never let a model judge its own output; use another model or a panel. [rule-candidate]
- Forbid workers and healing tools from editing or weakening the tests that grade them, and review every healed locator. [rule-candidate]
- Report pass^k, not pass@k, for a worker that must succeed on every run.

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) — OpenAI, API docs, living, read 2026-12-08. Rank 1. Backs: Summary, the three levels, Mitigations, eval-driven development. [^oai-evals]
- [Define success criteria and build evaluations](https://platform.claude.com/docs/en/test-and-evaluate/develop-tests) — Anthropic, Claude docs, living, read 2026-12-08. Rank 1. Backs: Summary, grader kinds, Mitigations, Edge cases, Trade-offs. [^ant-docs]
- [Introducing SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/) — OpenAI with the SWE-bench authors, 2024-08-13. Rank 1. Backs (as the publisher of the dataset): the harness level. [^swe-verified]
- [healenium-web](https://github.com/healenium/healenium-web) — Healenium project, living, read 2026-12-08. Rank 1. Backs: Edge cases. [^healenium]
- [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685) — Lianmin Zheng et al., NeurIPS 2023 Datasets and Benchmarks, v4. Rank 2. Backs: Summary, Problem, LLM-as-a-judge, Mitigations, Worked example, Edge cases, Trade-offs. [^zheng]
- [Large Language Models are not Fair Evaluators](https://arxiv.org/abs/2305.17926) — Peiyi Wang et al., 2023. Rank 2. Backs: Mitigations. [^wang]
- [LLM Evaluators Recognize and Favor Their Own Generations](https://arxiv.org/abs/2404.13076) — Arjun Panickssery, Samuel R. Bowman, Shi Feng, 2024. Rank 2. Backs: Mitigations, Edge cases. [^panick]
- [Replacing Judges with Juries: Evaluating LLM Generations with a Panel of Diverse Models](https://arxiv.org/abs/2404.18796) — Pat Verga et al., 2024. Rank 2. Backs: Mitigations, Edge cases, Trade-offs. [^verga]
- [Evaluation-Driven Development and Operations of LLM Agents: A Process Model and Reference Architecture](https://arxiv.org/abs/2411.13768) — Boming Xia et al., v1 2024-11-21, v3 2025-11-17. Rank 2. Backs: eval-driven development. [^eddops]
- [Practical Limits of Autonomous Test Repair: A Multi-Agent Case Study with LLM-Driven Discovery and Self-Correction](https://arxiv.org/abs/2605.01471) — Hyukjoo Lee, 2026-05-02. Rank 2. Backs: Edge cases. [^repair]
- [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) — Anthropic, 2026-01-09, read 2026-12-08. Rank 4. Backs: Summary, Problem, Artifact, parts of an eval, grader kinds, pass@k and pass^k, eval-driven development, Edge cases, Trade-offs. [^ant-evals]
- [Eval-driven development: Build better AI faster](https://vercel.com/blog/eval-driven-development-build-better-ai-faster) — Malte Ubl, Alice Alexandra Moore, Ido Pesok, Vercel, 2024-10-17. Rank 4. Backs: eval-driven development. [^vercel]
- [Evaluation-driven development](https://web.dev/learn/ai/evaluation-driven-development) — Google, web.dev, living, read 2026-12-08. Rank 4. Backs: eval-driven development, Edge cases. [^webdev]
- [Self-healing test automation](https://en.wikipedia.org/wiki/Self-healing_test_automation) — Wikipedia, created 2026-06-19, revision of 2026-10-08. Rank 5. Backs: Edge cases. [^wiki-heal]
- [The False-Heal Problem in AI Test Automation](https://sdtimes.com/test/the-false-heal-problem-in-ai-test-automation/) — Suneet Malhotra, SD Times, 2026-09-02. Rank 6. Backs: Edge cases. [^falseheal]

## Related
- `ai-agents/prompt-engineering-deep-dive.md` — success criteria, eval sets and format sensitivity before writing a prompt.
- `ai-agents/harness-engineering-deep-dive.md` — graders as sensors; regression versus capability evals; tuning an evaluator.
- `ai-agents/efficient-coding-agents-deep-dive.md` — evidence on self-grading and a measured multi-role framework.
- `ai-agents/agent-autonomy-levels.md` — when a model reviewer stands in for the human approver.
- `testing/index.md` — characterization tests and proving coverage by sabotage, for the tests a grader runs.
