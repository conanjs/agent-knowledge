---
schema: deep-dive/v1
topic: kubernetes/architecture
status: draft
applies-to: ["Kubernetes v1.36.7+k3s1 (rancher/k3s:v1.36.7-k3s1) on Docker Desktop 29.9.2", "client-go v0.36.7, Go 1.27.4", "kubernetes.io extension and admission pages, retrieved 2026-12-04"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: kubernetes/architecture/custom-resources-operators-and-webhooks.md, on: 2026-12-04 }
tags: [kubernetes, crd, custom-resources, operator, controller, admission, webhook, validatingadmissionpolicy, cel]
---

# Custom resources, operators and admission webhooks

## Summary
**TL;DR:** A CustomResourceDefinition (CRD) adds a new kind to the API server, with schema validation and an optional status subresource; on its own it only stores data. An **operator** is a controller that watches those objects and makes the cluster match them, writing what it did into `status`. **Admission** sits in front of every write: a ValidatingAdmissionPolicy runs a CEL (Common Expression Language) rule inside the API server, while a webhook calls your HTTPS service, and with the default `failurePolicy: Fail` a webhook that is down rejects every write it matches, including the operator's own writes. ✅[^op][^cr][^crd][^adm][^vap][^l11][^l20][^l42]

**Use this when:** installing or writing an operator (cert-manager, a database operator); a CRD rejects an object; writes fail with `failed calling webhook`; choosing between a webhook and a ValidatingAdmissionPolicy.

**Depth:** CRD schema validation and the status subresource rules; the control loop of a minimal client-go operator (create, update, drift repair, garbage collection); ValidatingAdmissionPolicy with CEL; a validating webhook with `failurePolicy` `Fail` and `Ignore` during an outage, scoped by `namespaceSelector`; good practices. One k3s lab, 14 cases, plus a 5-case re-run with a VAP and a failing webhook on one create.

**Abbreviations.** CRD: CustomResourceDefinition. CEL: Common Expression Language. API: application programming interface. RBAC: role-based access control. TLS: Transport Layer Security. HTTPS: HTTP over TLS. VAP: ValidatingAdmissionPolicy.

## 1. Mental model

**Analogy:** the API server is a records office. A CRD adds a new form type to its catalogue, with rules about how the form must be filled in. An operator is a clerk who reads each new form and carries out what it asks, then stamps the result in the "status" box, which only clerks may write. Admission is the counter: a VAP is a checklist the counter clerk reads themself; a webhook is a phone call to another office, and if nobody answers and the rule says "Fail", the form is refused.

**Artifact:** the lab's write path for one Widget:

```text
kubectl apply widget ──► API server
                          1. schema validation (CRD OpenAPI)      → 422 Invalid
                          2. ValidatingAdmissionPolicy (CEL)       → denied request
                          3. validating webhook (HTTPS to a Service) → denied / failed calling webhook
                          4. stored in etcd
                                   │ watch
                                   ▼
                          operator: ensure ConfigMap widget-<name>, then PUT /status
```

The order of steps 2 and 3 holds when both rules match one create. With a denying VAP and a `failurePolicy: Fail` webhook whose Service did not exist, the create got the VAP's message, `ValidatingAdmissionPolicy 'widget-size-not-7' with binding 'widget-size-not-7' denied request: size 7 is not allowed by policy`, and the API server's `/metrics` showed a VAP deny and no `apiserver_admission_webhook_*` series at all: the webhook was not called. ✅[^k1a] Registering the webhook before the VAP changed nothing. ✅[^k1c] With the binding switched to `validationActions: [Warn]`, the same create returned the VAP's warning and then the webhook's `failed calling webhook "widgets.lab.example.com": … service "widget-webhook-missing" not found`, and nothing was stored. ✅[^k1d] Each rule alone gave its own message. ✅[^k1b] Scope: Kubernetes v1.36.7+k3s1 with k3s's default admission plugins and a webhook that could not be reached; a reachable webhook and mutating webhooks were not tested. (Settled on 2026-12-04 by the T-200 re-run, which put both rules on one create; this said the order was unverified, "analysis, ours: the lab never had both rules match one request".)

## 2. Custom resources and CRDs

On their own, custom resources only store and return structured data; combined with a custom controller they become a declarative API: you declare the desired state, and the controller keeps the actual state in sync. ✅[^cr] A CRD in `apiextensions.k8s.io/v1` must carry a structural OpenAPI v3 schema. ✅[^crd]

