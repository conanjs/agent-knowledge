---
schema: deep-dive/v1
topic: kubernetes/configuration
status: draft
applies-to: ["Kubernetes v1.36.7+k3s1 (rancher/k3s:v1.36.7-k3s1, containerd 2.3.7, cgroup v2, cgroupfs driver) on Docker Desktop 29.9.2, WSL2 kernel 6.18.58.1", "kubernetes.io Configuration and Policies pages, retrieved 2026-12-04"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: kubernetes/configuration/configmaps-quotas-and-limitranges.md, on: 2026-12-04 }
tags: [kubernetes, configmap, limitrange, resourcequota, pid-limit, qos, fork-bomb, admission]
---

# ConfigMap updates, LimitRange, ResourceQuota and PID limits

## Summary
**TL;DR:** Four namespace- or node-level controls decide what a pod gets before and while it runs. A ConfigMap change reaches a **mounted file** after up to the kubelet sync period plus the cache delay (89 s in the lab, 68 to 88 s in five re-runs), but never an **env var** or a **`subPath`** file until the pod is recreated. A **LimitRange** fills in missing requests and limits at admission, which changes the pod's QoS (quality of service) class. A **ResourceQuota** rejects a pod with 403 Forbidden when it would exceed the namespace total, or when it sets no requests or limits for a quota'd resource. A kubelet **PID limit** caps the processes per pod, so a fork bomb stops at the cap, and zombie processes keep holding their PIDs. ✅[^cm][^lr][^rq][^pid][^l11][^l21][^l31][^l41][^l42]

**Use this when:** a config change "did not take effect"; pods get CPU and memory values nobody wrote; a Deployment stays below its replica count; a pod cannot start processes or `kubectl exec` fails with "Resource temporarily unavailable".

**Depth:** ConfigMap consumption (env, volume, `subPath`, immutable) and the update path; LimitRange defaulting and validation and its effect on QoS; ResourceQuota admission for pods and for Deployments; the pod PID limit, where it is visible, fork bombs and zombies. One k3s lab, 18 cases, plus a re-run: five ConfigMap updates and a PID 1 that reaps.

**Abbreviations.** PID: process ID. QoS: quality of service (Guaranteed, Burstable, BestEffort). API: application programming interface. TTL: time to live. CPU: central processing unit; `100m` = 0.1 CPU. MiB: mebibyte (1,048,576 bytes).

## 1. Mental model

**Analogy:** a namespace is a shared office floor. The ConfigMap is the notice board: people at their desks (mounted files) see a new notice after the next round of the person who pins notices, but a note someone copied into their notebook on day one (an env var) never changes. The LimitRange is the "standard desk kit" handed to anyone who arrives without one, plus a rule on the biggest desk allowed. The ResourceQuota is the floor's total budget: the receptionist refuses a new arrival who would push the floor over budget. The PID limit is the number of chairs per team: a team that keeps adding people runs out of chairs, and chairs left with coats on them (zombies) stay taken.

**Artifact:** the four objects and the one kubelet setting the lab used:

```yaml
kind: LimitRange        # namespace lr
spec: {limits: [{type: Container, default: {cpu: 500m, memory: 256Mi},
                 defaultRequest: {cpu: 100m, memory: 64Mi}, max: {cpu: "1", memory: 512Mi}}]}
---
kind: ResourceQuota     # namespace rq
spec: {hard: {pods: "3", requests.cpu: "1", requests.memory: 512Mi, limits.cpu: "2", limits.memory: 1Gi}}
# kubelet: --pod-max-pids=128   (podPidsLimit in the kubelet config file)
```

## 2. Who acts, and when

| Actor | Acts on | When | Effect |
|---|---|---|---|
| API server admission: LimitRanger | Pods (and PVCs) in a namespace with a LimitRange | Create | Sets default requests and limits, then rejects values outside min, max or ratio with 403 ✅[^lr] |
| API server admission: ResourceQuota | Objects in a namespace with a quota | Create and update | Rejects with 403 if usage would exceed `hard`, or if a pod sets no value for a quota'd cpu or memory resource ✅[^rq] |
| kubelet | Mounted ConfigMap volumes | Every pod sync | Refreshes the files from its cache ✅[^cm] |
| kubelet + kernel pids controller | Every pod's cgroup | Pod start; every `fork` | Writes `pids.max`; the kernel refuses new processes past it ✅[^pid][^l40] |

Admission runs only when an object is written: a LimitRange or quota added later leaves existing pods unchanged. ✅[^lr][^rq]

## 3. ConfigMaps: which consumer sees an update

### 3.1 Three ways to consume one key

