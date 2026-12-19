# Report: TensorFlow core run (2026-12-16)

The orchestrator's reply, saved by the caller (a subagent may not write a report file).

- **Verdict, round 1:** PASS, overall 4.5 (citation integrity 5, rank compliance 5, factual grounding 4, Diátaxis rigor 4); no patch rounds. The judge checked 68 of the doc's 79 ✅ claims: all 51 in sections 1 to 5 and 17 of 28 in section 6; all 68 checkable (100%, threshold 70%); 65 backed, 3 overstated, none unsupported or contradicted. Validator and four ledgers passed; no probes.
- **Tokens:** taxonomy 80,066; ground-truth 83,497; practitioner 118,913; pitfall 99,064; judge 181,379 (about 2,670 per claim); agents total 562,919 (the orchestrator's own 187,950 reported by the harness).
- **Tier B sources:** 13, all www.tensorflow.org pages or files of github.com/tensorflow/tensorflow at tag v2.22.0, each rated Rank 1 by the judge. Proposed rules for V (not added): `www.tensorflow.org/` at Rank 1; a repo rule `github.com/tensorflow/tensorflow/` at Rank 1 (its `/issues/` stay Rank 6). Issue #42441 is Rank 6, cited in section 6 only.
- **Terms:** none dropped or renamed. `FunctionType` (the signature) kept apart from the `input_signature` argument; `tf.stop_gradient` added to the term list.
- **Open conflict:** the AutoGraph limitations page contradicts itself on whether shapes must match in both branches of a conditional (section 6.10).
- **Conflict the judge found that the doc does not mention:** the v2.22.0 `GradientTape` docstring says `gradient()` raises an error inside the tape's context; for a persistent tape the code only logs a warning, and the doc follows the code.
- **Quote check:** 4 judge quotes found, 0 missing.
- **Judge warnings left in place:** 5.1 does not list `experimental_follow_type_hints` among the deprecated arguments; 6.1 says Python results are "frozen into the graph" where the API page limits that to results TensorFlow ops depend on (5.2 states it correctly); 6.9 states a team member's diagnosis as settled though the comment says "I think"; section 6 has no trade-off table.
- **Left out for want of a source:** Stack Overflow or forum wording of the six misconceptions (stackoverflow.com is blocked for the search tool); an exact float32-versus-float64 or int32 error message; how an eager op is sent to a device; broadcasting beyond the scalar and length-1 cases.
- **Cut to stay under 80 claims:** `tf.py_function`, the `tf.init_scope` workaround, Python iterators and generators, the "Python argument fixed at trace time" example.
- **Not covered:** the plan's out-of-scope topics; the `tf.Variable` guide page (variable facts come from the v2.22.0 source docstrings).
- **Version caveat:** the guides do not say which TensorFlow build printed their outputs; the Keras training-loop guide was last updated 2023-07-24.