Lab CRD `widgets.lab.example.com`: `spec.size` integer 1 to 10, `spec.color` enum `red`/`blue`, `subresources.status: {}`; after `Established`, `kubectl api-resources` listed `widgets  wd  lab.example.com/v1  true  Widget`. ✅[^l00]

| Case | Result | Evidence |
|---|---|---|
| size 3, red | created, `generation` 1, empty status | ✅[^l10] |
| size 20, green | `The Widget "bad" is invalid:` `spec.color: Unsupported value: "green": supported values: "red", "blue"` and `spec.size: Invalid value: 20: spec.size in body should be less than or equal to 10` | ✅[^l11] |

Both errors came back in one response, so a user sees every schema violation at once. ✅[^l11]

### 2.1 The status subresource

With `subresources.status` enabled ✅[^crd]:
- `/status` is exposed; writes to it ignore everything except `.status`.
- PUT, POST and PATCH to the main resource ignore changes to `.status`.
- `metadata.generation` increments on every change except to `.metadata` or `.status`.

Lab: `kubectl patch widget w1 … {"status":{"phase":"Hacked"}}` answered `patched (no change)` and the phase stayed empty; the same patch with `--subresource=status` set `Hacked`; `generation` stayed 1. ✅[^l12] This split lets RBAC give users `widgets` and only the controller `widgets/status`, as the lab's Role did. ✅[^l20]

## 3. Operators

Operators are software extensions that use custom resources to manage applications and their parts, following Kubernetes principles, notably the **control loop**; they capture what a human operator would do. ✅[^op]

### 3.1 The lab's controller, step by step

1. **Informer (client-go dynamic informer):** lists and watches Widgets in `demo`, and replays every object every 10 s (resync). ✅[^l23] (log: `watching widgets in namespace demo (resync 10s)`)
2. **Reconcile, per Widget:** read `spec`; get ConfigMap `widget-<name>`; create it with an owner reference to the Widget if missing, update it if different. ✅[^l20][^l21]
3. **Status:** if `status.observedGeneration` ≠ `metadata.generation`, write `phase: Ready`, `configMap`, `observedGeneration` through `/status`. ✅[^l20][^l21]
4. **Delete:** nothing to do; the owner reference lets the garbage collector remove the ConfigMap. ✅[^l23]

| Case | Result | Evidence |
|---|---|---|
| Controller starts with `w1` present | `Ready`, `widget-w1`, observedGeneration 1; ConfigMap `{"color":"red","size":"3"}`, owner `Widget/w1`, `controller=true` | ✅[^l20] |
| `spec.size` 3 → 5 | generation 2, observedGeneration 2, ConfigMap size 5 | ✅[^l21] |
| ConfigMap deleted by hand | recreated on the next 10 s resync: log `created configmap widget-w1` at 21:37:16, 10 s after the controller started; `kubectl get` 15 s after the delete showed `AGE 14s`, so about 1 s after the delete (corrected on 2026-12-04: this cell said "5 s later", which was the gap to the update log line at 21:37:11, not to the delete) | ✅[^l22][^l23] |
| Widget deleted | ConfigMap gone when listed 5 s after the delete; when the garbage collector removed it was not timed (corrected on 2026-12-04: this cell said "gone 5 s later") | ✅[^l23] |

`observedGeneration` is how a user tells whether the controller has acted on the latest spec: equal to `generation` means "seen". The Kubernetes API conventions define `observedGeneration` as the `generation` most recently observed by the component that acts on changes to the desired state, so that the reported status can be checked against the latest desired state. ✅[^conv] In the lab it followed `generation` from 1 to 2 after the spec change. ✅[^l21] (Settled on 2026-12-04 from the API conventions; this was "⚠️ unverified (analysis, ours: a convention, not stated on the pages read)".)

Level-triggered reconcile, reading the whole desired state each time instead of reacting to one event, is what repaired the deleted ConfigMap: no event on the Widget announced it. ✅[^l22] Garbage collection follows owner references: a dependent names its owner in `metadata.ownerReferences`, Kubernetes deletes objects that no longer have an owner, and by default (background cascading deletion) the API server deletes the owner at once and the garbage collector removes the dependents afterwards. ✅[^gc] The lab's result matches: the ConfigMap owned by the Widget was gone after the Widget was deleted. ✅[^l23] (Updated on 2026-12-04 after reading the Garbage Collection and Owners and Dependents pages; this read "That garbage collection follows owner references is general Kubernetes behaviour; the pages read do not state it, so this dive rests it on the lab only. ⚠️ unverified (mechanism; the result is ✅[^l23])".)

## 4. Admission: ValidatingAdmissionPolicy vs webhook

