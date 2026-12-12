---
schema: knowledge-doc/v1
type: concept
topic: software-design/design-principles
status: verified
applies-to: ["any system of several repositories, teams or companies", "worked example: oasdiff 1.42.0, OpenAPI 3.0, 2026-12-10"]
last-verified: 2026-12-10
last-updated: 2026-12-10
tags: [single-source-of-truth, ownership, contracts, provenance, multi-repo, openapi]
---

# Source-of-truth placement

## Summary
**TL;DR:** A fact lives where the change that makes it true happens. When that place is out of reach (a partner company, a repository that publishes no contract), a knowledge base keeps one standard copy with recorded provenance on its behalf. Every other copy is pinned, checked against its source, and never edited by hand.
**Use this when:** deciding where a contract, a dependency between services, a rule or a partner's specification should be stored, or when two copies of the same fact have started to disagree.
**Not this doc:** DRY inside one code base → `dry.md`; translation between two models in code → `../ddd/bounded-contexts.md`.

## Problem
In a system of several repositories, the same fact turns up in many places. Service A's response shape is in A's OpenAPI file, in B's client code, in a wiki page and in a partner's Excel sheet. When they disagree, nobody knows which one is right, and each place gets edited separately until they drift.

"Keep a single source of truth" does not settle it. The Wikipedia definition asks that every data element be "mastered (or edited) in only one place" ✅[^1], but it gives no general rule for *which* place: it names a customer-relationship system as the source "for most aspects of the customer" in one example, and describes master data management, where a broker application picks the "golden record" among updates from several sources ✅[^1]. The article also carries a "needs more citations" banner, dated January 2021 ✅[^1], so it is a starting point, not an authority.

## Mental model
**Analogy:** a passport. The fact "this person is a citizen of X" becomes true at X's passport office, so that office keeps the record. An airline cannot reach that office's database, so it keeps a scan of the passport with where and when it was scanned. The airline never edits the scan; when the passport is renewed, it scans the new one.

**Artifact:** one example layout for one company, showing where six of the eight kinds of fact in the case table below live. It comes from the design of archkit, a spec-driven development tool for coding agents (2026-12-10); the folder names are that design's, not a standard.

```
<workspace>/<company>/
├── company-kb/                              the company's knowledge base
│   ├── constitution.md                      company-wide rules
│   ├── catalog/                             which service uses which contract
│   ├── externals/<partner>/
│   │   ├── source/                          the partner's Excel or PDF, as received
│   │   ├── openapi.yaml                     derived from source/
│   │   └── provenance.json                  what it was derived from, and when
│   └── derived/<repo>/                      contract derived from a repo's code at one commit
├── svc-users/api/users.openapi.yaml         a published contract (the provider owns it)
└── svc-greet/clients/svc-users.openapi.yaml B's pinned copy of it
```

A `provenance.json` records where a copy came from, like the "scanned at, on" stamp on the airline's scan (example values):

```json
{
  "source": "source/rates-spec-v3.xlsx",
  "sha256": "<sha256 of the file in source/>",
  "received": "2026-12-01",
  "derived": "openapi.yaml",
  "derivedBy": "manual mapping, reviewed"
}
```

## How it works

### Three ideas, three questions
The test joins three named ideas. Each answers a different question:

| Idea | Question it answers | What the source says |
|---|---|---|
| Single source of truth | *How many* places may edit a fact? | One: every data element is "mastered (or edited) in only one place" ✅[^1] |
| Domain ownership (data mesh) | *Which* place? | Responsibility goes "to people who are closest to the data" ✅[^2], and accountability for data quality moves "as close to the source of the data as possible" ✅[^2] |
| Anti-corruption layer (Domain-Driven Design) | What if that place is *out of reach*? | A layer "between different subsystems that don't share the same semantics" that translates between them ✅[^3], first described by Eric Evans in *Domain-Driven Design* ✅[^3] |

The one-sentence test is archkit's own wording, written for its design on 2026-12-10. It is a synthesis, not a quotation: the three pages give the ideas, and none of them states the test.

The third idea is borrowed by analogy. The anti-corruption layer is code that translates calls to an outside system ✅[^3]. Here the "layer" is a document: the knowledge base translates a partner's Excel or PDF into the company's standard format (OpenAPI) once, so no repository has to read the partner's format.

### The case table
For each fact, ask: *which change makes this fact true, and can we read the place where it happens?*

