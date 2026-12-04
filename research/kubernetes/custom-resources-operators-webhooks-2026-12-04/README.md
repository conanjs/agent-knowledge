# Lab: custom resources, an operator, a ValidatingAdmissionPolicy and a webhook (T-136)

Run on 2026-12-04 (local, UTC+7; 2026-12-03 21:35 to 21:38 UTC) on Windows 11 Pro with Docker Desktop (Linux engine 29.9.2, linux/amd64), host `kubectl` v1.36.1, against the `d1-k3s` cluster described in `../configmaps-quotas-and-limitranges-2026-12-04/README.md` (`rancher/k3s:v1.36.7-k3s1@sha256:554a006738a9a290295ac4bcd3c14ec850e75da3bec7b112da4131d5f9ab202f`, Kubernetes v1.36.7+k3s1). The kubeconfig is a copy in `cache/kubeconfig` (git-ignored).

## Downloads

| Name | Version | Size | Note |
|---|---|---|---|
| Go modules from proxy.golang.org | `k8s.io/client-go v0.36.7`, `k8s.io/api v0.36.7`, `k8s.io/apimachinery v0.36.7` and their dependencies (`go.mod`, `go.sum`) | 30,742,968 bytes added to `/go/pkg/mod/cache/download` (53,040,367 after, 22,297,399 before, from the T-134 lab); the client-go zip alone 4,353,281 bytes | Docker volume `d1-gomod`, removed at the end of the session. Built in the local `golang:1.27.4` image (go1.27.4). |

No image was pulled. `d1-ext:lab` is built locally `FROM scratch` with the two static binaries (73,284,021 bytes) and imported into k3s.

## Files

- `cmd/gencert/main.go`: writes a throwaway CA and a serving certificate for `widget-webhook.ext-system.svc` into `cache/certs/` (git-ignored; the key never leaves `cache/`).
- `cmd/webhook/main.go`: a validating webhook with only the Go standard library: denies a `Widget` whose `spec.color` is `blue` and `spec.size` is above 5, allows everything else, logs each request.
- `cmd/controller/main.go`: a minimal operator with client-go's dynamic informer (resync 10 s): for each `Widget` in namespace `demo` it keeps a ConfigMap `widget-<name>` with an owner reference to the Widget, and writes `status.phase`, `status.configMap` and `status.observedGeneration` through the status subresource.
- `Dockerfile`: `FROM scratch` plus the two binaries.
- `manifests/`: namespaces (`demo` labelled `webhook-demo=on`, `other`, `ext-system`); the CRD `widgets.lab.example.com` with an OpenAPI schema (size 1 to 10, color `red` or `blue`) and `subresources.status`; Widgets; controller RBAC and Deployment; a ValidatingAdmissionPolicy and its binding; the webhook Deployment, Service and `ValidatingWebhookConfiguration` template (`CA_BUNDLE` filled in by `run.sh`).
- `run.sh`: `bash run.sh smoke`, then `bash run.sh all`; one file per case in `out/`.
- `sources.md`: the pages read, with what each backs.

## Commands

From this folder, in Git Bash:

```sh
# build (module download on the first run), certificates, image
MSYS_NO_PATHCONV=1 docker run --rm -v d1-gomod:/go/pkg/mod -v "$(cygpath -w "$PWD"):/lab" -w /lab -e CGO_ENABLED=0 golang:1.27.4 \
  sh -c 'go mod init example.com/t136lab; go get k8s.io/client-go@v0.36.7 k8s.io/api@v0.36.7 k8s.io/apimachinery@v0.36.7 && go mod tidy && mkdir -p cache/bin cache/certs && go build -o cache/bin/ ./cmd/... && go run ./cmd/gencert cache/certs'
docker build -t d1-ext:lab .
docker save d1-ext:lab | docker exec -i d1-k3s ctr -n k8s.io images import -
bash run.sh smoke
bash run.sh all      # about 1 minute
```

## Outputs (`out/`)

| File | Case | Result |
|---|---|---|
| `00-smoke.txt` | CRD applied | `Established`; `widgets  wd  lab.example.com/v1  true  Widget` |
| `10-crd-valid.txt` | valid Widget, no controller | created; status empty; generation 1 |
| `11-crd-invalid.txt` | size 20, color green | `spec.color: Unsupported value: "green": supported values: "red", "blue"` and `spec.size … should be less than or equal to 10` |
| `12-status-subresource.txt` | status patch via the main resource, then via `--subresource=status` | first `patched (no change)`, phase stays empty; second sets `Hacked`; generation stays 1 |
| `20-controller-start.txt` | controller deployed | `Ready`, `widget-w1`, observedGeneration 1; ConfigMap `{"color":"red","size":"3"}` owned by `Widget/w1`, `controller=true` |
| `21-controller-update.txt` | size 3 → 5 | generation 2, observedGeneration 2, ConfigMap size 5 |
| `22-controller-drift.txt` | delete the ConfigMap | recreated (log: `created configmap widget-w1` 5 s after the update) |
| `23-controller-gc.txt` | delete the Widget | its ConfigMap is gone; the full controller log |
| `30-vap.txt` | ValidatingAdmissionPolicy `object.spec.size != 7` | `ValidatingAdmissionPolicy 'widget-size-not-7' with binding 'widget-size-not-7' denied request: size 7 is not allowed by policy` |
| `40-webhook-deploy.txt` | webhook up | `Fail {"matchLabels":{"webhook-demo":"on"}}` |
| `41-webhook-deny.txt` | blue 8, blue 3 | `admission webhook "widgets.lab.example.com" denied the request: blue widgets are limited to size 5`; blue 3 created; webhook log also shows the controller's ConfigMap create |
| `42-webhook-down-fail.txt` | webhook scaled to 0, `failurePolicy: Fail` | Widget create, Widget patch and ConfigMap create in `demo` all fail: `failed calling webhook … no endpoints available for service "widget-webhook"`; ConfigMap create in `other` succeeds |
| `43-webhook-down-ignore.txt` | same outage, `failurePolicy: Ignore` | creates pass, including `blue8`, which the webhook would deny |
| `44-webhook-restore.txt` | `Fail` again, webhook back | blue 9 denied again |

Not committed: `cache/` (kubeconfig, certificates and key, binaries, fetched pages, `run-all.log`).
