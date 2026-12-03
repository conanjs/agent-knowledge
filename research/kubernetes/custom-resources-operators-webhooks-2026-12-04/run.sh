#!/bin/bash
# T-136 lab. Runs on the Windows host in Git Bash against d1-k3s (rancher/k3s:v1.36.7-k3s1)
# through cache/kubeconfig. The image d1-ext:lab (webhook + controller) must be imported first (README).
# Usage: bash run.sh smoke | bash run.sh all
set -u
cd "$(dirname "$0")"
export KUBECONFIG="$(cygpath -w "$PWD/cache/kubeconfig")" MSYS_NO_PATHCONV=1
K=kubectl; M=manifests; mkdir -p out
case_() { f=out/$1; shift; d=$1; shift; { echo "# $d"; echo "\$ $*"; } > "$f"; "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"; }
add() { f=out/$1; shift; echo "\$ $*" >> "$f"; "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"; }
W="$K get widgets -n demo -o custom-columns=NAME:.metadata.name,SIZE:.spec.size,COLOR:.spec.color,PHASE:.status.phase,CM:.status.configMap,OBSGEN:.status.observedGeneration,GEN:.metadata.generation"

if [ "${1:-}" = smoke ]; then
  case_ 00-smoke.txt "smoke: namespaces and the CRD" $K apply -f $M/00-namespaces.yaml -f $M/10-crd.yaml
  add 00-smoke.txt $K wait --for=condition=Established crd/widgets.lab.example.com --timeout=30s
  add 00-smoke.txt sh -c "$K api-resources --api-group=lab.example.com"
  exit 0
fi

# 1. CRD: schema validation and the status subresource
case_ 10-crd-valid.txt "a valid Widget (size 3, red); no controller yet" $K apply -f $M/11-widget-valid.yaml
add 10-crd-valid.txt $W
case_ 11-crd-invalid.txt "an invalid Widget (size 20, color green): rejected by the OpenAPI schema" $K apply -f $M/12-widget-invalid.yaml
case_ 12-status-subresource.txt "status written through the main resource is ignored; through /status it is kept" $K patch widget w1 -n demo --type merge -p '{"status":{"phase":"Hacked"}}'
add 12-status-subresource.txt $W
add 12-status-subresource.txt $K patch widget w1 -n demo --subresource=status --type merge -p '{"status":{"phase":"Hacked"}}'
add 12-status-subresource.txt $W
add 12-status-subresource.txt $K get widget w1 -n demo -o jsonpath='{.metadata.generation}{"\n"}'

# 2. The controller (operator)
case_ 20-controller-start.txt "deploy the controller; it reconciles w1" $K apply -f $M/20-controller.yaml
$K rollout status deploy/widget-controller -n ext-system --timeout=60s > /dev/null; sleep 5
add 20-controller-start.txt $W
add 20-controller-start.txt $K get configmap widget-w1 -n demo -o jsonpath='{.data}{"  owner="}{.metadata.ownerReferences[0].kind}{"/"}{.metadata.ownerReferences[0].name}{" controller="}{.metadata.ownerReferences[0].controller}{"\n"}'
case_ 21-controller-update.txt "change spec.size to 5: generation 2, ConfigMap updated" $K patch widget w1 -n demo --type merge -p '{"spec":{"size":5}}'
sleep 3
add 21-controller-update.txt $W
add 21-controller-update.txt $K get configmap widget-w1 -n demo -o jsonpath='{.data}{"\n"}'
case_ 22-controller-drift.txt "delete the owned ConfigMap: the next resync (10 s) recreates it" $K delete configmap widget-w1 -n demo
sleep 15
add 22-controller-drift.txt $K get configmap widget-w1 -n demo
case_ 23-controller-gc.txt "delete the Widget: the garbage collector deletes the owned ConfigMap" $K delete widget w1 -n demo --wait=true
sleep 5
add 23-controller-gc.txt $K get configmap -n demo
add 23-controller-gc.txt sh -c "$K logs deploy/widget-controller -n ext-system"

