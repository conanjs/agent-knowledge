#!/bin/bash
# T-137 lab. Runs on the Windows host in Git Bash, against the d1-k3s container
# (rancher/k3s:v1.36.7-k3s1, kubelet --pod-max-pids=128) through cache/kubeconfig.
# Usage: bash run.sh smoke | bash run.sh all
set -u
cd "$(dirname "$0")"
export KUBECONFIG="$(cygpath -w "$PWD/cache/kubeconfig")" MSYS_NO_PATHCONV=1
K=kubectl; M=manifests; mkdir -p out
case_() { # case_ <file> <description> <command...>: one file per case, command echoed, stdout+stderr kept
  f=out/$1; shift; d=$1; shift
  { echo "# $d"; echo "\$ $*"; } > "$f"
  "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"
}
add() { # add <file> <command...>: append another command to a case file
  f=out/$1; shift; echo "\$ $*" >> "$f"; "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"
}
waitpod() { $K wait --for=condition=Ready --timeout=60s "$@" > /dev/null; }
node() { docker exec d1-k3s sh -c "$1"; }

if [ "${1:-}" = smoke ]; then
  case_ 00-smoke.txt "smoke: versions, kubelet settings, one pod" sh -c "$K version; $K get nodes -o wide"
  add 00-smoke.txt sh -c "$K get --raw /api/v1/nodes/\$($K get nodes -o jsonpath='{.items[0].metadata.name}')/proxy/configz | tr ',' '\n' | grep -E 'podPidsLimit|syncFrequency|configMapAndSecretChangeDetectionStrategy|cgroupDriver'"
  add 00-smoke.txt $K apply -f $M/00-namespaces.yaml
  add 00-smoke.txt $K apply -f $M/40-pid-pidtest.yaml
  waitpod -n pid pod/pidtest
  add 00-smoke.txt $K exec -n pid pidtest -- sh -c 'echo shell ok; cat /sys/fs/cgroup/pids.max'
  exit 0
fi

sec_cm() {
# 1. ConfigMap: mounted file vs env var vs subPath (start clean, so the section can be re-run alone)
$K delete pod cm-reader -n cfg --ignore-not-found --wait=true > /dev/null; $K delete configmap app-config frozen -n cfg --ignore-not-found > /dev/null
$K apply -f $M/10-configmap.yaml -f $M/12-configmap-pod.yaml > /dev/null; waitpod -n cfg pod/cm-reader
case_ 10-configmap-before.txt "ConfigMap app-config greeting=hello: env, mounted file, subPath file" $K exec -n cfg cm-reader -- sh -c 'echo "env GREETING=$GREETING"; echo "file /config/greeting=$(cat /config/greeting)"; echo "subPath /sub/greeting=$(cat /sub/greeting)"; ls -la /config/'
case_ 11-configmap-update.txt "patch greeting=bonjour, then poll the pod every 5 s for up to 180 s" $K patch configmap app-config -n cfg --type merge -p '{"data":{"greeting":"bonjour"}}'
start=$(date +%s)
for i in $(seq 1 36); do
  v=$($K exec -n cfg cm-reader -- cat /config/greeting)
  echo "t+$(( $(date +%s) - start ))s file=$v" >> out/11-configmap-update.txt
  [ "$v" = bonjour ] && break; sleep 5
done
add 11-configmap-update.txt $K exec -n cfg cm-reader -- sh -c 'echo "env GREETING=$GREETING"; echo "file /config/greeting=$(cat /config/greeting)"; echo "subPath /sub/greeting=$(cat /sub/greeting)"; ls -la /config/'
case_ 12-configmap-new-pod.txt "delete and recreate the pod: env and subPath now read the new value" $K delete pod cm-reader -n cfg --wait=true
add 12-configmap-new-pod.txt $K apply -f $M/12-configmap-pod.yaml
waitpod -n cfg pod/cm-reader
add 12-configmap-new-pod.txt $K exec -n cfg cm-reader -- sh -c 'echo "env GREETING=$GREETING"; echo "file /config/greeting=$(cat /config/greeting)"; echo "subPath /sub/greeting=$(cat /sub/greeting)"'
add 12-configmap-new-pod.txt $K get configmap app-config -n cfg -o jsonpath='{.data.greeting}{"\n"}'
case_ 13-configmap-immutable.txt "immutable ConfigMap: a data change is rejected" $K apply -f $M/11-configmap-immutable.yaml
add 13-configmap-immutable.txt $K patch configmap frozen -n cfg --type merge -p '{"data":{"greeting":"bonjour"}}'
add 13-configmap-immutable.txt $K patch configmap frozen -n cfg --type merge -p '{"immutable":false}'
}