| | ValidatingAdmissionPolicy | Validating webhook |
|---|---|---|
| Runs | Inside the API server ("in-process") ✅[^vap] | Your HTTPS service, called by the API server ✅[^adm] |
| Rule language | CEL ✅[^vap] | Any code ✅[^adm] |
| Stable since | v1.30 ✅[^vap] | — |
| Actions | `validationActions`: `Deny`, `Warn`, `Audit` ✅[^vap] | allow or deny, with a message ✅[^adm] |
| Can be down | No separate process to fail ⚠️ unverified (analysis, ours: in-process) | Yes: then `failurePolicy` decides ✅[^adm] |
| Lab message | `ValidatingAdmissionPolicy 'widget-size-not-7' with binding 'widget-size-not-7' denied request: size 7 is not allowed by policy` ✅[^l30] | `admission webhook "widgets.lab.example.com" denied the request: blue widgets are limited to size 5` ✅[^l41] |

### 4.1 failurePolicy

`failurePolicy` is `Ignore` (an error calling the webhook is ignored and the request continues) or `Fail` (the request is rejected), and the default is `Fail`. It covers network errors, timeouts, connection failures and non-2xx or malformed responses. The default webhook timeout is 10 s. ✅[^adm]

Lab, webhook scaled to 0 replicas, rules on Widgets and ConfigMaps, `namespaceSelector: {matchLabels: {webhook-demo: "on"}}` ✅[^l40]:

| Write | `failurePolicy: Fail` | `failurePolicy: Ignore` |
|---|---|---|
| Create a Widget in `demo` | `Internal error occurred: failed calling webhook "widgets.lab.example.com": failed to call webhook: Post "https://widget-webhook.ext-system.svc:443/validate?timeout=5s": no endpoints available for service "widget-webhook"` ✅[^l42] | created ✅[^l43] |
| Patch a Widget in `demo` | same error ✅[^l42] | — |
| Create a ConfigMap in `demo` | same error ✅[^l42] | — |
| Create a ConfigMap in `other` (no label) | created: the selector did not match ✅[^l42] | — |
| Create `blue8`, which the webhook denies | — | **created**: the policy was skipped ✅[^l43] |

The cascade: the operator writes ConfigMaps in `demo`, so during the outage it could not reconcile either; in the lab the patch that would have triggered it was itself refused. ✅[^l42] With `Ignore`, the outage silently let a rule-breaking object in. ✅[^l43] After restoring `Fail` and one replica, a blue size 9 patch was denied again. ✅[^l44]

### 4.2 Good practices (from the kubernetes.io page)

- Keep webhooks fast and set a small timeout; they add to every matching request's latency. ✅[^gp]
- Run them highly available behind a load balancer. ✅[^gp]
- Avoid matching `kube-system`, and scope with `namespaceSelector` or `objectSelector`. ✅[^gp][^adm]
- Beware deadlocks: a webhook that intercepts what its own pods need to start can block its own recovery. ✅[^gp]
- Let mutating webhooks fail open (`Ignore`) and check the final state with a validating step. ✅[^gp]

Analysis, ours: where the rule fits in CEL, a VAP avoids the outage class in §4.1 entirely. ⚠️ unverified

## 5. Edge cases

| Case | What happens | Evidence |
|---|---|---|
| CRD without a controller | Objects are stored; nothing acts on them; status stays empty | ✅[^cr][^l10] |
| Status written through the main resource | Ignored, `patched (no change)` | ✅[^crd][^l12] |
| Spec change | `generation` +1; the controller catches up `observedGeneration` | ✅[^crd][^l21] |
| Owned object deleted by hand | Controller recreates it on the next reconcile | ✅[^l22] |
| Webhook down, `Fail` | Every matching write fails, the operator's included | ✅[^adm][^l42] |
| Webhook down, `Ignore` | Writes pass unchecked | ✅[^adm][^l43] |
| Namespace not matched by `namespaceSelector` | Unaffected by the outage | ✅[^l42] |
| Webhook that matches its own Deployment's pods | Can deadlock its own restart | ✅[^gp] |

