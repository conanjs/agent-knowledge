---
schema: topic-index/v1
kind: topic
topic: gcp
last-updated: 2026-12-17
---

# Google Cloud

Google Cloud covers behaviour of Google Cloud products seen from the services that call or run on them: GKE access, API gateway limits, Cloud Storage copy preconditions and who receives a Pub/Sub message. It does not cover Kubernetes itself; see the Kubernetes topic.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [pubsub-topic-vs-subscription.md](pubsub-topic-vs-subscription.md) | concept | Who receives a message: topic vs subscription, replicas sharing one subscription split messages, fan-out via Redis or one subscription per replica, at-least-once vs Redis at-most-once | verified |
| [storage-copy-preconditions.md](storage-copy-preconditions.md) | concept | Create-only copies with `ifGenerationMatch=0`, rewrite query versus metadata body, SDK 5.20.5 pitfall (fixed in 6.4.0 by its source), live overwrite tests and versioning caveats | verified |
| [apigee-request-line-limit.md](apigee-request-line-limit.md) | concept | Apigee Edge's 7,168-byte request-line limit (HTTP 414 `TooBigLine`), how many encoded IDs fit in a GET query string, and why retrying it only adds delay | verified |
| [GKE + Lens Setup Guide](gke-lens-setup.md) | legacy | Connecting kubectl and Lens to GKE clusters | — |
| [Roadmap](roadmap.md) | legacy | GCP learning notes | — |

## References
- [Apigee Edge documentation](https://docs.apigee.com/) — Google, living. Backs: topic scope.
- [Google Kubernetes Engine documentation](https://cloud.google.com/kubernetes-engine/docs) — Google, living. Backs: topic scope.
- [Cloud Storage documentation](https://docs.cloud.google.com/storage/docs) — Google, living. Backs: topic scope.
- [Pub/Sub documentation](https://cloud.google.com/pubsub/docs) — Google, living. Backs: topic scope.

## Related
- `kubernetes/` — cluster and workload behaviour independent of GKE.