sec_rest() {
# 2. LimitRange defaults and QoS
qos() { $K get pod "$2" -n "$1" -o jsonpath='{.metadata.name}{" ns="}{.metadata.namespace}{" qosClass="}{.status.qosClass}{"\nresources="}{.spec.containers[0].resources}{"\nannotation="}{.metadata.annotations.kubernetes\.io/limit-ranger}{"\n"}'; }
case_ 20-limitrange.txt "LimitRange in namespace lr" $K apply -f $M/20-limitrange.yaml
add 20-limitrange.txt $K describe limitrange container-defaults -n lr
case_ 21-lr-defaults-qos.txt "pod without resources in lr (LimitRange) and in nolr (none)" $K apply -f $M/21-lr-no-resources.yaml -f $M/22-nolr-no-resources.yaml
add 21-lr-defaults-qos.txt qos lr no-resources
add 21-lr-defaults-qos.txt qos nolr no-resources
case_ 22-lr-limits-only.txt "limits only (200m, 128Mi), no requests: requests copied from limits" $K apply -f $M/23-lr-limits-only.yaml
add 22-lr-limits-only.txt qos lr limits-only
case_ 23-lr-over-max.txt "limit cpu 2 over the LimitRange max of 1" $K apply -f $M/24-lr-over-max.yaml
case_ 24-lr-request-over-default-limit.txt "request cpu 700m, no limit: default limit 500m is lower than the request" $K apply -f $M/25-lr-request-700m.yaml

# 3. ResourceQuota
case_ 30-quota.txt "ResourceQuota team-quota in namespace rq" $K apply -f $M/30-quota.yaml
add 30-quota.txt $K describe quota team-quota -n rq
case_ 31-rq-no-resources.txt "pod without requests or limits in a namespace with a cpu/memory quota" $K apply -f $M/31-rq-no-resources.yaml
case_ 32-rq-p1-p2.txt "p1 requests 600m: admitted; p2 requests 600m: 1200m > 1" $K apply -f $M/32-rq-p1.yaml
add 32-rq-p1-p2.txt $K apply -f $M/33-rq-p2.yaml
case_ 33-rq-deployment.txt "Deployment of 3 replicas (100m each) with pods: 3 and p1 already counted" $K apply -f $M/34-rq-deployment.yaml
sleep 10
add 33-rq-deployment.txt $K get deploy,rs,pods -n rq
add 33-rq-deployment.txt sh -c "$K get events -n rq --field-selector reason=FailedCreate -o custom-columns=OBJECT:.involvedObject.name,REASON:.reason,MESSAGE:.message | head -3"
add 33-rq-deployment.txt $K describe quota team-quota -n rq

# 4. PID limit
$K apply -f $M/40-pid-pidtest.yaml > /dev/null; waitpod -n pid pod/pidtest
UID1=$($K get pod pidtest -n pid -o jsonpath='{.metadata.uid}')
case_ 40-pid-loop.txt "start background sleeps in the pod until fork fails (kubelet podPidsLimit=128); the image has no /tmp, so /dev/shm holds the counter" $K exec -n pid pidtest -- sh -c 'echo "container cgroup pids.max=$(cat /sys/fs/cgroup/pids.max)"; sh -c "n=0; while [ \$n -lt 1000 ]; do sleep 30 & n=\$((n+1)); echo \$n > /dev/shm/n; done; echo loop-ended n=\$n" 2>/dev/shm/err; read n < /dev/shm/n; echo "background sleeps started=$n"; while read l; do echo "stderr: $l"; done < /dev/shm/err'
add 40-pid-loop.txt node "d=\$(find /sys/fs/cgroup/kubepods -maxdepth 2 -name pod$UID1); echo pod cgroup=\$d; echo pids.max=\$(cat \$d/pids.max) pids.current=\$(cat \$d/pids.current); cat \$d/pids.events"
add 40-pid-loop.txt sleep 35
add 40-pid-loop.txt $K exec -n pid pidtest -- sh -c 'echo "after the sleeps ended: processes=$(ps | wc -l)"'
case_ 41-pid-forkbomb.txt "classic shell fork bomb b(){ b | b & }; b in a pod with cpu limit 200m" $K apply -f $M/41-pid-forkbomb.yaml
sleep 20
UID2=$($K get pod forkbomb -n pid -o jsonpath='{.metadata.uid}')
add 41-pid-forkbomb.txt node "d=\$(find /sys/fs/cgroup/kubepods -maxdepth 2 -name pod$UID2); echo pod cgroup=\$d; echo pids.max=\$(cat \$d/pids.max) pids.current=\$(cat \$d/pids.current); cat \$d/pids.events"
add 41-pid-forkbomb.txt $K get pods -n pid -o wide
add 41-pid-forkbomb.txt $K get nodes
add 41-pid-forkbomb.txt $K exec -n cfg cm-reader -- echo "another pod still runs commands"
add 41-pid-forkbomb.txt node "cat /proc/sys/kernel/pid_max; echo node-level pids.current=\$(cat /sys/fs/cgroup/kubepods/pids.current)"
add 41-pid-forkbomb.txt $K delete pod forkbomb -n pid --grace-period=0 --force
}