# 3. ValidatingAdmissionPolicy (CEL, in the API server)
case_ 30-vap.txt "ValidatingAdmissionPolicy object.spec.size != 7, binding with validationActions Deny" $K apply -f $M/30-vap.yaml
sleep 3
add 30-vap.txt $K apply -f $M/31-widget-seven.yaml

# 4. Validating webhook with failurePolicy Fail
$K create secret tls widget-webhook-tls -n ext-system --cert=cache/certs/tls.crt --key=cache/certs/tls.key --dry-run=client -o yaml | $K apply -f - > /dev/null
case_ 40-webhook-deploy.txt "webhook Deployment and Service, then the ValidatingWebhookConfiguration (failurePolicy Fail, namespaces labelled webhook-demo=on)" $K apply -f $M/40-webhook.yaml
$K rollout status deploy/widget-webhook -n ext-system --timeout=60s > /dev/null
CA=$(base64 -w0 cache/certs/ca.crt)
sed "s#CA_BUNDLE#$CA#" $M/41-webhook-config.template.yaml | $K apply -f - >> out/40-webhook-deploy.txt 2>&1
sleep 3
add 40-webhook-deploy.txt $K get validatingwebhookconfiguration widget-webhook -o jsonpath='{.webhooks[0].failurePolicy}{" "}{.webhooks[0].namespaceSelector}{"\n"}'
case_ 41-webhook-deny.txt "blue size 8: denied by the webhook; blue size 3: allowed" $K apply -f $M/42-widget-blue8.yaml
add 41-webhook-deny.txt $K apply -f $M/43-widget-blue3.yaml
add 41-webhook-deny.txt sh -c "$K logs deploy/widget-webhook -n ext-system | tail -5"
case_ 42-webhook-down-fail.txt "scale the webhook to 0 (failurePolicy Fail): writes it covers fail, others pass" $K scale deploy/widget-webhook -n ext-system --replicas=0
$K wait --for=delete pod -l app=widget-webhook -n ext-system --timeout=60s > /dev/null 2>&1; sleep 2
add 42-webhook-down-fail.txt $K apply -f $M/44-widget-during-outage.yaml
add 42-webhook-down-fail.txt $K create configmap during-outage -n demo --from-literal=a=b
add 42-webhook-down-fail.txt $K create configmap during-outage -n other --from-literal=a=b
add 42-webhook-down-fail.txt $K patch widget blue3 -n demo --type merge -p '{"spec":{"size":4}}'
sleep 12
add 42-webhook-down-fail.txt sh -c "$K logs deploy/widget-controller -n ext-system | tail -3"
case_ 43-webhook-down-ignore.txt "same outage with failurePolicy Ignore" $K patch validatingwebhookconfiguration widget-webhook --type json -p '[{"op":"replace","path":"/webhooks/0/failurePolicy","value":"Ignore"}]'
sleep 3
add 43-webhook-down-ignore.txt $K apply -f $M/45-widget-during-outage-ignore.yaml
add 43-webhook-down-ignore.txt $K apply -f $M/42-widget-blue8.yaml
add 43-webhook-down-ignore.txt $W
case_ 44-webhook-restore.txt "restore: failurePolicy Fail, webhook back to 1 replica, blue size 8 denied again" $K patch validatingwebhookconfiguration widget-webhook --type json -p '[{"op":"replace","path":"/webhooks/0/failurePolicy","value":"Fail"}]'
add 44-webhook-restore.txt $K scale deploy/widget-webhook -n ext-system --replicas=1
$K rollout status deploy/widget-webhook -n ext-system --timeout=60s > /dev/null; sleep 2
add 44-webhook-restore.txt $K patch widget blue3 -n demo --type merge -p '{"spec":{"size":9}}'
echo done