| # | Fact | The change that makes it true happens in | Reachable? | Lives in | Why, by the test |
|---|---|---|---|---|---|
| 1 | A service's published API contract | The provider's repository, in the commit that changes the API | Yes | The provider repo, e.g. `svc-users/api/users.openapi.yaml` | The provider's commit is what makes the new shape true |
| 2 | "Service B uses A's contract" | The design decision that B will depend on A, made for the system as a whole before either repository changes | Yes | The company knowledge base's catalog | Neither A's nor B's repository can see the other, and A needs the list to know whom a change breaks |
| 3 | B's pinned copy of A's contract | B's repository, in the commit that moves B to a new version of A | Yes | B's repo, e.g. `svc-greet/clients/svc-users.openapi.yaml` | "B builds against this version" becomes true when B updates its copy, not when A publishes |
| 4 | A partner's Excel or PDF specification | The partner company | No | Company knowledge base `externals/<partner>/`: `source/` (the files as received), the derived OpenAPI, and `provenance.json` | Out of reach, so the knowledge base keeps one standard copy, with provenance, on the partner's behalf |
| 5 | The contract of a company repository that publishes none | That repository's code | Partly: the code is readable, but no contract file exists to pin | Company knowledge base `derived/<repo>/`: a snapshot derived from the code at one commit, re-derived when stale | The knowledge base stands in until the repository publishes its own contract |
| 6 | A company-wide rule, e.g. "every public API is described in OpenAPI 3" | A company-level decision | Yes | The company knowledge base's constitution | The decision is made for all repositories at once |
| 7 | A rule for one repository only, e.g. "this repo uses pnpm" | That repository | Yes | The repo itself (its `AGENTS.md` or contributing guide) | Only that repository's changes make it true or false |
| 8 | General know-how, e.g. how oasdiff classifies breaking changes | The tool's or standard's authors | No (outside the company) | A public knowledge base, such as this one, citing the upstream source with a check date | Same as row 4: a copy in our words, with its sources and `last-verified` date as provenance |

Row 2 can be read two ways. If B's code is what makes the dependency true, the catalog entry is a copy too, and it must be checked against B's repository: does B hold the pinned copy that the catalog says it uses? In archkit's lab run E58, removing the consumer's line for its copy made the provider's design check report an error that named the line to add ✅[^4].

### Consequences
1. **Copies are pinned and checked, never edited by hand.** A copy changes only by being replaced from its source. Wikipedia lists this as one of its ways of handling copies: the copies are only read, and only the master is updated ✅[^1]. The check compares copy and source with a tool (a hash, or a breaking-change checker such as oasdiff).
2. **A snapshot records what it was taken from.** A derived contract records the commit it was derived at; a partner's file records its sha256 (a fingerprint of the file's bytes: one changed byte gives a different value). When the repository's current commit or the file's hash no longer matches, the snapshot is flagged as stale.
3. **A copy that becomes reachable is replaced by the real source.** When a partner starts publishing OpenAPI, or a repository starts publishing its own contract, the knowledge-base copy is deleted and consumers pin the real file. The Microsoft page asks the same question of its layer: whether it is permanent, or retired once all legacy functionality is migrated ✅[^3].

## Worked example
svc-users renames the response field `name` to `full_name` in `api/users.openapi.yaml`. svc-greet keeps a copy of that contract at `clients/svc-users.openapi.yaml`. This is the change of archkit's lab run E58 (2026-12-10), where `oasdiff breaking --fail-on ERR` (oasdiff 1.42.0) caught a missing copy update ✅[^4]. The values below come from a reproduction for this doc on the same day, with minimal files written for it ✅[^5].

**3 actors:**
- **svc-users** — its job: own the contract, via its file `api/users.openapi.yaml` (case table row 1).
- **svc-greet** — its job: own its pinned copy, via `clients/svc-users.openapi.yaml` (row 3).
- **The check** — its job: compare the copy with the published contract, via `oasdiff breaking`.

**The change in svc-users** (the copy in svc-greet still holds the old lines):

```diff
                 type: object
-                required: [id, name]
+                required: [id, full_name]
                 properties:
                   id: {type: string}
-                  name: {type: string}
+                  full_name: {type: string}
```

**Steps:**
1. svc-users (local commit): the contract file changes as above. Its sha256 goes from `f4331014…bfded` to `24ae4c7f…0de` ✅[^5].
2. The check (local, no network): `oasdiff breaking clients/svc-users.openapi.yaml ../svc-users/api/users.openapi.yaml --fail-on ERR` compares svc-greet's copy (base) with the provider's file (revision). It prints one error and exits with code 1 ✅[^5]:
   ```
   1 changes: 1 error, 0 warning, 0 info
   error	[response-required-property-removed] at clients/svc-users.openapi.yaml
   	in API GET /users/{id}
   		removed the required property `name` from the response with the `200` status
   ```
3. svc-greet (local commit): the copy is replaced by the provider's file, not edited, and the greeting code reads `full_name`.
4. The check again: the two files are identical, oasdiff prints `No changes detected` and exits 0 ✅[^5].

```
svc-users                      the check                         svc-greet
api/users.openapi.yaml ──────► oasdiff breaking ◄────────────── clients/svc-users.openapi.yaml
(name → full_name)             copy = base, provider = revision  (still has name)
                                     │
                                     ├─ differ: response-required-property-removed, exit 1
                                     └─ after the copy is replaced: No changes detected, exit 0
```

