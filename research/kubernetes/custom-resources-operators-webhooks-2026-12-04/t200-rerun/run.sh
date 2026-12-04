#!/bin/bash
# T-200 L10 K1. Runs on the Windows host in Git Bash against the t200-l10-k3s cluster that
# ../../configmaps-quotas-and-limitranges-2026-12-04/t200-rerun/run.sh starts (its cache/kubeconfig).
# No operator, no webhook server, no Go build: the webhook points at a Service that does not exist.
# Usage: bash run.sh smoke | bash run.sh k1
set -u
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1
export KUBECONFIG="$(cd ../../configmaps-quotas-and-limitranges-2026-12-04/t200-rerun && pwd -W)/cache/kubeconfig"
K=kubectl; M=manifests; mkdir -p out
case_() { f=out/$1; shift; d=$1; shift; { echo "# $d"; echo "\$ $*"; } > "$f"; "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"; }
add() { f=out/$1; shift; echo "\$ $*" >> "$f"; "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"; }
# admission counters of the API server: webhook calls and rejections, VAP checks
metrics() { $K get --raw /metrics | grep -E '^apiserver_(admission_webhook_(rejection_count|request_total|admission_duration_seconds_count)|validating_admission_policy_check_total)' | grep -v '^#'; echo "(end of matching metrics)"; }

case "${1:-}" in
smoke)
  case_ 00-smoke.txt "smoke: namespaces and the CRD" $K apply -f $M/00-namespaces.yaml -f $M/10-crd.yaml
  add 00-smoke.txt $K wait --for=condition=Established crd/widgets.lab.example.com --timeout=30s
  add 00-smoke.txt sh -c "$K api-resources --api-group=lab.example.com"
  add 00-smoke.txt $K get svc -n ext-system ;;

k1)
  case_ 10-k1-both-match.txt "VAP widget-size-not-7 (Deny), then the webhook (failurePolicy Fail, Service ext-system/widget-webhook-missing does not exist); create Widget seven (size 7) in demo: both match" \
    $K apply -f $M/30-vap.yaml
  add 10-k1-both-match.txt $K apply -f $M/50-webhook-missing-service.yaml
  sleep 5
  add 10-k1-both-match.txt $K get svc,endpointslices -n ext-system
  add 10-k1-both-match.txt metrics
  add 10-k1-both-match.txt $K apply -f $M/31-widget-seven.yaml
  add 10-k1-both-match.txt metrics
  add 10-k1-both-match.txt $K create -f $M/31-widget-seven.yaml
  add 10-k1-both-match.txt $K get widgets -A
  case_ 11-k1-webhook-only.txt "same configuration; create Widget three (size 3) in demo: only the webhook matches" $K apply -f $M/51-widget-three.yaml
  add 11-k1-webhook-only.txt metrics
  case_ 12-k1-vap-only.txt "same configuration; create Widget seven (size 7) in other (no webhook-demo label): only the VAP matches" $K apply -f $M/52-widget-seven-other.yaml
  add 12-k1-vap-only.txt metrics
  case_ 13-k1-reverse-order.txt "delete both, register the webhook first and the VAP second; create seven in demo again" \
    $K delete validatingadmissionpolicybinding widget-size-not-7
  add 13-k1-reverse-order.txt $K delete validatingadmissionpolicy widget-size-not-7
  add 13-k1-reverse-order.txt $K delete validatingwebhookconfiguration widget-webhook-missing
  sleep 5
  add 13-k1-reverse-order.txt $K apply -f $M/50-webhook-missing-service.yaml
  sleep 5
  add 13-k1-reverse-order.txt $K apply -f $M/30-vap.yaml
  sleep 5
  add 13-k1-reverse-order.txt $K apply -f $M/31-widget-seven.yaml
  case_ 14-k1-vap-warn.txt "binding switched to validationActions [Warn]; create seven in demo: the VAP no longer denies" \
    $K patch validatingadmissionpolicybinding widget-size-not-7 --type merge -p '{"spec":{"validationActions":["Warn"]}}'
  sleep 5
  add 14-k1-vap-warn.txt $K apply -f $M/31-widget-seven.yaml
  add 14-k1-vap-warn.txt $K get widgets -A ;;
esac
echo done
