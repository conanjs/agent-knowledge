# Requirements for frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs, as executable scenarios.
# The design is frameworks/knowledge/research-agent.design.md §3.6 (Stage 1.5). Output text is part of the requirement.
# No scenario starts a container: see tests/tool.mjs.

Feature: Code-probe harness
  Tagged code blocks run and are checked against what they expect; untagged blocks are skipped.

  Scenario: run checks each tagged block, joins a lib into the probe that uses it, and skips the untagged one
    Given the base fixture tree of "run-code-harness"
    When the tool runs with arguments:
      """
      run
      {root}/run
      1
      """
    Then it exits with 1 and prints:
      """
      probe-01 | node24 | verify stdout:{} | pass (exit 0)
      probe-02 | node24 | verify throws:TypeError | fail (exit 0)
      probe-03 | node24 | syntax-only | pass (exit 0)
      probe-04 | node24 | verify stdout:hi there | pass (exit 0)
      probe-05 | c | verify exit:0 | not_run
      probes: 5 | pass 3 | fail 1 | mixed 0 | not_run 1
      """
    And the file "run/probes/probe-04.js" has a line containing "const greet"
    And the file "run/verdicts/round-1.harness.json" has a line containing '"block_sha":'
    And the file "run/verdicts/round-1.harness.json" has a line containing '"kernel": "'
    And the file "run/verdicts/round-1.harness.json" has a line containing '"timeout": 10,'
    And the file "run/verdicts/round-1.harness.json" has a line containing '"sandbox": "--network none --read-only --tmpfs /tmp:rw,exec,nosuid,size=64m --cpus 1 --memory 512m --pids-limit 128 --cap-drop ALL --security-opt no-new-privileges --user 65534:65534"'

  Scenario Outline: An app runtime has its own image with the packages built in, and raises the sandbox's time limit
    Given the base fixture tree of "run-code-harness"
    And in "run/doc.md", `c verify id=probe-05 runtime=c` becomes `js verify id=probe-05 runtime=<runtime>`
    When the tool runs with arguments:
      """
      run
      {root}/run
      1
      """
    Then it exits with 1 and prints:
      """
      probe-01 | node24 | verify stdout:{} | pass (exit 0)
      probe-02 | node24 | verify throws:TypeError | fail (exit 0)
      probe-03 | node24 | syntax-only | pass (exit 0)
      probe-04 | node24 | verify stdout:hi there | pass (exit 0)
      probe-05 | <runtime> | verify exit:0 | not_run
      probes: 5 | pass 3 | fail 1 | mixed 0 | not_run 1
      """
    And the file "run/verdicts/round-1.harness.json" has a line containing '"image": "<image>",'
    And the file "run/verdicts/round-1.harness.json" has a line containing '"timeout": <timeout>,'

    Examples:
      | runtime    | image                          | timeout |
      | next16     | kb-probe-next16:16.5.2         | 180     |
      | typeorm1   | kb-probe-typeorm1:1.1.4-pg18.7 | 30      |
      | pnpm12     | kb-probe-pnpm12:12.21.0        | 60      |
      | nestauth1  | kb-probe-nestauth1:1.0.0       | 120     |
      | reactlibs1 | kb-probe-reactlibs1:1.0.0      | 180     |
      | browser1   | kb-probe-browser1:1.66.1       | 180     |

  Scenario: The browser runtime gets the same sandbox as every runtime, with only its limits raised
    Given the base fixture tree of "run-code-harness"
    And in "run/doc.md", `c verify id=probe-05 runtime=c` becomes `js verify id=probe-05 runtime=browser1`
    When the tool runs with arguments:
      """
      run
      {root}/run
      1
      """
    Then it exits with 1 and prints:
      """
      probe-01 | node24 | verify stdout:{} | pass (exit 0)
      probe-02 | node24 | verify throws:TypeError | fail (exit 0)
      probe-03 | node24 | syntax-only | pass (exit 0)
      probe-04 | node24 | verify stdout:hi there | pass (exit 0)
      probe-05 | browser1 | verify exit:0 | not_run
      probes: 5 | pass 3 | fail 1 | mixed 0 | not_run 1
      """
    And the file "run/verdicts/round-1.harness.json" has a line containing '"sandbox": "--network none --read-only --tmpfs /tmp:rw,exec,nosuid,size=1g --cpus 1 --memory 2g --pids-limit 1024 --cap-drop ALL --security-opt no-new-privileges --user 65534:65534"'

  Scenario: Without Docker every probe is not_run and the harness exits with 3
    Given the base fixture tree of "run-code-harness-no-docker"
    When the tool runs with arguments:
      """
      run
      {root}/run
      1
      """
    Then it exits with 3 and prints:
      """
      probe-01 | node24 | verify stdout:{} | not_run
      probe-02 | node24 | verify throws:TypeError | not_run
      probe-03 | node24 | syntax-only | not_run
      probe-04 | node24 | verify stdout:hi there | not_run
      probe-05 | c | verify exit:0 | not_run
      probes: 5 | pass 0 | fail 0 | mixed 0 | not_run 5 (Docker is not available)
      """

  Scenario: A bad tag stops the run with exit 2 and names the line
    Given the base fixture tree of "run-code-harness"
    And in "run/doc.md", `js syntax-only id=probe-03` becomes `js syntax-only id=three`
    When the tool runs with arguments:
      """
      run
      {root}/run
      1
      """
    Then it exits with 2 and prints:
      """
      bad tag | line 17: id "three" must be probe-<nn>
      """