In E58 the build then ran the provider's cards first, then the copy, then the consumer's code, and the two services answered "Hello, Ada Lovelace!" ✅[^4].

### Verify
| # | Check | Command | Expected result |
|---|---|---|---|
| 1 | The copy is not stale | `shasum -a 256 svc-users/api/users.openapi.yaml svc-greet/clients/svc-users.openapi.yaml` | Both lines show the same hash (`24ae4c7f…0de` after step 3 above) |
| 2 | The copy does not break the consumer | `oasdiff breaking <copy> <provider file> --fail-on ERR` | Exit 0; before the copy is replaced, exit 1 with `response-required-property-removed` |
| 3 | A partner copy matches what was received | `shasum -a 256 company-kb/externals/<partner>/source/*` | Each hash equals the `sha256` in that folder's `provenance.json` |
| 4 | A derived snapshot is current | `git -C <repo> rev-parse HEAD` | Equals the commit recorded in `derived/<repo>/`; if not, the snapshot is flagged stale and re-derived |
| 5 | Nobody edited a copy by hand | `git log -p -- <copy>` | Every change to the copy is a whole-file replacement taken from the source; no partial edits |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| **Counter-case:** a shared enum, e.g. `OrderStatus`, that both the provider (adds `ON_HOLD`) and a consumer (adds `DISPUTED` for its own screens) edit | The test names two places, so it cannot place the fact as it stands | Two changes make it true. Either split the fact (the provider owns the values it sends; the consumer owns its own display states, mapped from them) or name one owner (the enum lives in the provider's contract, and the consumer asks the provider to add a value) |
| A partner starts publishing an OpenAPI file | The `externals/<partner>/` copy is deleted and consumers pin the partner's file | Consequence 3: the source is now reachable |
| Someone fixes a typo directly in a pinned copy | The copy no longer matches its source; the check flags it | Consequence 1: fix it at the source, or in the derivation, then replace the copy |
| A repository moves past the commit its derived snapshot was taken at | The snapshot is flagged stale | Consequence 2; it is re-derived at the new commit |
| Two consumers pin different versions of the same contract | Both copies are valid at once | Each copy is a fact about its own consumer (row 3); the catalog shows who uses what, so the provider can see whom a change breaks |
| A fact nobody decided, e.g. a habit no document states | The test has no change to point to | Someone must decide it first; the decision then places it (row 6 or row 7) |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Consumer pins a copy of the provider's contract | The consumer's build does not change until it chooses; a breaking-change tool can compare the two | One more file to keep current and check |
| Consumer reads the provider's file directly | No copy, no drift | Any provider change reaches the consumer at once, and the consumer must be able to reach the provider's repository |
| Knowledge base keeps a copy of an unreachable source | Every repository reads one standard format with provenance | Someone must re-derive it when the source changes, and a stale copy can look current |

## Takeaways
- Place each fact where the change that makes it true happens; if that place is out of reach, keep one standard copy with provenance in a knowledge base. [rule-candidate]
- Pin copies and check them against their source with a tool; never edit a copy by hand. [rule-candidate]
- Record the commit or sha256 of every snapshot, and flag it when the source has moved on. [rule-candidate]
- When two places both change a fact, split the fact or name one owner before storing it anywhere. [rule-candidate]

## Verification status
- Verified: 18 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Single source of truth](https://en.wikipedia.org/wiki/Single_source_of_truth) — Wikipedia, living (last edited 2026-09-26, read 2026-12-10). Backs: Problem; How it works, three ideas and consequence 1. [^1]
- [Data Mesh Principles and Logical Architecture](https://martinfowler.com/articles/data-mesh-principles.html) — Zhamak Dehghani, martinfowler.com, 2020-12-03, read 2026-12-10. Backs: How it works, three ideas. [^2]
- [Anti-Corruption Layer pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer) — Microsoft Learn, Azure Architecture Center, living, read 2026-12-10. Backs: How it works, three ideas and consequence 3. [^3]
- `knowledge/ai-agents/harness-lab/lab-notebook.md`, entry E58 — archkit lab run, a breaking contract change across two repositories, oasdiff 1.42.0, 2026-12-10. Backs: case table row 2 note; Worked example. [^4]
- Reproduction for this doc, 2026-12-10: oasdiff 1.42.0 on macOS, run on a one-endpoint OpenAPI 3.0.3 file and the same file with the diff shown in Worked example; output and exit codes as quoted. Tool: [oasdiff](https://github.com/oasdiff/oasdiff) — oasdiff project, living. Backs: Worked example, Verify. [^5]

## Related
- `software-design/design-principles/dry.md` — one authoritative representation of each piece of knowledge, inside one code base
- `software-design/ddd/bounded-contexts.md` — the anti-corruption layer as code between two models
- `ai-agents/harness-lab/lab-notebook.md` — E58, the run the worked example comes from