The lab pod `cm-reader` read the key `greeting` three ways: as the env var `GREETING`, as the file `/config/greeting` from a ConfigMap volume, and as `/sub/greeting`, the same volume mounted with `subPath: greeting`. ✅[^l10]

### 3.2 The update path

1. A client updates the ConfigMap (`kubectl patch … greeting=bonjour`). ✅[^l11]
2. The kubelet's cache learns the new value; by default through a watch, or by TTL, or by reading the API server each time (`configMapAndSecretChangeDetectionStrategy`). ✅[^cm] The lab kubelet used `Watch`. ✅[^l00]
3. On its next sync of the pod, the kubelet writes the new files into a new timestamped folder and switches the `..data` link to it. The documented worst case is the kubelet sync period plus the cache delay. ✅[^cm] The lab mount showed `..data -> ..2026_12_03_21_29…` before and a new timestamped folder after. ✅[^l10][^l11]
4. The application must re-read the file; Kubernetes does not signal it. ⚠️ unverified (analysis, ours: none of the pages read describes a notification)

Lab, `syncFrequency: 1m0s`, polling every 5 s: the file still read `hello` at `t+84s` and `bonjour` at `t+89s`. ✅[^l00][^l11] Five more runs, each with a fresh pod about 1 s old at the patch, polling every 1 s, with no other container on the machine, first read `bonjour` at 69.3, 68.0, 83.8, 80.0 and 87.5 s: a spread of 19.5 s, and every value above the 60 s sync period. ✅[^k2] So "about a minute" is not a bound to rely on, and in these runs it understated the wait: every wait observed was between 68 and 89 s. ✅[^k2][^l11] (Corrected on 2026-12-04 by the T-200 re-run: this said "So "about a minute" is a typical wait, not a bound to rely on", unverified, from two runs, 89 s here and 74 s in the first run, whose output was overwritten and is recorded only in the lab README's run history ✅[^readme]. An earlier correction on 2026-12-04 changed "one run" to "two runs".) These are six runs on one machine with one kubelet configuration, not a general rule. Why every wait exceeds the 60 s sync period plus a watch delay, for example jitter in when the kubelet resyncs a pod, was not checked. ⚠️ unverified (analysis, ours)

### 3.3 Results

| Consumer | After the patch, same pod | After the pod is recreated | Source |
|---|---|---|---|
| Volume file `/config/greeting` | `bonjour` (after 89 s; 68 to 88 s in five re-runs ✅[^k2]) | `bonjour` | ✅[^cm][^l11][^l12] |
| Env var `GREETING` | `hello`: never updated | `bonjour` | ✅[^cm][^l11][^l12] |
| `subPath` file `/sub/greeting` | `hello`: never updated | `bonjour` | ✅[^cm][^l11][^l12] |

### 3.4 Immutable ConfigMaps

`immutable: true` (available since v1.19) blocks changes to `data`, and cannot be reverted: delete and recreate the ConfigMap instead. The page gives the reason: the kubelet stops watching immutable ConfigMaps, which lowers API server load. ✅[^cm] Lab: both a data patch and `immutable: false` were refused with `Forbidden: field is immutable when \`immutable\` is set`. ✅[^l13]

A ConfigMap holds at most 1 MiB. ✅[^cm]

## 4. LimitRange

### 4.1 What admission does

First the LimitRange admission controller applies the default request and limit to containers that set none; then it checks min, max and the limit/request ratio, and rejects violations with 403 Forbidden. It checks only at admission. With two LimitRanges in one namespace, which default applies is not deterministic. ✅[^lr]

### 4.2 Lab cases

| Pod's `resources` | Result | QoS | Source |
|---|---|---|---|
| none, namespace with the LimitRange | requests 100m/64Mi, limits 500m/256Mi; annotation `LimitRanger plugin set: cpu, memory request for container app; cpu, memory limit for container app` | Burstable | ✅[^l21] |
| none, namespace without a LimitRange | `{}` | BestEffort | ✅[^l21] |
| limits 200m/128Mi only | requests 200m/128Mi, copied from the limits; no LimitRanger annotation | Guaranteed | ✅[^l22] |
| limit cpu 2 | `Forbidden: maximum cpu usage per Container is 1, but limit is 2` | — | ✅[^l23] |
| request cpu 700m, no limit | `Invalid value: "700m": must be less than or equal to cpu limit of 500m` | — | ✅[^l24] |

Why the QoS changes: Guaranteed needs every container to have equal CPU and memory requests and limits; Burstable is anything with at least one request or limit that is not Guaranteed; BestEffort has none. ✅[^qos] A LimitRange whose defaults have request < limit turns every bare pod from BestEffort into Burstable. ✅[^l21] Under node pressure BestEffort pods are evicted first, then Burstable, then Guaranteed. ✅[^qos]

The limits-only row: Kubernetes copies a limit into the request when "no admission-time mechanism has applied a default request". ✅[^res] In the lab the LimitRange had a `defaultRequest` of 100m, yet the request became 200m, the copy. ✅[^l22] The copy is API defaulting, which runs before admission, so the LimitRanger found a request already set. In the upstream kubernetes v1.36.7 source (the version of the lab's k3s build): the Pod defaulter sets each missing request to its limit; the API server's create handler decodes the request body with a decoder that applies those defaults, and runs mutating admission, where the LimitRanger's `Admit` runs, only afterwards; and the LimitRanger adds a default request only for a resource that has none. ✅[^k8s-src] That fits the lab pod, which got no LimitRanger annotation. ✅[^l22] Not followed in the source: the step that hands the core API group's codec factory to the create handler, and the registration of the core v1 defaulters in its scheme. (Settled on 2026-12-04 from the kubernetes v1.36.7 source; this read "Analysis, ours: the copy is API defaulting, which runs before admission, so the LimitRanger found a request already set. ⚠️ unverified".)

The 700m row is the page's own example: a LimitRange does not check that its default limit is at least the pod's request, so the pod becomes invalid. ✅[^lr][^l24] Fix: set both request and limit in the pod. ✅[^lr]

## 5. ResourceQuota

### 5.1 What admission does

The quota tracks the namespace's usage. A create or update that would exceed `hard` is rejected with 403 Forbidden and a message naming the constraint. If a quota covers `cpu` or `memory`, every new pod must set requests or limits for it, or it may be rejected. Quota changes do not touch existing objects. ✅[^rq] Compute resources count pods in a non-terminal state; `pods` counts pods whose phase is not `Failed` or `Succeeded`. ✅[^rq]

### 5.2 Lab cases (quota: pods 3, requests.cpu 1, requests.memory 512Mi, limits.cpu 2, limits.memory 1Gi)

| Step | Result | Source |
|---|---|---|
| Pod without resources | `failed quota: team-quota: must specify limits.cpu for: app; limits.memory for: app; requests.cpu for: app; requests.memory for: app` | ✅[^l31] |
| p1, request 600m | created | ✅[^l32] |
| p2, request 600m | `exceeded quota: team-quota, requested: requests.cpu=600m, used: requests.cpu=600m, limited: requests.cpu=1` | ✅[^l32] |
| Deployment, 3 replicas of 100m | Deployment created, `2/3` ready; ReplicaSet events `FailedCreate … exceeded quota: team-quota, requested: pods=1, used: pods=3, limited: pods=3` | ✅[^l33] |

The Deployment row is the trap the page warns about: the Deployment object itself is accepted, and the page says to check the Deployment's status, for example with `kubectl describe`. ✅[^rq] In the lab the Deployment showed only the count, `2/3`, and the quota message appeared in the ReplicaSet's `FailedCreate` events; the lab did not run `kubectl describe deployment`. ✅[^l33] (Corrected on 2026-12-04: this said the shortfall "shows only in its ReplicaSet's events and status", but `kubectl get deploy` itself showed `2/3`.) A LimitRange in the same namespace avoids the "must specify" rejection by filling in defaults. ✅[^rq]

## 6. PID limits

### 6.1 Where the limit lives

The per-pod PID limit is a kubelet setting, `--pod-max-pids` or `podPidsLimit` in the kubelet config file; pods cannot set their own. Nodes can differ, so the same pod can get a different limit on another node. Node-level reservations use `pid=<n>` in `--system-reserved` and `--kube-reserved`. ✅[^pid]

The lab started k3s with `--kubelet-arg=pod-max-pids=128`; the kubelet's live config reported `"podPidsLimit":128`. ✅[^l00] Inside the container, `/sys/fs/cgroup/pids.max` reads `max`, because the limit sits on the **pod** cgroup one level up; on the node the pod cgroup `…/kubepods/besteffort/pod<uid>/pids.max` reads `128`. ✅[^l00][^l40]

### 6.2 Hitting the limit

| Case | What happened | Source |
|---|---|---|
| Loop starting `sleep 30 &` until fork fails | 124 started, then `sh: can't fork: Resource temporarily unavailable`; pod cgroup `pids.current=126`, `pids.events` `max 1` | ✅[^l40] |
| Classic fork bomb `b(){ b \| b & }; b` with a 200m CPU limit | after 20 s: `pids.max=128 pids.current=128`, `max 66` refused forks; node `Ready`, another pod's `kubectl exec` worked, all pods together held 283 PIDs against the kernel's `pid_max` of 4,194,304 | ✅[^l41] |
| `kubectl exec` into the full pod | fails: `runc init … unable to spawn stage-2: Resource temporarily unavailable` | ✅[^l40][^l42] |

This is the protection the page describes: one pod cannot exhaust the node's PIDs, though a per-pod limit does not protect the node agents themselves, and `pid.available` eviction is only a periodic signal, not a limit. ✅[^pid] What a workload does after a failed fork (crash, retry, fail its probes) decides whether the pod gets rescheduled; the page says it "may or may not lead to rescheduling". ✅[^pid] (Corrected on 2026-12-04: this said "restarted".)

### 6.3 Zombies keep their PIDs

When the loop's shell died, its 124 `sleep` children were re-parented to the container's PID 1, a plain `sleep` that never calls `wait`. 35 s after the 30 s sleeps started, so about 5 s after they ended, the pod still held 126 PIDs (corrected on 2026-12-04: this said "35 s after the sleeps ended"; `run.sh` waits 35 s after the loop that starts them), `cgroup.procs` listed only `sleep` and `pause`, and PID 1 had 124 children in state `Z` (zombie); `kubectl exec` still failed. ✅[^l42] A PID 1 that reaps children avoids this. In a re-run, the control pod repeated the result (124 children in state `Z`, 126 PIDs, `kubectl exec` failing) ✅[^k3c]; the same loop in a pod whose PID 1 was a busybox `sh` running `while true; do sleep 3600 & wait; done` left 3 PIDs (`pause`, that `sh` and its `sleep`) and no zombie 35 s later, `kubectl exec` worked, and the container did not restart. ✅[^k3r] That PID 1 waits on a long child so that it does not fork while the pod is full: a non-interactive `sh` exits when a fork fails, as the loop's shell did (`can't fork`, and the loop's last line never printed). ✅[^l40] (Settled on 2026-12-04 by the T-200 re-run for a shell that waits; this said, as unverified analysis, "a PID 1 that reaps children (an init such as `tini`, or a shell that waits) avoids this".) Not run: `tini` or another init, and a PID 1 that forks often. Analysis, ours: an init such as `tini` does the same job, and a zombie leak can exhaust a pod's PID limit with no CPU or memory use at all. ⚠️ unverified

## 7. Edge cases and pitfalls

| Case | What happens | Evidence |
|---|---|---|
| Config read from env vars | Changes need a pod restart (for example a rollout) | ✅[^cm][^l12] |
| `subPath` mount of a ConfigMap | Never updated | ✅[^cm][^l11] |
| App caches the file at start-up | Sees nothing new even though the file changed | ⚠️ unverified (analysis, ours) |
| LimitRange added to a busy namespace | Existing pods unchanged; only new pods get defaults | ✅[^lr] |
| Two LimitRanges in a namespace | Which default applies is not deterministic | ✅[^lr] |
| Pod request above the LimitRange's default limit | Pod invalid | ✅[^lr][^l24] |
| Quota on cpu/memory, no LimitRange, pod without values | Rejected | ✅[^rq][^l31] |
| Deployment over the quota | Accepted; fewer pods; `FailedCreate` events | ✅[^rq][^l33] |
| Reading `pids.max` inside the container | `max`: the limit is on the pod cgroup | ✅[^l00][^l40] |
| PID 1 that does not reap | Zombies hold PIDs until the pod is deleted | ✅[^l42] |
| PID 1 is a `sh` that waits on a long child | Orphans are reaped when they end; the pod is back to 3 PIDs and `kubectl exec` works | ✅[^k3r] |

## References
- [ConfigMaps](https://kubernetes.io/docs/concepts/configuration/configmap/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §3 update path and delay, env and `subPath` not updated, immutable, 1 MiB. [^cm]
- [Limit Ranges](https://kubernetes.io/docs/concepts/policy/limit-range/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §4.1 defaults then validation, 403, admission only, non-deterministic defaults, the 700m example. [^lr]
- [Resource Quotas](https://kubernetes.io/docs/concepts/policy/resource-quotas/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §5.1 tracking, 403, must specify, existing objects, Deployments, `pods` count. [^rq]
- [Process ID Limits And Reservations](https://kubernetes.io/docs/concepts/policy/pid-limiting/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §6 kubelet setting, node reservations, what it protects, eviction signal. [^pid]
- [Pod Quality of Service Classes](https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §4.2 QoS criteria and eviction order. [^qos]
- [Resource Management for Pods and Containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §4.2 a limit is copied into a missing request. [^res]
- [kubernetes `pkg/apis/core/v1/defaults.go` at v1.36.7](https://github.com/kubernetes/kubernetes/blob/v1.36.7/pkg/apis/core/v1/defaults.go), with the apiserver `handlers/create.go`, apimachinery `codec_factory.go` and `versioning.go`, and `plugin/pkg/admission/limitranger/admission.go` at the same tag — Kubernetes project, 2026. Backs: §4.2 `SetDefaults_Pod` copies limits into missing requests; the create handler decodes (and defaults) before mutating admission; LimitRanger fills only missing requests. Excerpt read 2026-12-04: `research/_audit/t201-sources-2026-12-04/cloud/kubernetes-v1.36.7-pod-defaulting-before-admission.txt`. [^k8s-src]
- [Lab README](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/README.md) — `research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/`: manifests, `run.sh`, `sources.md`, run history; `rancher/k3s:v1.36.7-k3s1@sha256:554a006738a9a290295ac4bcd3c14ec850e75da3bec7b112da4131d5f9ab202f`, 2026-12-04.
- [Lab README, run history](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/README.md#run-history) — the first ConfigMap run's 74 s, output overwritten. [^readme]
- [out/00-smoke.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/00-smoke.txt) — versions, kubelet settings. [^l00]
- [out/10-configmap-before.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/10-configmap-before.txt) — three consumers before the change. [^l10]
- [out/11-configmap-update.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/11-configmap-update.txt) — the change, polled. [^l11]
- [out/12-configmap-new-pod.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/12-configmap-new-pod.txt) — recreated pod. [^l12]
- [out/13-configmap-immutable.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/13-configmap-immutable.txt) — immutable ConfigMap. [^l13]
- [out/21-lr-defaults-qos.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/21-lr-defaults-qos.txt) — defaults and QoS. [^l21]
- [out/22-lr-limits-only.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/22-lr-limits-only.txt) — limits only. [^l22]
- [out/23-lr-over-max.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/23-lr-over-max.txt) — over max. [^l23]
- [out/24-lr-request-over-default-limit.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/24-lr-request-over-default-limit.txt) — request above the default limit. [^l24]
- [out/31-rq-no-resources.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/31-rq-no-resources.txt) — must specify. [^l31]
- [out/32-rq-p1-p2.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/32-rq-p1-p2.txt) — exceeded quota. [^l32]
- [out/33-rq-deployment.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/33-rq-deployment.txt) — Deployment under quota. [^l33]
- [out/40-pid-loop.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/40-pid-loop.txt) — fork loop. [^l40]
- [out/41-pid-forkbomb.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/41-pid-forkbomb.txt) — fork bomb. [^l41]
- [out/42-pid-zombies.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/out/42-pid-zombies.txt) — zombies. [^l42]
- [T-200 re-run README](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/README.md) — `research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/`: K2 and K3, same k3s image digest and kubelet settings, the K2 table and the machine state, 2026-12-04. The five K2 runs: first `bonjour` in [run 1](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/20-k2-run1.txt) line 83 (`t+69.3s`), [run 2](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/20-k2-run2.txt) line 82 (`t+68.0s`), [run 3](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/20-k2-run3.txt) line 95 (`t+83.8s`), [run 4](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/20-k2-run4.txt) line 92 (`t+80.0s`), [run 5](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/20-k2-run5.txt) line 98 (`t+87.5s`); only `t200-l10-k3s` running in [out/19-k2-machine-state-before.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/19-k2-machine-state-before.txt) line 3. [^k2]
- [t200-rerun/out/30-k3-control-sleep-pid1.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/30-k3-control-sleep-pid1.txt) — control: 126 PIDs at line 9, `124 Z` at line 16, `kubectl exec` error at line 19. [^k3c]
- [t200-rerun/out/31-k3-reaper-pid1.txt](../../../research/kubernetes/configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/out/31-k3-reaper-pid1.txt) — waiting `sh` as PID 1: `pids.current=3` at line 9, PID 1 at line 15, `1 S` and no `Z` at line 17, `exec-into-the-pod` at line 20, `restartCount=0` at line 23. [^k3r]

## Related
- [ConfigMaps, quotas, LimitRanges and PID limits](configmaps-quotas-and-limitranges.md): the reference doc distilled from this dive.
- `kubernetes/volumes-secrets-and-projected.md`: the `..data` symlink scheme in detail, for Secrets and projected volumes.
- `kubernetes/memory-limits-and-oom-kill.md`, `kubernetes/cpu-limits-and-throttling.md`: what requests and limits do at run time.
