---
schema: knowledge-doc/v1
type: concept
topic: kubernetes/architecture
status: verified
applies-to: ["Kubernetes v1.36.7+k3s1 (rancher/k3s:v1.36.7-k3s1)", "client-go v0.36.7", "kubernetes.io extension and admission pages, retrieved 2026-12-04"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [kubernetes/architecture/custom-resources-operators-and-webhooks-deep-dive.md]
tags: [kubernetes, crd, operator, controller, admission, webhook, validatingadmissionpolicy, cel]
---

# Custom resources, operators and admission webhooks

## Summary
**TL;DR:** A CustomResourceDefinition (CRD) teaches the API server a new kind and validates it, but only stores it; an operator is the controller that acts on it and reports in `status`. Admission checks every write first: a ValidatingAdmissionPolicy runs CEL (Common Expression Language) inside the API server, a webhook calls your service, and a webhook that is down with the default `failurePolicy: Fail` rejects every write it matches. ✅[^cr][^op][^adm][^vap][^l42]

**Use this when:** installing or writing an operator, debugging a rejected custom object, or writes fail with `failed calling webhook`.

**Not this doc:** every lab case and the full error texts → [the deep dive](custom-resources-operators-and-webhooks-deep-dive.md); built-in controllers → [control plane and reconciliation](control-plane-and-reconciliation.md).

**Abbreviations.** CRD: CustomResourceDefinition. CEL: Common Expression Language. RBAC: role-based access control. HTTPS: HTTP over TLS (Transport Layer Security).

## Problem
Teams install operators and webhooks every day, and the failure modes are not obvious: a CRD with no running controller accepts objects that nothing acts on, status written by a user is silently dropped, and a single unreachable webhook can stop writes across a namespace, including the writes of the operators that would repair things. ✅[^cr][^crd][^l42]

## Mental model
**Analogy:** the API server is a records office. A CRD adds a new form with filling-in rules; the operator is the clerk who carries out each form and stamps the "status" box, which only clerks may write. Admission is the counter: a ValidatingAdmissionPolicy is a checklist the counter clerk reads; a webhook is a phone call to another office, and under "Fail", no answer means the form is refused.

**Artifact:** the lab's webhook registration (abridged; `sideEffects` and `admissionReviewVersions` left out; corrected on 2026-12-04: it showed only the `widgets` rule, without the `configmaps` rule that the Edge case "ConfigMaps in the namespace too" depends on) ✅[^l40][^m41]:

```yaml
kind: ValidatingWebhookConfiguration
webhooks:
- name: widgets.lab.example.com
  clientConfig: {service: {name: widget-webhook, namespace: ext-system, path: /validate}, caBundle: <CA>}
  rules:
  - {apiGroups: [lab.example.com], resources: [widgets], operations: [CREATE, UPDATE], apiVersions: [v1]}
  - {apiGroups: [""], resources: [configmaps], operations: [CREATE, UPDATE], apiVersions: [v1]}   # why ConfigMap writes fail too (Edge cases)
  namespaceSelector: {matchLabels: {webhook-demo: "on"}}
  failurePolicy: Fail      # the default
  timeoutSeconds: 5        # default 10
```

## How it works
**4 actors:** the client (kubectl or another controller), the API server (schema validation, admission, storage), admission extensions (a ValidatingAdmissionPolicy in-process, or a webhook Service), and the operator (watches and reconciles).

1. **Client → API server:** creates or updates a custom object.
2. **API server, schema:** checks the CRD's structural OpenAPI v3 schema and rejects violations, listing all of them. ✅[^crd][^l11]
3. **API server, admission:** evaluates matching ValidatingAdmissionPolicies (CEL; `Deny`, `Warn` or `Audit`) and calls matching webhooks over HTTPS; a webhook call that errors or times out is handled by `failurePolicy`. ✅[^vap][^adm] When a denying VAP and a `Fail` webhook that could not be reached matched the same create on k3s v1.36.7, the VAP's denial came back and the webhook was not called; with the VAP on `Warn`, the webhook's error came back. ✅[^k1]
4. **API server, storage:** stores the object. Writes to the main resource ignore `.status`; `/status` writes ignore everything else; `metadata.generation` rises on every change except to `.metadata` or `.status`. ✅[^crd][^l12]
5. **Operator (watch, then reconcile):** sees the object, makes the cluster match its spec (here a ConfigMap with an owner reference), and writes `status` through `/status`. ✅[^op][^l20]
6. **Operator, again and again:** a periodic resync re-runs reconcile, so drift such as a deleted ConfigMap is repaired without any new event. ✅[^l22]

## Worked example
k3s v1.36.7, CRD `widgets.lab.example.com` (size 1 to 10, color red or blue, status subresource), a client-go operator, a VAP `object.spec.size != 7`, and a webhook denying blue widgets above size 5:

| Step | Result |
|---|---|
| Create size 20, color green | `spec.color: Unsupported value: "green"` and `spec.size … should be less than or equal to 10` ✅[^l11] |
| Create w1 (3, red); start the operator | `Ready`, ConfigMap `widget-w1` owned by `Widget/w1`, observedGeneration 1 ✅[^l20] |
| Set size 5 | generation 2, observedGeneration 2, ConfigMap updated ✅[^l21] |
| Delete the ConfigMap | recreated on the next 10 s resync ✅[^l22] |
| Delete w1 | ConfigMap removed ✅[^l23] |
| Create size 7 | `ValidatingAdmissionPolicy 'widget-size-not-7' … denied request: size 7 is not allowed by policy` ✅[^l30] |
| Create blue size 8 | `admission webhook "widgets.lab.example.com" denied the request: blue widgets are limited to size 5` ✅[^l41] |
| Webhook scaled to 0, create a red widget | `failed calling webhook … no endpoints available for service "widget-webhook"` ✅[^l42] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| CRD installed, controller missing | Objects stored, never acted on | A custom resource alone only stores data ✅[^cr][^l10] |
| User patches `.status` | `patched (no change)` | Main-resource writes ignore `.status` ✅[^crd][^l12] |
| Webhook down, `failurePolicy: Fail` | Matching writes fail, ConfigMaps in the namespace too | Errors reject the request ✅[^adm][^l42] |
| Webhook down, `failurePolicy: Ignore` | Writes pass, even ones the webhook would deny | Errors are ignored ✅[^adm][^l43] |
| Namespace outside `namespaceSelector` | Unaffected | The webhook is not called ✅[^adm][^l42] |
| Webhook intercepting its own pods' creation | Can deadlock its own recovery | ✅[^gp] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| ValidatingAdmissionPolicy (CEL) | In-process, declarative, stable since v1.30 | Only what CEL can express ✅[^vap] |
| Webhook, `Fail` | Policy always enforced | Outage blocks writes; adds latency ✅[^adm][^gp] |
| Webhook, `Ignore` | Outage does not block writes | Policy silently skipped during outages ✅[^adm][^l43] |

## Takeaways
- Scope every webhook with `namespaceSelector` or `objectSelector`, keep it out of `kube-system`, set a small `timeoutSeconds`, and run more than one replica. [rule-candidate]
- Prefer a ValidatingAdmissionPolicy over a webhook when the rule fits in CEL.
- Give users RBAC on the resource and only the operator RBAC on its `/status` subresource. [rule-candidate]
- Write operators as level-triggered reconcilers with a resync, so drift is repaired without an event.

## Verification status
- Verified: 26 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Operator pattern](https://kubernetes.io/docs/concepts/extend-kubernetes/operator/) — Kubernetes project, living (retrieved 2026-12-04). Backs: operators and the control loop. [^op]
- [Custom Resources](https://kubernetes.io/docs/concepts/extend-kubernetes/api-extension/custom-resources/) — Kubernetes project, living (retrieved 2026-12-04). Backs: storage only without a controller. [^cr]
- [Extend the Kubernetes API with CustomResourceDefinitions](https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definitions/) — Kubernetes project, living (retrieved 2026-12-04). Backs: structural schema, status subresource, generation. [^crd]
- [Dynamic Admission Control](https://kubernetes.io/docs/reference/access-authn-authz/extensible-admission-controllers/) — Kubernetes project, living (retrieved 2026-12-04). Backs: `failurePolicy`, timeout, `namespaceSelector`. [^adm]
- [Admission Webhook Good Practices](https://kubernetes.io/docs/concepts/cluster-administration/admission-webhooks-good-practices/) — Kubernetes project, living (retrieved 2026-12-04). Backs: deadlocks, timeouts, availability, `kube-system`. [^gp]
- [Validating Admission Policy](https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/) — Kubernetes project, living (retrieved 2026-12-04). Backs: CEL, in-process, v1.30, actions. [^vap]
- [out/10-crd-valid.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/10-crd-valid.txt) — lab. [^l10]
- [out/11-crd-invalid.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/11-crd-invalid.txt) — lab. [^l11]
- [out/12-status-subresource.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/12-status-subresource.txt) — lab. [^l12]
- [out/20-controller-start.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/20-controller-start.txt) — lab. [^l20]
- [out/21-controller-update.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/21-controller-update.txt) — lab. [^l21]
- [out/22-controller-drift.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/22-controller-drift.txt) — lab. [^l22]
- [out/23-controller-gc.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/23-controller-gc.txt) — lab. [^l23]
- [out/30-vap.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/30-vap.txt) — lab. [^l30]
- [manifests/41-webhook-config.template.yaml](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/manifests/41-webhook-config.template.yaml) — lab manifest, the full webhook registration. [^m41]
- [out/40-webhook-deploy.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/40-webhook-deploy.txt) — lab. [^l40]
- [out/41-webhook-deny.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/41-webhook-deny.txt) — lab. [^l41]
- [out/42-webhook-down-fail.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/42-webhook-down-fail.txt) — lab. [^l42]
- [out/43-webhook-down-ignore.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/out/43-webhook-down-ignore.txt) — lab. [^l43]
- [t200-rerun/out/10-k1-both-match.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/t200-rerun/out/10-k1-both-match.txt) — lab re-run: VAP message at line 16, no webhook counters at lines 18–20; with the VAP on `Warn`, [t200-rerun/out/14-k1-vap-warn.txt](../../../research/kubernetes/custom-resources-operators-webhooks-2026-12-04/t200-rerun/out/14-k1-vap-warn.txt) lines 6–7. [^k1]
- `kubernetes/architecture/custom-resources-operators-and-webhooks-deep-dive.md` — the deep dive this doc was distilled from.

## Related
- [Deep dive: custom resources, operators and admission webhooks](custom-resources-operators-and-webhooks-deep-dive.md)
- [Control plane and reconciliation](control-plane-and-reconciliation.md)
- `kubernetes/security/rbac-and-service-accounts.md`
