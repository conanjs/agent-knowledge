# Lab: ConfigMap updates, LimitRange, ResourceQuota and PID limits (T-137)

Run on 2026-12-04 (local, UTC+7; 2026-12-03 21:20 to 21:32 UTC) on Windows 11 Pro with Docker Desktop (Linux engine 29.9.2, linux/amd64, WSL2 kernel 6.18.58.1-microsoft-standard-WSL2), host `kubectl` v1.36.1.

## Cluster

One privileged container, shared with the T-136 and T-135 labs:

```sh
MSYS_NO_PATHCONV=1 docker run -d --name d1-k3s --privileged --tmpfs /run --tmpfs /var/run \
  -p 127.0.0.1:16443:6443 rancher/k3s:v1.36.7-k3s1 server \
  --disable traefik --disable metrics-server --disable servicelb --disable local-storage \
  --tls-san 127.0.0.1 --kubelet-arg=pod-max-pids=128
MSYS_NO_PATHCONV=1 docker cp d1-k3s:/etc/rancher/k3s/k3s.yaml cache/kubeconfig   # git-ignored
sed -i 's#https://127.0.0.1:6443#https://127.0.0.1:16443#' cache/kubeconfig
```

Kubernetes `v1.36.7+k3s1`, containerd `2.3.7-k3s1.36`, kubelet `podPidsLimit: 128`, `syncFrequency: 1m0s`, `configMapAndSecretChangeDetectionStrategy: Watch`, `cgroupDriver: cgroupfs` (`out/00-smoke.txt`). The node was `Ready` about 1 minute after `docker run`.

## Downloads

| Name | Version | Size | Note |
|---|---|---|---|
| `rancher/k3s` | `v1.36.7-k3s1`, digest `sha256:554a006738a9a290295ac4bcd3c14ec850e75da3bec7b112da4131d5f9ab202f` | 358,847,996 bytes (`docker image inspect … .Size`) | Pulled from Docker Hub on 2026-12-04; kept after the labs. |
| `rancher/mirrored-coredns-coredns`, `rancher/mirrored-pause` | 1.15.0 and 3.10.2 | 24.9 MB and 321 kB (`crictl images`) | Pulled by k3s itself at start-up, inside `d1-k3s`; gone with the container. |

No other download. The pod image `d1-busybox:lab` is built locally (`image/Dockerfile`): the static `/bin/busybox` copied out of the k3s image into an empty (`scratch`) image, 1,330,594 bytes, then imported into k3s with `docker save d1-busybox:lab | docker exec -i d1-k3s ctr -n k8s.io images import -`. The image has no `/tmp`, so the PID case keeps its counter in `/dev/shm`.

## Files

- `manifests/`: namespaces; ConfigMap `app-config` (`10`) and the pod `cm-reader` that reads it as an env var, a volume and a `subPath` file (`12`); an immutable ConfigMap (`11`); a LimitRange and five pods (`20` to `25`); a ResourceQuota, three pods and a Deployment (`30` to `34`); the PID test pod and a fork-bomb pod (`40`, `41`).
- `run.sh`: `bash run.sh smoke`, then `bash run.sh all` (ConfigMap, LimitRange, quota and PID sections), `bash run.sh cm` (ConfigMap section alone), `bash run.sh zombies` (PID loop again, then a look at the processes). One file per case in `out/`, each with the commands and their full output.
- `sources.md`: the pages read, with what each backs.

## Run history

1. `bash run.sh smoke`, then `bash run.sh all` (about 3 minutes).
2. In that first run, `manifests/10-configmap.yaml` held the ConfigMap and the pod, so re-applying it to recreate the pod also reset the ConfigMap to `hello`. The pod moved to `12-configmap-pod.yaml` and `bash run.sh cm` re-ran the ConfigMap section: `out/10` to `out/13` are from that second run. (The first run's mounted file changed 74 s after the patch; that output was overwritten.)
3. `out/40-pid-loop.txt` showed that the pod still could not start a process 35 s after its `sleep 30` children should have ended. `bash run.sh zombies` repeated the loop and counted the processes on the node: `out/42-pid-zombies.txt`.

## Outputs (`out/`)

| File | Case | Result |
|---|---|---|
| `00-smoke.txt` | versions, kubelet settings, one pod | see Cluster; inside the container `pids.max` reads `max` |
| `10-configmap-before.txt` | env, mounted file, `subPath` file | all `hello`; the mount holds `..data -> ..2026_12_03_…` and `greeting -> ..data/greeting` |
| `11-configmap-update.txt` | patch to `bonjour`, poll every 5 s | file still `hello` until `t+89s file=bonjour`; env `hello`, `subPath` `hello`; `..data` now points at a new timestamped folder |
| `12-configmap-new-pod.txt` | delete and recreate the pod | env, file and `subPath` all `bonjour` |
| `13-configmap-immutable.txt` | patch an `immutable: true` ConfigMap | `data: Forbidden: field is immutable when \`immutable\` is set`; setting `immutable: false` is refused the same way |
| `20-limitrange.txt` | LimitRange | default request 100m/64Mi, default limit 500m/256Mi, max 1 CPU/512Mi |
| `21-lr-defaults-qos.txt` | pod with no resources, with and without the LimitRange | `lr`: requests 100m/64Mi, limits 500m/256Mi, `Burstable`, annotation `LimitRanger plugin set: cpu, memory request …; cpu, memory limit …`; `nolr`: `{}`, `BestEffort` |
| `22-lr-limits-only.txt` | limits 200m/128Mi only | requests copied from limits (200m/128Mi), not the LimitRange's 100m/64Mi; `Guaranteed`; no LimitRanger annotation |
| `23-lr-over-max.txt` | limit cpu 2 | `Forbidden: maximum cpu usage per Container is 1, but limit is 2` |
| `24-lr-request-over-default-limit.txt` | request 700m, no limit | `Invalid value: "700m": must be less than or equal to cpu limit of 500m` |
| `30-quota.txt` | ResourceQuota | hard: pods 3, requests.cpu 1, requests.memory 512Mi, limits.cpu 2, limits.memory 1Gi |
| `31-rq-no-resources.txt` | pod without resources | `Forbidden: failed quota: team-quota: must specify limits.cpu … requests.memory for: app` |
| `32-rq-p1-p2.txt` | 600m, then 600m again | p1 created; p2 `exceeded quota: team-quota, requested: requests.cpu=600m, used: requests.cpu=600m, limited: requests.cpu=1` |
| `33-rq-deployment.txt` | Deployment, 3 replicas | Deployment `2/3`; ReplicaSet events `FailedCreate … exceeded quota: team-quota, requested: pods=1, used: pods=3, limited: pods=3` |
| `40-pid-loop.txt` | `sleep 30 &` until fork fails | 124 started, then `sh: can't fork: Resource temporarily unavailable`; pod cgroup `pids.max=128 pids.current=126`, `pids.events` `max 1`; 35 s later `kubectl exec` fails: `runc init … unable to spawn stage-2: Resource temporarily unavailable` |
| `41-pid-forkbomb.txt` | `b(){ b \| b & }; b` | pod cgroup `pids.max=128 pids.current=128`, `max 66` after 20 s; node `Ready`; another pod runs commands; node `pid_max` 4194304, all pods together 283 PIDs |
| `42-pid-zombies.txt` | the loop again, 35 s later | `pids.current=126`; the container's PID 1 (`sleep`) has 124 children in state `Z` (zombie); `kubectl exec` still fails |

Not committed: `cache/` (kubeconfig, fetched pages).
