# Sources (retrieved 2026-12-04)

Fetched with `curl` (HTTP 200 each); the pages stay in the git-ignored `cache/src/`.

| Page | Backs |
|---|---|
| https://kubernetes.io/docs/concepts/extend-kubernetes/operator/ | Operators are software extensions that use custom resources to manage applications; they follow Kubernetes principles, notably the control loop; the aim is to capture a human operator's knowledge. |
| https://kubernetes.io/docs/concepts/extend-kubernetes/api-extension/custom-resources/ | On their own custom resources store and retrieve structured data; with a custom controller they give a true declarative API; desired state vs the controller keeping objects in sync. |
| https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definitions/ | Structural OpenAPI v3 schema in `apiextensions.k8s.io/v1`; the status subresource: requests to the main resource ignore `.status`, `/status` ignores everything but `.status`; `metadata.generation` increments for all changes except `.metadata` and `.status`. |
| https://kubernetes.io/docs/reference/access-authn-authz/extensible-admission-controllers/ | `failurePolicy` `Ignore` or `Fail`, default `Fail`, and the errors it applies to; default timeout 10 s; `namespaceSelector`. |
| https://kubernetes.io/docs/concepts/cluster-administration/admission-webhooks-good-practices/ | Small timeouts; load balancing and high availability; avoid matching `kube-system`; deadlocks when a webhook intercepts what its own pods need; let mutating webhooks fail open and validate the final state. |
| https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/ | Stable since v1.30; a declarative, in-process alternative to validating webhooks, in CEL (Common Expression Language); `validationActions` `Deny`, `Warn`, `Audit`. |