## References
- [Operator pattern](https://kubernetes.io/docs/concepts/extend-kubernetes/operator/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §3 definition and control loop. [^op]
- [Custom Resources](https://kubernetes.io/docs/concepts/extend-kubernetes/api-extension/custom-resources/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §2 storage only, declarative API with a controller. [^cr]
- [Extend the Kubernetes API with CustomResourceDefinitions](https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definitions/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §2 structural schema, §2.1 status subresource and generation. [^crd]
- [Dynamic Admission Control](https://kubernetes.io/docs/reference/access-authn-authz/extensible-admission-controllers/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §4 webhooks, `failurePolicy` values and default, timeout, `namespaceSelector`. [^adm]
- [Admission Webhook Good Practices](https://kubernetes.io/docs/concepts/cluster-administration/admission-webhooks-good-practices/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §4.2. [^gp]
- [Validating Admission Policy](https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §4 in-process CEL, stable v1.30, `validationActions`. [^vap]
- [API Conventions](https://github.com/kubernetes/community/blob/master/contributors/devel/sig-architecture/api-conventions.md) — Kubernetes project (SIG Architecture), living (read at kubernetes/community commit `66c4e8d5`, 2026-12-04). Backs: §3 `observedGeneration`. Excerpt: `research/_audit/t201-sources-2026-12-04/cloud/k8s-api-conventions-observedgeneration.txt`. [^conv]
- [Garbage Collection](https://kubernetes.io/docs/concepts/architecture/garbage-collection/) and [Owners and Dependents](https://kubernetes.io/docs/concepts/overview/working-with-objects/owners-dependents/) — Kubernetes project, living (retrieved 2026-12-04; read as source from kubernetes/website at commit `d1d4cc6b`). Backs: §3 owner references, deletion of objects without owners, background cascading deletion by default. Excerpt: `research/_audit/t201-sources-2026-12-04/cloud/k8s-website-garbage-collection-owners.txt`. [^gc]
- [Lab README](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/README.md) — `research/kubernetes/custom-resources-operators-webhooks-2026-12-04/`: Go sources, manifests, `run.sh`, `go.mod`, `go.sum`, `sources.md`; client-go v0.36.7, k3s v1.36.7, 2026-12-04.
- [out/00-smoke.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/00-smoke.txt) — CRD established. [^l00]
- [out/10-crd-valid.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/10-crd-valid.txt) — valid Widget. [^l10]
- [out/11-crd-invalid.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/11-crd-invalid.txt) — schema rejection. [^l11]
- [out/12-status-subresource.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/12-status-subresource.txt) — status subresource. [^l12]
- [out/20-controller-start.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/20-controller-start.txt) — controller start. [^l20]
- [out/21-controller-update.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/21-controller-update.txt) — spec change. [^l21]
- [out/22-controller-drift.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/22-controller-drift.txt) — drift repair. [^l22]
- [out/23-controller-gc.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/23-controller-gc.txt) — garbage collection, controller log. [^l23]
- [out/30-vap.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/30-vap.txt) — ValidatingAdmissionPolicy. [^l30]
- [out/40-webhook-deploy.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/40-webhook-deploy.txt) — webhook configuration. [^l40]
- [out/41-webhook-deny.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/41-webhook-deny.txt) — webhook denial. [^l41]
- [out/42-webhook-down-fail.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/42-webhook-down-fail.txt) — outage with `Fail`. [^l42]
- [out/43-webhook-down-ignore.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/43-webhook-down-ignore.txt) — outage with `Ignore`. [^l43]
- [out/44-webhook-restore.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/44-webhook-restore.txt) — restored. [^l44]
- [T-200 re-run README](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/t200-rerun/README.md) — `research/kubernetes/custom-resources-operators-webhooks-2026-12-04/t200-rerun/`: a VAP and a webhook with a missing Service on one create; same k3s image digest, 2026-12-04.
- [t200-rerun/out/10-k1-both-match.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/t200-rerun/out/10-k1-both-match.txt) — both match: the VAP message at lines 16 and 23, the counters after the create at lines 18–20. [^k1a]
- [t200-rerun/out/11-k1-webhook-only.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/t200-rerun/out/11-k1-webhook-only.txt) and [t200-rerun/out/12-k1-vap-only.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/t200-rerun/out/12-k1-vap-only.txt) — one rule each: the webhook error at line 3 and its `calling_webhook_error` counter at line 7; the VAP message at line 3. [^k1b]
- [t200-rerun/out/13-k1-reverse-order.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/t200-rerun/out/13-k1-reverse-order.txt) — webhook registered first: the VAP message at line 19. [^k1c]
- [t200-rerun/out/14-k1-vap-warn.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/t200-rerun/out/14-k1-vap-warn.txt) — binding on `Warn`: the warning and the webhook error at lines 6–7, no Widget at line 10. [^k1d]

## Related
- [Custom resources, operators and admission webhooks](custom-resources-operators-and-webhooks.md): the concept doc distilled from this dive.
- [Control plane and reconciliation](control-plane-and-reconciliation.md): the built-in control loops an operator imitates.
- `kubernetes/security/rbac-and-service-accounts.md`: the Role and ServiceAccount the controller ran with.
