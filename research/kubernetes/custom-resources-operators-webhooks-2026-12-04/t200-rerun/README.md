# T-200 L10 K1: a ValidatingAdmissionPolicy and a failing webhook on one create

**What.** One create matched by two validating rules at once: a ValidatingAdmissionPolicy (VAP) that denies, and a validating webhook with `failurePolicy: Fail` whose Service does not exist. Which message comes back, and is the webhook called at all?

**Why.** T-200 (agent-knowledge): `knowledge/kubernetes/architecture/custom-resources-operators-and-webhooks-deep-dive.md` §1 said "The order of steps 2 and 3 is ⚠️ unverified (analysis, ours: the lab never had both rules match one request)". The original lab (`../`, T-136) ran the VAP case (`out/30-vap.txt`) and the webhook cases (`out/4*.txt`) separately.

**When and where.** 2026-12-04, 07:35 UTC (14:35 local, UTC+7), Windows 11 Pro, Docker Desktop (engine 29.9.2, WSL 2 kernel 6.18.58.1-microsoft-standard-WSL2), host `kubectl` v1.36.1. Cluster: the `t200-l10-k3s` container that `../../configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/run.sh up` starts, from the local `rancher/k3s:v1.36.7-k3s1` image, `sha256:554a006738a9a290295ac4bcd3c14ec850e75da3bec7b112da4131d5f9ab202f` (the same digest as the original lab), Kubernetes `v1.36.7+k3s1`. Its README covers the cluster, the images and the downloads.

**How.** No operator, no webhook server and no Go build (the original lab's Go modules, Docker volume `d1-gomod`, no longer exist and were not needed). The webhook registration (`manifests/50-webhook-missing-service.yaml`) is the original `41-webhook-config.template.yaml` with Widgets only, no `caBundle`, and the Service name `widget-webhook-missing`, which does not exist in `ext-system`. The VAP and its binding (`manifests/30-vap.yaml`), the CRD, the namespaces and the size-7 Widget are copies of the original manifests. `run.sh` also reads the API server's admission counters from `/metrics` before and after each create.

```sh
bash ../../configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/run.sh up   # once, for the cluster
bash run.sh smoke    # namespaces and the CRD
bash run.sh k1       # cases 10 to 14, under 1 minute
```

## Results

| File | Case | VAP matches | Webhook matches | Result |
|---|---|---|---|---|
| `out/10-k1-both-match.txt` | VAP registered first, then the webhook; create `seven` (size 7) in `demo` | yes | yes | `The widgets "seven" is invalid: : ValidatingAdmissionPolicy 'widget-size-not-7' with binding 'widget-size-not-7' denied request: size 7 is not allowed by policy`, exit 1 (`apply` line 16, `create` line 23). `/metrics` after the create: `apiserver_validating_admission_policy_check_total{enforcement_action="deny",…} 1` and no `apiserver_admission_webhook_*` series at all (lines 18–20): the webhook was not called |
| `out/11-k1-webhook-only.txt` | create `three` (size 3) in `demo` | no | yes | `Internal error occurred: failed calling webhook "widgets.lab.example.com": failed to call webhook: Post "https://widget-webhook-missing.ext-system.svc:443/validate?timeout=5s": service "widget-webhook-missing" not found` (line 3); now `apiserver_admission_webhook_rejection_count{error_type="calling_webhook_error",…,rejection_code="503",…} 1` (line 7) |
| `out/12-k1-vap-only.txt` | create `seven` in `other` (no `webhook-demo` label) | yes | no | the same VAP message (line 3); webhook counters unchanged at 1 |
| `out/13-k1-reverse-order.txt` | delete both; register the webhook first, then the VAP; create `seven` in `demo` | yes | yes | the same VAP message (line 19): registration order made no difference |
| `out/14-k1-vap-warn.txt` | binding switched to `validationActions: [Warn]`; create `seven` in `demo` | yes, warns only | yes | `Warning: Validation failed for ValidatingAdmissionPolicy 'widget-size-not-7' …`, then the webhook error `service "widget-webhook-missing" not found` (lines 6–7); nothing created |

**Answer for this version and setup:** when a denying VAP and a failing `Fail` webhook match the same create, the VAP's message comes back and the API server does not call the webhook. When the VAP only warns, the request goes on to the webhook, which then fails it. This was observed on Kubernetes v1.36.7+k3s1 with k3s's default admission plugins; it does not show the order for a mutating webhook, nor for a webhook that is reachable.

## Files

| File | What |
|---|---|
| `run.sh` | `smoke` and `k1`; one file per case in `out/`, each with the commands and their full output |
| `manifests/00-namespaces.yaml`, `10-crd.yaml`, `30-vap.yaml`, `31-widget-seven.yaml` | copies of the original lab's manifests |
| `manifests/50-webhook-missing-service.yaml` | the webhook registration pointing at a missing Service |
| `manifests/51-widget-three.yaml`, `52-widget-seven-other.yaml` | the two counter-cases (webhook only, VAP only) |
| `out/00-smoke.txt` | CRD `Established`; `kubectl get svc -n ext-system`: no Service |
| `out/10-…` to `out/14-…` | the cases above |

Not committed: nothing; this re-run writes no cache.
