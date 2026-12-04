---
schema: knowledge-doc/v1
type: reference
topic: kubernetes/configuration
status: verified
applies-to: ["Kubernetes v1.36.7+k3s1 (rancher/k3s:v1.36.7-k3s1, cgroup v2)", "kubernetes.io Configuration and Policies pages, retrieved 2026-12-04"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [kubernetes/configuration/configmaps-quotas-and-limitranges-deep-dive.md]
tags: [kubernetes, configmap, limitrange, resourcequota, pid-limit, qos]
---

# ConfigMaps, quotas, LimitRanges and PID limits

## Summary
**TL;DR:** Lookup tables for four controls: which ConfigMap consumer sees an update, what a LimitRange and a ResourceQuota do at admission (with the exact error messages), how QoS follows from the resulting values, and where the pod PID limit is set and seen. Values were checked on k3s v1.36.7. ✅[^cm][^lr][^rq][^pid][^l11][^l21][^l32][^l40]

**Use this when:** checking why a config change did not reach a pod, decoding a `forbidden` message on pod creation, predicting a pod's QoS class, or setting the PID limit.

**Not this doc:** the mechanism, the full lab and the zombie finding → [the deep dive](configmaps-quotas-and-limitranges-deep-dive.md); Secret and projected volumes → `kubernetes/volumes-secrets-and-projected.md`.

**Abbreviations.** PID: process ID. QoS: quality of service. TTL: time to live. MiB: mebibyte. `100m`: 0.1 CPU.

## Scope
ConfigMap consumption and updates, LimitRange, ResourceQuota for pods, QoS classes and the kubelet pod PID limit, on Kubernetes v1.36 (k3s v1.36.7+k3s1, cgroup v2, kubelet `syncFrequency` 1m, change detection `Watch`). ✅[^l00] Not covered: quota scopes and priority classes, storage quotas, LimitRange for PersistentVolumeClaims.

## Catalog

### ConfigMap consumers after an update

| Consumer | Updated in a running pod? | Delay | Source |
|---|---|---|---|
| Volume file | Yes | Up to kubelet sync period + cache delay (watch delay, TTL, or 0); 89 s in the lab with a 1 min sync period | ✅[^cm][^l11] Five re-runs on an otherwise idle machine: 69.3, 68.0, 83.8, 80.0 and 87.5 s, all above the 1 min sync period ✅[^k2] |
| Env var (`valueFrom.configMapKeyRef`, `envFrom`) | No; recreate the pod | — | ✅[^cm][^l11][^l12] |
| Volume mounted with `subPath` | No; recreate the pod | — | ✅[^cm][^l11][^l12] |
| `immutable: true` ConfigMap | Cannot change `data` or unset `immutable`; recreate it | — | ✅[^cm][^l13] |

| ConfigMap fact | Value | Source |
|---|---|---|
| Maximum size | 1 MiB | ✅[^cm] |
| Kubelet cache modes (`configMapAndSecretChangeDetectionStrategy`) | `Watch` (default), TTL-based, or direct API reads | ✅[^cm] |
| Volume layout | `greeting -> ..data/greeting`, `..data -> ..<timestamp>`; an update writes a new timestamped folder | ✅[^l10][^l11] |

### LimitRange (type Container)

| Field | Effect at pod admission | Source |
|---|---|---|
| `defaultRequest` | Request for a container that sets none | ✅[^lr][^l21] |
| `default` | Limit for a container that sets none | ✅[^lr][^l21] |
| `max`, `min` | Reject a value outside the range, 403 | ✅[^lr][^l23] |
| Limit/request ratio (`kubectl describe limitrange` column `Max Limit/Request Ratio`) | Reject when limit ÷ request is larger | ✅[^lr][^l20] |

| Pod writes | Gets (LimitRange: defaultRequest 100m/64Mi, default 500m/256Mi, max 1/512Mi) | QoS | Source |
|---|---|---|---|
| nothing | requests 100m/64Mi, limits 500m/256Mi, annotation `LimitRanger plugin set: …` | Burstable | ✅[^l21] |
| nothing, no LimitRange | nothing | BestEffort | ✅[^l21] |
| limits 200m/128Mi only | requests 200m/128Mi (copied from limits) | Guaranteed | ✅[^res][^l22] |
| limit cpu 2 | `pods "over-max" is forbidden: maximum cpu usage per Container is 1, but limit is 2` | — | ✅[^l23] |
| request cpu 700m only | `spec.containers[0].resources.requests: Invalid value: "700m": must be less than or equal to cpu limit of 500m` | — | ✅[^lr][^l24] |

### ResourceQuota (pods)

| `hard` key | Counts | Source |
|---|---|---|
| `requests.cpu`, `requests.memory` | Sum of requests over non-terminal pods | ✅[^rq] |
| `limits.cpu`, `limits.memory` | Sum of limits over non-terminal pods | ✅[^rq] |
| `pods` | Pods not in phase `Failed` or `Succeeded` | ✅[^rq] |
| `count/<resource>[.<group>]` | Objects of that kind, e.g. `count/deployments.apps` | ✅[^rq] |

| Situation | Message | Source |
|---|---|---|
| Pod without values for a quota'd resource | `failed quota: team-quota: must specify limits.cpu for: app; …` | ✅[^rq][^l31] |
| Pod over the remaining budget | `exceeded quota: team-quota, requested: requests.cpu=600m, used: requests.cpu=600m, limited: requests.cpu=1` | ✅[^rq][^l32] |
| Deployment over `pods` | Deployment accepted, `2/3`; ReplicaSet event `FailedCreate … exceeded quota: team-quota, requested: pods=1, used: pods=3, limited: pods=3` | ✅[^rq][^l33] |

### QoS class

| Class | Rule (every container) | Evicted under node pressure | Source |
|---|---|---|---|
| Guaranteed | CPU and memory requests and limits set, request = limit | Last | ✅[^qos] |
| Burstable | Not Guaranteed, at least one request or limit | After BestEffort | ✅[^qos] |
| BestEffort | No requests or limits | First | ✅[^qos] |

### PID limits

| Setting or file | Where | Value in the lab | Source |
|---|---|---|---|
| `--pod-max-pids` / `podPidsLimit` | kubelet (per node; not in the pod spec) | 128 | ✅[^pid][^l00] |
| `pid=<n>` in `--system-reserved`, `--kube-reserved` | kubelet: PIDs kept for the system and Kubernetes daemons | not set | ✅[^pid] |
| `pids.max` inside the container | container cgroup | `max` | ✅[^l00][^l40] |
| `pids.max` of the pod cgroup on the node: `kubepods/besteffort/pod<uid>` for the BestEffort `pidtest` pod, `kubepods/pod<uid>` for the fork-bomb pod, whose limits-only resources make it Guaranteed (corrected on 2026-12-04: this read `kubepods/<qos>/pod<uid>`) | pod cgroup | `128` | ✅[^l40][^l41] |
| `pids.events` | pod cgroup: forks refused | `max 66` after 20 s of fork bomb | ✅[^l41] |
| Fork past the limit | the workload | `sh: can't fork: Resource temporarily unavailable` | ✅[^pid][^l40] |
| `kubectl exec` into a full pod | runc | `unable to spawn stage-2: Resource temporarily unavailable` | ✅[^l40] |

## Lookup notes
- LimitRange and ResourceQuota act only at admission: existing pods keep their values. ✅[^lr][^rq]
- With a limits-only container, the request comes from the limit even when a LimitRange has a `defaultRequest`. ✅[^l22]
- Zombie processes keep their PIDs: a container whose PID 1 never reaps children stayed at 126 of 128 PIDs after its children exited. ✅[^l42] With a busybox `sh` as PID 1 that waits on a long child (`while true; do sleep 3600 & wait; done`), the same test left 3 PIDs and no zombie, and `kubectl exec` worked. ✅[^k3]
- A quota rejection of a Deployment's pods is not an error on `kubectl apply`: the Deployment shows fewer ready pods (`2/3`), and the quota message appears in the ReplicaSet's `FailedCreate` events. ✅[^l33] The lab did not run `kubectl describe deployment`, which the page suggests for the status. ✅[^rq] (Corrected on 2026-12-04: this said the rejection "appears only in the ReplicaSet's events".)

## Takeaways
- Read config that must change at run time from a mounted ConfigMap file, re-read it, and never mount it with `subPath`; roll the pods for env-var config.
- Give every namespace with a cpu or memory ResourceQuota a LimitRange, so pods without values get defaults instead of a rejection. [rule-candidate]
- After applying a Deployment in a namespace with a quota, check the ReplicaSet events for `FailedCreate`.
- Set `podPidsLimit` on every node, the same everywhere, and run a PID 1 that reaps children. [rule-candidate]

## Verification status
- Verified: 42 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [ConfigMaps](https://kubernetes.io/docs/concepts/configuration/configmap/) — Kubernetes project, living (retrieved 2026-12-04). Backs: consumers and updates, immutable, size, cache modes. [^cm]
- [Limit Ranges](https://kubernetes.io/docs/concepts/policy/limit-range/) — Kubernetes project, living (retrieved 2026-12-04). Backs: LimitRange fields and admission. [^lr]
- [Resource Quotas](https://kubernetes.io/docs/concepts/policy/resource-quotas/) — Kubernetes project, living (retrieved 2026-12-04). Backs: quota keys and admission. [^rq]
- [Process ID Limits And Reservations](https://kubernetes.io/docs/concepts/policy/pid-limiting/) — Kubernetes project, living (retrieved 2026-12-04). Backs: PID settings. [^pid]
- [Pod Quality of Service Classes](https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/) — Kubernetes project, living (retrieved 2026-12-04). Backs: QoS table. [^qos]
- [Resource Management for Pods and Containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/) — Kubernetes project, living (retrieved 2026-12-04). Backs: limit copied into a missing request. [^res]
- [out/00-smoke.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/00-smoke.txt) — lab versions and kubelet settings. [^l00]
- [out/10-configmap-before.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/10-configmap-before.txt) — lab. [^l10]
- [out/11-configmap-update.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/11-configmap-update.txt) — lab. [^l11]
- [out/12-configmap-new-pod.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/12-configmap-new-pod.txt) — lab. [^l12]
- [out/13-configmap-immutable.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/13-configmap-immutable.txt) — lab. [^l13]
- [out/20-limitrange.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/20-limitrange.txt) — lab. [^l20]
- [out/21-lr-defaults-qos.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/21-lr-defaults-qos.txt) — lab. [^l21]
- [out/22-lr-limits-only.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/22-lr-limits-only.txt) — lab. [^l22]
- [out/23-lr-over-max.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/23-lr-over-max.txt) — lab. [^l23]
- [out/24-lr-request-over-default-limit.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/24-lr-request-over-default-limit.txt) — lab. [^l24]
- [out/31-rq-no-resources.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/31-rq-no-resources.txt) — lab. [^l31]
- [out/32-rq-p1-p2.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/32-rq-p1-p2.txt) — lab. [^l32]
- [out/33-rq-deployment.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/33-rq-deployment.txt) — lab. [^l33]
- [out/40-pid-loop.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/40-pid-loop.txt) — lab. [^l40]
- [out/41-pid-forkbomb.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/41-pid-forkbomb.txt) — lab. [^l41]
- [out/42-pid-zombies.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/42-pid-zombies.txt) — lab. [^l42]
- [t200-rerun README](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/README.md) — lab re-run, the K2 table: first `bonjour` at line 83, 82, 95, 92 and 98 of `t200-rerun/out/20-k2-run1.txt` … `20-k2-run5.txt`; only the lab's container running (`out/19-k2-machine-state-before.txt` line 3). [^k2]
- [t200-rerun/out/31-k3-reaper-pid1.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/31-k3-reaper-pid1.txt) — lab re-run: `pids.current=3` at line 9, no `Z` at line 17, `exec-into-the-pod` at line 20. [^k3]
- `kubernetes/configuration/configmaps-quotas-and-limitranges-deep-dive.md` — the deep dive this doc was distilled from.

## Related
- [Deep dive: ConfigMap updates, LimitRange, ResourceQuota and PID limits](configmaps-quotas-and-limitranges-deep-dive.md)
- `kubernetes/volumes-secrets-and-projected.md` — Secret and projected volumes, the same `..data` scheme.
- `kubernetes/memory-limits-and-oom-kill.md` — what the memory values do at run time.
