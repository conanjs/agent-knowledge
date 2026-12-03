# Sources (retrieved 2026-12-04)

Fetched with `curl` (HTTP 200 each); the pages stay in the git-ignored `cache/src/`.

| Page | Backs |
|---|---|
| https://kubernetes.io/docs/concepts/configuration/configmap/ | Mounted ConfigMaps are updated automatically, after up to the kubelet sync period plus the cache propagation delay (watch by default, TTL, or none); env vars are not updated and need a pod restart; `subPath` mounts get no updates; `immutable: true` (since v1.19) cannot be reverted; 1 MiB size limit. |
| https://kubernetes.io/docs/concepts/policy/limit-range/ | What a LimitRange constrains; admission applies defaults, then checks min, max and ratio, 403 on violation; only at admission, existing pods unchanged; several LimitRanges make the default non-deterministic; defaults are not checked for consistency (the 700m request vs 500m default limit example). |
| https://kubernetes.io/docs/concepts/policy/resource-quotas/ | Quota tracks usage per namespace; 403 Forbidden on violation; with a cpu or memory quota every new pod must set requests or limits for it; quota changes do not affect existing objects; a Deployment is created but may not get all its pods; the compute and object-count resources; `pods` counts non-terminal pods. |
| https://kubernetes.io/docs/concepts/policy/pid-limiting/ | Per-pod PID limit set on the kubelet (`--pod-max-pids` or `podPidsLimit`), not in the pod spec; node reservations with `pid=` in `--system-reserved` and `--kube-reserved`; protects other pods from fork bombs but not the node agents; `pid.available` eviction does not enforce a limit; a workload hitting the limit fails to get new PIDs. |
| https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/ | Guaranteed, Burstable and BestEffort criteria; eviction order under node pressure. |
| https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/ | A limit without a request, when no admission-time mechanism set a default request, is copied into the request. |
