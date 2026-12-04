# T-200 L10 re-run: ConfigMap update delays (K2) and a reaping PID 1 (K3)

**What.** Two cases of the original lab (`../`, T-137) run again on the same k3s image: case 11 (a ConfigMap patch, then poll the mounted file) five times, and case 42 (fill the pod's PID limit with `sleep 30 &`, look again 35 s later) once as it was and once with a PID 1 that reaps. This folder also starts the cluster that K1 (`../../custom-resources-operators-webhooks-2026-12-04/t200-rerun/`) used.

**Why.** T-200 (agent-knowledge), two claims in `knowledge/kubernetes/configuration/configmaps-quotas-and-limitranges-deep-dive.md`:
- §3.2 (K2): "So "about a minute" is a typical wait, not a bound to rely on", marked unverified because the lab had two runs (89 s, and 74 s in an overwritten first run).
- §6.3 (K3): "a PID 1 that reaps children (an init such as `tini`, or a shell that waits) avoids this", marked unverified.

**When and where.** 2026-12-04, 07:29 to 07:47 UTC (14:29 to 14:47 local, UTC+7). Windows 11 Pro, Docker Desktop, Docker Engine 29.9.2, 12 CPUs and 15.51 GiB for the engine, WSL 2 kernel 6.18.58.1-microsoft-standard-WSL2, host `kubectl` v1.36.1.

## Versions and images

| Item | Value | Where recorded |
|---|---|---|
| k3s image | local `rancher/k3s:v1.36.7-k3s1`, `sha256:554a006738a9a290295ac4bcd3c14ec850e75da3bec7b112da4131d5f9ab202f`, 358,847,996 bytes: the digest the original lab recorded | `out/01-prep-images.txt` line 3 |
| Kubernetes | `v1.36.7+k3s1`, containerd `2.3.7-k3s1.36`; kubelet `podPidsLimit: 128`, `syncFrequency: 1m0s`, `configMapAndSecretChangeDetectionStrategy: Watch`, `cgroupDriver: cgroupfs`, as in the original | `out/00-smoke.txt` lines 3–16 |
| Pod image | `t200-l10-busybox:lab`, built from the original `../image/Dockerfile` unchanged (the static `/bin/busybox` of the k3s image in a `scratch` image), image ID `sha256:8a3d0fa1…`, config `sha256:96b5de70…`, 1,330,594 bytes. The old cluster's store, which held `d1-busybox:lab`, lists an image with the same ID `96b5de70…` (an image ID is the digest of the image config, which names the layer digests), so the rebuild matches the old image | `out/01-prep-images.txt` lines 38, 49, 69, 79 |
| Pause and CoreDNS | `rancher/mirrored-pause:3.10.2` (`sha256:f548e0e8…`) and `rancher/mirrored-coredns-coredns:1.15.0` (`sha256:0a9d8c8d…`), the versions of the original. **Pulled from Docker Hub by the cluster**, see Downloads | `out/03-image-import-failure.txt` |

## Downloads

The brief allowed none. The plan was to import every image locally:
- `prep-images.sh` exported the pause and CoreDNS images from the original cluster's data volume (`c1b55c33…`, `/var/lib/rancher/k3s` of the old `d1-k3s` container, mounted read-only) with `ctr images export` into `cache/images/`;
- `run.sh up` mounted that folder as k3s's air-gap image folder.

Both exported tar files were truncated (`tar: Unexpected EOF in archive`), so k3s's import of them failed with `short read`. The busybox tar imported. With no pause image, containerd pulled it from Docker Hub when it started the first pod sandbox; the CoreDNS Deployment then pulled CoreDNS (`out/03-image-import-failure.txt`; `out/00-smoke.txt`, the `Pulling`/`Pulled` events at the end):

| Image | containerd `bytes read` | Digest pulled |
|---|---|---|
| `docker.io/rancher/mirrored-pause:3.10.2` | 331,827 | `sha256:f548e0e8e3dc1896ca956272154dde3314e8cc4fde0a57577ee9fa1c63f5baf4`, image ID `4a83b15d…`, the same as in the old store |
| `docker.io/rancher/mirrored-coredns-coredns:1.15.0` | 24,874,896 | `sha256:0a9d8c8ddf34347eb59aad9a8784f0710de88d6d112726d11d271f9bc6daca26`, image ID `881cbdac…`, the same as in the old store |

Why the exports were short is not known (unconfirmed: the tar files were written through the Windows bind mount by a container started with `--rm`). Nothing else was downloaded. `pnpm install --frozen-lockfile --offline` reported `downloaded 0`.

## Run-time estimate (written before the run)

- Image preparation (`prep-images.sh`): under 1 min.
- Cluster start (`run.sh up`) and smoke: about 2 min (the original node was `Ready` about 1 min after `docker run`).
- K1: about 1 min.
- K2: 5 runs, each a fresh pod (about 10 s) plus up to 180 s of polling; the original run took 89 s, so about 8 to 10 min.
- K3: two pods, each about 50 s, so about 2 min.
- Total: about 15 min of run time. (Actual: 07:29 to 07:47 UTC, 18 min, writing included.)

## Commands

From this folder, in Git Bash:

```sh
bash prep-images.sh > out/01-prep-images.txt 2>&1
bash run.sh up > out/02-up.txt 2>&1     # t200-l10-k3s on 127.0.0.1:26443, same server flags as the original d1-k3s
bash run.sh smoke                       # out/00-smoke.txt
# K1: bash ../../custom-resources-operators-webhooks-2026-12-04/t200-rerun/run.sh smoke; ... run.sh k1
bash run.sh state 19-k2-machine-state-before.txt
for i in 1 2 3 4 5; do bash run.sh k2 $i; done
bash run.sh state 29-k2-machine-state-after.txt
bash run.sh k3
bash run.sh down                        # out/40-teardown.txt
```

## K2: five ConfigMap updates (timing; this lab ran alone)

Method: the original case 11, with two changes. Each run starts with a fresh ConfigMap (`greeting: hello`) and a fresh pod `cm-reader` (the original `12-configmap-pod.yaml`, image renamed). The poll interval is 1 s instead of 5 s; with the `kubectl exec` time, one poll took about 1.2 s. `t+` counts from the moment `kubectl patch` returned, on the host clock. The node clock was within 0.04 s of the host clock (node reading minus the mean of the two host readings around it) in every run (line 16 of each file). The name of the new `..data` folder is the kubelet's write time in UTC, whole seconds.

Machine state: `docker ps -a` listed only `t200-l10-k3s` before and after. Before: container CPU 6.40 %, node load average `0.04 0.08 0.03`, Windows CPU load 7 % (`out/19-k2-machine-state-before.txt`). After: 5.62 %, `0.20 0.14 0.06`, 6 % (`out/29-k2-machine-state-after.txt`).

| Run | File | Pod started (UTC) | Patch returned (UTC) | Last `hello` | First `bonjour` | New `..data` folder | Folder time − patch | Folder time − pod start |
|---|---|---|---|---|---|---|---|---|
| 1 | `out/20-k2-run1.txt` | 07:37:18 (line 13) | 07:37:19.68 (line 22) | `t+68.1s` (line 82) | `t+69.3s` (line 83) | `..2026_12_04_07_38_28…` (line 92) | about 68 s | 70 s |
| 2 | `out/20-k2-run2.txt` | 07:38:32 | 07:38:33.44 | `t+66.8s` (line 81) | `t+68.0s` (line 82) | `..2026_12_04_07_39_40…` (line 91) | about 67 s | 68 s |
| 3 | `out/20-k2-run3.txt` | 07:39:45 | 07:39:46.54 | `t+82.6s` (line 94) | `t+83.8s` (line 95) | `..2026_12_04_07_41_09…` (line 104) | about 82 s | 84 s |
| 4 | `out/20-k2-run4.txt` | 07:41:13 | 07:41:14.70 | `t+78.8s` (line 91) | `t+80.0s` (line 92) | `..2026_12_04_07_42_34…` (line 101) | about 79 s | 81 s |
| 5 | `out/20-k2-run5.txt` | 07:42:38 | 07:42:39.85 | `t+86.2s` (line 97) | `t+87.5s` (line 98) | `..2026_12_04_07_44_06…` (line 107) | about 86 s | 88 s |

**The five values (first `bonjour`): 69.3, 68.0, 83.8, 80.0 and 87.5 s.** Lowest 68.0 s, highest 87.5 s, a spread of 19.5 s; every value is above the 60 s `syncFrequency`. In every run the env var and the `subPath` file still read `hello` after the file changed (the last command of each file). These are five runs on one idle machine, each on a pod about 1 s old at the patch; they are not a general rule.

## K3: case 42 with a PID 1 that reaps

| File | PID 1 | `sleep 30` started | 35 s later: `pids.current` / 128 | Children of PID 1 | `kubectl exec` | Restarts |
|---|---|---|---|---|---|---|
| `out/30-k3-control-sleep-pid1.txt` (control, the original pod) | `sleep 100000` (line 14) | 124 (line 3) | 126 (line 9) | `124 Z` (line 16) | fails: `unable to spawn stage-2: Resource temporarily unavailable` (line 19) | 0 (line 22) |
| `out/31-k3-reaper-pid1.txt` | `sh -c while true; do sleep 3600 & wait; done` (line 15) | 123 (line 3) | 3: `pause`, `sh`, `sleep` (lines 9–13) | `1 S`, the `sleep 3600` (line 17); no `Z` | works: `exec-into-the-pod` (line 20) | 0 (line 23) |

The control repeats the original result. With the waiting shell as PID 1, the orphaned `sleep`s were reaped once they ended: the pod went back to 3 PIDs and `kubectl exec` worked. Why the PID 1 waits on a 3600 s child rather than a short one: a non-interactive `sh` exits when a fork fails (the original `out/40-pid-loop.txt` lines 4–5: `can't fork`, and no `loop-ended` line), so a PID 1 that forks while the pod is full could die; this one does not need to fork during the test. Not tested: `tini` or another init, a PID 1 that forks often, and the CPU or memory use of zombies.

## Files

| File | What |
|---|---|
| `prep-images.sh` | the image preparation above |
| `run.sh` | `up`, `smoke`, `state`, `k2 <n>`, `k3`, `down`; one file per case in `out/`, each with the commands and their full output |
| `manifests/00-namespaces.yaml`, `10-configmap.yaml`, `12-configmap-pod.yaml`, `40-pid-pidtest.yaml` | copies of the original manifests, image `d1-busybox:lab` renamed to `t200-l10-busybox:lab` |
| `manifests/43-pid-reaper.yaml` | the K3 pod with the waiting `sh` as PID 1 |
| `out/00-smoke.txt` | versions, kubelet settings, `crictl images`, one pod, the pull events |
| `out/01-prep-images.txt` | image digest check, the busybox build, the export from the old volume, tar sizes and SHA-256 |
| `out/02-up.txt` | `docker run` and the node `Ready` |
| `out/03-image-import-failure.txt` | why pause and CoreDNS were pulled: the import errors, the containerd pull lines, `tar tvf` of the tar files |
| `out/19-k2-machine-state-before.txt`, `out/29-k2-machine-state-after.txt` | machine state around K2 |
| `out/20-k2-run1.txt` … `out/20-k2-run5.txt` | K2 runs |
| `out/30-k3-control-sleep-pid1.txt`, `out/31-k3-reaper-pid1.txt` | K3 |
| `out/40-teardown.txt` | the container's volumes, its removal, `docker ps -a` empty |
| `out/superseded/19-k2-machine-state-before-script-bug/` | the first machine-state capture: `run.sh`'s helpers set a global `f`, so the commands wrote to `out/out/…` and the file holds only the `docker ps` line (which already listed only `t200-l10-k3s`). Fixed by making the helper variables `local`; replaced by `out/19-…` |

Not committed: `cache/` (kubeconfig; `images/` with the three tar files, 25 MB, two of them truncated; `k2-driver.log`, the `done` lines of the five K2 runs). The cluster container `t200-l10-k3s` was removed; its four anonymous volumes (`017fd638…` for `/var/lib/rancher/k3s`, `63c3fc3f…`, `1c0212a7…`, `7730995…`) and the images `t200-l10-busybox:lab` and `rancher/k3s:v1.36.7-k3s1` were kept.