sec_zombies() { # re-run of the 40-pid-loop case, then a look at what still holds the PIDs 35 s later
$K apply -f $M/40-pid-pidtest.yaml > /dev/null; waitpod -n pid pod/pidtest
UID1=$($K get pod pidtest -n pid -o jsonpath='{.metadata.uid}')
case_ 42-pid-zombies.txt "same loop as 40 (sleep 30 in the background until fork fails), then 35 s later: who holds the PIDs" $K exec -n pid pidtest -- sh -c 'sh -c "n=0; while [ \$n -lt 1000 ]; do sleep 30 & n=\$((n+1)); echo \$n > /dev/shm/n; done" 2>/dev/null; read n < /dev/shm/n; echo "background sleeps started=$n"'
add 42-pid-zombies.txt sleep 35
add 42-pid-zombies.txt node "d=\$(find /sys/fs/cgroup/kubepods -maxdepth 2 -name pod$UID1); echo pids.current=\$(cat \$d/pids.current); echo cgroup.procs:; for p in \$(cat \$d/*/cgroup.procs); do echo \"  \$p \$(cat /proc/\$p/comm)\"; done; P1=\$(for p in \$(cat \$d/*/cgroup.procs); do [ \"\$(cat /proc/\$p/comm)\" = sleep ] && echo \$p; done); echo \"children of the container's PID 1 (host pid \$P1), by state:\"; for s in /proc/[0-9]*/status; do awk -v p=\$P1 '/^State/{st=\$2} /^PPid/{if (\$2==p) print st}' \$s 2>/dev/null; done | sort | uniq -c"
add 42-pid-zombies.txt $K exec -n pid pidtest -- echo exec-into-the-pod
add 42-pid-zombies.txt $K delete pod pidtest -n pid --wait=true
}

case "${1:-}" in
  all) sec_cm; sec_rest ;;
  cm) sec_cm ;;
  zombies) sec_zombies ;;
esac
echo done
