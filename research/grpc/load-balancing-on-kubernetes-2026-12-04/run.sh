#!/bin/bash
# T-135 lab. Runs on the Windows host in Git Bash against d1-k3s through cache/kubeconfig.
# d1-grpc:lab (server + client) must be imported into k3s first (README).
# Usage: bash run.sh smoke | bash run.sh all
set -u
cd "$(dirname "$0")"
export KUBECONFIG="$(cygpath -w "$PWD/cache/kubeconfig")" MSYS_NO_PATHCONV=1
K=kubectl; NS=grpclab; mkdir -p out
case_() { local f=out/$1 d; shift; d=$1; shift; { echo "# $d"; echo "\$ $*"; } > "$f"; "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"; }
add() { local f=out/$1; shift; echo "\$ $*" >> "$f"; "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"; }
CIP=grpc-echo.$NS.svc.cluster.local:50051
HL=dns:///grpc-echo-headless.$NS.svc.cluster.local:50051
client() { # client <pod-name> <client args...>: run the client in a pod, print its log, delete it
  p=$1; shift
  $K run "$p" -n $NS --image=d1-grpc:lab --image-pull-policy=Never --restart=Never --command -- /client "$@" > /dev/null
  $K wait pod/"$p" -n $NS --for=jsonpath='{.status.phase}'=Succeeded --timeout=180s > /dev/null
  $K logs "$p" -n $NS; $K delete pod "$p" -n $NS --wait=false > /dev/null
}
ready() { $K rollout status deploy/grpc-echo -n $NS --timeout=90s > /dev/null; }

if [ "${1:-}" = smoke ]; then
  case_ 00-smoke.txt "smoke: deploy 3 replicas and two Services; one client call" $K apply -f manifests/10-grpc-echo.yaml
  ready
  add 00-smoke.txt $K get pods,svc,endpointslices -n $NS -o wide
  add 00-smoke.txt client smoke -target $CIP -n 3
  exit 0
fi

sec_basic() {
case_ 10-clusterip-pick-first.txt "ClusterIP Service, default pick_first, 300 calls on one channel" client c10 -target $CIP -lb pick_first -n 300
case_ 11-clusterip-round-robin.txt "ClusterIP Service, round_robin, 300 calls (DNS returns one address: the cluster IP)" client c11 -target $CIP -lb round_robin -n 300
case_ 12-headless-pick-first.txt "headless Service, dns:///, pick_first, 300 calls" client c12 -target $HL -lb pick_first -n 300
case_ 13-headless-round-robin.txt "headless Service, dns:///, round_robin, 300 calls" client c13 -target $HL -lb round_robin -n 300
case_ 14-dns-records.txt "what the two names resolve to, asked from the node to CoreDNS (10.43.0.10)" docker exec d1-k3s nslookup grpc-echo.$NS.svc.cluster.local 10.43.0.10
add 14-dns-records.txt docker exec d1-k3s nslookup grpc-echo-headless.$NS.svc.cluster.local 10.43.0.10
add 14-dns-records.txt $K get svc,endpointslices -n $NS -o wide

}

scaletest() { # scaletest <file> <description>: headless round_robin for 80 s, scale 3 -> 5 at ~10 s, then back to 3
  local f=$1 d=$2 p
  $K run "s$RANDOM" -n $NS --image=d1-grpc:lab --image-pull-policy=Never --restart=Never --labels=role=scaletest --command -- /client -target $HL -lb round_robin -duration 80s -interval 50ms -window 10s > /dev/null
  sleep 12
  { echo "# $d"; echo "\$ client -target $HL -lb round_robin -duration 80s -window 10s   (scaled to 5 replicas about 10 s in)"; } > out/$f
  add $f $K scale deploy/grpc-echo -n $NS --replicas=5
  p=$($K get pods -n $NS -l role=scaletest -o name)
  $K wait $p -n $NS --for=jsonpath='{.status.phase}'=Succeeded --timeout=180s > /dev/null
  add $f $K logs $p -n $NS
  $K delete $p -n $NS --wait=false > /dev/null
  $K scale deploy/grpc-echo -n $NS --replicas=3 > /dev/null; sleep 8
}
sec_scale() { # starts from MAX_CONN_AGE unset and 3 replicas
$K set env deploy/grpc-echo -n $NS MAX_CONN_AGE= > /dev/null; $K scale deploy/grpc-echo -n $NS --replicas=3 > /dev/null; ready; sleep 3
scaletest 20-scale-up-no-max-age.txt "scale 3 -> 5 while a headless round_robin client runs, no MAX_CONNECTION_AGE"
$K set env deploy/grpc-echo -n $NS MAX_CONN_AGE=10s > /dev/null; ready; sleep 3
case_ 21-max-age-env.txt "servers now run with MaxConnectionAge 10s (+5s grace)" sh -c "$K logs -n $NS -l app=grpc-echo --tail=1"
scaletest 22-scale-up-max-age-10s.txt "scale 3 -> 5 while a headless round_robin client runs, MaxConnectionAge 10s"
}

sec_maxage_clusterip() {
case_ 23-clusterip-pick-first-max-age.txt "ClusterIP Service, pick_first, 60 s with MaxConnectionAge 10s" client c23 -target $CIP -lb pick_first -duration 60s -interval 50ms -window 10s
}

case "${1:-}" in
  all) sec_basic; sec_scale; sec_maxage_clusterip ;;
  scale) sec_scale ;;
esac
echo done
