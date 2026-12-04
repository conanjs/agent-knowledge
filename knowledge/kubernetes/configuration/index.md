---
schema: topic-index/v1
kind: subtopic
topic: kubernetes/configuration
last-updated: 2026-12-04
---

# Kubernetes configuration and namespace policies

How pods get configuration (ConfigMaps, and when an update reaches them) and the namespace and node policies that shape what a pod may use: LimitRange defaults and bounds, ResourceQuota totals, QoS classes as a result, and kubelet PID limits. Not covered: Secrets and projected volumes (see `../volumes-secrets-and-projected.md`), and what CPU and memory limits do at run time (see `../cpu-limits-and-throttling.md`, `../memory-limits-and-oom-kill.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [configmaps-quotas-and-limitranges.md](configmaps-quotas-and-limitranges.md) | reference | Which ConfigMap consumer sees an update; LimitRange and ResourceQuota fields with their exact admission errors; QoS rules; where the pod PID limit is set and read | verified |
| [configmaps-quotas-and-limitranges-deep-dive.md](configmaps-quotas-and-limitranges-deep-dive.md) | deep-dive | k3s v1.36.7 lab, 18 cases: mounted file vs env var vs `subPath` after an update (89 s; 68 to 88 s in five re-runs), immutable ConfigMaps, LimitRange defaults turning BestEffort into Burstable, quota rejections and a Deployment stuck at 2/3, a fork bomb stopped at 128 PIDs, zombies holding PIDs and a waiting `sh` as PID 1 that reaps them; synthesized into the reference above | draft |

## References
- [Kubernetes documentation: Policies](https://kubernetes.io/docs/concepts/policy/) — Kubernetes project, living. Backs: subtopic scope.

## Related
- `kubernetes/learning-path.md` — where configuration and policies sit in the learning order.
- `kubernetes/lab-setup.md` — the k3s-in-Docker lab pattern.
