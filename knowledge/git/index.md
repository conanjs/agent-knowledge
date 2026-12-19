---
schema: topic-index/v1
kind: topic
topic: git
last-updated: 2026-10-31
---

# Git and GitHub

How git and GitHub behave in daily work: identities, clones and pull requests. Not covered here: one repo's own branching rules.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [merge-stacked-pull-requests.md](merge-stacked-pull-requests.md) | how-to | Merge a stack of PRs into main bottom-up; retarget before deleting a branch (branch deletion closed the next PR in a test); after a lower PR is force-pushed, `rebase --onto` | verified |
| [multi-account-ssh-identity.md](multi-account-ssh-identity.md) | legacy | Two GitHub accounts on one machine through SSH host aliases | — |
| [shallow-clone-sonarqube-new-code.md](shallow-clone-sonarqube-new-code.md) | legacy | Shallow clones and SonarQube's new-code detection | — |

## References
- `../../frameworks/knowledge/schemas/_system.md` — document types and index conventions.
- [GitHub Docs: pull requests](https://docs.github.com/en/pull-requests) — GitHub, living. The product the how-to covers.

## Related
- [Global knowledge](../index.md).
